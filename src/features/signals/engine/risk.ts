import type { IndicatorSnapshot } from "../types"

/** Biaya per sisi dalam persen (0.1 = 0,1%). Pajak belum termasuk. */
export interface TradingCosts {
  feePct: number
  slippagePct: number
}

export const DEFAULT_COSTS: TradingCosts = { feePct: 0.1, slippagePct: 0.05 }

const ENTRY_ZONE_ATR = 0.5
const TP1_R = 1.5
const TP2_R = 3
/** Di atas ini biaya memakan terlalu banyak dari risiko per trade. */
export const HIGH_COST_R = 0.25

export interface TargetPlan {
  price: number
  /** Kelipatan risiko sebelum biaya. */
  grossR: number
  /** Risk-to-reward setelah biaya masuk & keluar. */
  netRiskReward: number
  potentialProfit: number
}

export interface RiskPlan {
  entryLow: number
  entryHigh: number
  stopLoss: number
  /** Swing low terkonfirmasi di bawah harga; null kalau tidak ada. */
  invalidation: number | null
  /** Level referensi — strategi diuji dengan trailing stop, tanpa TP. */
  takeProfit1: TargetPlan
  takeProfit2: TargetPlan
  potentialLoss: number
  /** Biaya bolak-balik sebagai bagian dari risiko. */
  costR: number
  highCost: boolean
}

interface RiskInput {
  price: number
  stopLoss: number
  snapshot: Pick<IndicatorSnapshot, "atr" | "swingLow">
  costs?: TradingCosts
  /** Nilai posisi dalam mata uang harga. */
  notional?: number
}

/** null kalau stop tidak masuk akal (mis. ATR lebih besar dari harga). */
export function buildRiskPlan({
  price,
  stopLoss,
  snapshot,
  costs = DEFAULT_COSTS,
  notional = 100,
}: RiskInput): RiskPlan | null {
  const risk = price - stopLoss
  if (!(risk > 0) || !(stopLoss > 0) || !(notional > 0)) return null

  const quantity = notional / price
  const sideCost = (costs.feePct + costs.slippagePct) / 100
  const costFor = (exit: number) => quantity * (price + exit) * sideCost
  const potentialLoss = quantity * risk + costFor(stopLoss)

  const target = (grossR: number): TargetPlan => {
    const exit = price + grossR * risk
    const potentialProfit = quantity * (exit - price) - costFor(exit)
    return {
      price: exit,
      grossR,
      netRiskReward: potentialProfit / potentialLoss,
      potentialProfit,
    }
  }

  const costR = (2 * price * sideCost) / risk
  const { atr, swingLow } = snapshot
  return {
    entryLow: price,
    entryHigh: price + ENTRY_ZONE_ATR * atr,
    stopLoss,
    invalidation: swingLow !== null && swingLow < price ? swingLow : null,
    takeProfit1: target(TP1_R),
    takeProfit2: target(TP2_R),
    potentialLoss,
    costR,
    highCost: costR > HIGH_COST_R,
  }
}
