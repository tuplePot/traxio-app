import { precisionFor } from "@/components/charts/chart-signals"
import type {
  Bias,
  Classification,
  SignalKind,
  SignalStatus,
  TrendRegime,
  ValidationStatus,
} from "./engine/types"

export function formatSignalPrice(price: number): string {
  const digits = precisionFor(price)
  return price.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

const dateTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})

export const formatSignalTime = (ms: number) => dateTime.format(ms)

const MINUTE = 60_000

export function formatAgo(ms: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - ms) / MINUTE))
  if (minutes < 1) return "baru saja"
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.floor(hours / 24)} hari lalu`
}

/** R dengan tanda, mis. "+1.25R". */
export const formatR = (r: number, digits = 2) =>
  Number.isFinite(r) ? `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(digits)}R` : "–"

export const BULL_TEXT = "text-[#16c784]"
export const BEAR_TEXT = "text-[#ea3943]"
export const WARN_TEXT = "text-amber-600 dark:text-amber-400"

export const biasClass = (b: Bias | null | undefined) =>
  b === 1 ? BULL_TEXT : b === -1 ? BEAR_TEXT : undefined

export const trendClass = (t: TrendRegime | null | undefined) =>
  t === "STRONG_UPTREND" || t === "UPTREND"
    ? BULL_TEXT
    : t === "STRONG_DOWNTREND" || t === "DOWNTREND"
      ? BEAR_TEXT
      : undefined

export const classificationClass = (c: Classification) =>
  c.endsWith("BUY") ? BULL_TEXT : c.endsWith("SELL") ? BEAR_TEXT : undefined

export const KIND_LABEL: Record<SignalKind, string> = {
  LONG_ENTRY: "BUY",
  SHORT_ENTRY: "SELL (short)",
  BEARISH_WARNING: "Peringatan bearish",
}

export const STATUS_LABEL: Record<SignalStatus, string> = {
  DEVELOPING: "Berkembang (candle belum close)",
  CONFIRMED: "Terkonfirmasi, menunggu entry",
  ACTIVE: "Aktif",
  TARGET_REACHED: "Target tercapai",
  STOP_LOSS_REACHED: "Stop loss tersentuh",
  INVALIDATED: "Batal (invalidasi)",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
  CLOSED: "Ditutup (batas waktu)",
}

/** Status singkat untuk tabel. */
export const STATUS_SHORT: Record<SignalStatus, string> = {
  DEVELOPING: "Developing",
  CONFIRMED: "Confirmed",
  ACTIVE: "Active",
  TARGET_REACHED: "Target",
  STOP_LOSS_REACHED: "Stop",
  INVALIDATED: "Invalidated",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
  CLOSED: "Closed",
}

export const validationVariant = (v: ValidationStatus): "default" | "secondary" | "outline" =>
  v === "VALIDATED" ? "default" : v === "PROMISING" ? "secondary" : "outline"
