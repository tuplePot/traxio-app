import type { Evaluation } from "../types"

export interface MarketSummary {
  trend: "BULLISH" | "BEARISH" | "MIXED"
  condition: "TRENDING" | "SIDEWAYS"
  momentum: "STRONG" | "MODERATE" | "WEAK"
  momentumDirection: "UP" | "DOWN"
  volatility: "HIGH" | "MEDIUM" | "LOW"
  volume: "ABOVE_AVERAGE" | "AVERAGE" | "BELOW_AVERAGE"
}

const SIDEWAYS_EFFICIENCY = 0.3

/** Ringkasan kondisi market untuk panel info. */
export function summarizeMarket(evaluation: Evaluation): MarketSummary | null {
  const s = evaluation.snapshot
  if (!s) return null
  const { price } = evaluation
  const distance = Math.abs(s.rsi - 50)
  return {
    trend:
      s.emaFast > s.emaMid && price > s.emaSlow
        ? "BULLISH"
        : s.emaFast < s.emaMid && price < s.emaSlow
          ? "BEARISH"
          : "MIXED",
    condition: s.efficiency > SIDEWAYS_EFFICIENCY ? "TRENDING" : "SIDEWAYS",
    momentum: distance >= 15 ? "STRONG" : distance >= 7 ? "MODERATE" : "WEAK",
    momentumDirection: s.rsi >= 50 ? "UP" : "DOWN",
    volatility:
      s.volatilityRank >= 0.75
        ? "HIGH"
        : s.volatilityRank <= 0.25
          ? "LOW"
          : "MEDIUM",
    volume:
      s.rvol >= 1.2
        ? "ABOVE_AVERAGE"
        : s.rvol < 0.8
          ? "BELOW_AVERAGE"
          : "AVERAGE",
  }
}
