import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { runHistory } from "../engine/engine"
import type { SessionInput } from "../engine/engine"
import { initIndicators, pushIndicators } from "../engine/indicators"
import { stepSignal } from "../engine/lifecycle"
import type { IntrabarResolver } from "../engine/lifecycle"
import { resolveAssetProfile, resolveTick } from "../engine/profiles"
import { buildTradePlan } from "../engine/risk"
import { TIMEFRAMES } from "../engine/timeframes"
import type {
  AssetClass,
  Classification,
  CostModel,
  ExitPolicy,
  ExitReason,
  Side,
  SignalKind,
  SignalStatus,
  StrategyId,
  TrackedSignal,
  TrendRegime,
  ValidationStatus,
  VolatilityRegime,
} from "../engine/types"
import { TERMINAL_STATUSES } from "../engine/types"

/** Satu sinyal + hasil eksekusi hipotetisnya. */
export interface TradeRecord {
  id: string
  asset: string
  assetClass: AssetClass
  interval: MarketInterval
  strategy: StrategyId | "V1_BREAKOUT"
  side: Side
  kind: SignalKind
  status: SignalStatus
  signalTime: number
  entryTime: number | null
  exitTime: number | null
  holdingBars: number | null
  grossR: number | null
  netR: number | null
  mfeR: number
  maeR: number
  exitReason: ExitReason | null
  regime: TrendRegime | null
  volatility: VolatilityRegime | null
  classification: Classification | null
  directional: number | null
  /** Bukti searah 0–100 (bull untuk long). */
  evidence: number | null
  validation: ValidationStatus | null
  /** Jarak stop dalam persen harga entry. */
  riskPct: number | null
}

export function toTradeRecord(s: TrackedSignal, asset: string, assetClass: AssetClass, interval: MarketInterval): TradeRecord {
  const done = s.outcome !== null
  // Entry eksternal (v1/acak) tidak punya rezim & skor.
  const loose = s as Partial<Pick<TrackedSignal, "regime" | "score">>
  return {
    id: s.id,
    asset,
    assetClass,
    interval,
    strategy: s.strategy ?? "TREND_BREAKOUT",
    side: s.side,
    kind: s.kind,
    status: s.status,
    signalTime: s.time,
    entryTime: s.entry?.time ?? null,
    exitTime: s.outcome?.exitTime ?? null,
    holdingBars: s.outcome?.bars ?? null,
    grossR: done ? s.outcome!.grossR : null,
    netR: done ? s.outcome!.netR : null,
    mfeR: s.mfeR,
    maeR: s.maeR,
    exitReason: s.outcome?.reason ?? null,
    regime: loose.regime?.trend ?? null,
    volatility: loose.regime?.volatility ?? null,
    classification: loose.score?.classification ?? null,
    directional: loose.score?.directional ?? null,
    evidence: loose.score ? (s.side === 1 ? loose.score.bull : loose.score.bear) : null,
    validation: s.validation,
    riskPct: s.entry && s.plan ? (Math.abs(s.entry.price - s.plan.stop) / s.entry.price) * 100 : null,
  }
}

/** Backtest engine v2 untuk satu aset: logika identik dengan sinyal live. */
export function backtestEngine(input: SessionInput, asset: string): TradeRecord[] {
  const { signals, runtime } = runHistory(input)
  return signals.map((s) => toTradeRecord(s, asset, runtime.profile.assetClass, input.interval))
}

export interface ExternalEntry {
  /** Index candle sinyal (sudah close). */
  index: number
  side: Side
  stop: number
  invalidation: number
  exit: ExitPolicy
}

/**
 * Eksekusikan entry dari engine lain (mis. engine v1) dengan aturan eksekusi,
 * biaya, dan lifecycle yang SAMA dengan engine v2 — dasar perbandingan adil.
 * Satu posisi per aset: entry baru diabaikan selama sinyal lama masih terbuka.
 */
export function simulateEntries(opts: {
  candles: OHLCV[]
  interval: MarketInterval
  exchange: string
  symbol: string
  asset: string
  entries: ExternalEntry[]
  costs?: CostModel
  intrabar?: IntrabarResolver
}): TradeRecord[] {
  const { candles, interval } = opts
  const tf = TIMEFRAMES[interval]
  const profile = resolveAssetProfile(opts.exchange, opts.symbol, "binance")
  const costs = opts.costs ?? profile.costs
  const ind = initIndicators(tf.indicators)
  const byIndex = new Map(opts.entries.map((e) => [e.index, e]))
  const out: TrackedSignal[] = []
  let open: TrackedSignal | null = null
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]
    const s = pushIndicators(ind, c)
    const bar = i + 1
    if (open) {
      stepSignal(open, { candle: c, atr: s.atr, bar, costs, intrabar: opts.intrabar })
      if (TERMINAL_STATUSES.has(open.status)) open = null
    }
    const e = byIndex.get(i)
    if (!e || open || !(s.atr > 0)) continue
    const plan = buildTradePlan({
      setup: { strategy: "TREND_BREAKOUT", side: e.side, invalidation: e.invalidation, stop: e.stop, evidence: [], exit: e.exit },
      close: c.close,
      atr: s.atr,
      structure: { support: null, resistance: null },
      costs,
      tick: resolveTick(profile, candles.slice(Math.max(0, i - 200), i + 1), c.close),
      expiryBars: tf.expiryBars,
      horizon: tf.horizon,
    })
    if (!plan) continue
    const closeTime = c.time + INTERVAL_MS[interval]
    const sig = {
      id: `V1:${c.time}`,
      kind: e.side === 1 ? "LONG_ENTRY" : "SHORT_ENTRY",
      side: e.side,
      strategy: null,
      status: "CONFIRMED",
      history: [{ status: "CONFIRMED", time: closeTime, price: c.close, reason: "v1" }],
      time: c.time,
      confirmedAt: closeTime,
      price: c.close,
      plan,
      exitPolicy: e.exit,
      validation: "NOT_VALIDATED",
      bar,
      entry: null,
      stop: null,
      extreme: null,
      remaining: 1,
      exits: [],
      mfeR: 0,
      maeR: 0,
      outcome: null,
    } as unknown as TrackedSignal
    out.push(sig)
    open = sig
  }
  return out.map((s) => ({
    ...toTradeRecord(s, opts.asset, profile.assetClass, interval),
    strategy: "V1_BREAKOUT" as const,
  }))
}

/**
 * Urutan stop vs target dari candle timeframe kecil (mis. 15m untuk candle 4H).
 * Kalau satu candle kecil menyentuh keduanya, tetap "unknown" (konservatif).
 */
export function intrabarFromLower(lower: OHLCV[], higherMs: number): IntrabarResolver {
  const index = new Map<number, number>()
  for (let i = 0; i < lower.length; i++) index.set(lower[i].time, i)
  return (candle, side, stop, target) => {
    let i = index.get(candle.time)
    if (i === undefined) return "unknown"
    const end = candle.time + higherMs
    for (; i < lower.length && lower[i].time < end; i++) {
      const b = lower[i]
      const hitStop = side === 1 ? b.low <= stop : b.high >= stop
      const hitTarget = side === 1 ? b.high >= target : b.low <= target
      if (hitStop && hitTarget) return "unknown"
      if (hitStop) return "stop"
      if (hitTarget) return "target"
    }
    return "unknown"
  }
}
