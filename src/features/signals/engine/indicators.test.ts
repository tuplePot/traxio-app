import { describe, expect, it } from "vitest"
import {
  calculateATR,
  calculateEMA,
  calculateMACD,
  calculateRSI,
} from "@/utils/indicators"
import type { OHLCV } from "@/types/trading"
import type { IndicatorSnapshot } from "../types"
import { INITIAL_INDICATORS, nextIndicators, warmupBars } from "./indicators"
import { PRESETS } from "./presets"
import { syntheticCandles } from "./test-data"

const config = PRESETS.balanced

function runAll(candles: OHLCV[]): IndicatorSnapshot[] {
  let state = INITIAL_INDICATORS
  return candles.map((c) => {
    const next = nextIndicators(state, c, config)
    state = next.state
    return next.snapshot
  })
}

const flat = (time: number, patch: Partial<OHLCV> = {}): OHLCV => ({
  time,
  open: 10,
  high: 11,
  low: 9,
  close: 10,
  volume: 100,
  ...patch,
})

describe("nextIndicators", () => {
  const candles = syntheticCandles(600, 1)
  const closes = candles.map((c) => c.close)
  const snaps = runAll(candles)

  it("sama dengan perhitungan batch untuk EMA, RSI, ATR, MACD", () => {
    const batch = {
      emaFast: calculateEMA(closes, 20),
      emaSlow: calculateEMA(closes, 200),
      rsi: calculateRSI(closes, 14),
      atr: calculateATR(candles, 14),
      macdHist: calculateMACD(closes).histogram,
    }
    for (const i of [250, 251, 400, 599])
      for (const key of Object.keys(batch) as (keyof typeof batch)[])
        expect(snaps[i][key]).toBeCloseTo(batch[key][i], 8)
  })

  it("breakout, kanal, dan rata-rata volume tidak memasukkan candle ini", () => {
    const list = Array.from({ length: 60 }, (_, i) => flat(i))
    const last = runAll([...list, flat(60, { high: 99, low: 1, volume: 300 })])
    expect(last[60]).toMatchObject({
      breakoutHigh: 11,
      channelHigh: 11,
      channelLow: 9,
      rvol: 3,
    })
  })

  it("efficiency 1 saat lurus, mendekati 0 saat bolak-balik", () => {
    const line = Array.from({ length: 40 }, (_, i) =>
      flat(i, { close: 10 + i })
    )
    const chop = Array.from({ length: 40 }, (_, i) =>
      flat(i, { close: 10 + (i % 2) })
    )
    expect(runAll(line)[39].efficiency).toBeCloseTo(1)
    expect(runAll(chop)[39].efficiency).toBeCloseTo(0)
  })

  it("swing baru dikenali setelah 3 candle di kanannya", () => {
    const list = Array.from({ length: 12 }, (_, i) =>
      flat(i, i === 5 ? { low: 5 } : { low: 9 + i * 0.01 })
    )
    const s = runAll(list)
    expect(s[7].swingLow).not.toBe(5)
    expect(s[8].swingLow).toBe(5)
  })

  it("volume kosong tidak menghasilkan NaN", () => {
    const s = runAll(
      Array.from({ length: 40 }, (_, i) => flat(i, { volume: 0 }))
    )
    expect(s[39].rvol).toBe(0)
  })

  it("tidak mengubah state lama", () => {
    const first = nextIndicators(INITIAL_INDICATORS, candles[0], config).state
    const copy = structuredClone(first)
    nextIndicators(first, candles[1], config)
    expect(first).toEqual(copy)
  })
})

it("warmupBars mengikuti EMA paling lambat", () => {
  expect(warmupBars(config)).toBe(250)
  expect(warmupBars({ ...config, emaSlow: 20 })).toBe(56)
})
