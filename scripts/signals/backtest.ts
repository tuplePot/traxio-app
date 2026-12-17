/**
 * Riset & validasi engine sinyal v2 — reproduksi: lihat docs/BACKTESTING.md.
 *
 *   bun scripts/signals/download.ts      (sekali, isi .cache/signals)
 *   bun scripts/signals/backtest.ts      (± 10–15 menit)
 *
 * Menulis:
 *   docs/backtest-results.md                          tabel hasil lengkap
 *   src/features/signals/engine/validation-data.ts    status validasi per strategi
 *
 * Aturan (ditetapkan SEBELUM melihat data uji):
 * - Split kronologis per aset. Engine berjalan kontinu di seluruh histori
 *   (kausal), trade masuk split menurut waktu sinyal.
 * - Pemilihan apa pun (parameter, strategi yang dipakai) hanya dari train
 *   (+ validation). Data test hanya boleh MENURUNKAN status, tidak menaikkan.
 */
import { writeFileSync } from "node:fs"
import { INTERVAL_MS } from "../../src/types/market"
import type { CandleSource, MarketInterval } from "../../src/types/market"
import type { OHLCV } from "../../src/types/trading"
import { closedCount } from "../../src/utils/candles"
import { step as v1Step, INITIAL_STATE as V1_INIT } from "../../src/features/signals/baseline/engine"
import { HIGHER_TIMEFRAME as V1_HTF, buildHtfTrend, htfTrendAt } from "../../src/features/signals/baseline/htf"
import { PRESETS as V1_PRESETS } from "../../src/features/signals/baseline/presets"
import { buildRuntime, initEngineState, step } from "../../src/features/signals/engine/engine"
import type { SessionInput } from "../../src/features/signals/engine/engine"
import { mtfAt } from "../../src/features/signals/engine/mtf"
import { ENGINE_VERSION, RESEARCH_CONFIG } from "../../src/features/signals/engine/presets"
import { ALL_STRATEGIES } from "../../src/features/signals/engine/strategies"
import type { ContextInterval, EngineConfig, ExitPolicy, FilterId, ScoreComponent, StrategyId, ValidationRecord, ValidationStatus } from "../../src/features/signals/engine/types"
import { computeMetrics, seededRandom, spearman } from "../../src/features/signals/backtest/metrics"
import type { Metrics } from "../../src/features/signals/backtest/metrics"
import { backtestEngine, intrabarFromLower, simulateEntries } from "../../src/features/signals/backtest/simulate"
import type { ExternalEntry, TradeRecord } from "../../src/features/signals/backtest/simulate"
import { CRYPTO, IDX_STOCKS, US_STOCKS, aggregate, loadCrypto, loadStock } from "./data"

type Split = "train" | "validation" | "test"
type Rec = TradeRecord & { split: Split; venue: string; run: string }

