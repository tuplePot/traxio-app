import { useMemo, useRef } from "react"
import type { MarketSymbol } from "@/features/watchlist/market"
import { useCandleStream } from "@/features/watchlist/hooks/useCandleStream"
import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { checkEligibility } from "../engine/eligibility"
import { advanceSession, stableSince } from "../engine/engine"
import type { SignalSession } from "../engine/engine"
import { HIGHER_TIMEFRAME } from "../engine/htf"
import { summarizeMarket } from "../engine/market"
import type { Evaluation, Signal, SignalConfig } from "../types"

interface UseSignalEngineOptions {
  item: MarketSymbol
  interval: MarketInterval
  candles: OHLCV[]
  source: CandleSource | null
  /** Harus referensi stabil: config baru = histori dihitung ulang. */
  config: SignalConfig
  enabled: boolean
}

const NO_SIGNALS: Signal[] = []

/**
 * Sinyal histori + realtime untuk chart yang sedang dibuka. Tiap tick hanya
 * menghitung candle berjalan; candle close menambah satu langkah ke sesi.
 */
export function useSignalEngine({
  item,
  interval,
  candles,
  source,
  config,
  enabled,
}: UseSignalEngineOptions) {
  const htfInterval = HIGHER_TIMEFRAME[interval]
  const htf = useCandleStream(item, htfInterval ?? interval, {
    enabled: enabled && htfInterval !== null,
  })
  // Tunggu timeframe besar selesai dimuat (atau gagal) sebelum menghitung.
  const htfSettled = htfInterval === null || !htf.candleQuery.isPending

  const key = `${item.exchange}:${item.symbol}`
  const ref = useRef<{ key: string; session: SignalSession } | null>(null)

  const eligibility = useMemo(
    () => checkEligibility(candles, source, interval, config),
    [candles, source, interval, config]
  )
  const active = enabled && htfSettled && eligibility.level !== "BLOCKED"

  const result = useMemo(() => {
    if (!active) return null
    // Aman dijalankan ulang: advanceSession murni dan sesi lama tidak diubah.
    const previous = ref.current?.key === key ? ref.current.session : null
    const next = advanceSession(previous, {
      candles,
      interval,
      source,
      htfCandles: htf.candles,
      config,
    })
    ref.current = { key, session: next.session }
    return next
  }, [active, key, candles, interval, source, htf.candles, config])

  const allSignals = result?.session.signals ?? NO_SIGNALS
  const since = stableSince(candles)
  const signals = useMemo(
    () =>
      since === null ? NO_SIGNALS : allSignals.filter((s) => s.time >= since),
    [allSignals, since]
  )

  const confirmed: Evaluation | null = result?.session.evaluation ?? null
  const preview = result?.preview ?? null
  const summary = useMemo(
    () => (confirmed ? summarizeMarket(confirmed) : null),
    [confirmed]
  )

  return {
    eligibility,
    isLoading: enabled && !htfSettled,
    /** Sinyal terkonfirmasi; referensinya tetap sama di antara candle close. */
    signals,
    /** Candle pertama yang sinyalnya ditampilkan. */
    since,
    /** Evaluasi candle close terakhir. */
    confirmed,
    /** Evaluasi candle berjalan; bisa berubah sampai candle close. */
    preview,
    summary,
    htfInterval,
  }
}
