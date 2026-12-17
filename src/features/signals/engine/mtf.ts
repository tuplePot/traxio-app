import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { closedCount } from "@/utils/candles"
import { initIndicators, pushIndicators } from "./indicators"
import { detectTrend } from "./regime"
import { initStructure, pushStructure } from "./structure"
import { TIMEFRAMES } from "./timeframes"
import type { ContextInterval, ContextPoint, MtfContext } from "./types"

/** Candle minimum timeframe konteks (EMA50 + ADX siap). */
export const MIN_CONTEXT_BARS = 60

/** Timeframe yang di-fetch untuk sebuah konteks: bulanan dirakit dari harian. */
export function fetchIntervalFor(ci: ContextInterval): MarketInterval {
  return ci === "1M" ? "1d" : ci
}

const monthStart = (t: number) => {
  const d = new Date(t)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}
const nextMonth = (t: number) => {
  const d = new Date(t)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
}

/**
 * Candle bulanan (UTC) dari candle harian yang sudah close. Bulan berjalan
 * ditandai belum close kecuali hari terakhirnya sudah close.
 */
export function monthlyFromDaily(daily: OHLCV[]): OHLCV[] {
  const closed = daily.slice(0, closedCount(daily))
  const out: OHLCV[] = []
  for (const c of closed) {
    const start = monthStart(c.time)
    const last = out.at(-1)
    if (last && last.time === start) {
      last.high = Math.max(last.high, c.high)
      last.low = Math.min(last.low, c.low)
      last.close = c.close
      last.volume += c.volume
    } else {
      if (last) last.closed = true
      out.push({ ...c, time: start, closed: undefined })
    }
  }
  const last = out.at(-1)
  const lastDaily = closed.at(-1)
  if (last && lastDaily)
    last.closed = lastDaily.time + INTERVAL_MS["1d"] >= nextMonth(last.time)
  return out
}

/** Waktu tutup candle konteks. Untuk saham ini konservatif (lebih lambat dari close sebenarnya). */
export function contextCloseTime(ci: ContextInterval, openTime: number): number {
  return ci === "1M" ? nextMonth(openTime) : openTime + INTERVAL_MS[ci]
}

/**
 * Tren & struktur per candle konteks yang sudah close. Logika sama dengan
 * engine (indikator + struktur + detektor tren), jadi tidak ada definisi
 * "tren" kedua.
 */
export function buildContextSeries(
  candles: OHLCV[],
  ci: ContextInterval
): ContextPoint[] {
  const raw = ci === "1M" ? monthlyFromDaily(candles) : candles
  const closed = raw.slice(0, closedCount(raw))
  const tf = TIMEFRAMES[ci === "1M" ? "1w" : ci]
  const ind = initIndicators(tf.indicators)
  const st = initStructure(tf.pivotStrength)
  const out: ContextPoint[] = []
  for (const c of closed) {
    const snap = pushIndicators(ind, c)
    const closeTime = contextCloseTime(ci, c.time)
    const structure = pushStructure(st, c, snap.rsi, snap.atr, closeTime - c.time)
    if (ind.count < MIN_CONTEXT_BARS) continue
    const { trend, direction } = detectTrend(snap, structure)
    out.push({
      closeTime,
      trend,
      direction,
      structure: structure.trend,
      partial: !Number.isFinite(snap.emaSlow),
    })
  }
  return out
}

/** Titik konteks terakhir yang SUDAH close pada waktu `at` (binary search). */
export function contextAt(points: ContextPoint[], at: number): ContextPoint | null {
  let lo = 0
  let hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (points[mid].closeTime <= at) lo = mid + 1
    else hi = mid
  }
  return lo === 0 ? null : points[lo - 1]
}

export interface ContextSeries {
  confirmation: ContextPoint[] | null
  major: ContextPoint[] | null
}

export function buildMtfSeries(
  interval: MarketInterval,
  context: Partial<Record<ContextInterval, OHLCV[]>>
): ContextSeries {
  const tf = TIMEFRAMES[interval]
  const series = (ci: ContextInterval | null) => {
    if (!ci) return null
    const candles = context[ci] ?? (ci === "1M" ? context["1d"] : undefined)
    return candles && candles.length > 0 ? buildContextSeries(candles, ci) : null
  }
  return { confirmation: series(tf.confirmation), major: series(tf.major) }
}

export function mtfAt(
  interval: MarketInterval,
  series: ContextSeries,
  closeTime: number
): MtfContext {
  const tf = TIMEFRAMES[interval]
  return {
    confirmationInterval: tf.confirmation,
    majorInterval: tf.major,
    confirmation: series.confirmation ? contextAt(series.confirmation, closeTime) : null,
    major: series.major ? contextAt(series.major, closeTime) : null,
  }
}
