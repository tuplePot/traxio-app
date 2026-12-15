import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { closedCount } from "@/utils/candles"
import type { HtfPoint, HtfTrend, SignalConfig } from "../types"
import { EMPTY_AVERAGE, nextEma } from "./indicators"

export const HIGHER_TIMEFRAME: Record<MarketInterval, MarketInterval | null> = {
  "1m": "15m",
  "5m": "1h",
  "15m": "1h",
  "30m": "4h",
  "1h": "4h",
  "4h": "1d",
  "1d": "1w",
  "1w": null,
}

/** Tren timeframe besar per candle, hanya dari candle yang sudah close. */
export function buildHtfTrend(
  candles: OHLCV[],
  interval: MarketInterval,
  config: Pick<SignalConfig, "emaFast" | "emaMid">
): HtfPoint[] {
  const out: HtfPoint[] = []
  let fast = EMPTY_AVERAGE
  let mid = EMPTY_AVERAGE
  for (const c of candles.slice(0, closedCount(candles))) {
    fast = nextEma(fast, c.close, config.emaFast)
    mid = nextEma(mid, c.close, config.emaMid)
    if (Number.isNaN(fast.value) || Number.isNaN(mid.value)) continue
    const trend: HtfTrend =
      c.close > mid.value && fast.value > mid.value
        ? 1
        : c.close < mid.value && fast.value < mid.value
          ? -1
          : 0
    out.push({ closeTime: c.time + INTERVAL_MS[interval], trend })
  }
  return out
}

/** Tren terakhir yang sudah diketahui pada `at` (binary search). */
export function htfTrendAt(points: HtfPoint[], at: number): HtfTrend | null {
  let lo = 0
  let hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (points[mid].closeTime <= at) lo = mid + 1
    else hi = mid
  }
  return lo === 0 ? null : points[lo - 1].trend
}
