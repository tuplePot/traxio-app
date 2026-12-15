import type { ChartLevel, ChartMarker } from "@/components/charts/chart-signals"
import { buildRiskPlan } from "./engine/risk"
import type { Evaluation, Signal } from "./types"
import type { SignalSettings } from "./settings"

export const PREVIEW_PREFIX = "preview:"

type VisibilitySettings = Pick<
  SignalSettings,
  "showBuy" | "showSell" | "showHistory" | "showPreview"
>

/** Sinyal → panah, sesuai pilihan tampilan user. */
export function buildMarkers(
  signals: Signal[],
  preview: Signal | null,
  settings: VisibilitySettings
): ChartMarker[] {
  const visible = (s: Signal) =>
    s.type === "BUY" ? settings.showBuy : settings.showSell
  const toMarker = (s: Signal): ChartMarker => ({
    id: s.status === "PREVIEW" ? `${PREVIEW_PREFIX}${s.id}` : s.id,
    time: s.time,
    direction: s.type === "BUY" ? "up" : "down",
    label:
      s.status === "PREVIEW"
        ? `${s.type}?`
        : s.type === "BUY"
          ? `BUY ${Math.round(s.score)}`
          : "SELL",
    preview: s.status === "PREVIEW",
  })
  const shown = signals.filter(visible)
  const markers = (settings.showHistory ? shown : shown.slice(-1)).map(toMarker)
  if (preview && settings.showPreview && visible(preview))
    markers.push(toMarker(preview))
  return markers
}

/** Garis entry, stop, dan target untuk BUY yang masih aktif. */
export function buildLevels(
  evaluation: Evaluation | null,
  entry: Signal | undefined,
  costs: { feePct: number; slippagePct: number }
): ChartLevel[] {
  const open = evaluation?.open
  if (!open) return []
  const levels: ChartLevel[] = [
    { price: open.entryPrice, label: "Entry", tone: "neutral" },
    {
      price: open.stop,
      label: open.stop > open.initialStop ? "Trailing SL" : "SL",
      tone: "down",
    },
  ]
  const plan =
    entry &&
    buildRiskPlan({
      price: open.entryPrice,
      stopLoss: open.initialStop,
      snapshot: entry.snapshot,
      costs,
    })
  if (plan)
    levels.push(
      { price: plan.takeProfit1.price, label: "TP1", tone: "up" },
      { price: plan.takeProfit2.price, label: "TP2", tone: "up" }
    )
  return levels
}
