import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { closedCount } from "@/utils/candles"
import type { SignalConfig } from "../types"
import { warmupBars } from "./indicators"

export type EligibilityLevel =
  | "RECOMMENDED"
  | "EXPERIMENTAL"
  | "UNVALIDATED"
  | "ANALYSIS_ONLY"
  | "BLOCKED"

export interface Eligibility {
  level: EligibilityLevel
  /** Panah BUY/SELL tampil tanpa user menyalakannya sendiri. */
  arrowsByDefault: boolean
  message: string | null
}

/** Candle setelah pemanasan yang dibutuhkan supaya histori sinyal bermakna. */
const MIN_SIGNAL_BARS = 150

const blocked = (message: string): Eligibility => ({
  level: "BLOCKED",
  arrowsByDefault: false,
  message,
})

/** Apakah data & timeframe ini layak untuk sinyal. Dasar: hasil riset bagian 3. */
export function checkEligibility(
  candles: OHLCV[],
  source: CandleSource | null,
  interval: MarketInterval,
  config: SignalConfig
): Eligibility {
  if (source === null || candles.length === 0)
    return blocked("Belum ada data candle.")
  if (interval === "1w")
    return blocked("Sinyal tidak tersedia untuk timeframe 1W.")
  if (source === "coingecko")
    return blocked(
      "Data CoinGecko tidak punya volume dan OHLC-nya kurang akurat, jadi sinyal dimatikan."
    )
  const closed = closedCount(candles)
  const needed = warmupBars(config) + MIN_SIGNAL_BARS
  if (closed < needed)
    return blocked(
      `Histori baru ${closed} candle, butuh minimal ${needed} untuk sinyal.`
    )
  if (candles.slice(-50).every((c) => c.volume === 0))
    return blocked("Sumber data tidak punya volume, jadi sinyal dimatikan.")

  switch (interval) {
    case "1m":
    case "5m":
    case "15m":
    case "30m":
      return {
        level: "ANALYSIS_ONLY",
        arrowsByDefault: false,
        message:
          "Di timeframe ini biaya transaksi biasanya lebih besar dari potensi untung. Pakai sebagai analisis saja.",
      }
    case "1h":
      return {
        level: source === "yahoo" ? "UNVALIDATED" : "EXPERIMENTAL",
        arrowsByDefault: true,
        message: "Di 1H strategi ini hanya sekitar impas pada data uji.",
      }
    default:
      return source === "yahoo"
        ? {
            level: "UNVALIDATED",
            arrowsByDefault: true,
            message: "Strategi ini baru diuji di crypto, belum di saham.",
          }
        : { level: "RECOMMENDED", arrowsByDefault: true, message: null }
  }
}
