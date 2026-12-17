import type { OHLCV } from "@/types/trading"
import { clamp01, isNum } from "./primitives"
import { trendValue } from "./regime"
import { recentEvent } from "./structure"
import type {
  Classification,
  Evidence,
  IndicatorSnapshot,
  MtfContext,
  Pattern,
  Regime,
  ScoreComponent,
  ScoreResult,
  Side,
  StructureSnapshot,
} from "./types"

/**
 * Bobot awal dari spesifikasi (hipotesis riset). Hasil uji bobot ada di
 * docs/SIGNAL_SCORING.md — total harus 100.
 */
export const SCORE_WEIGHTS: Record<ScoreComponent, number> = {
  htf: 20,
  structure: 20,
  momentum: 15,
  volume: 15,
  levels: 10,
  priceAction: 10,
  volatility: 10,
}

export interface ScoreInput {
  candle: OHLCV
  s: IndicatorSnapshot
  structure: StructureSnapshot
  patterns: Pattern[]
  regime: Regime
  mtf: MtfContext
}

const CONTEXT_PATTERNS = new Set<Pattern["id"]>([
  "BULLISH_ENGULFING",
  "BEARISH_ENGULFING",
  "HAMMER",
  "SHOOTING_STAR",
  "BULLISH_PIN",
  "BEARISH_PIN",
  "MORNING_STAR",
  "EVENING_STAR",
])

/** Bukti untuk satu arah, tiap komponen 0–1 sebelum dikali bobot. */
export function evidenceFor(input: ScoreInput, d: Side): Evidence {
  const { candle: c, s, structure: st, patterns, regime, mtf } = input
  const atr = s.atr
  const dirCandle = d * (c.close - c.open) > 0 ? 1 : 0

  // Timeframe besar: konfirmasi 60%, tren utama 40%.
  const htf = clamp01(
    0.6 * d * trendValue(mtf.confirmation?.trend) +
      0.4 * d * trendValue(mtf.major?.trend)
  )

  // Struktur
  let structure = 0
  if (st.swingBias === d) structure += 0.4
  if (st.trend === d) structure += 0.3
  if (recentEvent(st, "BOS", d, 10) || recentEvent(st, "CHOCH", d, 10)) structure += 0.2
  const zone = d === 1 ? st.demand : st.supply
  const inZone =
    zone !== null && c.close >= zone.low - 0.25 * atr && c.close <= zone.high + 0.25 * atr
  if (inZone || recentEvent(st, "RETEST", d, 3)) structure += 0.1
  if (recentEvent(st, "FAILED_BREAKOUT", (-d) as Side, 5)) structure -= 0.3

  // Momentum
  let momentum = 0
  if (isNum(s.rsi)) momentum += 0.5 * clamp01((d * (s.rsi - 50)) / 15)
  if (isNum(s.macdHist) && d * s.macdHist > 0) {
    momentum += 0.25
    if (isNum(s.macdHistPrev) && d * (s.macdHist - s.macdHistPrev) > 0) momentum += 0.1
  }
  if (st.divergence === d) momentum += 0.15
  if (st.divergence === -d) momentum -= 0.15

  // Volume (sumber tanpa volume → 0 di kedua sisi)
  let volume = 0
  if (s.rvol > 0) {
    volume += 0.4 * clamp01((s.rvol - 0.8) / 0.8) * dirCandle
    if (isNum(s.obvEma) && d * (s.obv - s.obvEma) > 0) volume += 0.3
    if (isNum(s.cmf)) volume += 0.3 * clamp01((d * s.cmf) / 0.15)
  }

  // Support / resistance
  let levels = 0
  const opposing = d === 1 ? st.resistance : st.support
  const backing = d === 1 ? st.support : st.resistance
  if (atr > 0) {
    const room = opposing
      ? d === 1
        ? (opposing.low - c.close) / atr
        : (c.close - opposing.high) / atr
      : Infinity
    levels += room >= 3 ? 0.6 : room >= 1.5 ? 0.3 : 0
    if (backing) {
      const dist = d === 1 ? (c.close - backing.high) / atr : (backing.low - c.close) / atr
      if (dist >= 0 && dist <= 1) levels += 0.4
    }
    if (recentEvent(st, "BOS", d, 3)) levels += 0.4
  }

  // Price action dalam konteks
  let priceAction = 0
  const range = c.high - c.low
  if (range > 0) {
    const closePos = d === 1 ? (c.close - c.low) / range : (c.high - c.close) / range
    if (closePos >= 0.7) priceAction = 0.3
  }
  const atBacking =
    inZone ||
    (backing !== null &&
      (d === 1 ? c.low <= backing.high + 0.25 * atr : c.high >= backing.low - 0.25 * atr))
  const pullbackInTrend =
    regime.direction === d && isNum(s.emaFast) && Math.abs(c.close - s.emaFast) <= atr
  for (const p of patterns) {
    if (p.side !== d) continue
    if (p.id === "BULLISH_BREAKOUT_CANDLE" || p.id === "BEARISH_BREAKOUT_CANDLE")
      priceAction = 1
    else if (CONTEXT_PATTERNS.has(p.id))
      priceAction = Math.max(priceAction, atBacking || pullbackInTrend ? 1 : 0.4)
  }

  // Volatilitas
  let volatility = 0
  if (regime.volatility !== "EXTREME") {
    volatility =
      regime.volatility === "NORMAL" ? 0.5 : regime.volatility === "LOW" ? 0.3 : 0.25
    const expanding = s.atr > s.atrPrev && dirCandle === 1 && isNum(s.rangeAtr) && s.rangeAtr >= 1
    const release =
      s.squeezeBars >= 3 && (d === 1 ? c.close > s.bbUpper : c.close < s.bbLower)
    if (expanding || release) volatility += 0.5
  }

  return {
    htf,
    structure: clamp01(structure),
    momentum: clamp01(momentum),
    volume: clamp01(volume),
    levels: clamp01(levels),
    priceAction: clamp01(priceAction),
    volatility: clamp01(volatility),
  }
}

