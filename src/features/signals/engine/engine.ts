import { INTERVAL_MS } from "@/types/market"
import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { closedCount } from "@/utils/candles"
import { explain } from "./explain"
import { blockingFailures, evaluateFilters } from "./filters"
import { initIndicators, minReadyBars, pushIndicators } from "./indicators"
import type { IndicatorState } from "./indicators"
import { stepSignal } from "./lifecycle"
import type { IntrabarResolver } from "./lifecycle"
import { buildMtfSeries, contextCloseTime, mtfAt } from "./mtf"
import type { ContextSeries } from "./mtf"
import { detectPatterns } from "./patterns"
import { ENGINE_VERSION } from "./presets"
import { barsPerDay, resolveAssetProfile, resolveTick } from "./profiles"
import type { AssetProfile, TickInfo } from "./profiles"
import { detectRegime } from "./regime"
import { buildTradePlan } from "./risk"
import { scoreBar } from "./scoring"
import { isFirstBarOfDay } from "./sessions"
import { detectSetups } from "./strategies"
import { initStructure, pushStructure } from "./structure"
import type { StructureState } from "./structure"
import { TIMEFRAMES } from "./timeframes"
import type { TimeframeProfile } from "./timeframes"
import { validationMarket, validationRank, validationStatus } from "./validation"
import type {
  ContextInterval,
  CostModel,
  EngineConfig,
  FilterResult,
  IndicatorSnapshot,
  MtfContext,
  Pattern,
  Regime,
  ScoreResult,
  Setup,
  Side,
  StatusChange,
  StructureSnapshot,
  TrackedSignal,
  TradePlan,
  ValidationStatus,
} from "./types"
import { TERMINAL_STATUSES } from "./types"

const RECENT_BARS = 6
/** Celah data di N candle terakhir menahan sinyal baru. */
const GAP_MEMORY_BARS = 20
/** Gap saham sebesar ini dianggap dugaan aksi korporasi. */
const CORPORATE_GAP_PCT = 25

export interface EngineState {
  bar: number
  indicators: IndicatorState
  structure: StructureState
  recent: OHLCV[]
  recentEmaFast: number[]
  recentEmaMid: number[]
  /** Sinyal yang menunggu entry atau aktif. */
  open: TrackedSignal[]
  lastEntryBar: { long: number | null; short: number | null }
  lastWarningBar: number | null
  lastGapBar: number | null
  corporateActionBar: number | null
}

export function initEngineState(tf: TimeframeProfile): EngineState {
  return {
    bar: 0,
    indicators: initIndicators(tf.indicators),
    structure: initStructure(tf.pivotStrength),
    recent: [],
    recentEmaFast: [],
    recentEmaMid: [],
    open: [],
    lastEntryBar: { long: null, short: null },
    lastWarningBar: null,
    lastGapBar: null,
    corporateActionBar: null,
  }
}

/** Salinan dalam untuk preview candle berjalan (state asli tidak boleh berubah). */
export const cloneEngineState = (s: EngineState): EngineState => structuredClone(s)

export interface StepContext {
  interval: MarketInterval
  tf: TimeframeProfile
  profile: AssetProfile
  config: EngineConfig
  costs: CostModel
  mtf: MtfContext
  tickFor: (price: number) => TickInfo
  status: "CONFIRMED" | "DEVELOPING"
  spreadPct: number | null
  intrabar?: IntrabarResolver
}

export interface Candidate {
  setup: Setup
  plan: TradePlan | null
  filters: FilterResult[]
  validation: ValidationStatus
  passed: boolean
}

export interface Evaluation {
  time: number
  closeTime: number
  price: number
  ready: boolean
  snapshot: IndicatorSnapshot
  structure: StructureSnapshot
  patterns: Pattern[]
  regime: Regime
  mtf: MtfContext
  score: ScoreResult
  candidates: Candidate[]
  /** Sinyal baru di candle ini (entry atau peringatan). */
  signal: TrackedSignal | null
  /** Perubahan status sinyal lama di candle ini. */
  transitions: { signal: TrackedSignal; change: StatusChange }[]
}

