import type { ChartLevel, ChartMarker } from "@/components/charts/chart-signals"
import type { Evaluation } from "./engine/engine"
import type { TrackedSignal } from "./engine/types"
import { isTradable } from "./engine/validation"
import { formatR } from "./format"
import type { SignalSettings } from "./settings"

export const PREVIEW_PREFIX = "preview:"
export const EXIT_SUFFIX = ":exit"

type VisibilitySettings = Pick<
  SignalSettings,
  "showLong" | "showShort" | "showExits" | "showHistory" | "showPreview"
>

/** Sinyal yang tidak pernah jadi trade: digambar redup. */
const NEVER_FILLED = new Set(["INVALIDATED", "EXPIRED", "CANCELLED"])

function entryLabel(s: TrackedSignal): string {
  const c = s.score.classification
  const base =
    s.kind === "BEARISH_WARNING"
      ? "⚠"
      : s.side === 1
        ? c === "STRONG_BUY" ? "STRONG BUY" : "BUY"
        : c === "STRONG_SELL" ? "STRONG SELL" : "SELL"
  const unvalidated = s.kind !== "BEARISH_WARNING" && !isTradable(s.validation)
  return `${base}${unvalidated ? "*" : ""}${s.status === "DEVELOPING" ? "?" : ""}`
}

function toMarker(s: TrackedSignal): ChartMarker {
  const developing = s.status === "DEVELOPING"
  const warning = s.kind === "BEARISH_WARNING"
  return {
    id: developing ? `${PREVIEW_PREFIX}${s.id}` : s.id,
    time: s.time,
    direction: s.side === 1 ? "up" : "down",
    label: entryLabel(s),
    preview: developing,
    shape: warning ? "square" : "arrow",
    tone: warning ? "warn" : undefined,
    muted: NEVER_FILLED.has(s.status) || (!warning && !isTradable(s.validation)),
    strong: s.score.classification === "STRONG_BUY" || s.score.classification === "STRONG_SELL",
  }
}

function exitMarker(s: TrackedSignal): ChartMarker | null {
  const o = s.outcome
  if (!o) return null
  return {
    id: `${s.id}${EXIT_SUFFIX}`,
    time: o.exitTime,
    // Keluar dari long digambar di atas candle, dari short di bawah.
    direction: s.side === 1 ? "down" : "up",
    label: formatR(o.netR, 1),
    shape: "circle",
    tone: o.netR >= 0 ? "up" : "down",
  }
}

/** Sinyal → penanda chart, sesuai pilihan tampilan user. */
export function buildMarkers(
  signals: TrackedSignal[],
  preview: TrackedSignal | null,
  settings: VisibilitySettings
): ChartMarker[] {
  const visible = (s: TrackedSignal) => (s.side === 1 ? settings.showLong : settings.showShort)
  const shown = signals.filter(visible)
  const picked = settings.showHistory ? shown : shown.slice(-1)
  const markers: ChartMarker[] = []
  for (const s of picked) {
    markers.push(toMarker(s))
    const exit = settings.showExits ? exitMarker(s) : null
    if (exit) markers.push(exit)
  }
  if (preview && settings.showPreview && visible(preview)) markers.push(toMarker(preview))
  return markers
}

/** Sinyal entry terakhir yang masih menunggu entry atau aktif. */
export function openSignal(signals: TrackedSignal[]): TrackedSignal | null {
  for (let i = signals.length - 1; i >= 0; i--) {
    const s = signals[i]
    if (s.kind !== "BEARISH_WARNING" && (s.status === "CONFIRMED" || s.status === "ACTIVE")) return s
  }
  return null
}

/** Garis rencana trade untuk sinyal terbuka + (opsional) support/resistance terdekat. */
export function buildLevels(
  open: TrackedSignal | null,
  evaluation: Evaluation | null,
  settings: Pick<SignalSettings, "showLevels" | "showZones">
): ChartLevel[] {
  const levels: ChartLevel[] = []
  const plan = open?.plan
  if (settings.showLevels && open && plan) {
    const up = open.side === 1 ? "up" : "down"
    const down = open.side === 1 ? "down" : "up"
    if (open.status === "CONFIRMED") {
      levels.push(
        { price: plan.entryHigh, label: "Zona entry", tone: "neutral" },
        { price: plan.entryLow, label: "Zona entry", tone: "neutral" },
        { price: plan.invalidation, label: "Invalidasi", tone: "warn" }
      )
    } else if (open.entry) {
      levels.push({ price: open.entry.price, label: "Entry", tone: "neutral", solid: true })
    }
    const stop = open.stop ?? plan.stop
    const trailed = open.side * (stop - plan.stop) > 0
    levels.push({ price: stop, label: trailed ? "Trailing SL" : "SL", tone: down })
    plan.targets.forEach((price, i) => levels.push({ price, label: `TP${i + 1}`, tone: up }))
  }
  if (settings.showZones && evaluation) {
    const { support, resistance } = evaluation.structure
    if (support) levels.push({ price: support.high, label: "Support", tone: "neutral", solid: true })
    if (resistance) levels.push({ price: resistance.low, label: "Resistance", tone: "neutral", solid: true })
  }
  return levels
}