const weigh = (e: Evidence): Evidence => {
  const out = {} as Evidence
  for (const k of Object.keys(SCORE_WEIGHTS) as ScoreComponent[])
    out[k] = e[k] * SCORE_WEIGHTS[k]
  return out
}

const total = (e: Evidence) =>
  Object.values(e).reduce((a, b) => a + b, 0)

/** Batas klasifikasi dari spesifikasi; dinilai pada skor yang sudah dibulatkan. */
export function classify(directional: number): Classification {
  const x = Math.round(directional)
  if (x >= 90) return "STRONG_BUY"
  if (x >= 75) return "BUY"
  if (x >= 60) return "WEAK_BUY"
  if (x >= 41) return "NEUTRAL"
  if (x >= 26) return "WEAK_SELL"
  if (x >= 11) return "SELL"
  return "STRONG_SELL"
}

export function scoreBar(input: ScoreInput): ScoreResult {
  const bullParts = weigh(evidenceFor(input, 1))
  const bearParts = weigh(evidenceFor(input, -1))
  const bull = total(bullParts)
  const bear = total(bearParts)
  const directional = Math.max(0, Math.min(100, 50 + (bull - bear) / 2))
  return {
    bull,
    bear,
    bullParts,
    bearParts,
    directional,
    classification: classify(directional),
  }
}

export const CLASSIFICATION_LABEL: Record<Classification, string> = {
  STRONG_BUY: "STRONG BUY",
  BUY: "BUY",
  WEAK_BUY: "WEAK BUY",
  NEUTRAL: "NEUTRAL / WAIT",
  WEAK_SELL: "WEAK SELL",
  SELL: "SELL",
  STRONG_SELL: "STRONG SELL",
}

export const COMPONENT_LABEL: Record<ScoreComponent, string> = {
  htf: "Tren timeframe besar",
  structure: "Struktur pasar",
  momentum: "Momentum",
  volume: "Volume",
  levels: "Support & resistance",
  priceAction: "Price action",
  volatility: "Volatilitas",
}
