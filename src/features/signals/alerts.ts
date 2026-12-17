import type { SignalStatus, TrackedSignal } from "./engine/types"

/** Kejadian lebih tua dari ini tidak diberitahukan lagi (mis. laptop habis sleep). */
const MAX_AGE_MS = 5 * 60_000

/** Status yang layak diberitahukan. */
const ALERT_STATUSES = new Set<SignalStatus>(["CONFIRMED", "TARGET_REACHED", "STOP_LOSS_REACHED", "CLOSED"])

export interface AlertEvent {
  key: string
  signal: TrackedSignal
  status: SignalStatus
  /** Waktu kejadian diketahui (close candle). */
  at: number
}

export interface AlertTracker {
  /** Simbol + timeframe + config. Ganti scope = mulai dari awal. */
  scope: string
  seen: ReadonlySet<string>
}

function eventsOf(signals: TrackedSignal[], intervalMs: number): AlertEvent[] {
  const out: AlertEvent[] = []
  for (const s of signals)
    for (const h of s.history) {
      if (!ALERT_STATUSES.has(h.status)) continue
      // Konfirmasi dicatat pada waktu close; perubahan lain pada waktu buka candle.
      const at = h.status === "CONFIRMED" ? h.time : h.time + intervalMs
      out.push({ key: `${s.id}:${h.status}`, signal: s, status: h.status, at })
    }
  return out
}

/**
 * Pilih kejadian yang baru sejak pemanggilan sebelumnya: sinyal baru
 * terkonfirmasi atau sinyal yang selesai. Histori saat chart pertama dibuka
 * hanya dicatat, tidak diberitahukan.
 */
export function collectNewEvents(
  previous: AlertTracker | null,
  scope: string,
  signals: TrackedSignal[],
  intervalMs: number,
  now: number
): { tracker: AlertTracker; fresh: AlertEvent[] } {
  const events = eventsOf(signals, intervalMs)
  const tracker = { scope, seen: new Set(events.map((e) => e.key)) }
  if (!previous || previous.scope !== scope) return { tracker, fresh: [] }
  return {
    tracker,
    fresh: events.filter((e) => !previous.seen.has(e.key) && now - e.at <= MAX_AGE_MS),
  }
}

/** Dua nada: naik untuk BUY / target, turun untuk SELL / stop. */
export function playSignalSound(up: boolean) {
  try {
    const ctx = new AudioContext()
    const notes = up ? [660, 880] : [660, 440]
    notes.forEach((frequency, i) => {
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = ctx.currentTime + i * 0.16
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.15, start)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15)
      oscillator.connect(gain).connect(ctx.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.15)
      if (i === notes.length - 1) oscillator.onended = () => void ctx.close()
    })
  } catch {
    // Browser bisa menolak audio sebelum user berinteraksi; toast tetap muncul.
  }
}
