/**
 * Deret indikator kausal: nilai di index i HANYA memakai candle 0..i, jadi
 * menghitung sekali atas seluruh histori lalu membaca index i sama persis
 * dengan menghitung ulang dengan data sampai i (diuji di engine.test.ts).
 * Hanya candle yang sudah close yang boleh masuk ke sini.
 */
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { calculateATR, calculateEMA, calculateMACD, calculateRSI, calculateSMA } from "@/utils/indicators"
import { initStructure, pushStructure } from "@/features/signals/engine/structure"
import type { Bias, StructureEventType, Zone } from "@/features/signals/engine/types"
import type { Direction } from "./types"

/** Ringkasan struktur per candle (bukan snapshot penuh — hemat memori untuk backtest panjang). */
export interface StructurePoint {
  swingBias: Bias
  trend: Bias
  lastHigh: number | null
  lastHighLabel: string | null
  lastLow: number | null
  divergence: Bias
  /** Event terbaru per jenis & sisi: berapa candle yang lalu (null = tidak ada dalam memori). */
  eventAge: Partial<Record<`${StructureEventType}:${1 | -1}`, number>>
  eventLevel: Partial<Record<`${StructureEventType}:${1 | -1}`, number>>
  support: Zone | null
  resistance: Zone | null
}

export interface ShortSeries {
  interval: MarketInterval
  candles: OHLCV[]
  ema9: number[]
  ema21: number[]
  ema50: number[]
  ema200: number[]
  rsi: number[]
  macdHist: number[]
  stochK: number[]
  stochD: number[]
  atr: number[]
  bbUpper: number[]
  bbMiddle: number[]
  bbLower: number[]
  volSma20: number[]
  /** Low terendah 20 candle SEBELUM candle i. */
  donLow: number[]
  donHigh: number[]
  structure: StructurePoint[]
  /** Arah timeframe besar yang SUDAH close pada saat candle i close. */
  htf: (Direction | null)[]
  htfInterval: MarketInterval | null
}

const PIVOT_STRENGTH = 3
const DONCHIAN = 20

function bollinger(close: number[], period = 20, mult = 2) {
  const mid = calculateSMA(close, period)
  const upper: number[] = []
  const lower: number[] = []
  for (let i = 0; i < close.length; i++) {
    if (Number.isNaN(mid[i])) {
      upper.push(NaN)
      lower.push(NaN)
      continue
    }
    let sq = 0
    for (let j = i - period + 1; j <= i; j++) sq += (close[j] - mid[i]) ** 2
    const sd = Math.sqrt(sq / period)
    upper.push(mid[i] + mult * sd)
    lower.push(mid[i] - mult * sd)
  }
  return { upper, mid, lower }
}

/** Stochastic RSI (14, 14, 3, 3), 0–100. */
export function stochRsi(rsi: number[], period = 14, smoothK = 3, smoothD = 3) {
  const raw = rsi.map((_, i) => {
    if (i < period - 1) return NaN
    const w = rsi.slice(i - period + 1, i + 1)
    if (w.some(Number.isNaN)) return NaN
    const lo = Math.min(...w)
    const hi = Math.max(...w)
    return hi === lo ? 50 : ((rsi[i] - lo) / (hi - lo)) * 100
  })
  const sma = (arr: number[], n: number) =>
    arr.map((_, i) => {
      if (i < n - 1) return NaN
      let s = 0
      for (let j = i - n + 1; j <= i; j++) s += arr[j]
      return s / n
    })
  const k = sma(raw, smoothK)
  return { k, d: sma(k, smoothD) }
}

/** Arah sederhana dari EMA: dipakai untuk timeframe besar. */
export function directionOf(close: number, ema21: number, ema50: number, ema50Prev: number): Direction {
  if ([close, ema21, ema50].some(Number.isNaN)) return "NEUTRAL"
  const slopeDown = !Number.isNaN(ema50Prev) && ema50 < ema50Prev
  const slopeUp = !Number.isNaN(ema50Prev) && ema50 > ema50Prev
  if (close < ema50 && ema21 < ema50 && slopeDown) return "BEARISH"
  if (close > ema50 && ema21 > ema50 && slopeUp) return "BULLISH"
  return "NEUTRAL"
}

