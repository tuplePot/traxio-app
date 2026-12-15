import { precisionFor } from "@/components/charts/chart-signals"
import type { HtfTrend, SignalStrength } from "./types"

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

export const STRENGTH_LABEL: Record<SignalStrength, string> = {
  STRONG: "Kuat",
  MODERATE: "Sedang",
  WEAK: "Lemah",
  NONE: "Sangat lemah",
}

export function trendLabel(trend: HtfTrend | null): string {
  if (trend === null) return "Belum cukup data"
  return trend === 1 ? "Bullish" : trend === -1 ? "Bearish" : "Campuran"
}

export const BULL_TEXT = "text-[#16c784]"
export const BEAR_TEXT = "text-[#ea3943]"

export function trendClass(trend: HtfTrend | null): string | undefined {
  return trend === 1 ? BULL_TEXT : trend === -1 ? BEAR_TEXT : undefined
}
