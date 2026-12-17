/**
 * Server function PAPER TRADING. Semua transaksi adalah simulasi internal
 * Traxio. Tidak ada fungsi di sini (atau di mana pun) yang mengirim order ke
 * Bitget, dan tidak ada API key exchange yang diminta atau disimpan.
 */
import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import { and, desc, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/db"
import { ptBacktestsTable, ptDecisionsTable, ptEngineTable, ptEquityTable, ptLedgerTable, ptSignalsTable } from "@/db/schema/paper-trading"
import type { PtOrder, PtPosition, PtTrade } from "@/db/schema/paper-trading"
import { auth } from "@/lib/auth"
import { getCandleRange, getFundingHistory, getTicker } from "@/lib/bitget/rest"
import { INTERVAL_MS, MARKET_INTERVALS } from "@/types/market"
import { HTF_OF, SHORT_STRATEGY_VERSION } from "@/features/short/engine/types"
import type { TradeRecord } from "@/features/paper/analytics"
import { DEFAULT_BACKTEST_SETTINGS, runBacktest, runOutOfSample, runWalkForward } from "@/features/paper/backtest/engine"
import type { BacktestData, BacktestSettings } from "@/features/paper/backtest/engine"
import { PaperTradeError } from "@/features/paper/core/position"
import type { PositionState } from "@/features/paper/core/types"
import {
  DEFAULT_AUTOMATION_CONFIG,
  configOf,
  getOrCreateAutomation,
  setAutomationStatus,
  updateAutomationConfig,
} from "@/features/paper/server/automation"
import type { AutomationConfig } from "@/features/paper/server/automation"
import { bitgetMarket } from "@/features/paper/server/market"
import {
  cancelOrder,
  closePositionManual,
  getAccountOverview,
  getOrCreateAccount,
  listAccounts,
  listEquity,
  listOrderHistory,
  listTrades,
  placeShortOrder,
  resetAccount,
  updateAccountSettings,
  updatePositionRisk,
} from "@/features/paper/server/service"

async function requireUserId(): Promise<string> {
  const request = getRequest()
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user.id) throw new Error("Unauthorized")
  return session.user.id
}

/** Error simulasi diteruskan sebagai pesan yang bisa dibaca user. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof PaperTradeError) throw new Error(e.message)
    throw e
  }
}

const decimal = z
  .string()
  .trim()
  .regex(/^\d+(\.\d+)?$/, "Angka desimal positif")
const symbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,30}USDT$/, "Simbol harus pair USDT-M, mis. BTCUSDT")
const intervalSchema = z.enum(MARKET_INTERVALS)
const tpSchema = z.array(z.object({ price: decimal, fraction: decimal })).max(5)
const trailingSchema = z.object({ distanceRate: decimal, activationPrice: decimal.nullable() }).nullable()

const json = (v: unknown) => (v == null ? null : JSON.stringify(v))

function publicPosition(p: Omit<PtPosition, "state"> & { state: unknown }) {
  const { signalSnapshot, state, ...rest } = p
  return { ...rest, state: state as unknown as PositionState, signalSnapshot: json(signalSnapshot) }
}
function publicOrder(o: PtOrder) {
  const { signalSnapshot, ...rest } = o
  return { ...rest, signalSnapshot: json(signalSnapshot) }
}
function publicTrade(t: PtTrade) {
  const { signalSnapshot, marketConditions, indicators, ...rest } = t
  return {
    ...rest,
    signalSnapshot: json(signalSnapshot),
    marketConditions: json(marketConditions),
    indicators: json(indicators),
  }
}

// ── Akun & posisi ────────────────────────────────────────────────────────────

export const getPaperOverview = createServerFn().handler(async () => {
  const userId = await requireUserId()
  const o = await getAccountOverview(db, bitgetMarket, userId)
  const auto = await getOrCreateAutomation(db, userId)
  return {
    ...o,
    automation: { status: auto.status, pauseReason: auto.pauseReason, lastTickAt: auto.lastTickAt },
    positions: o.positions.map((p) => ({ ...publicPosition(p), markPrice: p.markPrice, quoteTs: p.quoteTs, effectiveStop: p.effectiveStop, effectiveStopReason: p.effectiveStopReason })),
    orders: o.orders.map(publicOrder),
  }
})

export const getPaperEquity = createServerFn().handler(async () => {
  const userId = await requireUserId()
  const account = await getOrCreateAccount(db, userId)
  const rows = await listEquity(db, account.id)
  return rows.map((r) => ({ at: r.at, balance: Number(r.balance), equity: Number(r.equity), unrealizedPnl: Number(r.unrealizedPnl), usedMargin: Number(r.usedMargin) }))
})

/** Spesifikasi kontrak + harga terbaru untuk form order. */
export const getPaperSymbolInfo = createServerFn()
  .validator(z.object({ symbol: symbolSchema }))
  .handler(async ({ data }) => {
    await requireUserId()
    const [spec, ticker] = await Promise.all([bitgetMarket.spec(data.symbol), getTicker(data.symbol)])
    if (!spec) throw new Error(`${data.symbol} bukan kontrak USDT-M perpetual Bitget`)
    return { spec, ticker, serverTime: Date.now() }
  })