const sideKey = (d: Side) => (d === 1 ? "long" : "short")

function pushRecent(state: EngineState, c: OHLCV, s: IndicatorSnapshot) {
  state.recent.push(c)
  state.recentEmaFast.push(s.emaFast)
  state.recentEmaMid.push(s.emaMid)
  if (state.recent.length > RECENT_BARS) {
    state.recent.shift()
    state.recentEmaFast.shift()
    state.recentEmaMid.shift()
  }
}

/**
 * Proses satu candle CLOSE (atau candle berjalan untuk preview, di salinan
 * state). State diubah di tempat. Dipakai identik oleh histori, realtime,
 * preview, server (riwayat sinyal), dan backtest.
 */
export function step(state: EngineState, c: OHLCV, ctx: StepContext): Evaluation {
  const { tf, profile, config, interval } = ctx
  const ms = INTERVAL_MS[interval]
  const prev = state.recent.at(-1) ?? null
  state.bar++
  const bar = state.bar

  if (prev) {
    const dt = c.time - prev.time
    const gap = profile.trades24x7
      ? dt > ms
      : ms >= 86_400_000
        ? dt > (ms >= 7 * 86_400_000 ? 14 : 5) * 86_400_000
        : false
    if (gap) state.lastGapBar = bar
  }

  const s = pushIndicators(state.indicators, c)
  const structure = pushStructure(state.structure, c, s.rsi, s.atr, ms)
  const patterns = detectPatterns([...state.recent.slice(-2), c], s.atr, s.donHigh, s.donLow)
  const regime = detectRegime(s, structure, prev?.close ?? null, profile)
  if (profile.assetClass === "STOCK" && prev && prev.close > 0)
    if (Math.abs(c.open / prev.close - 1) * 100 >= CORPORATE_GAP_PCT) state.corporateActionBar = bar
  const score = scoreBar({ candle: c, s, structure, patterns, regime, mtf: ctx.mtf })

  // 1. Siklus hidup sinyal lama — sinyal dari candle ini baru diproses di candle berikutnya.
  const transitions: Evaluation["transitions"] = []
  for (const sig of state.open) {
    const changes = stepSignal(sig, { candle: c, atr: s.atr, bar, costs: ctx.costs, intrabar: ctx.intrabar })
    for (const change of changes) transitions.push({ signal: sig, change })
  }
  state.open = state.open.filter((x) => !TERMINAL_STATUSES.has(x.status))

  const ready = state.indicators.count >= minReadyBars(tf.indicators) && s.atr > 0
  const candidates: Candidate[] = []
  let signal: TrackedSignal | null = null

  if (ready) {
    const setups = detectSetups(
      {
        candle: c,
        recent: state.recent,
        recentEmaFast: state.recentEmaFast,
        recentEmaMid: state.recentEmaMid,
        s,
        structure,
        patterns,
        regime,
        minBreakoutRvol: config.minBreakoutRvol,
        minTrendEr: config.minTrendEr,
      },
      config.strategies,
      [1, -1]
    ).map((x) => {
      const override = config.exitOverrides?.[x.strategy]
      return override ? { ...x, exit: { ...x.exit, ...override } } : x
    })
    const firstBarOfSession =
      profile.session !== null && ms < 86_400_000 && isFirstBarOfDay(profile.session, prev?.time ?? null, c.time)
    const dailyTurnover = s.avgQuoteVolume * barsPerDay(profile, ms)

    for (const setup of setups) {
      const d = setup.side
      const validation = validationStatus(validationMarket(profile.venue), interval, setup.strategy, d)
      const plan = buildTradePlan({
        setup,
        close: c.close,
        atr: s.atr,
        structure,
        costs: ctx.costs,
        tick: ctx.tickFor(c.close),
        expiryBars: tf.expiryBars,
        horizon: tf.horizon,
        delayBars: config.executionDelayBars ?? 0,
      })
      if (!plan) {
        candidates.push({ setup, plan, filters: [], validation, passed: false })
        continue
      }
      const warningOnly = d === -1 && !(profile.shortable && config.allowShort)
      const lastSame = warningOnly ? state.lastWarningBar : state.lastEntryBar[sideKey(d)]
      const lastOpp = state.lastEntryBar[sideKey((-d) as Side)]
      const filters = evaluateFilters({
        candle: c,
        setup,
        plan,
        s,
        structure,
        regime,
        mtf: ctx.mtf,
        score,
        config,
        tf,
        validation,
        dailyTurnover,
        minDailyTurnover: profile.minDailyTurnover,
        spreadPct: ctx.spreadPct,
        barsSinceSame: lastSame === null ? null : bar - lastSame,
        barsSinceOpposite: lastOpp === null ? null : bar - lastOpp,
        hasOpenSameSide: !warningOnly && state.open.some((x) => x.side === d),
        recentGap: state.lastGapBar !== null && bar - state.lastGapBar <= GAP_MEMORY_BARS,
        firstBarOfSession,
        barsSinceCorporateAction: state.corporateActionBar === null ? null : bar - state.corporateActionBar,
      })
      const skip = config.skipFilters
      const blocking = blockingFailures(filters).filter((x) => !skip?.includes(x.id))
      candidates.push({ setup, plan, filters, validation, passed: blocking.length === 0 })
    }

    // Paling banyak satu sinyal per candle: validasi terbaik, lalu skor searah tertinggi.
    // Tanpa gerbang validasi (riset/backtest) urutan validasi TIDAK dipakai: status
    // berasal dari hasil test, jadi memakainya di backtest = bocoran data test.
    const passing = candidates.filter((x) => x.passed && x.plan)
    passing.sort((a, b) => {
      const v = config.validationGate ? validationRank(b.validation) - validationRank(a.validation) : 0
      if (v !== 0) return v
      const sa = a.setup.side === 1 ? score.directional : 100 - score.directional
      const sb = b.setup.side === 1 ? score.directional : 100 - score.directional
      return sb - sa
    })
    const best = passing.at(0)
    if (best) {
      const d = best.setup.side
      const warningOnly = d === -1 && !(profile.shortable && config.allowShort)
      const kind = warningOnly ? "BEARISH_WARNING" : d === 1 ? "LONG_ENTRY" : "SHORT_ENTRY"
      const closeTime = contextCloseTime(interval, c.time)
      const explanation = explain({
        side: d,
        s,
        structure,
        patterns,
        regime,
        mtf: ctx.mtf,
        score,
        plan: best.plan,
        filters: best.filters,
      })
      signal = {
        id: `${kind}:${best.setup.strategy}:${c.time}`,
        kind,
        side: d,
        strategy: best.setup.strategy,
        status: ctx.status,
        history: [{ status: ctx.status, time: closeTime, price: c.close, reason: "Semua syarat terpenuhi saat candle close" }],
        time: c.time,
        confirmedAt: closeTime,
        price: c.close,
        score,
        regime,
        mtf: ctx.mtf,
        snapshot: s,
        structure: {
          swingBias: structure.swingBias,
          trend: structure.trend,
          support: structure.support,
          resistance: structure.resistance,
        },
        plan: best.plan,
        exitPolicy: warningOnly ? null : best.setup.exit,
        filters: best.filters,
        evidence: [...best.setup.evidence, ...explanation.evidence],
        risks: explanation.risks,
        invalidationText: explanation.invalidation,
        alsoMatched: passing
          .slice(1)
          .filter((x) => x.setup.side === d)
          .map((x) => x.setup.strategy),
        validation: best.validation,
        engineVersion: ENGINE_VERSION,
        bar,
        entry: null,
        stop: null,
        extreme: null,
        remaining: 1,
        exits: [],
        mfeR: 0,
        maeR: 0,
        outcome: null,
      }
      if (warningOnly) state.lastWarningBar = bar
      else {
        state.lastEntryBar[sideKey(d)] = bar
        state.open.push(signal)
      }
    }
  }

  pushRecent(state, c, s)
  return {
    time: c.time,
    closeTime: contextCloseTime(interval, c.time),
    price: c.close,
    ready,
    snapshot: s,
    structure,
    patterns,
    regime,
    mtf: ctx.mtf,
    score,
    candidates,
    signal,
    transitions,
  }
}

