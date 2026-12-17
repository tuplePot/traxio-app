import { useMemo, useRef } from "react"
import { useQueries } from "@tanstack/react-query"
import type { MarketSymbol } from "@/features/watchlist/market"
import { LIMIT } from "@/features/watchlist/constants"
import { fetchCandles } from "@/server/market-data"
import { MARKET_INTERVALS } from "@/types/market"
import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { overallBias } from "../engine/bias"
import type { OverallBias, TimeframeReading } from "../engine/bias"
import { advanceSession } from "../engine/engine"
import type { Evaluation, SignalSession } from "../engine/engine"
import { fetchIntervalFor } from "../engine/mtf"
import { resolveAssetProfile } from "../engine/profiles"
import type { AssetProfile } from "../engine/profiles"
import { checkDataQuality } from "../engine/quality"
import type { DataQuality } from "../engine/quality"
import { TIMEFRAMES } from "../engine/timeframes"
import type { ContextInterval, EngineConfig, TrackedSignal } from "../engine/types"
import { minBarsFor } from "./useSignalEngine"

export interface TimeframeRow {
  interval: MarketInterval
  state: "loading" | "no-data" | "blocked" | "ready"
  source: CandleSource | null
  quality: DataQuality | null
  evaluation: Evaluation | null
  signals: TrackedSignal[]
  /** Sinyal entry yang menunggu entry atau aktif, atau peringatan terbaru yang masih berlaku. */
  current: TrackedSignal | null
}

const NO_CANDLES: OHLCV[] = []
/** Dashboard tidak butuh tick realtime: cukup segarkan berkala. */
const REFRESH_MS = 60_000

function currentSignal(signals: TrackedSignal[], evaluation: Evaluation | null): TrackedSignal | null {
  for (let i = signals.length - 1; i >= 0; i--) {
    const s = signals[i]
    if (s.kind !== "BEARISH_WARNING" && (s.status === "CONFIRMED" || s.status === "ACTIVE")) return s
  }
  const last = signals.at(-1)
  // Peringatan bearish dianggap berlaku sampai candle berikutnya saja.
  return last && last.kind === "BEARISH_WARNING" && evaluation && last.time === evaluation.time ? last : null
}

interface CacheEntry {
  deps: unknown[]
  row: TimeframeRow
}

const sameDeps = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Engine dijalankan untuk ke-8 timeframe sekaligus. Timeframe yang dimuat
 * sekaligus menjadi konteks bagi timeframe lain (1H memakai 4H & 1D, dst.),
 * jadi tidak ada request tambahan. Tiap timeframe di-cache: refetch satu
 * timeframe hanya menghitung ulang timeframe yang memakainya.
 */
export function useMultiTimeframeSignals(item: MarketSymbol, config: EngineConfig, enabled: boolean) {
  const queries = useQueries({
    queries: MARKET_INTERVALS.map((interval) => ({
      queryKey: ["candles", item.symbol, item.exchange, interval],
      enabled,
      queryFn: () =>
        fetchCandles({
          data: {
            symbol: item.symbol,
            exchange: item.exchange,
            interval,
            description: item.description ?? undefined,
            limit: LIMIT,
          },
        }),
      refetchInterval: REFRESH_MS,
    })),
  })
  const data = queries.map((q) => q.data)
  const pending = queries.map((q) => q.isPending)
  const cache = useRef<{ scope: string; entries: Map<MarketInterval, CacheEntry> }>({ scope: "", entries: new Map() })
  const scope = `${item.exchange}:${item.symbol}:${JSON.stringify(config)}`

  const rows = useMemo(() => {
    // Ganti simbol/config: buang cache lama supaya memori tidak menumpuk.
    if (cache.current.scope !== scope) cache.current = { scope, entries: new Map() }
    const entries = cache.current.entries
    const byInterval = new Map(MARKET_INTERVALS.map((iv, i) => [iv, data[i]?.candles ?? NO_CANDLES]))
    const out: TimeframeRow[] = []
    MARKET_INTERVALS.forEach((interval, i) => {
      const result = data[i]
      const candles = byInterval.get(interval)!
      const source = result?.source ?? null
      if (pending[i] && !result) {
        out.push({ interval, state: "loading", source, quality: null, evaluation: null, signals: [], current: null })
        return
      }
      const tf = TIMEFRAMES[interval]
      const context: Partial<Record<ContextInterval, OHLCV[]>> = {}
      for (const ci of [tf.confirmation, tf.major])
        if (ci) context[ci] = byInterval.get(fetchIntervalFor(ci)) ?? NO_CANDLES
      const deps = [candles, source, context[tf.confirmation ?? "1M"], context[tf.major ?? "1M"]]
      const hit = entries.get(interval)
      if (hit && sameDeps(hit.deps, deps)) {
        out.push(hit.row)
        return
      }
      const profile: AssetProfile = resolveAssetProfile(item.exchange, item.symbol, source)
      const quality = candles.length ? checkDataQuality(candles, interval, source, profile, minBarsFor(interval)) : null
      let row: TimeframeRow
      if (!quality) row = { interval, state: "no-data", source, quality, evaluation: null, signals: [], current: null }
      else if (quality.blocking)
        row = { interval, state: "blocked", source, quality, evaluation: null, signals: [], current: null }
      else {
        const { session }: { session: SignalSession } = advanceSession(null, {
          candles,
          interval,
          source,
          exchange: item.exchange,
          symbol: item.symbol,
          context,
          config,
        })
        row = {
          interval,
          state: "ready",
          source,
          quality,
          evaluation: session.evaluation,
          signals: session.signals,
          current: currentSignal(session.signals, session.evaluation),
        }
      }
      entries.set(interval, { deps, row })
      out.push(row)
    })
    return out
    // data & pending berganti referensi tiap render; isi pentingnya dibandingkan di cache.
  }, [scope, item.exchange, item.symbol, config, ...data, ...pending])

  const bias: OverallBias = useMemo(() => {
    const readings: TimeframeReading[] = rows.map((r) => ({
      interval: r.interval,
      directional: r.state === "ready" && r.evaluation?.ready ? r.evaluation.score.directional : null,
      trend: r.evaluation?.regime.trend ?? null,
      stale: r.quality?.stale ?? false,
    }))
    return overallBias(readings)
  }, [rows])

  const updatedAt = Math.max(0, ...queries.map((q) => q.dataUpdatedAt))
  return { rows, bias, updatedAt, isLoading: pending.some(Boolean) }
}
