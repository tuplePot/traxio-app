import { INTERVAL_MS } from "@/types/market"
import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { closedCount } from "@/utils/candles"
import type { AssetProfile } from "./profiles"
import { isSessionOpen } from "./sessions"

/**
 * Validator kualitas data. Dua jenis hasil:
 * - Masalah di DATA (gap, OHLC rusak, tanpa volume) → bisa diulang, dipakai engine.
 * - Masalah saat ini (data basi) → hanya untuk tampilan & notifikasi, karena
 *   sinyal historis tidak boleh bergantung pada jam saat halaman dibuka.
 */

export type QualityGrade = "GOOD" | "FAIR" | "POOR"

export interface QualityIssue {
  code:
    | "NO_DATA"
    | "SHORT_HISTORY"
    | "NO_VOLUME"
    | "LOW_VOLUME_COVERAGE"
    | "GAPS"
    | "INVALID_OHLC"
    | "DUPLICATES"
    | "STALE"
    | "SOURCE"
    | "FLAT_BARS"
    | "PRICE_JUMP"
    | "DELAYED"
  severity: "block" | "warn" | "info"
  message: string
}

export interface DataQuality {
  score: number
  grade: QualityGrade
  /** Ada masalah yang membuat sinyal tidak boleh keluar. */
  blocking: boolean
  issues: QualityIssue[]
  closedBars: number
  /** Waktu close candle final terakhir. */
  lastClosedAt: number | null
  stale: boolean
}

const DAY = 86_400_000

/** Celah antar candle yang dianggap wajar (akhir pekan & libur saham). */
function allowedGap(profile: AssetProfile, interval: MarketInterval): number {
  const ms = INTERVAL_MS[interval]
  if (profile.trades24x7) return ms
  if (ms >= 7 * DAY) return 2 * 7 * DAY
  if (ms >= DAY) return 5 * DAY
  // Intraday saham: celah antar sesi/semalam/akhir pekan/libur.
  return 5 * DAY
}

export function checkDataQuality(
  candles: OHLCV[],
  interval: MarketInterval,
  source: CandleSource | null,
  profile: AssetProfile,
  minBars: number,
  now = Date.now()
): DataQuality {
  const issues: QualityIssue[] = []
  const closed = closedCount(candles)
  const ms = INTERVAL_MS[interval]
  if (candles.length === 0 || source === null)
    return {
      score: 0,
      grade: "POOR",
      blocking: true,
      issues: [{ code: "NO_DATA", severity: "block", message: "Belum ada data candle." }],
      closedBars: 0,
      lastClosedAt: null,
      stale: true,
    }

  if (source === "coingecko")
    issues.push({
      code: "SOURCE",
      severity: "block",
      message: "Data CoinGecko tanpa volume dan OHLC-nya dirakit, jadi sinyal dimatikan.",
    })
  if (source === "yahoo" && ms < DAY)
    issues.push({
      code: "DELAYED",
      severity: "info",
      message: "Data intraday Yahoo bisa tertunda ±15 menit.",
    })
  if (closed < minBars)
    issues.push({
      code: "SHORT_HISTORY",
      severity: "block",
      message: `Histori ${closed} candle, butuh minimal ${minBars}.`,
    })

  const tail = candles.slice(-Math.min(candles.length, 300))
  let invalid = 0
  let dupes = 0
  let gaps = 0
  let flat = 0
  let zero = 0
  let jumps = 0
  const gapLimit = allowedGap(profile, interval)
  for (let i = 0; i < tail.length; i++) {
    const c = tail[i]
    if (
      !(c.low > 0) ||
      c.high < Math.max(c.open, c.close) ||
      c.low > Math.min(c.open, c.close) ||
      ![c.open, c.high, c.low, c.close, c.volume].every(Number.isFinite)
    )
      invalid++
    if (c.volume === 0) zero++
    if (c.open === c.high && c.high === c.low && c.low === c.close) flat++
    if (i === 0) continue
    const p = tail[i - 1]
    const step = c.time - p.time
    if (step <= 0) dupes++
    else if (step > gapLimit) gaps++
    else if (profile.trades24x7 && step !== ms) gaps++
    if (p.close > 0 && Math.abs(c.close / p.close - 1) > 0.5) jumps++
  }
  if (invalid > 0)
    issues.push({ code: "INVALID_OHLC", severity: "block", message: `${invalid} candle dengan OHLC tidak valid.` })
  if (dupes > 0)
    issues.push({ code: "DUPLICATES", severity: "block", message: `${dupes} candle dengan waktu ganda / tidak urut.` })
  if (gaps > 0)
    issues.push({
      code: "GAPS",
      severity: gaps > 3 ? "block" : "warn",
      message: `${gaps} celah candle di ${tail.length} candle terakhir.`,
    })
  if (zero === tail.length)
    issues.push({ code: "NO_VOLUME", severity: "block", message: "Sumber data tidak punya volume." })
  else if (zero / tail.length > 0.2)
    issues.push({
      code: "LOW_VOLUME_COVERAGE",
      severity: "warn",
      message: `${Math.round((zero / tail.length) * 100)}% candle tanpa volume (likuiditas tipis atau suspensi).`,
    })
  if (flat / tail.length > 0.2)
    issues.push({ code: "FLAT_BARS", severity: "warn", message: "Banyak candle datar — kemungkinan suspensi atau tidak ada transaksi." })
  if (jumps > 0)
    issues.push({
      code: "PRICE_JUMP",
      severity: "warn",
      message: "Ada lonjakan harga > 50% dalam satu candle — cek kemungkinan aksi korporasi atau data salah.",
    })

  const lastClosed = closed > 0 ? candles[closed - 1] : null
  const lastClosedAt = lastClosed ? lastClosed.time + ms : null
  // Basi: candle final terakhir terlalu lama. Saham hanya dinilai saat sesi buka.
  const marketOpen = profile.session ? isSessionOpen(profile.session, now) : true
  const maxAge = Math.max(2 * ms, profile.trades24x7 ? 0 : ms < DAY ? 2 * ms + 20 * 60_000 : 0)
  const stale =
    lastClosedAt !== null &&
    marketOpen &&
    (profile.trades24x7 || ms < DAY) &&
    now - lastClosedAt > maxAge + ms
  if (stale)
    issues.push({
      code: "STALE",
      severity: "warn",
      message: profile.trades24x7
        ? "Candle terakhir sudah lama — koneksi data mungkin terputus."
        : "Bursa seharusnya buka tapi tidak ada candle baru (libur atau data tertunda).",
    })

  const penalty = issues.reduce(
    (sum, i) => sum + (i.severity === "block" ? 60 : i.severity === "warn" ? 15 : 3),
    0
  )
  const score = Math.max(0, 100 - penalty)
  const blocking = issues.some((i) => i.severity === "block")
  return {
    score,
    grade: blocking || score < 50 ? "POOR" : score < 85 ? "FAIR" : "GOOD",
    blocking,
    issues,
    closedBars: closed,
    lastClosedAt,
    stale,
  }
}