// ── Sesi: histori + realtime untuk satu simbol & timeframe ─────────────────

export interface SessionInput {
  candles: OHLCV[]
  interval: MarketInterval
  source: CandleSource | null
  exchange: string
  symbol: string
  /** Candle timeframe konteks; "1M" diisi candle HARIAN (dirakit jadi bulanan). */
  context: Partial<Record<ContextInterval, OHLCV[]>>
  config: EngineConfig
  costs?: CostModel
  spreadPct?: number | null
  exchangeTick?: number | null
  intrabar?: IntrabarResolver
  /** Riset saja: anggap instrumen bisa di-short (mengukur nilai peringatan bearish saham). */
  assumeShortable?: boolean
}

export interface Correction {
  signalId: string
  /** Waktu (ms) koreksi terdeteksi. */
  detectedAt: number
  kind: "REMOVED" | "ADDED" | "CHANGED"
  detail: string
}

export interface SignalSession {
  key: string
  config: EngineConfig
  interval: MarketInterval
  /** false = dihitung sebelum data konteks tersedia → dihitung ulang saat tersedia. */
  hasContext: boolean
  state: EngineState
  lastCandle: OHLCV | null
  /** Candle close yang sudah diproses — pembanding untuk mendeteksi koreksi data. */
  processed: OHLCV[]
  /** Semua sinyal (entry & peringatan) berurutan waktu, termasuk yang sudah selesai. */
  signals: TrackedSignal[]
  evaluation: Evaluation | null
  corrections: Correction[]
  profile: AssetProfile
}

