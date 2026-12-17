/**
 * Backtest short historis. Memakai engine sinyal, ukuran posisi, dan mekanik
 * posisi yang SAMA dengan paper trading live.
 *
 * Aturan eksekusi (didokumentasikan di docs/PAPER_TRADING.md):
 *  - Candle diproses berurutan; sinyal hanya dari candle yang sudah close.
 *  - Sinyal di close candle i → order market di OPEN candle i+1 (+slippage).
 *    Bila open i+1 sudah di atas stop atau di bawah TP1, entry dilewati.
 *  - Trigger stop/TP/likuidasi dicek dengan high/low candle; bila stop & TP
 *    tersentuh di candle yang sama → stop dianggap duluan (konservatif).
 *    Candle entry sendiri juga dicek (stop-first), jadi tidak ada "untung gratis".
 *  - CLOSE SHORT di close candle i → keluar di open candle i+1.
 *  - Funding diselesaikan di setiap timestamp funding historis Bitget saat
 *    posisi terbuka, memakai close candle yang memuat timestamp itu sebagai mark.
 *  - Batas rugi harian menghentikan entry baru sampai hari UTC berikutnya;
 *    rugi beruntun menghentikan entry selama 24 jam lalu penghitung direset.
 */
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { evaluateShortAt, isEntryClass, signalKey } from "@/features/short/engine/evaluate"
import { computeShortSeries } from "@/features/short/engine/series"
import type { ShortSeries } from "@/features/short/engine/series"
import { DEFAULT_SHORT_CONFIG, SHORT_STRATEGY_VERSION } from "@/features/short/engine/types"
import type { ShortEngineConfig } from "@/features/short/engine/types"
import { computeMetrics } from "../analytics"
import type { EquityPoint, PerformanceMetrics, TradeRecord } from "../analytics"
import { d, str, toNum } from "../core/decimal"
import { PaperTradeError, applyFunding, closeShort, fundingPayment, openShort, processTriggers, unrealizedPnl } from "../core/position"
import { sizeShort } from "../core/risk"
import type { ContractSpec, CostSettings, Fill, PositionState } from "../core/types"
import { buildExitPlan } from "../exit-plan"
import type { ExitStrategy } from "../exit-plan"

export interface BacktestSettings {
  initialCapital: number
  leverage: number
  riskPerTrade: number
  costs: CostSettings
  minConfidence: number
  minRiskReward: number
  exit: ExitStrategy
  /** 0 = tanpa batas. */
  maxDailyLoss: number
  maxConsecutiveLosses: number
  engine: Partial<ShortEngineConfig>
}

export interface BacktestData {
  symbol: string
  interval: MarketInterval
  candles: OHLCV[]
  htfInterval: MarketInterval | null
  htfCandles: OHLCV[] | null
  /** Funding historis {time, rate}, naik. */
  funding: { time: number; rate: number }[]
  spec: ContractSpec
}

export interface BacktestTrade extends TradeRecord {
  signalKey: string
  entryPrice: number
  exitPrice: number
  qty: number
  exitReason: string
  stopLoss: number
  takeProfits: number[]
}

export interface BacktestResult {
  trades: BacktestTrade[]
  equity: EquityPoint[]
  metrics: PerformanceMetrics
  signals: number
  skipped: { reason: string; count: number }[]
  bars: number
  from: number
  to: number
}

interface OpenTrade {
  pos: PositionState
  key: string
  entryTime: number
  entryPrice: number
  confidence: number
  plannedRR: number
  risk: number
  condition: string
  stopLoss: number
  takeProfits: number[]
  fees: number
  slippage: number
  funding: number
  gross: number
}

