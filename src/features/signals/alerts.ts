import type { Signal, SignalType } from "./types"

/** Sinyal lebih tua dari ini tidak diberitahukan lagi (mis. laptop habis sleep). */
const MAX_AGE_MS = 5 * 60_000

export interface AlertTracker {
  /** Simbol + timeframe + config. Ganti scope = mulai dari awal. */
  scope: string
  seen: ReadonlySet<string>
}

/**
 * Pilih sinyal yang baru terkonfirmasi sejak pemanggilan sebelumnya. Sinyal
 * histori saat chart pertama dibuka hanya dicatat, tidak diberitahukan.
 */
export function collectNewSignals(
  previous: AlertTracker | null,
  scope: string,
  signals: Signal[],
  intervalMs: number,
  now: number
): { tracker: AlertTracker; fresh: Signal[] } {
  const tracker = { scope, seen: new Set(signals.map((s) => s.id)) }
  if (!previous || previous.scope !== scope) return { tracker, fresh: [] }
  return {
    tracker,
    fresh: signals.filter(
      (s) =>
        !previous.seen.has(s.id) && now - (s.time + intervalMs) <= MAX_AGE_MS
    ),
  }
}

/** Dua nada: naik untuk BUY, turun untuk SELL. */
export function playSignalSound(type: SignalType) {
  try {
    const ctx = new AudioContext()
    const notes = type === "BUY" ? [660, 880] : [660, 440]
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
