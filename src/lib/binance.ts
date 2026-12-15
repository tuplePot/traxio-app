import type { OHLCV } from "@/types/trading"

/**
 * Akses data pasar publik Binance spot (tanpa API key). Host `data-*.binance.vision`
 * adalah endpoint "market data only" resmi; host utama jadi cadangan karena di
 * sebagian jaringan domain binance.com tidak bisa diakses.
 */
export const BINANCE_REST_HOSTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
]
export const BINANCE_WS_URLS = [
  "wss://data-stream.binance.vision/ws",
  "wss://stream.binance.com:9443/ws",
]

/** Batas jumlah candle per request di Binance spot. */
export const BINANCE_MAX_KLINES = 1000

export function parseKlines(rows: unknown): OHLCV[] {
  if (!Array.isArray(rows)) return []
  return (rows as (string | number)[][]).map((r) => ({
    time: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }))
}

/**
 * Coba tiap host sampai ada yang menjawab. 4xx (mis. simbol tidak ada)
 * langsung dikembalikan karena host lain akan menjawab sama; gagal jaringan
 * atau 5xx lanjut ke host berikutnya.
 */
export async function fetchBinanceKlines(
  symbol: string,
  interval: string,
  limit: number,
  /** Hanya candle yang dibuka sampai waktu ini (ms); kosong = terbaru. */
  endTime?: number
): Promise<Response> {
  const params = new URLSearchParams({
    symbol,
    interval,
    limit: String(Math.min(limit, BINANCE_MAX_KLINES)),
  })
  if (endTime !== undefined) params.set("endTime", String(endTime))
  let failure: unknown = null
  for (const host of BINANCE_REST_HOSTS) {
    try {
      const res = await fetch(`${host}/api/v3/klines?${params}`, {
        signal: AbortSignal.timeout(8000),
      })
      if (res.status < 500) return res
      failure = new Error(`Binance HTTP ${res.status}`)
    } catch (e) {
      failure = e
    }
  }
  throw failure instanceof Error
    ? failure
    : new Error("Binance tidak bisa dihubungi")
}
