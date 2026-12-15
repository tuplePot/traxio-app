import { describe, expect, it } from "vitest"
import type { Time } from "lightweight-charts"
import { toSeriesMarkers } from "./chart-signals"
import type { ChartMarker } from "./chart-signals"

const toTime = (ms: number) => (ms / 1000) as Time
const marker = (over: Partial<ChartMarker>): ChartMarker => ({
  id: "a",
  time: 1000,
  direction: "up",
  label: "BUY",
  ...over,
})

describe("toSeriesMarkers", () => {
  it("puts up arrows below and down arrows above the candle", () => {
    const [up, down] = toSeriesMarkers(
      [marker({}), marker({ id: "b", time: 2000, direction: "down" })],
      toTime,
      () => true
    )
    expect(up).toMatchObject({ position: "belowBar", shape: "arrowUp" })
    expect(down).toMatchObject({ position: "aboveBar", shape: "arrowDown" })
    expect(up.color).not.toBe(down.color)
  })

  it("draws previews in a different colour than confirmed signals", () => {
    const [confirmed, preview] = toSeriesMarkers(
      [marker({}), marker({ id: "b", time: 2000, preview: true })],
      toTime,
      () => true
    )
    expect(preview.color).not.toBe(confirmed.color)
  })

  it("sorts by time and drops markers without a candle", () => {
    const out = toSeriesMarkers(
      [3000, 1000, 2000].map((time) => marker({ id: `${time}`, time })),
      toTime,
      (t) => t !== 2
    )
    expect(out.map((m) => m.id)).toEqual(["1000", "3000"])
  })
})