export const placePaperOrder = createServerFn({ method: "POST" })
  .validator(
    z.object({
      symbol: symbolSchema,
      interval: intervalSchema.nullable().optional(),
      type: z.enum(["MARKET", "LIMIT"]),
      limitPrice: decimal.nullable().optional(),
      qty: decimal.nullable().optional(),
      riskRate: z.number().min(0.0001).max(0.1).nullable().optional(),
      leverage: z.number().int().min(1).max(125),
      stopLoss: decimal.nullable().optional(),
      takeProfits: tpSchema.optional(),
      trailing: trailingSchema.optional(),
      breakevenAfterTp1: z.boolean().optional(),
      expiresInMinutes: z.number().int().min(1).max(60 * 24 * 7).nullable().optional(),
      /** Snapshot sinyal dari scanner (opsional) — disimpan ke jurnal. */
      signalKey: z.string().max(200).nullable().optional(),
    })
  )
  .handler(async ({ data }) =>
    guard(async () => {
      const userId = await requireUserId()
      const now = Date.now()
      let signal = null
      if (data.signalKey) {
        const [row] = await db.select().from(ptSignalsTable).where(eq(ptSignalsTable.signalKey, data.signalKey))
        if (row)
          signal = {
            key: `${row.signalKey}#manual`,
            confidence: row.confidence,
            strategyVersion: row.strategyVersion,
            expiresAt: row.expiresAt,
            entryReason: "Manual dari sinyal scanner",
            snapshot: row.snapshot,
          }
      }
      const spec = await bitgetMarket.spec(data.symbol)
      if (spec && data.leverage > spec.maxLeverage) throw new Error(`Leverage maksimal ${data.symbol} adalah ${spec.maxLeverage}x`)
      return placeShortOrder(
        db,
        bitgetMarket,
        userId,
        {
          symbol: data.symbol,
          interval: data.interval ?? null,
          type: data.type,
          limitPrice: data.limitPrice ?? null,
          qty: data.qty ?? null,
          riskRate: data.riskRate ?? null,
          leverage: data.leverage,
          stopLoss: data.stopLoss ?? null,
          takeProfits: data.takeProfits ?? [],
          trailing: data.trailing ?? null,
          breakevenAfterTp1: data.breakevenAfterTp1 ?? false,
          signal,
          mode: "MANUAL",
          expiresAt: data.type === "LIMIT" && data.expiresInMinutes ? now + data.expiresInMinutes * 60_000 : null,
        },
        now
      )
    })
  )

export const closePaperPosition = createServerFn({ method: "POST" })
  .validator(z.object({ positionId: z.uuid(), fraction: z.number().gt(0).max(1).default(1) }))
  .handler(async ({ data }) =>
    guard(async () => {
      const userId = await requireUserId()
      const r = await closePositionManual(db, bitgetMarket, userId, data.positionId, { fraction: data.fraction })
      return { closed: r.closed, price: r.fill.price, qty: r.fill.qty }
    })
  )

export const cancelPaperOrder = createServerFn({ method: "POST" })
  .validator(z.object({ orderId: z.uuid() }))
  .handler(async ({ data }) =>
    guard(async () => {
      await cancelOrder(db, await requireUserId(), data.orderId)
      return { ok: true }
    })
  )

export const updatePaperPositionRisk = createServerFn({ method: "POST" })
  .validator(
    z.object({
      positionId: z.uuid(),
      stopLoss: decimal.nullable().optional(),
      takeProfits: tpSchema.optional(),
      trailing: trailingSchema.optional(),
    })
  )
  .handler(async ({ data }) =>
    guard(async () => {
      const userId = await requireUserId()
      const { positionId, ...patch } = data
      const state = await updatePositionRisk(db, bitgetMarket, userId, positionId, patch)
      return { stopLoss: state.stopLoss }
    })
  )

