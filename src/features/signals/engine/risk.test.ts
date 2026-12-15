import { describe, expect, it } from "vitest"
import { buildRiskPlan } from "./risk"

const snapshot = { atr: 2, swingLow: 96 }

describe("buildRiskPlan", () => {
  it("menghitung level dan hasil tanpa biaya", () => {
    const plan = buildRiskPlan({
      price: 100,
      stopLoss: 94,
      snapshot,
      costs: { feePct: 0, slippagePct: 0 },
      notional: 1000,
    })
    expect(plan).toMatchObject({
      entryLow: 100,
      entryHigh: 101,
      invalidation: 96,
      potentialLoss: 60,
      costR: 0,
      highCost: false,
    })
    expect(plan?.takeProfit1).toEqual({
      price: 109,
      grossR: 1.5,
      netRiskReward: 1.5,
      potentialProfit: 90,
    })
    expect(plan?.takeProfit2.price).toBe(118)
  })

  it("biaya memperbesar rugi dan memperkecil untung", () => {
    const plan = buildRiskPlan({
      price: 100,
      stopLoss: 94,
      snapshot,
      notional: 1000,
    })
    // 10 unit × (100 + 94) × 0,15%
    expect(plan?.potentialLoss).toBeCloseTo(62.91)
    expect(plan?.takeProfit1.potentialProfit).toBeCloseTo(86.865)
    expect(plan?.costR).toBeCloseTo(0.05)
  })

  it("menandai biaya besar saat stop terlalu dekat", () => {
    expect(
      buildRiskPlan({ price: 100, stopLoss: 99, snapshot })?.highCost
    ).toBe(true)
  })

  it("menolak stop yang tidak masuk akal", () => {
    for (const stopLoss of [100, 101, 0, -5, NaN])
      expect(buildRiskPlan({ price: 100, stopLoss, snapshot })).toBeNull()
  })

  it("swing low di atas harga bukan level invalidasi", () => {
    expect(
      buildRiskPlan({
        price: 100,
        stopLoss: 94,
        snapshot: { atr: 2, swingLow: 105 },
      })?.invalidation
    ).toBeNull()
  })
})