const QUICK = process.argv.includes("--quick")
const t0 = Date.now()
const log = (m: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`)

// ── Split ────────────────────────────────────────────────────────────────────

interface Bounds {
  train: number
  validation: number
  label: string
}
const B = (train: [number, number], validation: [number, number], label: string): Bounds => ({
  train: Date.UTC(train[0], train[1], 1),
  validation: Date.UTC(validation[0], validation[1], 1),
  label,
})
const CRYPTO_SPLIT = B([2023, 6], [2025, 0], "train ≤ 2023-06 · validation 2023-07–2024-12 · test 2025-01–2026-12")
const CRYPTO_5M_SPLIT = B([2025, 0], [2025, 6], "train 2024 · validation 2025-H1 · test 2025-07–2026-12")
const CRYPTO_1M_SPLIT = B([2026, 9], [2026, 10], "train 2026-09 · validation 2026-10 · test 2026-11–12")
const STOCK_DAILY_SPLIT = B([2019, 0], [2022, 0], "train ≤ 2018 · validation 2019–2021 · test 2022–2026")
const STOCK_INTRADAY_SPLIT = B([2025, 8], [2026, 2], "train ≤ 2025-08 · validation 2025-09–2026-02 · test 2026-03–12")

const splitOf = (b: Bounds, t: number): Split => (t < b.train ? "train" : t < b.validation ? "validation" : "test")

// ── Dataset ──────────────────────────────────────────────────────────────────

interface Frame {
  interval: MarketInterval
  candles: OHLCV[]
  bounds: Bounds
}

interface Dataset {
  asset: string
  exchange: string
  symbol: string
  venue: "CRYPTO" | "IDX" | "US"
  source: CandleSource
  frames: Frame[]
  context: Partial<Record<ContextInterval, OHLCV[]>>
  /** Candle kecil untuk urutan stop/target di dalam candle besar. */
  lower: OHLCV[] | null
  lowerMs: number
}

function cryptoDataset(sym: string): Dataset {
  const c15 = loadCrypto(sym, "15m")
  const daily = loadCrypto(sym, "1d")
  const tf = (iv: MarketInterval) => aggregate(c15, iv)
  const h1 = tf("1h")
  const h4 = tf("4h")
  const weekly = aggregate(daily, "1w")
  const frames: Frame[] = [
    { interval: "15m", candles: c15, bounds: CRYPTO_SPLIT },
    { interval: "30m", candles: tf("30m"), bounds: CRYPTO_SPLIT },
    { interval: "1h", candles: h1, bounds: CRYPTO_SPLIT },
    { interval: "4h", candles: h4, bounds: CRYPTO_SPLIT },
    { interval: "1d", candles: daily, bounds: CRYPTO_SPLIT },
    { interval: "1w", candles: weekly, bounds: CRYPTO_SPLIT },
  ]
  if (["BTC", "ETH", "SOL"].includes(sym)) {
    frames.unshift({ interval: "5m", candles: loadCrypto(sym, "5m"), bounds: CRYPTO_5M_SPLIT })
    frames.unshift({ interval: "1m", candles: loadCrypto(sym, "1m"), bounds: CRYPTO_1M_SPLIT })
  }
  return {
    asset: sym,
    exchange: "BINANCE",
    symbol: `${sym}USDT`,
    venue: "CRYPTO",
    source: "binance",
    frames: QUICK ? frames.filter((f) => f.interval === "4h" || f.interval === "1d") : frames,
    context: {
      "5m": frames.find((f) => f.interval === "5m")?.candles,
      "15m": c15,
      "1h": h1,
      "4h": h4,
      "1d": daily,
      "1w": weekly,
      "1M": daily,
    },
    lower: c15,
    lowerMs: INTERVAL_MS["15m"],
  }
}

async function stockDataset(sym: string, venue: "IDX" | "US"): Promise<Dataset | null> {
  const daily = await loadStock(sym, venue, "1d")
  const hourly = await loadStock(sym, venue, "60m").catch(() => [])
  if (daily.length < 500) return null
  const h4 = aggregate(hourly, "4h")
  const weekly = aggregate(daily, "1w")
  return {
    asset: sym,
    exchange: venue === "IDX" ? "IDX" : "NASDAQ",
    symbol: sym,
    venue,
    source: "yahoo",
    frames: [
      ...(hourly.length > 500
        ? [
            { interval: "1h" as const, candles: hourly, bounds: STOCK_INTRADAY_SPLIT },
            { interval: "4h" as const, candles: h4, bounds: STOCK_INTRADAY_SPLIT },
          ]
        : []),
      { interval: "1d", candles: daily, bounds: STOCK_DAILY_SPLIT },
      { interval: "1w", candles: weekly, bounds: STOCK_DAILY_SPLIT },
    ],
    context: { "1h": hourly, "4h": h4, "1d": daily, "1w": weekly, "1M": daily },
    lower: hourly.length ? hourly : null,
    lowerMs: INTERVAL_MS["1h"],
  }
}

/** Bulan-aset per split (penyebut frekuensi sinyal). */
const exposure = new Map<string, number>()
function addExposure(venue: string, interval: MarketInterval, f: Frame) {
  const warm = f.candles[Math.min(f.candles.length - 1, 250)]?.time ?? 0
  const end = f.candles.at(-1)?.time ?? 0
  const ranges: [Split, number, number][] = [
    ["train", warm, Math.min(end, f.bounds.train)],
    ["validation", Math.max(warm, f.bounds.train), Math.min(end, f.bounds.validation)],
    ["test", Math.max(warm, f.bounds.validation), end],
  ]
  for (const [split, a, b] of ranges) {
    const k = `${venue}:${interval}:${split}`
    exposure.set(k, (exposure.get(k) ?? 0) + Math.max(0, (b - a) / (30.44 * 86_400_000)))
  }
}

// ── Runner ───────────────────────────────────────────────────────────────────

const records: Rec[] = []

function input(ds: Dataset, f: Frame, config: EngineConfig, perp = false): SessionInput {
  const intrabar = ds.lower && INTERVAL_MS[f.interval] > ds.lowerMs ? intrabarFromLower(ds.lower, INTERVAL_MS[f.interval]) : undefined
  return {
    candles: f.candles,
    interval: f.interval,
    source: perp ? "binance-futures" : ds.source,
    exchange: ds.exchange,
    symbol: perp ? `${ds.symbol}.P` : ds.symbol,
    context: ds.context,
    config,
    intrabar,
  }
}

function tag(rs: TradeRecord[], ds: Dataset, f: Frame, run: string): Rec[] {
  return rs.map((r) => ({ ...r, split: splitOf(f.bounds, r.signalTime), venue: ds.venue, run }))
}

const TRAIL_5: ExitPolicy = { trailAtr: 5, targetsR: [1.5, 3, 5], scaleOut: [0, 0, 0], maxBars: null, breakevenR: null }

/** Engine v1 (baseline) → entry BUY → dieksekusi dengan aturan yang sama. */
function runV1(ds: Dataset, f: Frame): TradeRecord[] {
  const htfInterval = V1_HTF[f.interval]
  if (!htfInterval) return []
  const htfCandles = ds.context[htfInterval] ?? []
  const config = V1_PRESETS.balanced
  const points = buildHtfTrend(htfCandles, htfInterval, config)
  const ms = INTERVAL_MS[f.interval]
  const closed = f.candles.slice(0, closedCount(f.candles))
  let state = V1_INIT
  const entries: ExternalEntry[] = []
  for (let i = 0; i < closed.length; i++) {
    const r = v1Step(state, closed[i], htfTrendAt(points, closed[i].time + ms), config)
    state = r.state
    const s = r.evaluation.signal
    if (s?.type === "BUY" && s.stopLoss !== null)
      entries.push({ index: i, side: 1, stop: s.stopLoss, invalidation: s.snapshot.breakoutHigh, exit: TRAIL_5 })
  }
  return simulateEntries({
    candles: closed,
    interval: f.interval,
    exchange: ds.exchange,
    symbol: ds.symbol,
    asset: ds.asset,
    entries,
    intrabar: ds.lower && ms > ds.lowerMs ? intrabarFromLower(ds.lower, ms) : undefined,
  })
}

const ALL_FILTERS: FilterId[] = [
  "data_quality", "liquidity", "spread", "abnormal", "volatility", "chop", "htf_conflict", "score", "momentum",
  "overextended", "volume", "fake_breakout", "room", "cost", "cooldown", "flip", "session", "corporate_action", "validation",
]
const RAW_CONFIG: EngineConfig = { ...RESEARCH_CONFIG, skipFilters: ALL_FILTERS }
const ABLATE: FilterId[] = ["liquidity", "abnormal", "volatility", "chop", "htf_conflict", "score", "momentum", "overextended", "volume", "fake_breakout", "room", "cost", "cooldown", "flip"]
const TREND_STRATS: StrategyId[] = ["TREND_BREAKOUT", "TREND_PULLBACK", "SQUEEZE_BREAKOUT", "MOMENTUM", "SR_RETEST"]
const GRID = [3, 4, 5, 6].flatMap((trail) => [50, 60, 70].map((score) => ({ trail, score })))
const gridConfig = (g: { trail: number; score: number }): EngineConfig => ({
  ...RESEARCH_CONFIG,
  minDirectionalScore: g.score,
  exitOverrides: Object.fromEntries(TREND_STRATS.map((s) => [s, { trailAtr: g.trail }])),
})

// Data kalibrasi skor per candle.
interface BarRow {
  venue: string
  interval: MarketInterval
  split: Split
  directional: number
  parts: Record<ScoreComponent, number>
  fwd: number
  label: number
}
const barRows: BarRow[] = []
/** Label "peluang long" per candle (TP +2 ATR sebelum SL −1 ATR dalam 20 candle). */
const opportunity = new Map<string, Map<number, number>>()

function forwardLabels(candles: OHLCV[], atrs: number[], i: number, up: number, down: number, horizon: number): number {
  const entry = candles.at(i + 1)?.open
  const atr = atrs[i]
  if (entry === undefined || !(atr > 0)) return NaN
  for (let j = i + 1; j < Math.min(candles.length, i + 1 + horizon); j++) {
    const hitDown = candles[j].low <= entry - down * atr
    const hitUp = candles[j].high >= entry + up * atr
    if (hitDown) return -1
    if (hitUp) return 1
  }
  return 0
}

function collectBars(ds: Dataset, f: Frame) {
  const inp = input(ds, f, RESEARCH_CONFIG)
  const rt = buildRuntime(inp)
  const state = initEngineState(rt.tf)
  const ms = INTERVAL_MS[f.interval]
  const closed = f.candles.slice(0, closedCount(f.candles))
  const evs: { directional: number; parts: Record<ScoreComponent, number>; atr: number; ready: boolean }[] = []
  for (const c of closed) {
    const ev = step(state, c, {
      interval: f.interval,
      tf: rt.tf,
      profile: rt.profile,
      config: RESEARCH_CONFIG,
      costs: rt.costs,
      mtf: mtfAt(f.interval, rt.series, c.time + ms),
      tickFor: rt.tickFor,
      status: "CONFIRMED",
      spreadPct: null,
    })
    const parts = {} as Record<ScoreComponent, number>
    for (const k of Object.keys(ev.score.bullParts) as ScoreComponent[]) parts[k] = ev.score.bullParts[k] - ev.score.bearParts[k]
    evs.push({ directional: ev.score.directional, parts, atr: ev.snapshot.atr, ready: ev.ready })
  }
  const atrs = evs.map((e) => e.atr)
  const opp = new Map<number, number>()
  for (let i = 0; i < closed.length - 21; i++) {
    if (!evs[i].ready) continue
    opp.set(closed[i].time, forwardLabels(closed, atrs, i, 2, 1, 20))
    const exit = closed[i + 12]
    const entry = closed[i + 1]
    barRows.push({
      venue: ds.venue,
      interval: f.interval,
      split: splitOf(f.bounds, closed[i].time),
      directional: evs[i].directional,
      parts: evs[i].parts,
      fwd: (exit.close - entry.open) / atrs[i],
      label: forwardLabels(closed, atrs, i, 1.5, 1.5, 24),
    })
  }
  opportunity.set(`${ds.venue}:${ds.asset}:${f.interval}`, opp)
}

const buyHold: { venue: string; interval: MarketInterval; asset: string; returnPct: number; maxDdPct: number }[] = []
function benchmarkBuyHold(ds: Dataset, f: Frame) {
  const test = f.candles.filter((c) => splitOf(f.bounds, c.time) === "test")
  if (test.length < 2) return
  let peak = test[0].close
  let dd = 0
  for (const c of test) {
    peak = Math.max(peak, c.close)
    dd = Math.max(dd, 1 - c.low / peak)
  }
  buyHold.push({ venue: ds.venue, interval: f.interval, asset: ds.asset, returnPct: (test.at(-1)!.close / test[0].open - 1) * 100, maxDdPct: dd * 100 })
}

const randomBench: { venue: string; interval: MarketInterval; means: number[]; strategy: number }[] = []
function benchmarkRandom(ds: Dataset, f: Frame, strategyTrades: Rec[]) {
  const closed = f.candles.slice(0, closedCount(f.candles))
  const testIdx: number[] = []
  closed.forEach((c, i) => {
    if (i > 300 && splitOf(f.bounds, c.time) === "test") testIdx.push(i)
  })
  const n = strategyTrades.length
  if (n < 3 || testIdx.length < 50) return
  const rnd = seededRandom(ds.asset.length * 1000 + INTERVAL_MS[f.interval] / 60_000)
  const means: number[] = []
  const reps = QUICK ? 30 : 200
  const intrabar = ds.lower && INTERVAL_MS[f.interval] > ds.lowerMs ? intrabarFromLower(ds.lower, INTERVAL_MS[f.interval]) : undefined
  for (let r = 0; r < reps; r++) {
    const picks = new Set<number>()
    while (picks.size < Math.min(n, testIdx.length)) picks.add(testIdx[Math.floor(rnd() * testIdx.length)])
    const entries: ExternalEntry[] = [...picks].sort((a, b) => a - b).map((index) => ({
      index,
      side: 1,
      stop: closed[index].close * 0.97,
      invalidation: 0,
      exit: TRAIL_5,
    }))
    // Stop 3 ATR seperti strategi tren: dihitung ulang di simulateEntries lewat ATR.
    const trades = simulateEntries({ candles: closed, interval: f.interval, exchange: ds.exchange, symbol: ds.symbol, asset: ds.asset, entries: withAtrStops(closed, entries), intrabar })
    const done = trades.filter((t) => t.netR !== null)
    if (done.length) means.push(done.reduce((a, t) => a + t.netR!, 0) / done.length)
  }
  randomBench.push({ venue: ds.venue, interval: f.interval, means, strategy: strategyTrades.reduce((a, t) => a + (t.netR ?? 0), 0) / n })
}

function withAtrStops(candles: OHLCV[], entries: ExternalEntry[]): ExternalEntry[] {
  // ATR14 Wilder sederhana untuk stop acak.
  const atr: number[] = []
  let value = NaN
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]
    const p = i > 0 ? candles[i - 1] : undefined
    const tr = p ? Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)) : c.high - c.low
    value = i < 14 ? (i === 0 ? tr : ((Number.isNaN(value) ? 0 : value) * i + tr) / (i + 1)) : value + (tr - value) / 14
    atr.push(value)
  }
  return entries.map((e) => ({ ...e, stop: candles[e.index].close - 3 * atr[e.index], invalidation: 0 }))
}

// ── Eksekusi riset ───────────────────────────────────────────────────────────

const datasets: (() => Promise<Dataset | null>)[] = [
  ...CRYPTO.slice(0, QUICK ? 3 : CRYPTO.length).map((s) => async () => cryptoDataset(s)),
  ...IDX_STOCKS.slice(0, QUICK ? 2 : IDX_STOCKS.length).map((s) => () => stockDataset(s, "IDX")),
  ...US_STOCKS.slice(0, QUICK ? 2 : US_STOCKS.length).map((s) => () => stockDataset(s, "US")),
]

for (const load of datasets) {
  const ds = await load()
  if (!ds) continue
  log(`${ds.venue}:${ds.asset} — ${ds.frames.map((f) => `${f.interval}(${f.candles.length})`).join(" ")}`)
  for (const f of ds.frames) {
    addExposure(ds.venue, f.interval, f)
    records.push(...tag(runV1(ds, f), ds, f, "v1"))
    const prod = tag(backtestEngine(input(ds, f, RESEARCH_CONFIG), ds.asset), ds, f, "v2")
    records.push(...prod)
    records.push(...tag(backtestEngine(input(ds, f, RAW_CONFIG), ds.asset), ds, f, "v2-raw"))
    if (ds.venue === "CRYPTO") {
      const perp = tag(backtestEngine(input(ds, f, RESEARCH_CONFIG, true), ds.asset), ds, f, "v2-perp")
      records.push(...perp.filter((r) => r.side === -1))
    } else {
      // Saham tidak bisa di-short di app: short hipotetis hanya untuk menilai peringatan bearish.
      const sim = tag(backtestEngine({ ...input(ds, f, RESEARCH_CONFIG), assumeShortable: true }, ds.asset), ds, f, "v2-shortsim")
      records.push(...sim.filter((r) => r.side === -1))
    }
    benchmarkBuyHold(ds, f)
    const intervalMs = INTERVAL_MS[f.interval]
    const heavy = intervalMs >= INTERVAL_MS["1h"] && f.interval !== "1w"
    if (heavy) {
      records.push(...tag(backtestEngine(input(ds, f, { ...RESEARCH_CONFIG, executionDelayBars: 1 }), ds.asset), ds, f, "v2-delay1"))
      const doubled = { ...input(ds, f, RESEARCH_CONFIG) }
      const rt = buildRuntime(doubled)
      const c = rt.costs
      doubled.costs = { buyFeePct: c.buyFeePct * 2, sellFeePct: c.sellFeePct * 2, slippagePct: c.slippagePct * 2, halfSpreadPct: c.halfSpreadPct === null ? null : c.halfSpreadPct * 2 }
      records.push(...tag(backtestEngine(doubled, ds.asset), ds, f, "v2-cost2x"))
      if (ds.venue === "CRYPTO" && !QUICK)
        for (const id of ABLATE)
          records.push(...tag(backtestEngine(input(ds, f, { ...RESEARCH_CONFIG, skipFilters: [id] }), ds.asset), ds, f, `ablate:${id}`))
      if (ds.venue === "CRYPTO" && (f.interval === "4h" || f.interval === "1d"))
        for (const g of GRID)
          records.push(...tag(backtestEngine(input(ds, f, gridConfig(g)), ds.asset), ds, f, `grid:${g.trail}:${g.score}`))
      if (f.interval === "4h" || f.interval === "1d" || f.interval === "1h") collectBars(ds, f)
      if (f.interval === "4h" || f.interval === "1d")
        benchmarkRandom(ds, f, prod.filter((r) => r.split === "test" && r.side === 1 && r.netR !== null))
    }
  }
}
log(`selesai simulasi: ${records.length} catatan`)

// ── Agregasi ─────────────────────────────────────────────────────────────────

const INTERVALS: MarketInterval[] = ["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"]
const VENUES = ["CRYPTO", "IDX", "US"] as const
const assetsOf = (rs: Rec[]) => new Set(rs.map((r) => r.asset)).size
const monthsOf = (venue: string, interval: string, splits: Split[]) =>
  splits.reduce((a, s) => a + (exposure.get(`${venue}:${interval}:${s}`) ?? 0), 0)

function metricsFor(rs: Rec[], venue: string, interval: string, splits: Split[]): Metrics {
  const assets = Math.max(1, assetsOf(rs))
  // exposure sudah dijumlah lintas aset → bagi rata.
  const months = monthsOf(venue, interval, splits) / Math.max(1, assets)
  return computeMetrics(rs, { assets, months: Math.max(1, months) })
}

const sel = (run: string, f: (r: Rec) => boolean = () => true) => records.filter((r) => r.run === run && f(r))
const isEntry = (r: Rec) => r.kind !== "BEARISH_WARNING"

const pct = (x: number, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : "–")
const num = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : x === Infinity ? "∞" : "–")
const sgn = (x: number, d = 2) => (Number.isFinite(x) ? `${x >= 0 ? "+" : ""}${x.toFixed(d)}` : "–")

function table(headers: string[], rows: (string | number)[][]): string {
  return [`| ${headers.join(" | ")} |`, `| ${headers.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n")
}

const metricRow = (m: Metrics) => [
  m.trades,
  pct(m.winRate),
  sgn(m.expectancyR),
  `[${sgn(m.ciLowR)}, ${sgn(m.ciHighR)}]`,
  num(m.profitFactor),
  `${num(m.maxDrawdownPct, 1)}%`,
  `${sgn(m.netReturnPct, 1)}%`,
  num(m.sharpe),
]
const METRIC_HEAD = ["Trade", "Win", "Exp. R (net)", "CI 95%", "PF", "Max DD", "Return*", "Sharpe"]

// ── Status validasi (kriteria tetap) ─────────────────────────────────────────

function statusOf(trainval: Metrics, test: Metrics): ValidationStatus {
  if (test.trades < 20 || trainval.trades < 30) return "INSUFFICIENT_DATA"
  if (!(trainval.expectancyR > 0) || !(test.expectancyR > 0)) return "NOT_VALIDATED"
  if (test.trades >= 30 && test.profitFactor >= 1.2 && test.ciLowR > 0) return "VALIDATED"
  // Diperketat setelah run 1 (hanya ke arah lebih konservatif): PF test ≥ 1,1.
  return test.profitFactor >= 1.1 ? "PROMISING" : "NOT_VALIDATED"
}

const validation: Record<string, ValidationRecord> = {}
const validationRows: (string | number)[][] = []
// Per pasar: IDX & US tidak digabung (run 3) — hasil keduanya berbeda jauh.
for (const cls of ["CRYPTO", "IDX", "US"] as const)
  for (const interval of INTERVALS)
    for (const strategy of ALL_STRATEGIES)
      for (const side of [1, -1] as const) {
        const run = side === 1 ? "v2" : cls === "CRYPTO" ? "v2-perp" : "v2-shortsim"
        const rs = sel(run, (r) => r.venue === cls && r.interval === interval && r.strategy === strategy && r.side === side && isEntry(r))
        if (rs.length === 0) continue
        const tv = metricsFor(rs.filter((r) => r.split !== "test"), cls, interval, ["train", "validation"])
        const te = metricsFor(rs.filter((r) => r.split === "test"), cls, interval, ["test"])
        const status = statusOf(tv, te)
        const key = `${cls}:${interval}:${strategy}:${side === 1 ? "long" : "short"}`
        validation[key] = {
          status,
          trades: te.trades,
          expectancyR: round(te.expectancyR),
          ciLowR: round(te.ciLowR),
          ciHighR: round(te.ciHighR),
          winRate: round(te.winRate),
          profitFactor: round(Number.isFinite(te.profitFactor) ? te.profitFactor : 99),
          period: cls === "CRYPTO" ? (interval === "5m" ? "2025-07–2026-12" : interval === "1m" ? "2026-11–12" : "2025-01–2026-12") : interval === "1d" || interval === "1w" ? "2022–2026" : "2026-03–12",
        }
        validationRows.push([cls, interval, strategy, side === 1 ? "long" : "short", tv.trades, sgn(tv.expectancyR), te.trades, sgn(te.expectancyR), `[${sgn(te.ciLowR)}, ${sgn(te.ciHighR)}]`, num(te.profitFactor), status])
      }

function round(x: number) {
  return Number.isFinite(x) ? Math.round(x * 1000) / 1000 : 0
}

// ── Laporan ──────────────────────────────────────────────────────────────────

const out: string[] = []
const H = (t: string) => out.push(`\n## ${t}\n`)
const P = (t: string) => out.push(t)

P(`# Hasil backtest engine sinyal v${ENGINE_VERSION}`)
P(`\nDibuat ${new Date().toISOString()} oleh \`scripts/signals/backtest.ts\`${QUICK ? " (mode --quick, subset)" : ""}. Jangan diedit tangan.`)
P(`\n**Run 3.** Perubahan sejak run 1: (a) filter \`overextended\` jadi peringatan, diputuskan dari ablasi train+validation saja; (b) PROMISING kini butuh PF test ≥ 1,1; (c) status validasi saham dipisah per pasar (IDX dan US), karena menggabungkan keduanya membuat sinyal IDX ikut “menjanjikan” berkat hasil saham US; (d) Sharpe/Sortino tidak dilaporkan untuk kurang dari 6 bulan; (e) saat beberapa setup lolos di candle yang sama, backtest tidak lagi memilih berdasarkan status validasi (status itu berasal dari data test — memakainya adalah kebocoran). Data test sudah dilihat di run sebelumnya — riwayat run ada di docs/BACKTESTING.md.`)
P(`\nSemua angka setelah biaya (fee + slippage + setengah spread, lihat RISK_MANAGEMENT.md). R = kelipatan risiko awal. *Return = equity dengan risiko 1% per trade, posisi lintas aset tidak dibatasi. CI = bootstrap blok per bulan, 95%.`)
P(`\nSplit: crypto ${CRYPTO_SPLIT.label}; crypto 5m ${CRYPTO_5M_SPLIT.label}; crypto 1m ${CRYPTO_1M_SPLIT.label}; saham 1D/1W ${STOCK_DAILY_SPLIT.label}; saham 1H/4H ${STOCK_INTRADAY_SPLIT.label}.`)

H("1. Engine lama (v1) vs engine baru (v2), kondisi evaluasi identik")
P("v1 = preset Balanced yang ada sebelumnya. v2-all = semua strategi v2 dengan filter Balanced (tanpa gerbang validasi). v2-selected = hanya strategi yang expectancy train+validation > 0 dengan ≥ 30 trade (dipilih TANPA melihat test).")
for (const venue of VENUES) {
  const rows: (string | number)[][] = []
  for (const interval of INTERVALS) {
    const selected = new Set(
      ALL_STRATEGIES.filter((s) => {
        const tv = sel("v2", (r) => r.venue === venue && r.interval === interval && r.strategy === s && r.side === 1 && r.split !== "test")
        const m = metricsFor(tv, venue, interval, ["train", "validation"])
        return m.trades >= 30 && m.expectancyR > 0
      })
    )
    for (const split of ["trainval", "test"] as const) {
      const splits: Split[] = split === "test" ? ["test"] : ["train", "validation"]
      const inSplit = (r: Rec) => r.venue === venue && r.interval === interval && splits.includes(r.split) && r.side === 1 && isEntry(r)
      const v1 = sel("v1", inSplit)
      const v2 = sel("v2", inSplit)
      const v2s = v2.filter((r) => selected.has(r.strategy as StrategyId))
      if (v1.length + v2.length === 0) continue
      for (const [name, rs] of [["v1", v1], ["v2-all", v2], ["v2-selected", v2s]] as const)
        rows.push([interval, split, name, ...metricRow(metricsFor(rs, venue, interval, splits))])
    }
  }
  if (rows.length) {
    P(`\n### ${venue}\n`)
    P(table(["TF", "Periode", "Engine", ...METRIC_HEAD], rows))
  }
}

H("2. Status validasi per strategi (sumber validation-data.ts)")
P("Kriteria: INSUFFICIENT_DATA jika test < 20 trade atau train+val < 30; NOT_VALIDATED jika expectancy train+val ≤ 0 atau test ≤ 0; VALIDATED jika test ≥ 30 trade, PF ≥ 1,2 dan batas bawah CI > 0; PROMISING jika PF test ≥ 1,1; selain itu NOT_VALIDATED. Short crypto diuji sebagai perpetual (biaya 0,05%/sisi). Short saham = short HIPOTETIS dengan biaya saham, hanya untuk menilai peringatan bearish (app tidak memberi entry short saham).")
P(table(["Pasar", "TF", "Strategi", "Arah", "Trade T+V", "Exp T+V", "Trade test", "Exp test", "CI test", "PF test", "Status"], validationRows))

H("3. Metrik lengkap engine v2 (semua strategi, long) per timeframe — periode test")
{
  const rows: (string | number)[][] = []
  for (const venue of VENUES)
    for (const interval of INTERVALS) {
      const rs = sel("v2", (r) => r.venue === venue && r.interval === interval && r.split === "test" && r.side === 1 && isEntry(r))
      if (!rs.length) continue
      const m = metricsFor(rs, venue, interval, ["test"])
      rows.push([venue, interval, m.signals, num(m.signalsPerAssetMonth), m.trades, m.expired, m.invalidated, pct(m.winRate), pct(m.lossRate), sgn(m.avgWinR), sgn(m.avgLossR), num(m.profitFactor), sgn(m.expectancyR), sgn(m.expectancyGrossR), num(m.tStat), `${num(m.maxDrawdownPct, 1)}%`, num(m.sharpe), num(m.sortino), num(m.avgHoldingBars, 1), m.maxConsecutiveLosses, num(m.avgMfeR), num(m.avgMaeR)])
    }
  P(table(["Pasar", "TF", "Sinyal", "Sinyal/aset/bln", "Trade", "Expired", "Invalid", "Win", "Loss", "Avg win R", "Avg loss R", "PF", "Exp net", "Exp gross", "t", "Max DD", "Sharpe", "Sortino", "Hold (candle)", "Rugi beruntun", "MFE R", "MAE R"], rows))
}

H("4. Rincian per strategi, rezim, klasifikasi, kekuatan, arah (crypto 1H/4H/1D, test)")
{
  const base = (r: Rec) => r.venue === "CRYPTO" && ["1h", "4h", "1d"].includes(r.interval) && r.split === "test" && isEntry(r)
  const group = (name: string, key: (r: Rec) => string) => {
    const rs = [...sel("v2", (r) => base(r) && r.side === 1), ...sel("v2-perp", (r) => base(r) && r.side === -1)]
    const keys = [...new Set(rs.map(key))].sort()
    P(`\n### Per ${name}\n`)
    P(table([name, ...METRIC_HEAD], keys.map((k) => [k, ...metricRow(metricsFor(rs.filter((r) => key(r) === k), "CRYPTO", "4h", ["test"]))])))
  }
  group("strategi", (r) => `${r.strategy} ${r.side === 1 ? "long" : "short"}`)
  group("rezim", (r) => r.regime ?? "–")
  group("volatilitas", (r) => r.volatility ?? "–")
  group("klasifikasi", (r) => r.classification ?? "–")
  group("kekuatan bukti", (r) => (r.evidence === null ? "–" : r.evidence >= 75 ? "≥75" : r.evidence >= 60 ? "60–74" : "<60"))
  group("arah", (r) => (r.side === 1 ? "long" : "short (perp)"))
  P("\n(Max DD & Sharpe di tabel ini dihitung untuk subset trade, sebagai pembanding relatif.)")
}

H("5. Rincian per aset (v2, long, periode test)")
{
  const rows: (string | number)[][] = []
  for (const venue of VENUES)
    for (const interval of ["1h", "4h", "1d"] as MarketInterval[]) {
      const rs = sel("v2", (r) => r.venue === venue && r.interval === interval && r.split === "test" && r.side === 1 && isEntry(r))
      for (const asset of [...new Set(rs.map((r) => r.asset))].sort()) {
        const m = metricsFor(rs.filter((r) => r.asset === asset), venue, interval, ["test"])
        rows.push([venue, interval, asset, m.trades, pct(m.winRate), sgn(m.expectancyR), num(m.profitFactor)])
      }
    }
  P(table(["Pasar", "TF", "Aset", "Trade", "Win", "Exp R", "PF"], rows))
}

H("6. Strategi mentah (tanpa filter) vs dengan filter — train+validation")
{
  const rows: (string | number)[][] = []
  for (const venue of VENUES)
    for (const interval of INTERVALS)
      for (const s of ALL_STRATEGIES) {
        const f = (r: Rec) => r.venue === venue && r.interval === interval && r.strategy === s && r.side === 1 && r.split !== "test" && isEntry(r)
        const raw = metricsFor(sel("v2-raw", f), venue, interval, ["train", "validation"])
        const filt = metricsFor(sel("v2", f), venue, interval, ["train", "validation"])
        if (raw.trades + filt.trades === 0) continue
        rows.push([venue, interval, s, raw.trades, sgn(raw.expectancyR), filt.trades, sgn(filt.expectancyR), sgn(filt.expectancyR - raw.expectancyR)])
      }
  P(table(["Pasar", "TF", "Strategi", "Trade mentah", "Exp mentah", "Trade filter", "Exp filter", "Δ"], rows))
}

H("7. Ablasi filter (crypto 1H/4H/1D, long, train+validation)")
P("Tiap baris = engine Balanced dengan SATU filter dimatikan. Δ positif = filter itu MERUGIKAN di data latih.")
{
  const rows: (string | number)[][] = []
  for (const interval of ["1h", "4h", "1d"] as MarketInterval[]) {
    const f = (r: Rec) => r.venue === "CRYPTO" && r.interval === interval && r.side === 1 && r.split !== "test" && isEntry(r)
    const baseM = metricsFor(sel("v2", f), "CRYPTO", interval, ["train", "validation"])
    rows.push([interval, "(semua filter)", baseM.trades, sgn(baseM.expectancyR), "", `${num(baseM.maxDrawdownPct, 1)}%`])
    for (const id of ABLATE) {
      const m = metricsFor(sel(`ablate:${id}`, f), "CRYPTO", interval, ["train", "validation"])
      if (m.trades === 0) continue
      rows.push([interval, `tanpa ${id}`, m.trades, sgn(m.expectancyR), sgn(m.expectancyR - baseM.expectancyR), `${num(m.maxDrawdownPct, 1)}%`])
    }
  }
  P(table(["TF", "Varian", "Trade", "Exp R", "Δ vs semua filter", "Max DD"], rows))
}

H("8. Sensitivitas parameter & walk-forward (crypto, long, semua strategi)")
P("Grid: trailing stop strategi tren {3,4,5,6} ATR × skor arah minimal {50,60,70}. Tabel sensitivitas = train saja.")
for (const interval of ["4h", "1d"] as MarketInterval[]) {
  const f = (r: Rec) => r.venue === "CRYPTO" && r.interval === interval && r.side === 1 && isEntry(r)
  const rows: (string | number)[][] = []
  for (const g of GRID) {
    const m = metricsFor(sel(`grid:${g.trail}:${g.score}`, (r) => f(r) && r.split === "train"), "CRYPTO", interval, ["train"])
    rows.push([g.trail, g.score, m.trades, sgn(m.expectancyR), num(m.profitFactor), `${num(m.maxDrawdownPct, 1)}%`])
  }
  P(`\n### Sensitivitas ${interval} (train)\n`)
  P(table(["Trail ATR", "Skor min", "Trade", "Exp R", "PF", "Max DD"], rows))

  // Walk-forward: latih 24 bulan, uji 6 bulan berikutnya, geser 6 bulan.
  const wf: Rec[] = []
  const wfRows: (string | number)[][] = []
  for (let start = Date.UTC(2020, 0, 1); start + 30 * 30.44 * 86_400_000 <= Date.UTC(2026, 11, 15); start = addMonths(start, 6)) {
    const trainEnd = addMonths(start, 24)
    const testEnd = addMonths(trainEnd, 6)
    let best: { g: (typeof GRID)[number]; m: Metrics } | null = null
    for (const g of GRID) {
      const rs = sel(`grid:${g.trail}:${g.score}`, (r) => f(r) && r.signalTime >= start && r.signalTime < trainEnd)
      const m = computeMetrics(rs, { assets: 10, months: 24 })
      if (m.trades >= 20 && (!best || m.expectancyR > best.m.expectancyR)) best = { g, m }
    }
    if (!best) continue
    const oos = sel(`grid:${best.g.trail}:${best.g.score}`, (r) => f(r) && r.signalTime >= trainEnd && r.signalTime < testEnd)
    wf.push(...oos)
    const mo = computeMetrics(oos, { assets: 10, months: 6 })
    wfRows.push([iso(trainEnd), iso(testEnd), `${best.g.trail} / ${best.g.score}`, sgn(best.m.expectancyR), mo.trades, sgn(mo.expectancyR)])
  }
  const all = computeMetrics(wf, { assets: 10, months: 1 })
  P(`\n### Walk-forward ${interval}\n`)
  P(table(["Uji mulai", "Uji selesai", "Parameter terpilih", "Exp latih", "Trade uji", "Exp uji"], wfRows))
  P(`\nGabungan out-of-sample walk-forward ${interval}: ${all.trades} trade, expectancy ${sgn(all.expectancyR)}R, CI [${sgn(all.ciLowR)}, ${sgn(all.ciHighR)}], PF ${num(all.profitFactor)}, max DD ${num(all.maxDrawdownPct, 1)}%.`)
}

H("9. Uji ketahanan: keterlambatan eksekusi & biaya 2× (v2, long, test)")
{
  const rows: (string | number)[][] = []
  for (const venue of VENUES)
    for (const interval of ["1h", "4h", "1d"] as MarketInterval[]) {
      const f = (r: Rec) => r.venue === venue && r.interval === interval && r.split === "test" && r.side === 1 && isEntry(r)
      for (const run of ["v2", "v2-delay1", "v2-cost2x"]) {
        const rs = sel(run, f)
        if (!rs.length) continue
        rows.push([venue, interval, run, ...metricRow(metricsFor(rs, venue, interval, ["test"]))])
      }
    }
  P(table(["Pasar", "TF", "Varian", ...METRIC_HEAD], rows))
}

H("10. Pembanding: buy & hold dan entry acak (periode test)")
{
  const rows: (string | number)[][] = []
  for (const venue of VENUES)
    for (const interval of ["4h", "1d"] as MarketInterval[]) {
      const bh = buyHold.filter((b) => b.venue === venue && b.interval === interval)
      if (!bh.length) continue
      const mean = bh.reduce((a, b) => a + b.returnPct, 0) / bh.length
      const dd = bh.reduce((a, b) => a + b.maxDdPct, 0) / bh.length
      rows.push([venue, interval, bh.length, `${sgn(mean, 1)}%`, `${num(dd, 1)}%`])
    }
  P("\n### Buy & hold (rata-rata per aset)\n")
  P(table(["Pasar", "TF", "Aset", "Return rata-rata", "Max DD rata-rata"], rows))
  const rrows: (string | number)[][] = []
  for (const venue of VENUES)
    for (const interval of ["4h", "1d"] as MarketInterval[]) {
      const rb = randomBench.filter((b) => b.venue === venue && b.interval === interval)
      if (!rb.length) continue
      const beat = rb.map((b) => b.means.filter((m) => m < b.strategy).length / Math.max(1, b.means.length))
      const avgBeat = beat.reduce((a, b) => a + b, 0) / beat.length
      const avgRandom = rb.reduce((a, b) => a + b.means.reduce((x, y) => x + y, 0) / Math.max(1, b.means.length), 0) / rb.length
      const avgStrat = rb.reduce((a, b) => a + b.strategy, 0) / rb.length
      rrows.push([venue, interval, rb.length, sgn(avgStrat), sgn(avgRandom), pct(avgBeat, 0)])
    }
  P("\n### Entry acak dengan exit yang sama (stop 3 ATR, trailing 5 ATR)\n")
  P(table(["Pasar", "TF", "Aset", "Exp v2 (R)", "Exp acak (R)", "Persentil v2 vs acak"], rrows))
}

H("11. Kalibrasi skor arah & nilai tiap komponen")
P("Label = harga naik 1,5 ATR sebelum turun 1,5 ATR dalam 24 candle (simetris, dasar 50%). Return maju = 12 candle, dalam ATR.")
for (const venue of VENUES)
  for (const interval of ["1h", "4h", "1d"] as MarketInterval[]) {
    const rows: (string | number)[][] = []
    for (const split of ["train", "test"] as Split[]) {
      const rs = barRows.filter((b) => b.venue === venue && b.interval === interval && b.split === split)
      if (rs.length < 200) continue
      const buckets: [string, (x: number) => boolean][] = [
        ["0–25", (x) => x < 26], ["26–40", (x) => x >= 26 && x < 41], ["41–59", (x) => x >= 41 && x < 60], ["60–74", (x) => x >= 60 && x < 75], ["75–89", (x) => x >= 75 && x < 90], ["90+", (x) => x >= 90],
      ]
      for (const [name, f] of buckets) {
        const b = rs.filter((r) => f(Math.round(r.directional)))
        if (b.length < 30) {
          rows.push([split, name, b.length, "–", "–"])
          continue
        }
        const decided = b.filter((r) => r.label !== 0)
        const up = decided.filter((r) => r.label === 1).length / Math.max(1, decided.length)
        rows.push([split, name, b.length, pct(up), sgn(b.reduce((a, r) => a + r.fwd, 0) / b.length)])
      }
    }
    if (!rows.length) continue
    P(`\n### ${venue} ${interval}\n`)
    P(table(["Split", "Skor", "Candle", "P(naik dulu)", "Return 12 candle (ATR)"], rows))
    const comps = Object.keys(barRows[0]?.parts ?? {}) as ScoreComponent[]
    const icRows = comps.map((k) => {
      const ic = (split: Split) => {
        const rs = barRows.filter((b) => b.venue === venue && b.interval === interval && b.split === split)
        return spearman(rs.map((r) => r.parts[k]), rs.map((r) => r.fwd))
      }
      return [k, num(ic("train"), 3), num(ic("validation"), 3), num(ic("test"), 3)]
    })
    const total = (split: Split) => {
      const rs = barRows.filter((b) => b.venue === venue && b.interval === interval && b.split === split)
      return spearman(rs.map((r) => r.directional), rs.map((r) => r.fwd))
    }
    icRows.push(["skor total", num(total("train"), 3), num(total("validation"), 3), num(total("test"), 3)])
    P("\nKorelasi peringkat (IC) komponen bersih (bull − bear) dengan return 12 candle:\n")
    P(table(["Komponen", "IC train", "IC validation", "IC test"], icRows))
  }

H("12. Precision / recall sinyal long (crypto, test)")
P("Peluang = harga naik 2 ATR sebelum turun 1 ATR dalam 20 candle setelah open berikutnya.")
{
  const rows: (string | number)[][] = []
  for (const interval of ["1h", "4h", "1d"] as MarketInterval[]) {
    let tp = 0
    let fp = 0
    let pos = 0
    let neg = 0
    for (const [key, opp] of opportunity) {
      if (!key.startsWith("CRYPTO:") || !key.endsWith(`:${interval}`)) continue
      const asset = key.split(":")[1]
      const signalTimes = new Set(sel("v2", (r) => r.venue === "CRYPTO" && r.asset === asset && r.interval === interval && r.side === 1 && isEntry(r) && r.split === "test").map((r) => r.signalTime))
      for (const [time, label] of opp) {
        if (splitOf(CRYPTO_SPLIT, time) !== "test" || !Number.isFinite(label)) continue
        const isPos = label === 1
        if (isPos) pos++
        else neg++
        if (signalTimes.has(time)) {
          if (isPos) tp++
          else fp++
        }
      }
    }
    rows.push([interval, tp + fp, pct(tp / Math.max(1, tp + fp)), pct(pos / Math.max(1, pos + neg)), pct(tp / Math.max(1, pos), 2), pct(fp / Math.max(1, neg), 3)])
  }
  P(table(["TF", "Sinyal", "Precision", "Base rate", "Recall", "False positive rate"], rows))
  P("\nRecall sengaja rendah: engine dirancang diam di sebagian besar candle. Yang dinilai: precision di atas base rate.")
}

writeFileSync("docs/backtest-results.md", out.join("\n") + "\n")
log("docs/backtest-results.md ditulis")

if (!QUICK) {
  const testPeriod = "crypto 2025-01–2026-12 · saham 1D 2022–2026 · saham 1H/4H 2026-03–12"
  const file = `// DIBUAT OTOMATIS oleh scripts/signals/backtest.ts — jangan diedit tangan.
import type { ValidationRecord } from "./types"

export const VALIDATION_TABLE: {
  generatedAt: string | null
  engineVersion: string | null
  testPeriod: string | null
  records: Record<string, ValidationRecord>
} = ${JSON.stringify({ generatedAt: new Date().toISOString(), engineVersion: ENGINE_VERSION, testPeriod, records: validation }, null, 2)}
`
  writeFileSync("src/features/signals/engine/validation-data.ts", file)
  log("validation-data.ts ditulis")
}

function addMonths(t: number, n: number) {
  const d = new Date(t)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)
}
function iso(t: number) {
  return new Date(t).toISOString().slice(0, 7)
}