export const sessionKey = (input: Pick<SessionInput, "exchange" | "symbol" | "interval">) =>
  `${input.exchange}:${input.symbol}:${input.interval}`

const sameCandle = (a: OHLCV, b: OHLCV) =>
  a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume

function lowerBound(candles: OHLCV[], time: number): number {
  let lo = 0
  let hi = candles.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (candles[mid].time < time) lo = mid + 1
    else hi = mid
  }
  return lo
}

/**
 * Index candle berikutnya yang perlu diproses, atau -1 bila candle yang SUDAH
 * diproses berubah, hilang, atau disisipi (koreksi data exchange). Seluruh
 * bagian yang tumpang tindih dibandingkan, bukan hanya candle terakhir.
 */
function resumeIndex(session: SignalSession, closed: OHLCV[]): number {
  const seen = session.processed
  if (seen.length === 0) return 0
  if (closed.length === 0) return -1
  let i = 0
  let j = 0
  if (closed[0].time > seen[0].time) j = lowerBound(seen, closed[0].time)
  else if (closed[0].time < seen[0].time) i = lowerBound(closed, seen[0].time)
  for (; j < seen.length; i++, j++) {
    const a = closed.at(i)
    if (!a || a.time !== seen[j].time || !sameCandle(a, seen[j])) return -1
  }
  return i
}

export interface Runtime {
  tf: TimeframeProfile
  profile: AssetProfile
  costs: CostModel
  series: ContextSeries
  tickFor: (price: number) => TickInfo
}

