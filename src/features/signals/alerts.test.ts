import { describe, expect, it } from "vitest"
import { collectNewEvents } from "./alerts"
import type { SignalStatus, TrackedSignal } from "./engine/types"

const HOUR = 3_600_000
// Candle 10:00 close jam 11:00: konfirmasi dicatat pada waktu close.
const signal = (open: number, extra: { status: SignalStatus; time: number }[] = []) =>
  ({
    id: `LONG_ENTRY:TREND_BREAKOUT:${open}`,
    history: [{ status: "CONFIRMED", time: open + HOUR }, ...extra],
  }) as TrackedSignal
const old = signal(5 * HOUR)
const fresh = signal(10 * HOUR)
const now = 11 * HOUR + 2000

describe("collectNewEvents", () => {
  it("stays silent about history when a chart opens", () => {
    expect(collectNewEvents(null, "a", [old, fresh], HOUR, now).fresh).toEqual([])
  })

  it("reports a new signal exactly once", () => {
    const first = collectNewEvents(null, "a", [old], HOUR, now)
    const second = collectNewEvents(first.tracker, "a", [old, fresh], HOUR, now)
    expect(second.fresh.map((e) => e.key)).toEqual([`${fresh.id}:CONFIRMED`])
    expect(collectNewEvents(second.tracker, "a", [old, fresh], HOUR, now).fresh).toEqual([])
  })

  it("reports when an open signal finishes", () => {
    const first = collectNewEvents(null, "a", [old], HOUR, now)
    // Stop tersentuh di candle 10:00 → diketahui saat close 11:00.
    const done = signal(5 * HOUR, [
      { status: "ACTIVE", time: 6 * HOUR },
      { status: "STOP_LOSS_REACHED", time: 10 * HOUR },
    ])
    const next = collectNewEvents(first.tracker, "a", [done], HOUR, now)
    expect(next.fresh.map((e) => e.status)).toEqual(["STOP_LOSS_REACHED"])
  })

  it("starts over when the symbol, timeframe or config changes", () => {
    const first = collectNewEvents(null, "a", [old], HOUR, now)
    expect(collectNewEvents(first.tracker, "b", [old, fresh], HOUR, now).fresh).toEqual([])
  })

  it("skips events that closed long ago, e.g. after the laptop slept", () => {
    const first = collectNewEvents(null, "a", [old], HOUR, now)
    expect(collectNewEvents(first.tracker, "a", [old, fresh], HOUR, now + HOUR).fresh).toEqual([])
  })
})