export const updatePaperSettings = createServerFn({ method: "POST" })
  .validator(
    z.object({
      leverage: z.number().int().min(1).max(125).optional(),
      riskPerTrade: z.number().min(0.0001).max(0.1).optional(),
      takerFeeRate: decimal.nullable().optional(),
      makerFeeRate: decimal.nullable().optional(),
      slippageRate: decimal.optional(),
    })
  )
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    for (const k of ["takerFeeRate", "makerFeeRate", "slippageRate"] as const) {
      const v = data[k]
      if (v != null && Number(v) > 0.01) throw new Error("Fee/slippage per sisi maksimal 1%")
    }
    return updateAccountSettings(db, userId, data)
  })

export const resetPaperAccount = createServerFn({ method: "POST" })
  .validator(z.object({ initialBalance: decimal, confirm: z.literal("RESET") }))
  .handler(async ({ data }) =>
    guard(async () => {
      const userId = await requireUserId()
      if (Number(data.initialBalance) > 1_000_000_000) throw new Error("Saldo awal terlalu besar")
      const auto = await getOrCreateAutomation(db, userId)
      if (auto.status !== "STOPPED") await setAutomationStatus(db, bitgetMarket, userId, "STOP")
      const a = await resetAccount(db, userId, data.initialBalance)
      return { session: a.session, balance: a.balance }
    })
  )

export const getPaperOrderHistory = createServerFn().handler(async () => {
  const userId = await requireUserId()
  const account = await getOrCreateAccount(db, userId)
  const [orders, ledger] = await Promise.all([
    listOrderHistory(db, account.id, 200),
    db.select().from(ptLedgerTable).where(eq(ptLedgerTable.accountId, account.id)).orderBy(desc(ptLedgerTable.at)).limit(300),
  ])
  return { orders: orders.map(publicOrder), ledger }
})

// ── Jurnal & analitik ────────────────────────────────────────────────────────

export function toTradeRecord(t: PtTrade): TradeRecord {
  const mc = (t.marketConditions ?? {}) as { htf?: { direction?: string | null } | null; trend?: string | null }
  return {
    id: t.id,
    symbol: t.symbol,
    interval: t.interval,
    strategyVersion: t.strategyVersion,
    mode: t.mode,
    confidence: t.confidence,
    marketCondition: mc.htf?.direction ? `HTF ${mc.htf.direction}` : mc.trend ? `Tren ${mc.trend}` : null,
    entryTime: t.entryTime,
    exitTime: t.exitTime,
    grossPnl: Number(t.grossPnl),
    netPnl: Number(t.netPnl),
    fees: Number(t.fees),
    funding: Number(t.funding),
    slippage: Number(t.slippage),
    initialRisk: t.initialRisk != null ? Number(t.initialRisk) : null,
    plannedRiskReward: t.plannedRiskReward,
  }
}

/** Jurnal trade + data untuk analitik. scope "current" = sesi aktif saja. */
export const getPaperJournal = createServerFn()
  .validator(z.object({ scope: z.enum(["current", "all"]).default("current") }))
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    const current = await getOrCreateAccount(db, userId)
    const accounts = await listAccounts(db, userId)
    const ids = data.scope === "current" ? [current.id] : accounts.map((a) => a.id)
    const trades = await listTrades(db, userId, { accountIds: ids })
    const equity = await db
      .select({ at: ptEquityTable.at, equity: ptEquityTable.equity, accountId: ptEquityTable.accountId })
      .from(ptEquityTable)
      .where(inArray(ptEquityTable.accountId, ids))
      .orderBy(ptEquityTable.at)
      .limit(20_000)
    return {
      trades: trades.map(publicTrade),
      records: trades.map(toTradeRecord),
      accounts: accounts.map((a) => ({ id: a.id, session: a.session, status: a.status, initialBalance: a.initialBalance, createdAt: a.createdAt, archivedAt: a.archivedAt })),
      currentAccountId: current.id,
      initialBalance: data.scope === "current" ? Number(current.initialBalance) : accounts.reduce((s, a) => s + Number(a.initialBalance), 0),
      equity: data.scope === "current" ? equity.filter((e) => e.accountId === current.id).map((e) => ({ time: e.at, equity: Number(e.equity) })) : [],
    }
  })

// ── Otomasi ──────────────────────────────────────────────────────────────────

