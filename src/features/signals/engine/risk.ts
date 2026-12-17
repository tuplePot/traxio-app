import { roundToTick, sideCostPct } from "./profiles"
import type { TickInfo } from "./profiles"
import type { CostModel, Setup, Side, StructureSnapshot, TradePlan } from "./types"

/** Lebar zona entry di sekitar harga sinyal, dalam ATR. */
export const ENTRY_ZONE_ATR = 0.3

interface PlanInput {
  setup: Setup
  close: number
  atr: number
  structure: Pick<StructureSnapshot, "support" | "resistance">
  costs: CostModel
  tick: TickInfo
  expiryBars: number
  horizon: string
  delayBars?: number
}

const sideCosts = (costs: CostModel, d: Side, price: number, tick: number) => ({
  entryPct: sideCostPct(costs, d === 1 ? "buy" : "sell", price, tick),
  exitPct: sideCostPct(costs, d === 1 ? "sell" : "buy", price, tick),
})

/** Biaya bolak-balik dalam R untuk entry & exit di harga tertentu. */
export function roundTripCostR(
  costs: CostModel,
  d: Side,
  entry: number,
  exit: number,
  risk: number,
  tick: number
): number {
  if (!(risk > 0)) return Infinity
  const { entryPct, exitPct } = sideCosts(costs, d, entry, tick)
  return ((entry * entryPct) / 100 + (exit * exitPct) / 100) / risk
}

/**
 * Rencana trade hipotetis dari sebuah setup: zona entry, stop, TP1–TP3, R:R
 * setelah biaya, dan masa berlaku. null = tidak bisa dibuat rencana yang
 * masuk akal (mis. stop di bawah nol) → engine mengembalikan WAIT.
 */
export function buildTradePlan({
  setup,
  close,
  atr,
  structure,
  costs,
  tick,
  expiryBars,
  horizon,
  delayBars = 0,
}: PlanInput): TradePlan | null {
  const d = setup.side
  const t = tick.size
  const stop = roundToTick(setup.stop, t, d === 1 ? "down" : "up")
  if (!(stop > 0) || d * (close - stop) <= 0) return null

  // Zona entry tidak boleh terlalu dekat stop: maksimal setengah jarak ke stop.
  const half = Math.min(ENTRY_ZONE_ATR * atr, Math.abs(close - stop) / 2)
  let entryLow = roundToTick(close - half, t, "down")
  let entryHigh = roundToTick(close + half, t, "up")
  if (d === 1) entryLow = Math.max(entryLow, stop + t)
  else entryHigh = Math.min(entryHigh, stop - t)
  const entry = (entryLow + entryHigh) / 2
  const risk = d * (entry - stop)
  if (!(risk > 0)) return null

  const opposing = d === 1 ? structure.resistance : structure.support
  const rs = [...setup.exit.targetsR]
  while (rs.length < 3) rs.push((rs.at(-1) ?? 1) + 1)
  const targets: number[] = []
  const targetCapped: boolean[] = []
  for (const r of rs.slice(0, 3)) {
    let price = entry + d * r * risk
    let capped = false
    if (opposing) {
      // Target di belakang zona lawan dipotong ke tepi zona.
      const edge = d === 1 ? opposing.low : opposing.high
      if (d * (edge - entry) > 0.5 * risk && d * (price - edge) > 0) {
        price = edge - d * 0.1 * atr
        capped = true
      }
    }
    targets.push(roundToTick(price, t, d === 1 ? "down" : "up"))
    targetCapped.push(capped)
  }

  const costR = roundTripCostR(costs, d, entry, entry, risk, t)
  const tp2 = targets[1]
  const gross = d * (tp2 - entry)
  const { entryPct, exitPct } = sideCosts(costs, d, entry, t)
  const cost = (entry * entryPct) / 100 + (tp2 * exitPct) / 100
  const netRewardRisk = (gross - cost) / (risk + (entry * entryPct) / 100 + (stop * exitPct) / 100)

  return {
    entryLow,
    entryHigh,
    stop,
    targets,
    targetCapped,
    invalidation: roundToTick(setup.invalidation, t, "nearest"),
    risk,
    netRewardRisk,
    costR,
    expiresAfterBars: expiryBars,
    delayBars,
    horizon,
    tickSize: t,
    tickSource: tick.source,
  }
}

export type RiskLevel = "LOW" | "MODERATE" | "HIGH" | "EXTREME"

export const RISK_LABEL: Record<RiskLevel, string> = {
  LOW: "Rendah",
  MODERATE: "Sedang",
  HIGH: "Tinggi",
  EXTREME: "Sangat tinggi",
}

/**
 * Tingkat risiko dari volatilitas, lebar stop (persen harga), biaya, dan
 * konflik timeframe. Ini penilaian kualitatif, bukan ukuran statistik.
 */
export function riskLevel(input: {
  volatility: "LOW" | "NORMAL" | "HIGH" | "EXTREME"
  stopPct: number | null
  costR: number | null
  htfConflict: boolean
  abnormal: boolean
}): RiskLevel {
  if (input.abnormal || input.volatility === "EXTREME") return "EXTREME"
  let points = 0
  if (input.volatility === "HIGH") points += 2
  if (input.stopPct !== null && input.stopPct > 8) points += 2
  else if (input.stopPct !== null && input.stopPct > 4) points += 1
  if (input.costR !== null && input.costR > 0.2) points += 1
  if (input.htfConflict) points += 1
  return points >= 3 ? "HIGH" : points >= 1 ? "MODERATE" : "LOW"
}
