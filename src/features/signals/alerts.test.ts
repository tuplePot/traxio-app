import { describe, expect, it } from "vitest"
import { collectNewSignals } from "./alerts"
import type { Signal } from "./types"

const HOUR = 3_600_000
const signal = (time: number) =>
  ({ id: `BUY-${time}`, type: "BUY", time }) as Signal
// Candle 10:00 close jam 11:00.
const old = signal(5 * HOUR)
const fresh = signal(10 * HOUR)
const now = 11 * HOUR + 2000

describe("collectNewSignals", () => {
  it("stays silent about history when a chart opens", () => {
    expect(collectNewSignals(null, "a", [old, fresh], HOUR, now).fresh).toEqual(
      []
    )
  })

  it("reports a new signal exactly once", () => {
    const first = collectNewSignals(null, "a", [old], HOUR, now)
    const second = collectNewSignals(
      first.tracker,
      "a",
      [old, fresh],
      HOUR,
      now
    )
    expect(second.fresh).toEqual([fresh])
    const third = collectNewSignals(
      second.tracker,
      "a",
      [old, fresh],
      HOUR,
      now
    )
    expect(third.fresh).toEqual([])
  })

  it("starts over when the symbol, timeframe or config changes", () => {
    const first = collectNewSignals(null, "a", [old], HOUR, now)
    expect(
      collectNewSignals(first.tracker, "b", [old, fresh], HOUR, now).fresh
    ).toEqual([])
  })

  it("skips signals that closed long ago, e.g. after the laptop slept", () => {
    const first = collectNewSignals(null, "a", [old], HOUR, now)
    expect(
      collectNewSignals(first.tracker, "a", [old, fresh], HOUR, now + HOUR)
        .fresh
    ).toEqual([])
  })
})
