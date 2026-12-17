import { useEffect, useRef } from "react"
import { deliverNotification } from "@/features/notifications/deliver"
import { readWebNotificationPrefs } from "@/features/notifications/preferences"
import { collectNewEvents, playSignalSound } from "../alerts"
import type { AlertEvent, AlertTracker } from "../alerts"
import { KIND_LABEL, formatR, formatSignalPrice } from "../format"
import type { TrackedSignal } from "../engine/types"

interface UseSignalAlertsOptions {
  /** null = engine belum siap; jangan mencatat apa pun. */
  scope: string | null
  title: string
  signals: TrackedSignal[]
  intervalMs: number
  notify: boolean
  sound: boolean
}

function describe(e: AlertEvent): { heading: string; body: string; up: boolean } {
  const s = e.signal
  const kind = KIND_LABEL[s.kind]
  if (e.status === "CONFIRMED") {
    const plan = s.plan
    const levels = plan && s.kind !== "BEARISH_WARNING"
      ? ` Zona ${formatSignalPrice(plan.entryLow)}–${formatSignalPrice(plan.entryHigh)}, SL ${formatSignalPrice(plan.stop)}.`
      : ""
    return {
      heading: kind,
      body: `Harga ${formatSignalPrice(s.price)}, skor ${Math.round(s.score.directional)}/100.${levels} Analisis, bukan saran.`,
      up: s.side === 1,
    }
  }
  const r = s.outcome ? ` (${formatR(s.outcome.netR)} setelah biaya)` : ""
  const what = e.status === "TARGET_REACHED" ? "target tercapai" : e.status === "STOP_LOSS_REACHED" ? "stop tersentuh" : "ditutup batas waktu"
  return { heading: `${kind} selesai`, body: `${kind}: ${what}${r}.`, up: (s.outcome?.netR ?? 0) >= 0 }
}

/** Toast / notifikasi browser / suara untuk kejadian sinyal yang baru. */
export function useSignalAlerts({ scope, title, signals, intervalMs, notify, sound }: UseSignalAlertsOptions) {
  const tracker = useRef<AlertTracker | null>(null)

  useEffect(() => {
    if (scope === null) return
    const { tracker: next, fresh } = collectNewEvents(tracker.current, scope, signals, intervalMs, Date.now())
    tracker.current = next
    for (const e of fresh) {
      const text = describe(e)
      if (sound) playSignalSound(text.up)
      if (!notify) continue
      deliverNotification(
        {
          id: `signal-${scope}-${e.key}`,
          type: e.status === "CONFIRMED" && e.signal.kind === "LONG_ENTRY" ? "BUY" : e.status === "CONFIRMED" ? "INFO" : "EXIT",
          title: `${text.heading} ${title}`,
          body: text.body,
        },
        // Sinyal dihitung di tab ini, jadi server tidak mengirim push-nya.
        { ...readWebNotificationPrefs(), push: false },
        { onOpen: () => window.focus() }
      )
    }
  }, [scope, title, signals, intervalMs, notify, sound])
}
