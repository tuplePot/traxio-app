import type { OHLCV } from "@/types/trading"

const DAY_MS = 86_400_000
export const WEEK_MS = 7 * DAY_MS

/**
 * Jumlah candle yang sudah final. Candle terakhir hanya dihitung kalau sumber
 * datanya menandai close — jam lokal tidak dipakai, karena update terakhir
 * sebelum close bisa belum memuat harga final.
 */
export function closedCount(candles: OHLCV[]): number {
  const last = candles.at(-1)
  if (!last) return 0
  return last.closed ? candles.length : candles.length - 1
}

/**
 * Ambil candle lebih banyak dari batas per request: halaman terbaru dulu, lalu
 * mundur sampai `limit` terpenuhi atau histori habis. Kalau halaman lama gagal,
 * candle yang sudah didapat tetap dikembalikan.
 */
export async function fetchPaged(
  limit: number,
  pageSize: number,
  fetchPage: (size: number, endTime?: number) => Promise<OHLCV[]>
): Promise<OHLCV[]> {
  let out: OHLCV[] = []
  while (out.length < limit) {
    const size = Math.min(limit - out.length, pageSize)
    const before = out.at(0)?.time
    const page = await fetchPage(
      size,
      before === undefined ? undefined : before - 1
    )
    const older =
      before === undefined ? page : page.filter((c) => c.time < before)
    out = [...older, ...out]
    if (older.length < size) break
  }
  return out
}

/** Agregasi candle ke bucket lebih besar (mis. 4h dari 1h, 1w dari 1d). */
export function aggregateCandles(candles: OHLCV[], bucketMs: number): OHLCV[] {
  // Minggu dimulai Senin (epoch 1970-01-01 = Kamis → offset 4 hari)
  const offset = bucketMs === WEEK_MS ? 4 * DAY_MS : 0
  const out: OHLCV[] = []
  for (const c of candles) {
    const bucket =
      c.time - ((((c.time - offset) % bucketMs) + bucketMs) % bucketMs)
    const last = out.at(-1)
    if (last && last.time === bucket) {
      last.high = Math.max(last.high, c.high)
      last.low = Math.min(last.low, c.low)
      last.close = c.close
      last.volume += c.volume
    } else {
      out.push({ ...c, time: bucket })
    }
  }
  return out
}

/**
 * Gabungkan update realtime ke deret candle: ganti candle berjalan atau tambah
 * candle baru. Update yang lebih tua dari candle terakhir diabaikan.
 */
export function mergeCandle(
  candles: OHLCV[],
  next: OHLCV,
  limit: number
): OHLCV[] {
  const last = candles.at(-1)
  if (last && next.time < last.time) return candles
  // Candle yang sudah final tidak boleh ditimpa update telat yang belum final.
  if (last && next.time === last.time && last.closed && !next.closed)
    return candles
  const head = last && next.time === last.time ? candles.slice(0, -1) : candles
  return [...head, next].slice(-limit)
}
