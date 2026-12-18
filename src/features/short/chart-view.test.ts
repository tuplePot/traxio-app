import { describe, expect, it } from "vitest"
import type { OHLCV } from "@/types/trading"
import { barOpen, buildShortLevels, buildShortMarkers, mergeLive, upsertLive } from "./chart-view"
import type { Overlay } from "./chart-view"

const bar = (time: number, close = 1): OHLCV => ({ time, open: close, high: close, low: close, close, volume: 1 })
const ALL = new Set<Overlay>(["signals", "closes", "trades", "plan", "positions"])
const H = 3_600_000

describe("barOpen", () => {
  it("floors to the candle open", () => {
    expect(barOpen(5 * H + 123, "1h")).toBe(5 * H)
  })
  it("aligns weekly candles to Monday 00:00 UTC", () => {
    const wed = Date.UTC(2026, 11, 16, 15) // Rabu
    expect(new Date(barOpen(wed, "1w")).toISOString()).toBe("2026-12-14T00:00:00.000Z")
  })
})

describe("mergeLive", () => {
  it("appends only candles newer than the last closed one", () => {
    const closed = [bar(0), bar(H)]
    expect(mergeLive(closed, [bar(H, 9), bar(2 * H, 5)]).map((c) => c.time)).toEqual([0, H, 2 * H])
  })
  it("upsert replaces the same candle and keeps the latest ones", () => {
    let live: OHLCV[] = []
    live = upsertLive(live, bar(2 * H, 1))
    live = upsertLive(live, bar(2 * H, 2))
    live = upsertLive(live, bar(3 * H, 3))
    expect(live.map((c) => c.close)).toEqual([2, 3])
  })
})

describe("markers & levels", () => {
  const plan = { entry: 100, entryLow: 99, entryHigh: 101, stopLoss: 105, takeProfits: [95, 90, 85] as [number, number, number], riskReward: 3, rrTargets: [1, 2, 3] as [number, number, number], nearestSupport: null }

  it("places trade markers on the candle that contains the fill", () => {
    const m = buildShortMarkers(
      {
        signals: [{ key: "k", barTime: H, classification: "STRONG_SHORT", confidence: 80, plan, reasons: [] }],
        closes: [{ signalKey: "k", barTime: 3 * H, price: 90, reason: "x" }],
        trades: [{ id: "t", entryTime: H + 10, exitTime: 2 * H + 5, entryPrice: "100", exitPrice: "95", netPnl: "-1.5", exitReason: "STOP_LOSS" }],
        positions: [],
      },
      "1h",
      ALL
    )
    expect(m.map((x) => [x.id, x.time])).toEqual([
      ["sig:k", H],
      ["close:10800000:k", 3 * H],
      ["te:t", H],
      ["tx:t", 2 * H],
    ])
    expect(m[0].label).toBe("STRONG SHORT 80")
    expect(m[3].tone).toBe("down")
  })

  it("hides overlays that are switched off", () => {
    expect(buildShortLevels(plan, [], new Set())).toEqual([])
    expect(buildShortLevels(plan, [], ALL).map((l) => l.label)).toEqual(["Entry", "SL", "TP1", "TP2", "TP3"])
  })
})