function htfDirections(htf: OHLCV[]): Direction[] {
  const close = htf.map((c) => c.close)
  const e21 = calculateEMA(close, 21)
  const e50 = calculateEMA(close, 50)
  return htf.map((c, i) => directionOf(c.close, e21[i], e50[i], i >= 3 ? e50[i - 3] : NaN))
}

/**
 * Hitung semua deret. `htfCandles` = candle timeframe besar (closed saja);
 * candle HTF ke-j dipakai untuk candle i hanya bila HTF j sudah close
 * saat candle i close (htf.time + htfMs ≤ candle.time + ms) — tanpa look-ahead.
 */
export function computeShortSeries(
  candles: OHLCV[],
  interval: MarketInterval,
  htfCandles: OHLCV[] | null = null,
  htfInterval: MarketInterval | null = null
): ShortSeries {
  const close = candles.map((c) => c.close)
  const rsi = calculateRSI(close, 14)
  const atr = calculateATR(candles, 14)
  const macd = calculateMACD(close, 12, 26, 9)
  const bb = bollinger(close)
  const st = stochRsi(rsi)
  const vol = candles.map((c) => c.volume)
  const volSmaRaw = calculateSMA(vol, 20)
  // Rata-rata volume SEBELUM candle i, supaya candle i dibandingkan dengan masa lalu.
  const volSma20 = volSmaRaw.map((_, i) => (i === 0 ? NaN : volSmaRaw[i - 1]))

  const donLow: number[] = []
  const donHigh: number[] = []
  for (let i = 0; i < candles.length; i++) {
    if (i < DONCHIAN) {
      donLow.push(NaN)
      donHigh.push(NaN)
      continue
    }
    let lo = Infinity
    let hi = -Infinity
    for (let j = i - DONCHIAN; j < i; j++) {
      lo = Math.min(lo, candles[j].low)
      hi = Math.max(hi, candles[j].high)
    }
    donLow.push(lo)
    donHigh.push(hi)
  }

  const ms = INTERVAL_MS[interval]
  const structState = initStructure(PIVOT_STRENGTH)
  const structure: StructurePoint[] = candles.map((c, i) => {
    const snap = pushStructure(structState, c, rsi[i], atr[i], ms)
    const eventAge: StructurePoint["eventAge"] = {}
    const eventLevel: StructurePoint["eventLevel"] = {}
    for (const e of snap.events) {
      const k = `${e.type}:${e.side}` as const
      eventAge[k] = snap.bar - e.bar
      eventLevel[k] = e.level
    }
    return {
      swingBias: snap.swingBias,
      trend: snap.trend,
      lastHigh: snap.lastHigh?.price ?? null,
      lastHighLabel: snap.lastHigh?.label ?? null,
      lastLow: snap.lastLow?.price ?? null,
      divergence: snap.divergence,
      eventAge,
      eventLevel,
      support: snap.support,
      resistance: snap.resistance,
    }
  })

  const htf: (Direction | null)[] = new Array(candles.length).fill(null)
  if (htfCandles && htfInterval && htfCandles.length > 0) {
    const dirs = htfDirections(htfCandles)
    const hms = INTERVAL_MS[htfInterval]
    let j = -1
    for (let i = 0; i < candles.length; i++) {
      const closeAt = candles[i].time + ms
      while (j + 1 < htfCandles.length && htfCandles[j + 1].time + hms <= closeAt) j++
      htf[i] = j >= 50 ? dirs[j] : null
    }
  }

  return {
    interval,
    candles,
    ema9: calculateEMA(close, 9),
    ema21: calculateEMA(close, 21),
    ema50: calculateEMA(close, 50),
    ema200: candles.length >= 200 ? calculateEMA(close, 200) : close.map(() => NaN),
    rsi,
    macdHist: macd.histogram,
    stochK: st.k,
    stochD: st.d,
    atr,
    bbUpper: bb.upper,
    bbMiddle: bb.mid,
    bbLower: bb.lower,
    volSma20,
    donLow,
    donHigh,
    structure,
    htf,
    htfInterval: htfCandles && htfCandles.length > 0 ? htfInterval : null,
  }
}

/** Minimal candle sebelum engine boleh menilai (EMA50 + MACD + struktur). */
export const MIN_BARS = 60
