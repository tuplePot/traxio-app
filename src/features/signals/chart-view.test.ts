import { describe, expect, it } from "vitest"
import { buildLevels, buildMarkers } from "./chart-view"
import { DEFAULT_SETTINGS } from "./settings"
import type { Evaluation, Signal } from "./types"

const signal = (over: Partial<Signal>) =>
  ({
    id: "BUY-1",
    type: "BUY",
    time: 1,
    score: 81.6,
    status: "CONFIRMED",
    ...over,
  }) as Signal
const buy = signal({})
const sell = signal({ id: "SELL-2", type: "SELL", time: 2 })
const preview = signal({ id: "BUY-3", time: 3, status: "PREVIEW" })

describe("buildMarkers", () => {
  it("labels BUY with its score and marks previews", () => {
    const markers = buildMarkers([buy, sell], preview, DEFAULT_SETTINGS)
    expect(markers.map((m) => [m.direction, m.label, m.preview])).toEqual([
      ["up", "BUY 82", false],
      ["down", "SELL", false],
      ["up", "BUY?", true],
    ])
    expect(new Set(markers.map((m) => m.id)).size).toBe(3)
  })

  it("respects the visibility settings", () => {
    const ids = (over: Partial<typeof DEFAULT_SETTINGS>) =>
      buildMarkers([buy, sell], preview, { ...DEFAULT_SETTINGS, ...over }).map(
        (m) => m.label
      )
    expect(ids({ showBuy: false })).toEqual(["SELL"])
    expect(ids({ showSell: false })).toEqual(["BUY 82", "BUY?"])
    expect(ids({ showPreview: false })).toEqual(["BUY 82", "SELL"])
    expect(ids({ showHistory: false, showPreview: false })).toEqual(["SELL"])
  })
})

describe("buildLevels", () => {
  const costs = { feePct: 0.1, slippagePct: 0.05 }
  const evaluation = (stop: number) =>
    ({
      open: {
        signalId: "BUY-1",
        entryPrice: 100,
        initialStop: 94,
        stop,
        highest: 110,
      },
    }) as Evaluation

  it("draws nothing without an open BUY", () => {
    expect(buildLevels(null, undefined, costs)).toEqual([])
    expect(buildLevels({ open: null } as Evaluation, undefined, costs)).toEqual(
      []
    )
  })

  it("names the stop trailing once it has moved up", () => {
    const stopLabel = (stop: number) =>
      buildLevels(evaluation(stop), undefined, costs)[1].label
    expect(stopLabel(94)).toBe("SL")
    expect(stopLabel(99)).toBe("Trailing SL")
  })
})