export function buildRuntime(input: SessionInput): Runtime {
  const tf = TIMEFRAMES[input.interval]
  const base = resolveAssetProfile(input.exchange, input.symbol, input.source)
  const profile = input.assumeShortable ? { ...base, shortable: true } : base
  const context = { ...input.context }
  // Tren bulanan untuk chart 1D dirakit dari candle harian chart itu sendiri.
  if (tf.major === "1M" && !context["1M"] && input.interval === "1d") context["1M"] = input.candles
  const inferred = resolveTick(profile, input.candles, input.candles.at(-1)?.close ?? 0, input.exchangeTick)
  return {
    tf,
    profile,
    costs: input.costs ?? profile.costs,
    series: buildMtfSeries(input.interval, context),
    tickFor: (price) =>
      inferred.source === "rule" && profile.tickRule ? { size: profile.tickRule(price), source: "rule" } : inferred,
  }
}

function contextFor(rt: Runtime, input: SessionInput, closeTime: number, status: StepContext["status"]): StepContext {
  return {
    interval: input.interval,
    tf: rt.tf,
    profile: rt.profile,
    config: input.config,
    costs: rt.costs,
    mtf: mtfAt(input.interval, rt.series, closeTime),
    tickFor: rt.tickFor,
    status,
    spreadPct: input.spreadPct ?? null,
    intrabar: input.intrabar,
  }
}

/**
 * Candle realtime terbaru menunggu candle konteks yang tutup bersamaan, supaya
 * hasil realtime sama dengan hasil setelah reload.
 */
function contextPending(rt: Runtime, closeTime: number): boolean {
  if (rt.profile.assetClass === "STOCK") return false
  for (const [ci, points] of [
    [rt.tf.confirmation, rt.series.confirmation],
    [rt.tf.major, rt.series.major],
  ] as const) {
    if (!ci || !points || points.length === 0 || ci === "1M") continue
    const last = points.at(-1)!
    if (last.closeTime < closeTime && closeTime - last.closeTime >= INTERVAL_MS[ci]) return true
  }
  return false
}

function newSession(input: SessionInput, rt: Runtime, hasContext: boolean): SignalSession {
  return {
    key: sessionKey(input),
    config: input.config,
    interval: input.interval,
    hasContext,
    state: initEngineState(rt.tf),
    lastCandle: null,
    processed: [],
    signals: [],
    evaluation: null,
    corrections: [],
    profile: rt.profile,
  }
}

/** Gabungkan sinyal lama dan baru; sinyal yang hilang karena koreksi data tidak dihapus diam-diam. */
function reconcile(previous: SignalSession, next: SignalSession, now: number): SignalSession {
  const lastTime = previous.lastCandle?.time ?? -Infinity
  const firstTime = next.signals.at(0)?.time ?? Infinity
  const nextIds = new Set(next.signals.map((s) => s.id))
  const prevIds = new Set(previous.signals.map((s) => s.id))
  const corrections: Correction[] = [...previous.corrections]
  const kept: TrackedSignal[] = []
  for (const old of previous.signals) {
    if (nextIds.has(old.id) || old.time < firstTime) continue
    corrections.push({
      signalId: old.id,
      detectedAt: now,
      kind: "REMOVED",
      detail: "Data candle dikoreksi sumber; sinyal tidak muncul lagi dengan data baru",
    })
    kept.push({
      ...old,
      status: "CANCELLED",
      history: [...old.history, { status: "CANCELLED", time: now, price: old.price, reason: "Dibatalkan: data exchange dikoreksi" }],
    })
  }
  for (const s of next.signals)
    if (!prevIds.has(s.id) && s.time <= lastTime)
      corrections.push({ signalId: s.id, detectedAt: now, kind: "ADDED", detail: "Muncul setelah data candle dikoreksi" })
  const signals = [...next.signals, ...kept].sort((a, b) => a.time - b.time)
  return { ...next, signals, corrections }
}

/**
 * Majukan sesi dengan data terbaru. Candle yang sudah diproses tidak dihitung
 * ulang, jadi sinyal terkonfirmasi tidak berubah. Kalau candle lama berubah
 * (koreksi data), sesi dihitung ulang dan perbedaannya dicatat sebagai koreksi.
 */
