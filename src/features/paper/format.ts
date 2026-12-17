import { precisionFor } from "@/components/charts/chart-signals"

const num = (v: number | string | null | undefined) => (v == null || v === "" ? NaN : typeof v === "number" ? v : Number(v))

/** USDT dengan 2–4 desimal. */
export function usdt(v: number | string | null | undefined, dp = 2): string {
  const n = num(v)
  if (!Number.isFinite(n)) return "—"
  return `${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })} USDT`
}

/** Angka bertanda (+/−) untuk PnL. */
export function signed(v: number | string | null | undefined, dp = 2, suffix = ""): string {
  const n = num(v)
  if (!Number.isFinite(n)) return "—"
  const s = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${s}${suffix}`
}

export function pct(v: number | null | undefined, dp = 2, signedValue = false): string {
  if (v == null || !Number.isFinite(v)) return "—"
  return signedValue ? signed(v, dp, "%") : `${v.toFixed(dp)}%`
}

export function price(v: number | string | null | undefined): string {
  const n = num(v)
  if (!Number.isFinite(n)) return "—"
  const p = precisionFor(n)
  return n.toLocaleString("en-US", { minimumFractionDigits: p, maximumFractionDigits: Math.min(8, p + 2) })
}

export function qty(v: number | string | null | undefined): string {
  const n = num(v)
  if (!Number.isFinite(n)) return "—"
  return n.toLocaleString("en-US", { maximumFractionDigits: 8 })
}

export function compact(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—"
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v)
}

export const pnlTone = (v: number | string | null | undefined) => {
  const n = num(v)
  return !Number.isFinite(n) || Math.abs(n) < 1e-9 ? "text-muted-foreground" : n > 0 ? "text-[#16c784]" : "text-[#ea3943]"
}

export function dateTime(ms: number | null | undefined): string {
  if (!ms) return "—"
  return new Date(ms).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
}

export function duration(msValue: number | null | undefined): string {
  if (msValue == null || !Number.isFinite(msValue)) return "—"
  const m = Math.round(msValue / 60_000)
  if (m < 60) return `${m} mnt`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h} j ${m % 60} m`
  return `${Math.floor(h / 24)} h ${h % 24} j`
}

export function ago(ms: number | null | undefined, now = Date.now()): string {
  if (!ms) return "belum pernah"
  const s = Math.max(0, Math.round((now - ms) / 1000))
  if (s < 60) return `${s} dtk lalu`
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  return `${Math.floor(s / 86400)} hari lalu`
}

export const EXIT_REASON_LABEL: Record<string, string> = {
  MANUAL: "Manual",
  STOP_LOSS: "Stop loss",
  TRAILING_STOP: "Trailing stop",
  TAKE_PROFIT: "Take profit",
  LIQUIDATION: "Likuidasi",
  SIGNAL_CLOSE: "Sinyal CLOSE SHORT",
  TIME_EXIT: "Batas waktu",
  ACCOUNT_RESET: "Reset akun",
}