const automationConfigSchema = z.object({
  minConfidence: z.number().min(0).max(100),
  minRiskReward: z.number().min(0).max(20),
  riskPerTrade: z.number().min(0.0005).max(0.05),
  maxConcurrentPositions: z.number().int().min(1).max(20),
  maxDailyLoss: z.number().min(0.005).max(0.5),
  maxConsecutiveLosses: z.number().int().min(1).max(50),
  maxLeverage: z.number().int().min(1).max(125),
  leverage: z.number().int().min(1).max(125),
  allowedSymbols: z.array(symbolSchema).min(1).max(30),
  allowedIntervals: z.array(intervalSchema).min(1),
  cooldownMinutes: z.number().int().min(0).max(10_080),
  maxDataAgeSeconds: z.number().int().min(5).max(300),
  exit: z.object({
    mode: z.enum(["SCALE_OUT", "SINGLE_TP2", "SINGLE_TP3", "TRAILING"]),
    trailingRate: z.number().min(0.001).max(0.2),
    breakevenAfterTp1: z.boolean(),
  }),
  stopMode: z.enum(["STRUCTURE", "ATR"]),
  stopAtr: z.number().min(0.5).max(6),
  exitOnCloseSignal: z.boolean(),
  maxHoldingHours: z.number().min(0).max(24 * 30),
})

export const getPaperAutomation = createServerFn().handler(async () => {
  const userId = await requireUserId()
  const auto = await getOrCreateAutomation(db, userId)
  const decisions = await db
    .select()
    .from(ptDecisionsTable)
    .where(eq(ptDecisionsTable.userId, userId))
    .orderBy(desc(ptDecisionsTable.at))
    .limit(150)
  const [engine] = await db.select().from(ptEngineTable).limit(1)
  return {
    status: auto.status,
    pauseReason: auto.pauseReason,
    startedAt: auto.startedAt,
    lastTickAt: auto.lastTickAt,
    lastScanAt: auto.lastScanAt,
    config: configOf(auto),
    defaults: DEFAULT_AUTOMATION_CONFIG,
    state: auto.state,
    engine: engine ? { lastTickAt: engine.lastTickAt, source: engine.source, marketFeed: engine.marketFeed, lastError: engine.lastError } : null,
    decisions: decisions.map((d) => ({ ...d, detail: json(d.detail) })),
    serverTime: Date.now(),
  }
})

export const updatePaperAutomation = createServerFn({ method: "POST" })
  .validator(automationConfigSchema)
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    if (data.leverage > data.maxLeverage) throw new Error("Leverage melebihi leverage maksimal")
    await updateAutomationConfig(db, userId, data as AutomationConfig)
    return { ok: true }
  })

export const controlPaperAutomation = createServerFn({ method: "POST" })
  .validator(z.object({ action: z.enum(["START", "PAUSE", "RESUME", "STOP"]) }))
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    await setAutomationStatus(db, bitgetMarket, userId, data.action)
    return { ok: true }
  })

// ── Backtest ─────────────────────────────────────────────────────────────────

/** Batas candle per backtest (endpoint histori Bitget 100 candle/request). */
const MAX_BACKTEST_BARS = 6000
const WARMUP_BARS = 210

const backtestSchema = z.object({
  symbol: symbolSchema,
  interval: intervalSchema,
  from: z.number().int(),
  to: z.number().int(),
  initialCapital: z.number().min(10).max(10_000_000),
  leverage: z.number().int().min(1).max(125),
  riskPerTrade: z.number().min(0.0005).max(0.05),
  takerFeeRate: z.number().min(0).max(0.01),
  makerFeeRate: z.number().min(0).max(0.01),
  slippageRate: z.number().min(0).max(0.01),
  minConfidence: z.number().min(0).max(100),
  minRiskReward: z.number().min(0).max(20),
  exit: automationConfigSchema.shape.exit,
  maxDailyLoss: z.number().min(0).max(0.5),
  maxConsecutiveLosses: z.number().int().min(0).max(50),
  validation: z.enum(["NONE", "OOS", "WALK_FORWARD"]).default("OOS"),
})