export function advanceSession(
  previous: SignalSession | null,
  input: SessionInput,
  now = Date.now()
): { session: SignalSession; preview: Evaluation | null; runtime: Runtime } {
  const rt = buildRuntime(input)
  const ms = INTERVAL_MS[input.interval]
  const closed = input.candles.slice(0, closedCount(input.candles))
  const hasContext = Boolean(rt.series.confirmation?.length || rt.series.major?.length)
  const key = sessionKey(input)

  const compatible =
    previous &&
    previous.key === key &&
    previous.config === input.config &&
    (previous.hasContext || !hasContext)
  let session = compatible ? previous : newSession(input, rt, hasContext)
  let start = resumeIndex(session, closed)
  let corrected = false
  if (start < 0) {
    corrected = true
    session = newSession(input, rt, hasContext)
    start = 0
  }

  // Sesi lama tidak boleh berubah (React bisa memanggil ulang): kerjakan di salinan.
  const fresh = start === 0 && !session.lastCandle
  const state = fresh || start >= closed.length ? session.state : cloneEngineState(session.state)
  let { evaluation, lastCandle } = session
  let processedUntil = start
  const byId = new Map(session.signals.map((s) => [s.id, s]))
  let changed = false
  let pending = false
  for (let i = start; i < closed.length; i++) {
    const closeTime = closed[i].time + ms
    if (i === closed.length - 1 && contextPending(rt, closeTime)) {
      pending = true
      break
    }
    const ev = step(state, closed[i], contextFor(rt, input, closeTime, "CONFIRMED"))
    evaluation = ev
    lastCandle = closed[i]
    processedUntil = i + 1
    changed = true
    if (ev.signal) byId.set(ev.signal.id, ev.signal)
    for (const t of ev.transitions) byId.set(t.signal.id, t.signal)
  }
  // Sinyal terbuka di state hasil salinan adalah objek baru — ganti referensinya.
  for (const sig of state.open) byId.set(sig.id, sig)

  if (changed)
    session = {
      ...session,
      state,
      evaluation,
      lastCandle,
      processed: closed.slice(0, processedUntil),
      signals: [...byId.values()].sort((a, b) => a.time - b.time),
    }
  if (corrected && compatible) session = reconcile(previous, session, now)

  const running = input.candles.at(-1)
  let preview: Evaluation | null = null
  if (!pending && running && input.candles.length > closed.length) {
    const copy = cloneEngineState(session.state)
    preview = step(copy, running, contextFor(rt, input, running.time + ms, "DEVELOPING"))
  }
  return { session, preview, runtime: rt }
}

/**
 * Jalankan engine dari awal atas seluruh histori tanpa salinan state —
 * dipakai backtest & server. Hasilnya identik dengan advanceSession.
 */
export function runHistory(input: SessionInput): {
  signals: TrackedSignal[]
  evaluations: Evaluation[] | null
  runtime: Runtime
  state: EngineState
} {
  const rt = buildRuntime(input)
  const ms = INTERVAL_MS[input.interval]
  const closed = input.candles.slice(0, closedCount(input.candles))
  const state = initEngineState(rt.tf)
  const signals: TrackedSignal[] = []
  for (const c of closed) {
    const ev = step(state, c, contextFor(rt, input, c.time + ms, "CONFIRMED"))
    if (ev.signal) signals.push(ev.signal)
  }
  return { signals, evaluations: null, runtime: rt, state }
}

const BURN_IN_BARS = 500
const MAX_STABLE_BARS = 1000
const MIN_STABLE_BARS = 300

/**
 * Candle pertama yang sinyalnya aman ditampilkan. Di awal window engine belum
 * tahu sinyal/cooldown sebelumnya, jadi ujung kiri bisa beda setelah reload;
 * test "reload window" di engine.test.ts mengukur ini.
 */
export function stableSince(candles: OHLCV[]): number | null {
  const bars = Math.min(MAX_STABLE_BARS, Math.max(MIN_STABLE_BARS, candles.length - BURN_IN_BARS))
  return candles.at(-bars)?.time ?? candles.at(0)?.time ?? null
}
