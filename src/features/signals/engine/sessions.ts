/**
 * Jam bursa saham. Hari libur TIDAK dimodelkan dengan kalender (tidak ada
 * sumber resmi di app); hari tanpa candle dari sumber data dianggap libur.
 *
 * IDX (sumber: idx.id "Trading Hours and Mechanism", dicek 16 Des 2026):
 *   Sesi I  Senin–Kamis 09.00–12.00, Jumat 09.00–11.30 WIB
 *   Sesi II Senin–Kamis 13.30–15.49.59, Jumat 14.00–15.49.59 WIB
 *   Pre-closing (call auction penutupan) 15.50–16.01.59 WIB
 * US (NYSE/NASDAQ): 09.30–16.00 America/New_York.
 */

export interface SessionWindow {
  /** Menit sejak tengah malam waktu bursa. */
  start: number
  end: number
}

export interface SessionSpec {
  id: "IDX" | "US"
  timeZone: string
  /** 1 = Senin … 5 = Jumat. */
  days: Record<number, SessionWindow[]>
}

const hm = (h: number, m = 0) => h * 60 + m

const IDX_MON_THU = [
  { start: hm(9), end: hm(12) },
  { start: hm(13, 30), end: hm(16, 2) },
]
const IDX_FRI = [
  { start: hm(9), end: hm(11, 30) },
  { start: hm(14), end: hm(16, 2) },
]

export const IDX_SESSION: SessionSpec = {
  id: "IDX",
  timeZone: "Asia/Jakarta",
  days: { 1: IDX_MON_THU, 2: IDX_MON_THU, 3: IDX_MON_THU, 4: IDX_MON_THU, 5: IDX_FRI },
}

const US_DAY = [{ start: hm(9, 30), end: hm(16) }]
export const US_SESSION: SessionSpec = {
  id: "US",
  timeZone: "America/New_York",
  days: { 1: US_DAY, 2: US_DAY, 3: US_DAY, 4: US_DAY, 5: US_DAY },
}

const WEEKDAY: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(timeZone: string) {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
    formatters.set(timeZone, f)
  }
  return f
}

export interface LocalTime {
  dateKey: string
  weekday: number
  minutes: number
}

/** Tanggal, hari, dan menit dalam zona waktu bursa (DST ditangani Intl). */
export function localTime(ms: number, timeZone: string): LocalTime {
  const parts: Record<string, string> = {}
  for (const p of formatter(timeZone).formatToParts(ms)) parts[p.type] = p.value
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAY[parts.weekday] ?? 0,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}

/** Apakah jadwal reguler bursa sedang buka (tanpa memperhitungkan libur). */
export function isSessionOpen(spec: SessionSpec, ms: number): boolean {
  const t = localTime(ms, spec.timeZone)
  return (spec.days[t.weekday] ?? []).some(
    (w) => t.minutes >= w.start && t.minutes < w.end
  )
}

/** Candle intraday pertama di hari bursa baru (pembukaan & gap semalam). */
export function isFirstBarOfDay(
  spec: SessionSpec,
  prevTime: number | null,
  time: number
): boolean {
  if (prevTime === null) return false
  return localTime(prevTime, spec.timeZone).dateKey !== localTime(time, spec.timeZone).dateKey
}
