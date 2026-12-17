import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import { checkEligibility } from "./eligibility"
import { summarizeMarket } from "./market"
import { advanceSession } from "./engine"
import { PRESETS, matchPreset } from "./presets"
import { closeLast, syntheticCandles } from "./test-data"

const candles = closeLast(syntheticCandles(600, INTERVAL_MS["4h"]))
const config = PRESETS.balanced

describe("checkEligibility", () => {
  it("menolak data yang tidak layak", () => {
    const level = (...a: Parameters<typeof checkEligibility>) =>
      checkEligibility(...a).level
    expect(level([], null, "4h", config)).toBe("BLOCKED")
    expect(level(candles, "coingecko", "4h", config)).toBe("BLOCKED")
    expect(level(candles, "binance", "1w", config)).toBe("BLOCKED")
    expect(level(candles.slice(-399), "binance", "4h", config)).toBe("BLOCKED")
    expect(level(candles.slice(-400), "binance", "4h", config)).toBe(
      "RECOMMENDED"
    )
    const silent = candles.map((c) => ({ ...c, volume: 0 }))
    expect(level(silent, "gate", "4h", config)).toBe("BLOCKED")
  })

  it("timeframe pendek tidak menampilkan panah secara default", () => {
    for (const iv of ["1m", "5m", "15m", "30m"] as const)
      expect(checkEligibility(candles, "binance", iv, config)).toMatchObject({
        level: "ANALYSIS_ONLY",
        arrowsByDefault: false,
      })
    expect(checkEligibility(candles, "binance", "1h", config).level).toBe(
      "EXPERIMENTAL"
    )
    expect(checkEligibility(candles, "yahoo", "1d", config).level).toBe(
      "UNVALIDATED"
    )
  })
})

it("matchPreset mengenali preset dan perubahan user", () => {
  expect(matchPreset({ ...PRESETS.conservative })).toBe("conservative")
  expect(matchPreset({ ...config, trailAtr: 6 })).toBeNull()
})

it("summarizeMarket meringkas evaluasi dan null sebelum siap", () => {
  const run = (n: number) =>
    advanceSession(null, {
      candles: closeLast(candles.slice(0, n)),
      interval: "4h",
      source: "binance",
      htfCandles: [],
      config,
    }).session.evaluation!
  expect(summarizeMarket(run(100))).toBeNull()
  expect(
    summarizeMarket({
      ...run(600),
      price: 100,
      snapshot: {
        ...run(600).snapshot!,
        emaFast: 95,
        emaMid: 90,
        emaSlow: 80,
        rsi: 67,
        efficiency: 0.5,
        rvol: 0.5,
        volatilityRank: 0.9,
      },
    })
  ).toEqual({
    trend: "BULLISH",
    condition: "TRENDING",
    momentum: "STRONG",
    momentumDirection: "UP",
    volatility: "HIGH",
    volume: "BELOW_AVERAGE",
  })
})