export const runPaperBacktest = createServerFn({ method: "POST" })
  .validator(backtestSchema)
  .handler(async ({ data }) =>
    guard(async () => {
      const userId = await requireUserId()
      const now = Date.now()
      if (data.to <= data.from) throw new Error("Rentang tanggal tidak valid")
      const step = INTERVAL_MS[data.interval]
      const to = Math.min(data.to, now)
      const bars = Math.ceil((to - data.from) / step)
      if (bars + WARMUP_BARS > MAX_BACKTEST_BARS)
        throw new Error(`Rentang terlalu panjang: ${bars} candle (maks ${MAX_BACKTEST_BARS - WARMUP_BARS} per backtest untuk ${data.interval})`)
      const spec = await bitgetMarket.spec(data.symbol)
      if (!spec) throw new Error(`${data.symbol} bukan kontrak Bitget USDT-M`)
      const start = data.from - WARMUP_BARS * step
      const htfInterval = HTF_OF[data.interval]
      const [candles, htfCandles, funding] = await Promise.all([
        getCandleRange(data.symbol, data.interval, start, to, MAX_BACKTEST_BARS),
        htfInterval
          ? getCandleRange(data.symbol, htfInterval, start - 300 * INTERVAL_MS[htfInterval], to, 2000)
          : Promise.resolve(null),
        getFundingHistory(data.symbol, start, 30).catch(() => []),
      ])
      const closedCandles = candles.filter((c) => c.time + step <= now)
      if (closedCandles.length < WARMUP_BARS + 50)
        throw new Error(`Data Bitget hanya ${closedCandles.length} candle untuk rentang ini — terlalu sedikit untuk backtest`)
      const bt: BacktestData = {
        symbol: data.symbol,
        interval: data.interval,
        candles: closedCandles,
        htfInterval,
        htfCandles: htfCandles?.filter((c) => c.time + INTERVAL_MS[htfInterval!] <= now) ?? null,
        funding: [...funding].sort((a, b) => a.time - b.time),
        spec,
      }
      const settings: BacktestSettings = {
        ...DEFAULT_BACKTEST_SETTINGS,
        initialCapital: data.initialCapital,
        leverage: data.leverage,
        riskPerTrade: data.riskPerTrade,
        costs: { takerFeeRate: String(data.takerFeeRate), makerFeeRate: String(data.makerFeeRate), slippageRate: String(data.slippageRate) },
        minConfidence: data.minConfidence,
        minRiskReward: data.minRiskReward,
        exit: data.exit,
        maxDailyLoss: data.maxDailyLoss,
        maxConsecutiveLosses: data.maxConsecutiveLosses,
      }
      const firstIdx = Math.max(0, closedCandles.findIndex((c) => c.time >= data.from))
      const main = runBacktest(bt, settings, { from: Math.max(firstIdx, WARMUP_BARS), to: closedCandles.length })
      const oos = data.validation === "OOS" ? runOutOfSample(bt, settings, 0.7, Math.max(firstIdx, WARMUP_BARS)) : null
      const wf = data.validation === "WALK_FORWARD" ? runWalkForward(bt, settings, { warmup: Math.max(firstIdx, WARMUP_BARS) }) : null
      const result = {
        main,
        oos: oos ? { splitTime: oos.splitTime, inSample: oos.inSample.metrics, outOfSample: oos.outOfSample.metrics } : null,
        walkForward: wf,
        dataInfo: {
          bars: closedCandles.length,
          firstBar: closedCandles[0]?.time ?? null,
          lastBar: closedCandles.at(-1)?.time ?? null,
          htfBars: bt.htfCandles?.length ?? 0,
          fundingPoints: bt.funding.length,
          requestedFrom: data.from,
          truncated: closedCandles[0] ? closedCandles[0].time > start + step : false,
        },
      }
      const [saved] = await db
        .insert(ptBacktestsTable)
        .values({
          userId,
          symbol: data.symbol,
          interval: data.interval,
          fromTime: main.from,
          toTime: main.to,
          strategyVersion: SHORT_STRATEGY_VERSION,
          config: data as unknown as Record<string, unknown>,
          summary: main.metrics as unknown as Record<string, unknown>,
          result: result as unknown as Record<string, unknown>,
          createdAt: now,
        })
        .returning({ id: ptBacktestsTable.id })
      return { id: saved.id, json: JSON.stringify(result) }
    })
  )

export const listPaperBacktests = createServerFn().handler(async () => {
  const userId = await requireUserId()
  const rows = await db
    .select({
      id: ptBacktestsTable.id,
      symbol: ptBacktestsTable.symbol,
      interval: ptBacktestsTable.interval,
      fromTime: ptBacktestsTable.fromTime,
      toTime: ptBacktestsTable.toTime,
      strategyVersion: ptBacktestsTable.strategyVersion,
      summary: ptBacktestsTable.summary,
      createdAt: ptBacktestsTable.createdAt,
    })
    .from(ptBacktestsTable)
    .where(eq(ptBacktestsTable.userId, userId))
    .orderBy(desc(ptBacktestsTable.createdAt))
    .limit(50)
  return rows.map((r) => ({ ...r, summary: JSON.stringify(r.summary) }))
})

export const getPaperBacktest = createServerFn()
  .validator(z.object({ id: z.uuid() }))
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    const [row] = await db
      .select()
      .from(ptBacktestsTable)
      .where(and(eq(ptBacktestsTable.id, data.id), eq(ptBacktestsTable.userId, userId)))
    if (!row) throw new Error("Backtest tidak ditemukan")
    return { id: row.id, config: JSON.stringify(row.config), json: JSON.stringify(row.result) }
  })
