import type { OHLCV } from "@/types/trading"
import type { Pattern } from "./types"

/**
 * Pola candle murni dari bentuk candle. Konteks (tren, zona, volume) dinilai
 * di scoring — pola sendirian tidak pernah memicu sinyal.
 */

const body = (c: OHLCV) => Math.abs(c.close - c.open)
const range = (c: OHLCV) => c.high - c.low
const upperWick = (c: OHLCV) => c.high - Math.max(c.open, c.close)
const lowerWick = (c: OHLCV) => Math.min(c.open, c.close) - c.low
const bullish = (c: OHLCV) => c.close > c.open
const bearish = (c: OHLCV) => c.close < c.open

/** Candle terlalu kecil (< 0,3 ATR) tidak dihitung sebagai pola. */
const MIN_RANGE_ATR = 0.3

export function detectPatterns(
  candles: OHLCV[],
  atr: number,
  donHigh: number,
  donLow: number
): Pattern[] {
  const c = candles.at(-1)
  const p = candles.at(-2)
  const pp = candles.at(-3)
  if (!c || !(atr > 0)) return []
  const out: Pattern[] = []
  const r = range(c)
  const big = r >= MIN_RANGE_ATR * atr

  if (big && body(c) <= 0.1 * r) out.push({ id: "DOJI", side: 0 })

  if (big && lowerWick(c) >= 2 * body(c) && lowerWick(c) >= 0.6 * r) {
    out.push({ id: "BULLISH_PIN", side: 1 })
    if (upperWick(c) <= 0.15 * r) out.push({ id: "HAMMER", side: 1 })
  }
  if (big && upperWick(c) >= 2 * body(c) && upperWick(c) >= 0.6 * r) {
    out.push({ id: "BEARISH_PIN", side: -1 })
    if (lowerWick(c) <= 0.15 * r) out.push({ id: "SHOOTING_STAR", side: -1 })
  }

  if (p) {
    if (
      bullish(c) &&
      bearish(p) &&
      c.close >= p.open &&
      c.open <= p.close &&
      body(c) > body(p)
    )
      out.push({ id: "BULLISH_ENGULFING", side: 1 })
    if (
      bearish(c) &&
      bullish(p) &&
      c.close <= p.open &&
      c.open >= p.close &&
      body(c) > body(p)
    )
      out.push({ id: "BEARISH_ENGULFING", side: -1 })
    if (c.high <= p.high && c.low >= p.low) out.push({ id: "INSIDE_BAR", side: 0 })
  }

  if (p && pp) {
    const smallMiddle = body(p) <= 0.3 * Math.max(range(p), 1e-12)
    const firstMid = (pp.open + pp.close) / 2
    if (
      bearish(pp) &&
      body(pp) >= 0.6 * atr &&
      smallMiddle &&
      bullish(c) &&
      c.close > firstMid
    )
      out.push({ id: "MORNING_STAR", side: 1 })
    if (
      bullish(pp) &&
      body(pp) >= 0.6 * atr &&
      smallMiddle &&
      bearish(c) &&
      c.close < firstMid
    )
      out.push({ id: "EVENING_STAR", side: -1 })
  }

  // Candle breakout: rentang besar, badan penuh, close menembus kanal.
  if (r >= 1.5 * atr && body(c) >= 0.7 * r) {
    if (bullish(c) && c.close > donHigh)
      out.push({ id: "BULLISH_BREAKOUT_CANDLE", side: 1 })
    if (bearish(c) && c.close < donLow)
      out.push({ id: "BEARISH_BREAKOUT_CANDLE", side: -1 })
  }
  return out
}

export const PATTERN_LABEL: Record<Pattern["id"], string> = {
  BULLISH_ENGULFING: "Bullish engulfing",
  BEARISH_ENGULFING: "Bearish engulfing",
  HAMMER: "Hammer",
  SHOOTING_STAR: "Shooting star",
  BULLISH_PIN: "Pin bar bullish",
  BEARISH_PIN: "Pin bar bearish",
  MORNING_STAR: "Morning star",
  EVENING_STAR: "Evening star",
  DOJI: "Doji",
  INSIDE_BAR: "Inside bar",
  BULLISH_BREAKOUT_CANDLE: "Candle breakout naik",
  BEARISH_BREAKOUT_CANDLE: "Candle breakout turun",
}
