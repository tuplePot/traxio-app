import { useMemo, useRef } from "react"
import type { MarketSymbol } from "@/features/watchlist/market"
import { useCandleStream } from "@/features/watchlist/hooks/useCandleStream"
import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { advanceSession, stableSince } from "../engine/engine"
import type { Correction, SignalSession } from "../engine/engine"
import { minReadyBars } from "../engine/indicators"
import { fetchIntervalFor } from "../engine/mtf"
import { resolveAssetProfile } from "../engine/profiles"
import { checkDataQuality } from "../engine/quality"
import { TIMEFRAMES } from "../engine/timeframes"
import type { ContextInterval, EngineConfig, TrackedSignal } from "../engine/types"

interface UseSignalEngineOptions {
  item: MarketSymbol
  interval: MarketInterval
  candles: OHLCV[]
  source: CandleSource | null
  /** Harus referensi stabil: config baru = histori dihitung ulang. */
  config: EngineConfig
  enabled: boolean
}

const NO_SIGNALS: TrackedSignal[] = []
const NO_CANDLES: OHLCV[] = []
const NO_CORRECTIONS: Correction[] = []

/** Candle minimum sebelum engine dijalankan (indikator + sedikit cadangan). */
export const minBarsFor = (interval: MarketInterval) => minReadyBars(TIMEFRAMES[interval].indicators) + 50

/**
 * Konteks timeframe besar untuk satu chart. Timeframe yang sama dengan chart
 * (mis. tren bulanan untuk chart 1D) dirakit dari candle chart itu sendiri.
 */
function useContextCandles(item: MarketSymbol, interval: MarketInterval, candles: OHLCV[], enabled: boolean) {
  const tf = TIMEFRAMES[interval]
  const need = (ci: ContextInterval | null) => (ci ? fetchIntervalFor(ci) : null)
  const confIv = need(tf.confirmation)
  const majorIv = need(tf.major)
  const conf = useCandleStream(item, confIv ?? interval, { enabled: enabled && confIv !== null && confIv !== interval })
  const major = useCandleStream(item, majorIv ?? interval, {
    enabled: enabled && majorIv !== null && majorIv !== interval && majorIv !== confIv,
  })
  const pick = (iv: MarketInterval | null) =>
    iv === null ? NO_CANDLES : iv === interval ? candles : iv === confIv ? conf.candles : major.candles
  const confCandles = pick(confIv)
  const majorCandles = pick(majorIv)
  const context = useMemo(() => {
    const out: Partial<Record<ContextInterval, OHLCV[]>> = {}
    if (tf.confirmation) out[tf.confirmation] = confCandles
    if (tf.major) out[tf.major] = majorCandles
    return out
  }, [tf, confCandles, majorCandles])
  const pending =
    (confIv !== null && confIv !== interval && conf.candleQuery.isPending) ||
    (majorIv !== null && majorIv !== interval && majorIv !== confIv && major.candleQuery.isPending)
  return { context, pending }
}

/**
 * Sinyal histori + realtime untuk chart yang sedang dibuka. Candle close
 * menambah satu langkah ke sesi; candle berjalan hanya dihitung di salinan
 * (preview DEVELOPING), jadi sinyal terkonfirmasi tidak pernah berubah.
 */
export function useSignalEngine({ item, interval, candles, source, config, enabled }: UseSignalEngineOptions) {
  const { context, pending } = useContextCandles(item, interval, candles, enabled)
  const profile = useMemo(
    () => resolveAssetProfile(item.exchange, item.symbol, source),
    [item.exchange, item.symbol, source]
  )
  const quality = useMemo(
    () => checkDataQuality(candles, interval, source, profile, minBarsFor(interval)),
    [candles, interval, source, profile]
  )

  const key = `${item.exchange}:${item.symbol}`
  const ref = useRef<{ key: string; session: SignalSession } | null>(null)
  const active = enabled && !pending && !quality.blocking

  const result = useMemo(() => {
    if (!active) return null
    // Aman dijalankan ulang: advanceSession murni dan sesi lama tidak diubah.
    const previous = ref.current?.key === key ? ref.current.session : null
    const next = advanceSession(previous, {
      candles,
      interval,
      source,
      exchange: item.exchange,
      symbol: item.symbol,
      context,
      config,
    })
    ref.current = { key, session: next.session }
    return next
  }, [active, key, candles, interval, source, item.exchange, item.symbol, context, config])

  const allSignals = result?.session.signals ?? NO_SIGNALS
  const since = stableSince(candles)
  const signals = useMemo(
    () => (since === null ? NO_SIGNALS : allSignals.filter((s) => s.time >= since)),
    [allSignals, since]
  )

  return {
    quality,
    profile,
    isLoading: enabled && pending,
    /** Sinyal terkonfirmasi di rentang stabil; referensi tetap di antara candle close. */
    signals,
    /** Candle pertama yang sinyalnya ditampilkan. */
    since,
    /** Evaluasi candle close terakhir. */
    confirmed: result?.session.evaluation ?? null,
    /** Evaluasi candle berjalan; bisa berubah sampai candle close. */
    preview: result?.preview ?? null,
    corrections: result?.session.corrections ?? NO_CORRECTIONS,
    runtime: result?.runtime ?? null,
  }
}
