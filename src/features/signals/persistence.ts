import { z } from "zod"
import type { Correction } from "./engine/engine"
import type { AssetClass, TrackedSignal } from "./engine/types"
import type { MarketInterval } from "@/types/market"

/** Identitas satu aliran sinyal: simbol + timeframe + versi engine + config. */
export interface PersistScope {
  engineVersion: string
  configHash: string
  assetClass: AssetClass
  exchange: string
  symbol: string
  interval: MarketInterval
}

export const signalKey = (scope: PersistScope, signalId: string) =>
  [scope.engineVersion, scope.exchange, scope.symbol, scope.interval, scope.configHash, signalId].join("|")

const finite = z.number().refine(Number.isFinite)
const json = z
  .record(z.string(), z.unknown())
  .refine((v) => JSON.stringify(v).length <= 64_000, "terlalu besar")

export const signalRecordSchema = z.object({
  signalKey: z.string().min(1).max(300),
  engineVersion: z.string().max(20),
  configHash: z.string().max(20),
  assetClass: z.enum(["CRYPTO", "STOCK"]),
  exchange: z.string().min(1).max(40),
  symbol: z.string().min(1).max(60),
  interval: z.enum(["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"]),
  kind: z.enum(["LONG_ENTRY", "SHORT_ENTRY", "BEARISH_WARNING"]),
  side: z.union([z.literal(1), z.literal(-1)]),
  strategy: z.string().max(40).nullable(),
  validation: z.string().max(30),
  classification: z.string().max(30),
  directional: finite,
  regime: z.string().max(30),
  signalTime: finite,
  confirmedAt: finite,
  price: finite,
  plan: json.nullable(),
  snapshot: json,
  status: z.string().max(30),
  history: z.array(z.unknown()).max(50),
  entryTime: finite.nullable(),
  exitTime: finite.nullable(),
  netR: finite.nullable(),
  mfeR: finite,
  maeR: finite,
  outcome: json.nullable(),
})
export type SignalRecordPayload = z.infer<typeof signalRecordSchema>

export const signalCorrectionSchema = z.object({
  signalKey: z.string().min(1).max(300),
  change: z.enum(["REMOVED", "ADDED", "CHANGED"]),
  detectedAt: finite,
  detail: z.string().max(500),
})
export type SignalCorrectionPayload = z.infer<typeof signalCorrectionSchema>

export const MAX_RECORDS_PER_CALL = 50

export const recordSignalsSchema = z.object({
  records: z.array(signalRecordSchema).max(MAX_RECORDS_PER_CALL),
  corrections: z.array(signalCorrectionSchema).max(MAX_RECORDS_PER_CALL),
})

/** Semua yang perlu diaudit nanti, sebagaimana diketahui saat sinyal dibuat. */
export function toRecordPayload(scope: PersistScope, s: TrackedSignal): SignalRecordPayload {
  return {
    signalKey: signalKey(scope, s.id),
    engineVersion: scope.engineVersion,
    configHash: scope.configHash,
    assetClass: scope.assetClass,
    exchange: scope.exchange,
    symbol: scope.symbol,
    interval: scope.interval,
    kind: s.kind,
    side: s.side,
    strategy: s.strategy,
    validation: s.validation,
    classification: s.score.classification,
    directional: s.score.directional,
    regime: s.regime.trend,
    signalTime: s.time,
    confirmedAt: s.confirmedAt,
    price: s.price,
    plan: s.plan ? { ...s.plan } : null,
    snapshot: {
      score: s.score,
      regime: s.regime,
      mtf: s.mtf,
      structure: s.structure,
      indicators: s.snapshot,
      filters: s.filters,
      evidence: s.evidence,
      risks: s.risks,
      invalidation: s.invalidationText,
      alsoMatched: s.alsoMatched,
      exitPolicy: s.exitPolicy,
    },
    status: s.status,
    history: s.history,
    entryTime: s.entry?.time ?? null,
    exitTime: s.outcome?.exitTime ?? null,
    netR: s.outcome?.netR ?? null,
    mfeR: Number.isFinite(s.mfeR) ? s.mfeR : 0,
    maeR: Number.isFinite(s.maeR) ? s.maeR : 0,
    outcome: s.outcome ? { ...s.outcome } : null,
  }
}

/** Berubah = perlu dikirim lagi. MFE/MAE ikut terkirim saat status berubah. */
export const fingerprint = (s: TrackedSignal) => `${s.status}:${s.history.length}`

/**
 * Sinyal yang perlu disimpan: yang dibuat atau berubah status sejak `since`
 * (saat chart dibuka) dan belum terkirim dengan isi yang sama. Histori lama
 * yang dihitung ulang tidak dikirim, supaya database hanya berisi sinyal
 * yang benar-benar muncul selagi app berjalan.
 */
export function selectForPersistence(
  signals: TrackedSignal[],
  sent: ReadonlyMap<string, string>,
  since: number
): TrackedSignal[] {
  return signals.filter((s) => {
    const lastChange = s.history.at(-1)?.time ?? s.confirmedAt
    if (s.confirmedAt < since && lastChange < since) return false
    return sent.get(s.id) !== fingerprint(s)
  })
}

export function toCorrectionPayload(scope: PersistScope, c: Correction): SignalCorrectionPayload {
  return { signalKey: signalKey(scope, c.signalId), change: c.kind, detectedAt: c.detectedAt, detail: c.detail.slice(0, 500) }
}
