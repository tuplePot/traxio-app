import { describe, expect, it } from "vitest"
import { idxTickSize, resolveAssetProfile, roundToTick, sideCostPct } from "./profiles"
import { buildTradePlan, roundTripCostR } from "./risk"
import type { CostModel, Setup } from "./types"

const NO_COST: CostModel = { buyFeePct: 0, sellFeePct: 0, slippagePct: 0, halfSpreadPct: 0 }

const setup = (patch: Partial<Setup> = {}): Setup => ({
  strategy: "TREND_BREAKOUT",
  side: 1,
  stop: 94,
  invalidation: 97,
  evidence: [],
  exit: { trailAtr: 5, targetsR: [1, 2, 3], scaleOut: [0, 0, 0], maxBars: null, breakevenR: null },
  ...patch,
})

const plan = (patch: Partial<Parameters<typeof buildTradePlan>[0]> = {}) =>
  buildTradePlan({
    setup: setup(),
    close: 100,
    atr: 2,
    structure: { support: null, resistance: null },
    costs: NO_COST,
    tick: { size: 0.01, source: "inferred" },
    expiryBars: 3,
    horizon: "x",
    ...patch,
  })

describe("tick size", () => {
  it("fraksi harga IDX per rentang harga", () => {
    expect([50, 199, 200, 499, 500, 1999, 2000, 4999, 5000, 9000].map(idxTickSize)).toEqual([
      1, 1, 2, 2, 5, 5, 10, 10, 25, 25,
    ])
  })

  it("pembulatan ke tick tanpa galat desimal", () => {
    expect(roundToTick(0.30000000000000004, 0.1, "down")).toBe(0.3)
    expect(roundToTick(1234, 5, "down")).toBe(1230)
    expect(roundToTick(1231, 5, "up")).toBe(1235)
    expect(roundToTick(0.123456, 0.0001, "nearest")).toBe(0.1235)
  })

  it("profil aset: IDX, US, crypto spot & perp", () => {
    expect(resolveAssetProfile("IDX", "BBCA", "yahoo")).toMatchObject({ assetClass: "STOCK", venue: "IDX", lotSize: 100, shortable: false })
    expect(resolveAssetProfile("NASDAQ", "AAPL", "yahoo")).toMatchObject({ venue: "US", shortable: false })
    expect(resolveAssetProfile("BINANCE", "BTCUSDT", "binance")).toMatchObject({ venue: "CRYPTO_SPOT", shortable: false })
    expect(resolveAssetProfile("BINANCE", "BTCUSDT.P", "binance-futures")).toMatchObject({ venue: "CRYPTO_PERP", shortable: true })
  })

  it("spread IDX dari tick: setengah tick relatif harga", () => {
    const idx = resolveAssetProfile("IDX", "BBCA", "yahoo").costs
    expect(sideCostPct(idx, "buy", 100, 1)).toBeCloseTo(0.15 + 0.05 + 0.5, 10)
  })
})

describe("buildTradePlan", () => {
  it("stop di bawah harga untuk long, zona entry ±0,3 ATR, target dalam R", () => {
    const p = plan()!
    expect(p.stop).toBe(94)
    expect(p.entryLow).toBeCloseTo(99.4, 10)
    expect(p.entryHigh).toBeCloseTo(100.6, 10)
    expect(p.risk).toBeCloseTo(6, 10)
    expect(p.targets).toEqual([106, 112, 118])
    expect(p.costR).toBe(0)
    expect(p.netRewardRisk).toBeCloseTo(2, 10)
  })

  it("stop dibulatkan menjauhi harga (long ke bawah, short ke atas)", () => {
    const tick = { size: 5, source: "rule" as const }
    expect(plan({ setup: setup({ stop: 9417 }), close: 10000, atr: 200, tick })!.stop).toBe(9415)
    const short = plan({ setup: setup({ side: -1, stop: 10583, invalidation: 10300 }), close: 10000, atr: 200, tick })!
    expect(short.stop).toBe(10585)
    expect(short.targets[0]).toBeLessThan(short.entryLow)
  })

  it("zona entry tidak lebih dari setengah jarak ke stop", () => {
    const p = plan({ setup: setup({ stop: 99.5 }), atr: 10 })!
    expect(p.entryLow).toBeGreaterThan(99.5)
    expect(p.entryLow).toBeGreaterThanOrEqual(99.75 - 1e-9)
  })

  it("target di belakang resistance dipotong ke tepi zona", () => {
    const p = plan({ structure: { support: null, resistance: { low: 108, high: 110, touches: 2, lastTime: 0 } } })!
    expect(p.targets[0]).toBe(106)
    expect(p.targets[1]).toBeCloseTo(107.8, 10)
    expect(p.targetCapped).toEqual([false, true, true])
  })

  it("stop di sisi yang salah → tidak ada rencana (WAIT)", () => {
    expect(plan({ setup: setup({ stop: 101 }) })).toBeNull()
    expect(plan({ setup: setup({ stop: -1 }) })).toBeNull()
  })

  it("biaya dihitung dalam R dan menurunkan R:R bersih", () => {
    const costs: CostModel = { buyFeePct: 0.1, sellFeePct: 0.1, slippagePct: 0.05, halfSpreadPct: 0.01 }
    const p = plan({ costs })!
    expect(p.costR).toBeCloseTo((100 * 0.0016 * 2) / 6, 6)
    expect(p.netRewardRisk).toBeLessThan(2)
    expect(roundTripCostR(costs, 1, 100, 100, 0, 0.01)).toBe(Infinity)
  })
})
