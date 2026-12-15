import { describe, expect, it } from "vitest"
import type { OHLCV } from "@/types/trading"
import type { IndicatorSnapshot } from "../types"
import { PRESETS } from "./presets"
import { checkStop, entryConditions, openContext, trailStop } from "./strategy"

const config = PRESETS.balanced
const bar = (patch: Partial<OHLCV> = {}): OHLCV => ({
  time: 1,
  open: 100,
  high: 102,
  low: 99,
  close: 101,
  volume: 1,
  ...patch,
})
const snapshot: IndicatorSnapshot = {
  emaFast: 98,
  emaMid: 95,
  emaSlow: 90,
  rsi: 65,
  atr: 2,
  macdHist: 1,
  rvol: 1.5,
  efficiency: 0.5,
  efficiencyMove: 5,
  breakoutHigh: 100.5,
  channelHigh: 100.5,
  channelLow: 90,
  swingHigh: 100,
  swingLow: 95,
  volatilityRank: 0.5,
}
const input = {
  candle: bar(),
  snapshot,
  htf: 1 as const,
  bullishScore: 80,
  barsSinceExit: null,
  config,
}
const failed = (patch: Partial<Parameters<typeof entryConditions>[0]>) =>
  entryConditions({ ...input, ...patch })
    .filter((c) => !c.passed)
    .map((c) => c.id)

describe("entryConditions", () => {
  it("semua lolos", () => expect(failed({})).toEqual([]))

  it("tiap syarat bisa memblokir sendiri", () => {
    const s = (patch: Partial<IndicatorSnapshot>) => ({
      snapshot: { ...snapshot, ...patch },
    })
    expect(failed(s({ breakoutHigh: 101 }))).toEqual(["breakout"])
    expect(failed(s({ emaFast: 94 }))).toEqual(["trend"])
    expect(failed(s({ emaSlow: 102 }))).toEqual(["trend"])
    expect(failed(s({ rvol: 1.2 }))).toEqual(["volume"])
    expect(failed(s({ efficiency: 0.3 }))).toEqual(["efficiency"])
    expect(failed({ htf: 0 })).toEqual(["htf"])
    expect(failed({ htf: null })).toEqual(["htf"])
    expect(failed({ bullishScore: 69.9 })).toEqual(["score"])
    expect(failed({ barsSinceExit: 4 })).toEqual(["cooldown"])
    expect(failed({ barsSinceExit: 5 })).toEqual([])
  })

  it("preset aggressive tidak memblokir karena timeframe besar, volume, sideways", () => {
    expect(
      failed({
        config: PRESETS.aggressive,
        htf: -1,
        snapshot: { ...snapshot, rvol: 0.1, efficiency: 0.01 },
      })
    ).toEqual([])
  })
})

describe("stop", () => {
  const open = openContext("x", bar(), 2, config)!

  it("stop awal 3 ATR di bawah close", () => {
    expect(open.stop).toBe(95)
    expect(openContext("x", bar({ close: 5 }), 2, config)).toBeNull()
  })

  it("keluar di stop, atau di open saat gap turun", () => {
    expect(checkStop(open, bar({ low: 95.1 }))).toBeNull()
    expect(checkStop(open, bar({ low: 94 }))).toBe(95)
    expect(checkStop(open, bar({ open: 90, low: 88 }))).toBe(90)
  })

  it("trailing naik mengikuti harga dan tidak pernah turun", () => {
    const up = trailStop(open, bar({ high: 120 }), 2, config)
    expect(up.stop).toBe(110)
    expect(trailStop(up, bar({ high: 111 }), 10, config).stop).toBe(110)
  })
})
