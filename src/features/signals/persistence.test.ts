import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import { aggregateCandles } from "@/utils/candles"
import { closeLast, syntheticCandles } from "./baseline/test-data"
import { runHistory } from "./engine/engine"
import { RESEARCH_CONFIG } from "./engine/presets"
import type { TrackedSignal } from "./engine/types"
import { fingerprint, recordSignalsSchema, selectForPersistence, signalKey, toRecordPayload } from "./persistence"
import type { PersistScope } from "./persistence"

const scope: PersistScope = {
  engineVersion: "2.0.0",
  configHash: "abcd1234",
  assetClass: "CRYPTO",
  exchange: "BINANCE",
  symbol: "BTCUSDT",
  interval: "4h",
}

const sig = (id: string, confirmedAt: number, history: { status: string; time: number }[]) =>
  ({ id, confirmedAt, status: history.at(-1)?.status ?? "CONFIRMED", history }) as TrackedSignal

describe("selectForPersistence", () => {
  const since = 1_000
  const old = sig("old", 500, [{ status: "CONFIRMED", time: 500 }])
  const fresh = sig("fresh", 1_200, [{ status: "CONFIRMED", time: 1_200 }])
  const oldButChanged = sig("changed", 500, [
    { status: "CONFIRMED", time: 500 },
    { status: "ACTIVE", time: 1_100 },
  ])

  it("skips recomputed history and keeps what happened while open", () => {
    expect(selectForPersistence([old, fresh, oldButChanged], new Map(), since).map((s) => s.id)).toEqual([
      "fresh",
      "changed",
    ])
  })

  it("is idempotent: unchanged signals are not sent twice", () => {
    const sent = new Map([fresh, oldButChanged].map((s) => [s.id, fingerprint(s)]))
    expect(selectForPersistence([old, fresh, oldButChanged], sent, since)).toEqual([])
  })
})

describe("toRecordPayload", () => {
  it("builds a stable key and a payload the server accepts", () => {
    const H1 = INTERVAL_MS["1h"]
    const candles = syntheticCandles(3000, H1, 21).map((c) => ({ ...c, time: c.time + Date.UTC(2025, 0, 6), volume: c.volume * 1000 }))
    const { signals } = runHistory({
      candles: closeLast(candles),
      interval: "1h",
      source: "binance",
      exchange: "BINANCE",
      symbol: "BTCUSDT",
      context: { "4h": aggregateCandles(candles, INTERVAL_MS["4h"]), "1d": aggregateCandles(candles, INTERVAL_MS["1d"]) },
      config: RESEARCH_CONFIG,
    })
    expect(signals.length).toBeGreaterThan(0)
    const records = signals.slice(0, 20).map((s) => toRecordPayload(scope, s))
    expect(records[0].signalKey).toBe(signalKey(scope, signals[0].id))
    expect(records[0].signalKey.startsWith("2.0.0|BINANCE|BTCUSDT|4h|abcd1234|")).toBe(true)
    expect(recordSignalsSchema.safeParse({ records, corrections: [] }).success).toBe(true)
  })
})
