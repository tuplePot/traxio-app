import { z } from "zod"
import { INTERVALS } from "./constants"

/**
 * State watchlist yang disimpan di URL supaya bertahan saat reload.
 * Nilai yang tidak valid diabaikan (jatuh ke default), bukan bikin error.
 */
export const watchlistSearchSchema = z.object({
  /** Id grup aktif. Kosong = "Semua". */
  group: z.string().optional().catch(undefined),
  /**
   * Simbol yang sedang dibuka, "EXCHANGE:SYMBOL" — tidak harus tersimpan di
   * watchlist. Kosong = favorit pertama (atau BTCUSDT kalau watchlist kosong).
   */
  s: z.string().max(80).optional().catch(undefined),
  /** Format lama (id item watchlist); tetap dibaca supaya link lama jalan. */
  item: z.string().optional().catch(undefined),
  /** Kosong = "chart". */
  tab: z.enum(["chart", "news", "analysis", "signals"]).optional().catch(undefined),
  /** Kosong = timeframe default sesuai tipe simbol. */
  interval: z.enum(INTERVALS).optional().catch(undefined),
})

export type WatchlistSearch = z.infer<typeof watchlistSearchSchema>
