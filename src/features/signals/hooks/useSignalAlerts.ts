import { useEffect, useRef } from "react"
import { deliverNotification } from "@/features/notifications/deliver"
import { readWebNotificationPrefs } from "@/features/notifications/preferences"
import { collectNewSignals, playSignalSound } from "../alerts"
import type { AlertTracker } from "../alerts"
import { formatSignalPrice } from "../format"
import type { Signal } from "../types"

interface UseSignalAlertsOptions {
  /** null = engine belum siap; jangan mencatat apa pun. */
  scope: string | null
  title: string
  signals: Signal[]
  intervalMs: number
  notify: boolean
  sound: boolean
}

function describe(s: Signal): string {
  const price = formatSignalPrice(s.price)
  if (s.type === "SELL")
    return `Stop tersentuh di ${price}, sinyal keluar dari posisi BUY.`
  const stop =
    s.stopLoss === null ? "" : `, SL ${formatSignalPrice(s.stopLoss)}`
  return `Harga ${price}, skor ${Math.round(s.score)}/100${stop}.`
}

/** Toast / notifikasi browser / suara untuk sinyal yang baru terkonfirmasi. */
export function useSignalAlerts({
  scope,
  title,
  signals,
  intervalMs,
  notify,
  sound,
}: UseSignalAlertsOptions) {
  const tracker = useRef<AlertTracker | null>(null)

  useEffect(() => {
    if (scope === null) return
    const { tracker: next, fresh } = collectNewSignals(
      tracker.current,
      scope,
      signals,
      intervalMs,
      Date.now()
    )
    tracker.current = next
    for (const s of fresh) {
      if (sound) playSignalSound(s.type)
      if (!notify) continue
      deliverNotification(
        {
          id: `signal-${scope}-${s.id}`,
          type: s.type === "BUY" ? "BUY" : "EXIT",
          title: `${s.type} ${title}`,
          body: describe(s),
        },
        // Sinyal dihitung di tab ini, jadi server tidak mengirim push-nya.
        { ...readWebNotificationPrefs(), push: false },
        { onOpen: () => window.focus() }
      )
    }
  }, [scope, title, signals, intervalMs, notify, sound])
}