const fundingAtFactory = (funding: { time: number; rate: number }[]) => (time: number) => {
  let lo = 0
  let hi = funding.length - 1
  let ans: number | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (funding[mid].time <= time) {
      ans = funding[mid].rate
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

export function prepareSeries(data: BacktestData): ShortSeries {
  return computeShortSeries(data.candles, data.interval, data.htfCandles, data.htfInterval)
}

/**
 * Jalankan backtest. `range` membatasi kapan entry BOLEH dibuka (index candle);
 * candle sebelumnya tetap dipakai untuk pemanasan indikator. Posisi yang masih
 * terbuka di akhir range ditutup di close candle terakhir (TIME_EXIT).
 */
export function runBacktest(
  data: BacktestData,
  settings: BacktestSettings,
  range: { from: number; to: number } = { from: 0, to: data.candles.length },
  series: ShortSeries = prepareSeries(data)
): BacktestResult {
  const config: ShortEngineConfig = { ...DEFAULT_SHORT_CONFIG, tickSize: Number(data.spec.tickSize), ...settings.engine }
  config.feeRate = Number(settings.costs.takerFeeRate)
  config.slippageRate = Number(settings.costs.slippageRate)
  const ms = INTERVAL_MS[data.interval]
  const fundingAt = fundingAtFactory(data.funding)
  const candles = data.candles
  const from = Math.max(range.from, 1)
  const to = Math.min(range.to, candles.length)

  let balance = d(settings.initialCapital)
  let open: OpenTrade | null = null
  let pendingEntry: { i: number; ev: ReturnType<typeof evaluateShortAt> } | null = null
  let pendingExit = false
  const trades: BacktestTrade[] = []
  const equity: EquityPoint[] = []
  const skipped = new Map<string, number>()
  const skip = (r: string) => skipped.set(r, (skipped.get(r) ?? 0) + 1)
  let signals = 0
  let consecutiveLosses = 0
  let pausedUntil = -Infinity
  let day = -1
  let dayStartEquity = d(settings.initialCapital)
  let fundingIdx = data.funding.findIndex((f) => f.time > candles[from]?.time)
  if (fundingIdx < 0) fundingIdx = data.funding.length

  const book = (t: OpenTrade, fills: Fill[]) => {
    for (const f of fills) {
      balance = balance.plus(f.balanceDelta)
      t.fees += toNum(f.fee)
      t.slippage += toNum(f.slippage)
      t.gross += toNum(f.grossPnl)
    }
  }

  const finish = (t: OpenTrade, exitTime: number, exitPrice: number, reason: string) => {
    const net = t.gross - t.fees + t.funding
    trades.push({
      id: t.key,
      signalKey: t.key,
      symbol: data.symbol,
      interval: data.interval,
      strategyVersion: SHORT_STRATEGY_VERSION,
      mode: "BACKTEST",
      confidence: t.confidence,
      marketCondition: t.condition,
      entryTime: t.entryTime,
      exitTime,
      grossPnl: t.gross,
      netPnl: net,
      fees: t.fees,
      funding: t.funding,
      slippage: t.slippage,
      initialRisk: t.risk,
      plannedRiskReward: t.plannedRR,
      entryPrice: t.entryPrice,
      exitPrice,
      qty: toNum(t.pos.initialQty),
      exitReason: reason,
      stopLoss: t.stopLoss,
      takeProfits: t.takeProfits,
    })
    consecutiveLosses = net < 0 ? consecutiveLosses + 1 : 0
    if (settings.maxConsecutiveLosses > 0 && consecutiveLosses >= settings.maxConsecutiveLosses) {
      pausedUntil = exitTime + 86_400_000
      consecutiveLosses = 0
    }
  }

  for (let i = from; i < to; i++) {
    const c = candles[i]
    const today = Math.floor(c.time / 86_400_000)
    if (today !== day) {
      day = today
      dayStartEquity = open ? balance.plus(unrealizedPnl(open.pos, c.open)) : balance
    }

    // 1. Keluar karena CLOSE SHORT di candle sebelumnya → open candle ini.
    if (open && pendingExit) {
      const r = closeShort(open.pos, { spec: data.spec, costs: settings.costs, price: c.open, reason: "SIGNAL_CLOSE" })
      book(open, [r.fill])
      finish(open, c.time, toNum(r.fill.price), "SIGNAL_CLOSE")
      open = null
    }
    pendingExit = false

    // 2. Entry dari sinyal candle sebelumnya → open candle ini.
    if (pendingEntry && !open) {
      const { ev } = pendingEntry
      const plan = ev.plan!
      if (c.open >= plan.stopLoss) skip("Harga membuka di atas stop (gap)")
      else if (c.open <= plan.takeProfits[0]) skip("Harga sudah melewati TP1 sebelum entry")
      else {
        const eq = balance
        const sizing = sizeShort({
          equity: eq,
          available: balance,
          riskRate: settings.riskPerTrade,
          entry: c.open,
          stop: plan.stopLoss,
          leverage: settings.leverage,
          spec: data.spec,
          costs: settings.costs,
        })
        if (!sizing.ok) skip(sizing.reasons.at(-1) ?? "Ukuran posisi tidak valid")
        else {
          const exitPlan = buildExitPlan(settings.exit, plan)
          try {
            const r = openShort({
              spec: data.spec,
              costs: settings.costs,
              price: c.open,
              qty: sizing.qty,
              leverage: settings.leverage,
              orderType: "MARKET",
              stopLoss: plan.stopLoss,
              takeProfits: exitPlan.takeProfits,
              trailing: exitPlan.trailing,
              breakevenAfterTp1: exitPlan.breakevenAfterTp1,
            })
            open = {
              pos: r.position,
              key: signalKey(ev),
              entryTime: c.time,
              entryPrice: toNum(r.fill.price),
              confidence: ev.confidence,
              plannedRR: plan.riskReward,
              risk: toNum(sizing.riskAmount),
              condition: `HTF ${ev.htf.direction ?? "–"} / ${ev.trend}`,
              stopLoss: plan.stopLoss,
              takeProfits: plan.takeProfits,
              fees: 0,
              slippage: 0,
              funding: 0,
              gross: 0,
            }
            book(open, [r.fill])
          } catch (e) {
            skip(e instanceof PaperTradeError ? e.message : "Order ditolak")
          }
        }
      }
    }
    pendingEntry = null

    // 3. Trigger di dalam candle ini.
    if (open) {
      const r = processTriggers(open.pos, { open: c.open, high: c.high, low: c.low, last: c.close }, data.spec, settings.costs)
      book(open, r.fills)
      open.pos = r.position
      if (r.closed) {
        const last = r.fills.at(-1)!
        finish(open, c.time + ms, toNum(last.price), last.reason)
        open = null
      }
    }

    // 4. Funding yang jatuh di candle ini.
    while (fundingIdx < data.funding.length && data.funding[fundingIdx].time <= c.time + ms) {
      const f = data.funding[fundingIdx]
      if (open && f.time > open.entryTime) {
        const amount = fundingPayment(open.pos, c.close, f.rate)
        balance = balance.plus(amount)
        open.pos = applyFunding(open.pos, amount)
        open.funding += toNum(amount)
      }
      fundingIdx++
    }

    // 5. Evaluasi sinyal di close candle ini.
    const ev = evaluateShortAt(series, i, {
      symbol: data.symbol,
      config,
      market: { fundingRate: fundingAt(c.time + ms) },
      activeShort: open ? { entry: open.entryPrice, stopLoss: open.stopLoss } : null,
    })
    if (open && ev.classification === "CLOSE_SHORT") pendingExit = true
    if (!open && isEntryClass(ev.classification) && ev.plan) {
      signals++
      const eqNow = balance
      const dayLoss = dayStartEquity.gt(0) ? toNum(dayStartEquity.minus(eqNow).div(dayStartEquity)) : 0
      if (i + 1 >= to) skip("Sinyal di candle terakhir rentang")
      else if (ev.confidence < settings.minConfidence) skip(`Confidence < ${settings.minConfidence}`)
      else if (ev.plan.riskReward < settings.minRiskReward) skip(`Risk-reward < ${settings.minRiskReward}`)
      else if (settings.maxDailyLoss > 0 && dayLoss >= settings.maxDailyLoss) skip("Batas rugi harian")
      else if (c.time + ms < pausedUntil) skip("Jeda setelah rugi beruntun")
      else pendingEntry = { i, ev }
    }

    const upnl = open ? unrealizedPnl(open.pos, c.close) : d(0)
    equity.push({ time: c.time + ms, equity: toNum(balance.plus(upnl)) })
  }

  // Tutup posisi yang tersisa di akhir rentang.
  if (open) {
    const last = candles[to - 1]
    const r = closeShort(open.pos, { spec: data.spec, costs: settings.costs, price: last.close, reason: "TIME_EXIT" })
    book(open, [r.fill])
    finish(open, last.time + ms, toNum(r.fill.price), "TIME_EXIT")
    open = null
    equity.push({ time: last.time + ms, equity: toNum(balance) })
  }

  return {
    trades,
    equity,
    metrics: computeMetrics(trades, settings.initialCapital, equity),
    signals,
    skipped: [...skipped.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    bars: Math.max(0, to - from),
    from: candles[from]?.time ?? 0,
    to: candles[to - 1]?.time ?? 0,
  }
}

// ── Out-of-sample & walk-forward ─────────────────────────────────────────────

export interface SplitResult {
  inSample: BacktestResult
  outOfSample: BacktestResult
  splitTime: number
}

/** Bagi rentang jadi in-sample (awal) dan out-of-sample (akhir) dengan setting SAMA. */
export function runOutOfSample(data: BacktestData, settings: BacktestSettings, trainRatio = 0.7, warmup = 210): SplitResult {
  const series = prepareSeries(data)
  const n = data.candles.length
  const start = Math.min(warmup, n)
  const split = start + Math.floor((n - start) * trainRatio)
  return {
    inSample: runBacktest(data, settings, { from: start, to: split }, series),
    outOfSample: runBacktest(data, settings, { from: split, to: n }, series),
    splitTime: data.candles[split]?.time ?? 0,
  }
}

export interface WalkForwardFold {
  trainFrom: number
  trainTo: number
  testFrom: number
  testTo: number
  chosenMinConfidence: number
  trainExpectancy: number | null
  trainTrades: number
  test: BacktestResult
}

export interface WalkForwardResult {
  folds: WalkForwardFold[]
  /** Gabungan SEMUA periode test (tidak pernah dipakai memilih parameter). */
  combined: PerformanceMetrics
  trades: BacktestTrade[]
}

/**
 * Walk-forward anchored-rolling: untuk tiap fold, pilih minimal confidence
 * terbaik di periode train (expectancy, minimal 10 trade; kalau tidak ada,
 * pakai setting awal), lalu ukur di periode test berikutnya. Hanya hasil test
 * yang digabung — itulah perkiraan performa di data yang belum terlihat.
 */
export function runWalkForward(
  data: BacktestData,
  settings: BacktestSettings,
  opts: { folds?: number; trainRatio?: number; grid?: number[]; warmup?: number } = {}
): WalkForwardResult {
  const folds = opts.folds ?? 4
  const trainRatio = opts.trainRatio ?? 0.6
  const grid = opts.grid ?? [60, 70, 75, 80, 85]
  const warmup = opts.warmup ?? 210
  const series = prepareSeries(data)
  const n = data.candles.length
  const start = Math.min(warmup, n)
  const span = n - start
  const window = Math.floor(span / (folds * (1 - trainRatio) + trainRatio))
  const testLen = Math.max(1, Math.floor(window * (1 - trainRatio)))
  const trainLen = Math.max(1, window - testLen)
  const out: WalkForwardFold[] = []
  const all: BacktestTrade[] = []
  let equity = settings.initialCapital
  for (let k = 0; k < folds; k++) {
    const trainFrom = start + k * testLen
    const trainTo = trainFrom + trainLen
    const testFrom = trainTo
    const testTo = k === folds - 1 ? n : Math.min(n, testFrom + testLen)
    if (testFrom >= n) break
    let best = settings.minConfidence
    let bestExp: number | null = null
    let bestTrades = 0
    for (const g of grid) {
      const r = runBacktest(data, { ...settings, minConfidence: g }, { from: trainFrom, to: trainTo }, series)
      const e = r.metrics.expectancy
      if (r.metrics.trades >= 10 && e !== null && (bestExp === null || e > bestExp)) {
        best = g
        bestExp = e
        bestTrades = r.metrics.trades
      }
    }
    // Test memakai ekuitas berjalan dari fold sebelumnya (seperti dijalankan berurutan).
    const test = runBacktest(data, { ...settings, minConfidence: best, initialCapital: equity }, { from: testFrom, to: testTo }, series)
    equity = test.equity.at(-1)?.equity ?? equity
    all.push(...test.trades)
    out.push({
      trainFrom: data.candles[trainFrom]?.time ?? 0,
      trainTo: data.candles[trainTo - 1]?.time ?? 0,
      testFrom: data.candles[testFrom]?.time ?? 0,
      testTo: data.candles[testTo - 1]?.time ?? 0,
      chosenMinConfidence: best,
      trainExpectancy: bestExp,
      trainTrades: bestTrades,
      test,
    })
  }
  const curve = out.flatMap((f) => f.test.equity)
  return { folds: out, combined: computeMetrics(all, settings.initialCapital, curve), trades: all }
}

export const DEFAULT_BACKTEST_SETTINGS: BacktestSettings = {
  initialCapital: 100,
  leverage: 1,
  riskPerTrade: 0.01,
  costs: { takerFeeRate: "0.0006", makerFeeRate: "0.0002", slippageRate: "0.0005" },
  minConfidence: 75,
  minRiskReward: 2,
  exit: { mode: "SCALE_OUT", trailingRate: 0.015, breakevenAfterTp1: true },
  maxDailyLoss: 0.05,
  maxConsecutiveLosses: 3,
  engine: {},
}

/** Ringkas posisi untuk debugging test. */
export const describeFill = (f: Fill) => `${f.kind} ${f.reason} ${str(f.qty)} @ ${str(f.price)}`
