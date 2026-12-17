/**
 * Menjalankan engine short candle demi candle (urut waktu). Menghasilkan
 * sinyal SHORT yang diterbitkan dan event CLOSE SHORT, dengan cooldown dan
 * tanpa sinyal ganda. Dipakai chart (penanda historis), scanner (status
 * terakhir), dan backtest — logikanya satu.
 */
import { evaluateShortAt, isEntryClass, signalKey } from "./evaluate"
import type { EvaluateOptions } from "./evaluate"
import type { ShortSeries } from "./series"
import type { ShortEvaluation, ShortSignal } from "./types"

export interface ShortCloseEvent {
  signalKey: string
  barTime: number
  generatedAt: number
  price: number
  reason: string
}

export interface ShortSequenceResult {
  signals: ShortSignal[]
  closes: ShortCloseEvent[]
  /** Evaluasi candle close terakhir. */
  last: ShortEvaluation | null
  /** Sinyal SHORT yang masih aktif di akhir data (belum stop/ditutup). */
  active: ShortSignal | null
}

export function runShortSequence(
  series: ShortSeries,
  opts: Omit<EvaluateOptions, "activeShort"> & {
    /** Index awal evaluasi (candle sebelumnya hanya pemanasan). */
    from?: number
    /** Pasar live hanya untuk candle terakhir. */
    marketForLast?: boolean
    /** Funding historis per candle (backtest). */
    fundingAt?: (time: number) => number | null
  }
): ShortSequenceResult {
  const signals: ShortSignal[] = []
  const closes: ShortCloseEvent[] = []
  let active: ShortSignal | null = null
  let lastSignalBar = -Infinity
  let last: ShortEvaluation | null = null
  const n = series.candles.length
  for (let i = Math.max(1, opts.from ?? 0); i < n; i++) {
    const isLast = i === n - 1
    const funding = opts.fundingAt?.(series.candles[i].time + 1)
    const market =
      isLast && opts.marketForLast !== false && opts.market
        ? opts.market
        : funding != null
          ? { fundingRate: funding }
          : undefined
    const ev = evaluateShortAt(series, i, {
      symbol: opts.symbol,
      config: opts.config,
      market,
      activeShort: active?.plan ? { entry: active.plan.entry, stopLoss: active.plan.stopLoss } : null,
    })
    last = ev
    const c = series.candles[i]
    if (active?.plan) {
      // Sinyal aktif selesai kalau stop atau TP3 tersentuh (cara paling sederhana & konservatif).
      const stopped = c.high >= active.plan.stopLoss
      const done = c.low <= active.plan.takeProfits[2]
      if (ev.classification === "CLOSE_SHORT" || stopped || done) {
        closes.push({
          signalKey: active.key,
          barTime: c.time,
          generatedAt: ev.generatedAt,
          price: c.close,
          reason: stopped ? "Stop loss tersentuh" : done ? "TP3 tercapai" : "Momentum berbalik naik (CLOSE SHORT)",
        })
        active = null
      }
    }
    if (isEntryClass(ev.classification) && !active && i - lastSignalBar >= opts.config.cooldownBars) {
      const sig: ShortSignal = { ...ev, key: signalKey(ev) }
      signals.push(sig)
      active = sig
      lastSignalBar = i
    }
  }
  return { signals, closes, last, active }
}
