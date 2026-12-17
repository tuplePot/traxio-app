import type { MarketInterval } from "@/types/market"
import { VALIDATION_TABLE } from "./validation-data"
import type { Side, StrategyId, ValidationMarket, ValidationRecord, ValidationStatus, Venue } from "./types"

/**
 * Status validasi per (kelas aset, timeframe, strategi, arah) dari backtest
 * out-of-sample, per pasar (crypto / IDX / US). Tabel di validation-data.ts DIBUAT oleh
 * scripts/signals/backtest.ts — jangan diedit tangan. Kombinasi yang tidak
 * ada di tabel = belum pernah diuji = NOT_VALIDATED.
 */

/** null = pasar yang belum pernah diuji (mis. saham bursa lain). */
export function validationMarket(venue: Venue): ValidationMarket | null {
  if (venue === "CRYPTO_SPOT" || venue === "CRYPTO_PERP") return "CRYPTO"
  if (venue === "IDX" || venue === "US") return venue
  return null
}

export const validationKey = (
  market: ValidationMarket,
  interval: MarketInterval,
  strategy: StrategyId,
  side: Side
) => `${market}:${interval}:${strategy}:${side === 1 ? "long" : "short"}`

export function lookupValidation(
  market: ValidationMarket | null,
  interval: MarketInterval,
  strategy: StrategyId,
  side: Side
): ValidationRecord | null {
  if (!market) return null
  return VALIDATION_TABLE.records[validationKey(market, interval, strategy, side)] ?? null
}

export function validationStatus(
  market: ValidationMarket | null,
  interval: MarketInterval,
  strategy: StrategyId,
  side: Side
): ValidationStatus {
  return lookupValidation(market, interval, strategy, side)?.status ?? "NOT_VALIDATED"
}

/** Strategi boleh memberi sinyal aktif tanpa izin khusus user. */
export const isTradable = (status: ValidationStatus) =>
  status === "VALIDATED" || status === "PROMISING"

const RANK: Record<ValidationStatus, number> = {
  VALIDATED: 3,
  PROMISING: 2,
  INSUFFICIENT_DATA: 1,
  NOT_VALIDATED: 0,
}
export const validationRank = (s: ValidationStatus) => RANK[s]

export const VALIDATION_LABEL: Record<ValidationStatus, string> = {
  VALIDATED: "Tervalidasi",
  PROMISING: "Menjanjikan, belum signifikan",
  NOT_VALIDATED: "NOT VALIDATED",
  INSUFFICIENT_DATA: "INSUFFICIENT DATA",
}

export const VALIDATION_META = {
  generatedAt: VALIDATION_TABLE.generatedAt,
  engineVersion: VALIDATION_TABLE.engineVersion,
  testPeriod: VALIDATION_TABLE.testPeriod,
}
