import { describe, expect, it } from "vitest"
import type { OHLCV } from "@/types/trading"
import type { IndicatorSnapshot } from "../types"
import { SCORE_WEIGHTS, classifyStrength, scoreDirection } from "./scoring"

const candle: OHLCV = {
  time: 0,
  open: 100,
  high: 121,
  low: 99,
  close: 120,
  volume: 1,
}
const bull: IndicatorSnapshot = {
  emaFast: 110,
  emaMid: 105,
  emaSlow: 100,
  rsi: 70,
  atr: 2,
  macdHist: 1,
  rvol: 2,
  efficiency: 0.6,
  efficiencyMove: 10,
  breakoutHigh: 118,
  channelHigh: 118,
  channelLow: 90,
  swingHigh: 118,
  swingLow: 95,
  volatilityRank: 0.5,
}

/** Kondisi yang sama tetapi terbalik terhadap harga 100. */
const flip = (x: number) => 200 - x
const bear: IndicatorSnapshot = {
  ...bull,
  emaFast: flip(110),
  emaMid: flip(105),
  emaSlow: flip(100),
  rsi: 30,
  efficiencyMove: -10,
  channelHigh: flip(90),
  channelLow: flip(118),
}
const bearCandle = { ...candle, open: flip(100), close: flip(120) }

describe("scoreDirection", () => {
  it("bobot berjumlah 100 dan semua kondisi searah memberi 100", () => {
    expect(Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100)
    expect(scoreDirection(candle, bull, 1, 1).total).toBeCloseTo(100)
    expect(scoreDirection(candle, bull, 1, -1).total).toBeCloseTo(0)
  })

  it("bullish dan bearish simetris", () => {
    for (const htf of [1, 0] as const)
      expect(
        scoreDirection(bearCandle, bear, htf === 1 ? -1 : 0, -1).total
      ).toBeCloseTo(scoreDirection(candle, bull, htf, 1).total)
  })

  it("timeframe besar berlawanan menghapus bagiannya; kosong dianggap campuran", () => {
    const at = (htf: 1 | 0 | -1 | null) =>
      scoreDirection(candle, bull, htf, 1).trend
    expect(at(-1)).toBeCloseTo(35 * 0.65)
    expect(at(0)).toBeCloseTo(35 * 0.79)
    expect(at(null)).toBe(at(0))
  })

  it("volume tinggi tidak menambah skor kalau candle berlawanan arah", () => {
    expect(scoreDirection({ ...candle, open: 125 }, bull, 1, 1).volume).toBe(0)
  })

  it("kanal tanpa rentang tidak menghasilkan NaN", () => {
    const s = { ...bull, channelHigh: 120, channelLow: 120 }
    expect(scoreDirection(candle, s, 1, 1).channel).toBe(0)
  })
})

it("classifyStrength memakai batas 85 / 70 / 50", () => {
  expect([85, 84.9, 70, 69.9, 50, 49.9].map(classifyStrength)).toEqual([
    "STRONG",
    "MODERATE",
    "MODERATE",
    "WEAK",
    "WEAK",
    "NONE",
  ])
})
