import { describe, expect, it } from "vitest"
import type { Evaluation } from "./engine/engine"
import type { TrackedSignal } from "./engine/types"
import { buildLevels, buildMarkers, openSignal } from "./chart-view"
import { DEFAULT_SETTINGS } from "./settings"

const plan = {
  entryLow: 99,
  entryHigh: 101,
  stop: 95,
  targets: [105, 110, 115],
  targetCapped: [false, false, false],
  invalidation: 97,
  risk: 5,
}

const signal = (over: Partial<TrackedSignal>) =>
  ({
    id: "LONG_ENTRY:TREND_BREAKOUT:1",
    kind: "LONG_ENTRY",
    side: 1,
    time: 1,
    status: "TARGET_REACHED",
    validation: "PROMISING",
    score: { classification: "BUY", directional: 70 },
    plan,
    stop: null,
    entry: null,
    outcome: { netR: 1.84, exitTime: 5 },
    history: [],
    ...over,
  }) as TrackedSignal

const buy = signal({})
const strong = signal({ id: "b2", time: 6, score: { classification: "STRONG_BUY", directional: 92 } as TrackedSignal["score"], outcome: null, status: "ACTIVE" })
const warning = signal({ id: "w", kind: "BEARISH_WARNING", side: -1, time: 8, outcome: null, status: "CONFIRMED" })
const unvalidated = signal({ id: "u", time: 9, validation: "NOT_VALIDATED", outcome: null, status: "EXPIRED" })
const preview = signal({ id: "p", time: 10, status: "DEVELOPING", outcome: null })

describe("buildMarkers", () => {
  it("labels entries, strong signals, exits, warnings, unvalidated and developing", () => {
    const markers = buildMarkers([buy, strong, warning, unvalidated], preview, DEFAULT_SETTINGS)
    expect(markers.map((m) => [m.label, m.direction, m.shape ?? "arrow", Boolean(m.muted), Boolean(m.preview)])).toEqual([
      ["BUY", "up", "arrow", false, false],
      ["+1.8R", "down", "circle", false, false],
      ["STRONG BUY", "up", "arrow", false, false],
      ["⚠", "down", "square", false, false],
      ["BUY*", "up", "arrow", true, false],
      ["BUY?", "up", "arrow", false, true],
    ])
    expect(markers.find((m) => m.label === "STRONG BUY")?.strong).toBe(true)
    expect(new Set(markers.map((m) => m.id)).size).toBe(markers.length)
  })

  it("respects the visibility settings", () => {
    const labels = (over: Partial<typeof DEFAULT_SETTINGS>) =>
      buildMarkers([buy, warning], preview, { ...DEFAULT_SETTINGS, ...over }).map((m) => m.label)
    expect(labels({ showLong: false })).toEqual(["⚠"])
    expect(labels({ showShort: false })).toEqual(["BUY", "+1.8R", "BUY?"])
    expect(labels({ showExits: false, showPreview: false })).toEqual(["BUY", "⚠"])
    expect(labels({ showHistory: false, showPreview: false })).toEqual(["⚠"])
  })
})

describe("buildLevels", () => {
  const show = { showLevels: true, showZones: false }

  it("draws nothing without an open signal", () => {
    expect(openSignal([buy, warning])).toBeNull()
    expect(buildLevels(null, null, show)).toEqual([])
  })

  it("waiting for entry: entry zone, invalidation, SL and three targets", () => {
    const waiting = signal({ status: "CONFIRMED", outcome: null })
    expect(buildLevels(openSignal([waiting]), null, show).map((l) => l.label)).toEqual([
      "Zona entry",
      "Zona entry",
      "Invalidasi",
      "SL",
      "TP1",
      "TP2",
      "TP3",
    ])
  })

  it("active: entry price and a trailing stop once it moved", () => {
    const active = signal({ status: "ACTIVE", outcome: null, entry: { time: 2, price: 100, bar: 3 }, stop: 98 })
    const levels = buildLevels(active, null, show)
    expect(levels[0]).toMatchObject({ label: "Entry", price: 100 })
    expect(levels[1]).toMatchObject({ label: "Trailing SL", price: 98 })
  })

  it("support & resistance only when enabled", () => {
    const evaluation = {
      structure: { support: { low: 90, high: 91 }, resistance: { low: 120, high: 122 } },
    } as unknown as Evaluation
    expect(buildLevels(null, evaluation, { showLevels: true, showZones: true }).map((l) => [l.label, l.price])).toEqual([
      ["Support", 91],
      ["Resistance", 120],
    ])
    expect(buildLevels(null, evaluation, show)).toEqual([])
  })
})
