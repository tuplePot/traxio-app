import type { OHLCV } from "@/types/trading"
import type {
  Direction,
  HtfTrend,
  IndicatorSnapshot,
  ScoreBreakdown,
  SignalStrength,
} from "../types"

/** Dasar bobot: docs/trading-signal-design.md bagian 5. Jumlahnya harus 100. */
export const SCORE_WEIGHTS = {
  trend: 35,
  channel: 25,
  momentum: 15,
  volume: 15,
  efficiency: 10,
} as const

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

/**
 * Skor kesesuaian kondisi 0–100 untuk satu arah. Bukan probabilitas untung.
 * Bullish dan bearish dihitung terpisah dengan rumus cermin.
 */
export function scoreDirection(
  candle: OHLCV,
  s: IndicatorSnapshot,
  htf: HtfTrend | null,
  dir: Direction
): ScoreBreakdown {
  const agrees = (x: number) => (dir * x > 0 ? 1 : 0)

  const htfPart = htf === dir ? 1 : htf === 0 || htf === null ? 0.4 : 0
  const trend =
    0.35 * agrees(s.emaFast - s.emaMid) +
    0.3 * agrees(candle.close - s.emaSlow) +
    0.35 * htfPart

  const range = s.channelHigh - s.channelLow
  const position = range > 0 ? (candle.close - s.channelLow) / range : 0.5
  const channel = clamp01(((dir === 1 ? position : 1 - position) - 0.5) / 0.5)

  const momentum = clamp01((dir * (s.rsi - 50)) / 15)
  const volume =
    clamp01((s.rvol - 0.8) / 0.8) * agrees(candle.close - candle.open)
  const efficiency =
    clamp01((s.efficiency - 0.1) / 0.3) * agrees(s.efficiencyMove)

  const parts = {
    trend: SCORE_WEIGHTS.trend * trend,
    channel: SCORE_WEIGHTS.channel * channel,
    momentum: SCORE_WEIGHTS.momentum * momentum,
    volume: SCORE_WEIGHTS.volume * volume,
    efficiency: SCORE_WEIGHTS.efficiency * efficiency,
  }
  return {
    ...parts,
    total:
      parts.trend +
      parts.channel +
      parts.momentum +
      parts.volume +
      parts.efficiency,
  }
}

export function classifyStrength(score: number): SignalStrength {
  if (score >= 85) return "STRONG"
  if (score >= 70) return "MODERATE"
  if (score >= 50) return "WEAK"
  return "NONE"
}
