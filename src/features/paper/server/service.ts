/**
 * Layanan paper trading (server). PAPER TRADING SAJA: semua order dieksekusi
 * di dalam Traxio memakai harga publik Bitget. Tidak ada kode yang mengirim
 * order ke exchange, dan tidak ada API key yang dibutuhkan atau disimpan.
 *
 * Setiap perubahan saldo terjadi di dalam transaksi DB dengan baris akun
 * dikunci (SELECT … FOR UPDATE), sehingga worker, cron, dan aksi manual dari
 * UI tidak bisa saling menimpa.
 */
import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm"
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import type * as schema from "@/db/schema"
import {
  ptAccountsTable,
  ptEngineTable,
  ptEquityTable,
  ptLedgerTable,
  ptOrdersTable,
  ptPositionsTable,
  ptTradesTable,
} from "@/db/schema/paper-trading"
import type { ExitPlanJson, PaperAccountSettings, PtAccount, PtOrder, PtPosition } from "@/db/schema/paper-trading"
import { SINGLETON_ID } from "@/db/schema/_common"
import { accountSnapshot } from "../core/account"
import { ZERO, d, dmax, str, toNum } from "../core/decimal"
import type { DecInput } from "../core/decimal"
import {
  PaperTradeError,
  applyFunding,
  closeShort,
  effectiveStop,
  fundingPayment,
  openShort,
  processTriggers,
} from "../core/position"
import type { PriceWindow } from "../core/position"
import { sizeShort } from "../core/risk"
import type { ContractSpec, CostSettings, ExitReason, Fill, PositionState } from "../core/types"
import type { MarketPort, Quote } from "./market"

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

export const DEFAULT_INITIAL_BALANCE = "100"
export const DEFAULT_ACCOUNT_SETTINGS: PaperAccountSettings = {
  leverage: 1,
  riskPerTrade: 0.01,
  takerFeeRate: null,
  makerFeeRate: null,
  slippageRate: "0.0005",
  marginMode: "ISOLATED",
  exit: { mode: "SCALE_OUT", trailingRate: 0.015, breakevenAfterTp1: true },
}

/** Harga lebih tua dari ini tidak boleh dipakai membuka posisi. */
export const MAX_QUOTE_AGE_MS = 30_000
/** Snapshot ekuitas paling sering tiap menit per akun. */
const EQUITY_EVERY_MS = 60_000
/** Selisih waktu yang memicu pengejaran dengan candle 1m. */
const CATCH_UP_AFTER_MS = 90_000

export type Log = (m: string) => void

export function costsFor(settings: PaperAccountSettings, spec: ContractSpec): CostSettings {
  return {
    takerFeeRate: settings.takerFeeRate ?? spec.takerFeeRate,
    makerFeeRate: settings.makerFeeRate ?? spec.makerFeeRate,
    slippageRate: settings.slippageRate,
  }
}

const stateOf = (p: PtPosition) => p.state as unknown as PositionState

// ── Akun ─────────────────────────────────────────────────────────────────────

export async function getOrCreateAccount(db: Db, userId: string, now = Date.now()): Promise<PtAccount> {
  const existing = await db
    .select()
    .from(ptAccountsTable)
    .where(and(eq(ptAccountsTable.userId, userId), eq(ptAccountsTable.status, "ACTIVE")))
  if (existing[0]) return existing[0]
  const last = await db
    .select({ s: sql<number>`coalesce(max(${ptAccountsTable.session}), 0)` })
    .from(ptAccountsTable)
    .where(eq(ptAccountsTable.userId, userId))
  await db
    .insert(ptAccountsTable)
    .values({
      userId,
      session: Number(last[0]?.s ?? 0) + 1,
      initialBalance: DEFAULT_INITIAL_BALANCE,
      balance: DEFAULT_INITIAL_BALANCE,
      peakEquity: DEFAULT_INITIAL_BALANCE,
      settings: DEFAULT_ACCOUNT_SETTINGS,
      createdAt: now,
    })
    .onConflictDoNothing()
  const rows = await db
    .select()
    .from(ptAccountsTable)
    .where(and(eq(ptAccountsTable.userId, userId), eq(ptAccountsTable.status, "ACTIVE")))
  return rows[0]
}

async function lockAccount(tx: Db, accountId: string): Promise<PtAccount> {
  const rows = await tx.select().from(ptAccountsTable).where(eq(ptAccountsTable.id, accountId)).for("update")
  if (!rows[0]) throw new PaperTradeError("ACCOUNT", "Akun paper trading tidak ditemukan")
  if (rows[0].status !== "ACTIVE") throw new PaperTradeError("ACCOUNT", "Akun ini sudah diarsipkan (direset)")
  return rows[0]
}

async function openState(tx: Db, accountId: string) {
  const positions = await tx
    .select()
    .from(ptPositionsTable)
    .where(and(eq(ptPositionsTable.accountId, accountId), eq(ptPositionsTable.status, "OPEN")))
  const orders = await tx
    .select()
    .from(ptOrdersTable)
    .where(and(eq(ptOrdersTable.accountId, accountId), eq(ptOrdersTable.status, "PENDING")))
  return { positions, orders }
}

function snapshotOf(account: Pick<PtAccount, "balance">, positions: PtPosition[], orders: PtOrder[], quotes: Map<string, Quote>) {
  const marks = new Map<string, DecInput>()
  for (const p of positions) {
    const q = quotes.get(p.symbol)
    if (q) marks.set(p.symbol, String(q.markPrice))
  }
  const reserved = orders.reduce((s, o) => s.plus(o.reservedMargin), ZERO)
  return accountSnapshot(account.balance, positions.map(stateOf), marks, reserved)
}

/** Catat fill ke buku besar & perbarui total akun (di dalam transaksi). */
async function bookFill(tx: Db, account: PtAccount, positionId: string | null, fill: Fill, at: number): Promise<PtAccount> {
  const balance = d(account.balance).plus(fill.balanceDelta)
  const next: PtAccount = {
    ...account,
    balance: str(balance),
    realizedPnl: str(d(account.realizedPnl).plus(fill.grossPnl)),
    totalFees: str(d(account.totalFees).plus(fill.fee)),
    totalSlippage: str(d(account.totalSlippage).plus(fill.slippage)),
  }
  await tx.insert(ptLedgerTable).values({
    accountId: account.id,
    positionId,
    kind: fill.kind,
    reason: fill.reason,
    orderType: fill.orderType,
    refPrice: fill.refPrice,
    price: fill.price,
    qty: fill.qty,
    notional: fill.notional,
    fee: fill.fee,
    slippage: fill.slippage,
    grossPnl: fill.grossPnl,
    balanceDelta: fill.balanceDelta,
    balanceAfter: next.balance,
    at,
  })
  await tx
    .update(ptAccountsTable)
    .set({
      balance: next.balance,
      realizedPnl: next.realizedPnl,
      totalFees: next.totalFees,
      totalSlippage: next.totalSlippage,
    })
    .where(eq(ptAccountsTable.id, account.id))
  return next
}

async function bookFunding(tx: Db, account: PtAccount, positionId: string, amount: DecInput, rate: number, at: number) {
  const balance = d(account.balance).plus(amount)
  const next: PtAccount = { ...account, balance: str(balance), totalFunding: str(d(account.totalFunding).plus(amount)) }
  await tx.insert(ptLedgerTable).values({
    accountId: account.id,
    positionId,
    kind: "FUNDING",
    reason: `Funding ${(rate * 100).toFixed(4)}%`,
    balanceDelta: str(amount),
    balanceAfter: next.balance,
    at,
  })
  await tx
    .update(ptAccountsTable)
    .set({ balance: next.balance, totalFunding: next.totalFunding })
    .where(eq(ptAccountsTable.id, account.id))
  return next
}

export async function updateAccountSettings(db: Db, userId: string, patch: Partial<PaperAccountSettings>) {
  const account = await getOrCreateAccount(db, userId)
  const settings = { ...account.settings, ...patch, marginMode: "ISOLATED" as const }
  await db.update(ptAccountsTable).set({ settings }).where(eq(ptAccountsTable.id, account.id))
  return settings
}

/**
 * Reset = sesi simulasi baru. Akun lama diarsipkan (jurnalnya tetap ada untuk
 * analitik per sesi), order menunggu dibatalkan, posisi terbuka ditutup tanpa
 * masuk jurnal (simulasi lama dihentikan).
 */
export async function resetAccount(db: Db, userId: string, initialBalance: string, now = Date.now()) {
  if (!d(initialBalance).gt(0)) throw new PaperTradeError("BALANCE", "Saldo awal harus lebih dari 0")
  return db.transaction(async (tx) => {
    const current = await getOrCreateAccount(tx, userId, now)
    const account = await lockAccount(tx, current.id)
    await tx
      .update(ptOrdersTable)
      .set({ status: "CANCELLED", reason: "Akun direset", reservedMargin: "0", updatedAt: now })
      .where(and(eq(ptOrdersTable.accountId, account.id), eq(ptOrdersTable.status, "PENDING")))
    await tx
      .update(ptPositionsTable)
      .set({ status: "CLOSED", exitReason: "ACCOUNT_RESET", closedAt: now, updatedAt: now })
      .where(and(eq(ptPositionsTable.accountId, account.id), eq(ptPositionsTable.status, "OPEN")))
    await tx.update(ptAccountsTable).set({ status: "ARCHIVED", archivedAt: now }).where(eq(ptAccountsTable.id, account.id))
    const [created] = await tx
      .insert(ptAccountsTable)
      .values({
        userId,
        session: account.session + 1,
        initialBalance: str(initialBalance),
        balance: str(initialBalance),
        peakEquity: str(initialBalance),
        settings: account.settings,
        createdAt: now,
      })
      .returning()
    await tx.insert(ptLedgerTable).values({
      accountId: created.id,
      kind: "DEPOSIT",
      reason: "Saldo awal virtual",
      balanceDelta: str(initialBalance),
      balanceAfter: str(initialBalance),
      at: now,
    })
    return created
  })
}

// ── Order ────────────────────────────────────────────────────────────────────

export interface SignalRef {
  key: string
  confidence: number
  strategyVersion: string
  expiresAt: number
  entryReason: string
  snapshot: Record<string, unknown>
}

export interface PlaceOrderInput {
  symbol: string
  interval?: string | null
  type: "MARKET" | "LIMIT"
  limitPrice?: string | null
  /** Qty kontrak; kosong = dihitung dari risiko per trade (stop wajib). */
  qty?: string | null
  riskRate?: number | null
  leverage?: number | null
  stopLoss?: string | null
  takeProfits?: { price: string; fraction: string }[]
  trailing?: { distanceRate: string; activationPrice: string | null } | null
  breakevenAfterTp1?: boolean
  signal?: SignalRef | null
  mode: "MANUAL" | "AUTO"
  /** Order limit kedaluwarsa (ms). */
  expiresAt?: number | null
}

export interface PlaceOrderResult {
  orderId: string
  positionId: string | null
  status: "FILLED" | "PENDING"
  fill: Fill | null
}

function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } }
  return err?.code === "23505" || err?.cause?.code === "23505" || /unique|duplicate key/i.test(String((e as Error)?.message))
}

async function quoteFor(market: MarketPort, symbol: string, now: number): Promise<Quote> {
  const q = (await market.quotes()).get(symbol)
  if (!q) throw new PaperTradeError("NO_PRICE", `Harga ${symbol} tidak tersedia`)
  if (now - q.ts > MAX_QUOTE_AGE_MS)
    throw new PaperTradeError("STALE", `Data harga ${symbol} basi (${Math.round((now - q.ts) / 1000)} dtk) — order ditolak`)
  return q
}

export async function placeShortOrder(db: Db, market: MarketPort, userId: string, input: PlaceOrderInput, now = Date.now()): Promise<PlaceOrderResult> {
  const symbol = input.symbol.toUpperCase()
  const [spec, status] = await Promise.all([market.spec(symbol), market.status(symbol)])
  if (!spec) throw new PaperTradeError("SYMBOL", `${symbol} bukan kontrak USDT-M perpetual Bitget`)
  if (status !== "online") throw new PaperTradeError("SYMBOL", `${symbol} sedang tidak bisa diperdagangkan (status ${status})`)
  if (input.signal && now > input.signal.expiresAt) throw new PaperTradeError("EXPIRED", "Sinyal sudah kedaluwarsa")
  const quote = await quoteFor(market, symbol, now)
  const quotes = await market.quotes()
  const base = await getOrCreateAccount(db, userId, now)

  try {
    return await db.transaction(async (tx) => {
      let account = await lockAccount(tx, base.id)
      const leverage = input.leverage ?? account.settings.leverage
      const costs = costsFor(account.settings, spec)
      const { positions, orders } = await openState(tx, account.id)
      const snap = snapshotOf(account, positions, orders, quotes)
      const limit = input.type === "LIMIT" ? d(input.limitPrice ?? "0") : null
      if (limit && !limit.gt(0)) throw new PaperTradeError("PRICE", "Harga limit tidak valid")
      // Limit jual di bawah bid langsung terisi (marketable) → diperlakukan sebagai market.
      const marketable = !limit || limit.lte(quote.bid)
      const refPrice = marketable ? d(quote.bid) : limit!

      let qty: string
      if (input.qty) qty = input.qty
      else {
        if (!input.stopLoss) throw new PaperTradeError("STOP", "Stop loss wajib untuk ukuran berbasis risiko")
        const s = sizeShort({
          equity: snap.equity,
          available: snap.available,
          riskRate: input.riskRate ?? account.settings.riskPerTrade,
          entry: refPrice,
          stop: input.stopLoss,
          leverage,
          spec,
          costs,
        })
        if (!s.ok) throw new PaperTradeError("SIZE", s.reasons.join("; "))
        qty = s.qty
      }

      const exitPlan: ExitPlanJson = {
        takeProfits: input.takeProfits ?? [],
        trailing: input.trailing ?? null,
        breakevenAfterTp1: input.breakevenAfterTp1 ?? false,
      }

      if (marketable) {
        const r = openShort({
          spec,
          costs,
          price: refPrice,
          qty,
          leverage,
          orderType: "MARKET",
          stopLoss: input.stopLoss ?? null,
          takeProfits: exitPlan.takeProfits,
          trailing: exitPlan.trailing,
          breakevenAfterTp1: exitPlan.breakevenAfterTp1,
        })
        const need = d(r.fill.marginDelta).plus(r.fill.fee)
        if (need.gt(snap.available))
          throw new PaperTradeError("BALANCE", `Saldo tersedia tidak cukup: butuh ${str(need, 4)} USDT, tersedia ${str(snap.available, 4)} USDT`)
        const [order] = await tx
          .insert(ptOrdersTable)
          .values({
            accountId: account.id,
            userId,
            symbol,
            interval: input.interval ?? null,
            type: input.type,
            status: "FILLED",
            price: str(refPrice),
            qty: r.position.qty,
            leverage,
            stopLoss: input.stopLoss ?? null,
            exitPlan,
            signalKey: input.signal?.key ?? null,
            signalSnapshot: input.signal?.snapshot ?? null,
            mode: input.mode,
            reason: limit ? "Limit di bawah bid — langsung terisi" : null,
            checkedAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .returning()
        const positionId = await insertPosition(tx, account, order, r.position, input, now)
        account = await bookFill(tx, account, positionId, r.fill, now)
        await tx.update(ptOrdersTable).set({ positionId }).where(eq(ptOrdersTable.id, order.id))
        return { orderId: order.id, positionId, status: "FILLED" as const, fill: r.fill }
      }

      // Limit menunggu: cadangkan margin + fee maker.
      const q = d(qty)
      const notional = limit!.mul(q)
      const reserved = notional.div(leverage).plus(notional.mul(costs.makerFeeRate))
      if (reserved.gt(snap.available))
        throw new PaperTradeError("BALANCE", `Saldo tersedia tidak cukup untuk order limit: butuh ${str(reserved, 4)} USDT`)
      // Validasi sama seperti saat terisi nanti (qty, stop vs likuidasi, TP).
      openShort({ spec, costs, price: limit!, qty, leverage, orderType: "LIMIT", stopLoss: input.stopLoss ?? null, takeProfits: exitPlan.takeProfits })
      const [order] = await tx
        .insert(ptOrdersTable)
        .values({
          accountId: account.id,
          userId,
          symbol,
          interval: input.interval ?? null,
          type: "LIMIT",
          status: "PENDING",
          price: str(limit!),
          qty: str(q),
          leverage,
          reservedMargin: str(reserved),
          stopLoss: input.stopLoss ?? null,
          exitPlan,
          signalKey: input.signal?.key ?? null,
          signalSnapshot: input.signal?.snapshot ?? null,
          mode: input.mode,
          expiresAt: input.expiresAt ?? null,
          checkedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
      return { orderId: order.id, positionId: null, status: "PENDING" as const, fill: null }
    })
  } catch (e) {
    if (isUniqueViolation(e)) throw new PaperTradeError("DUPLICATE", "Sinyal ini sudah pernah dieksekusi di akun ini")
    throw e
  }
}

async function insertPosition(tx: Db, account: PtAccount, order: PtOrder, state: PositionState, input: Pick<PlaceOrderInput, "signal">, now: number) {
  const [pos] = await tx
    .insert(ptPositionsTable)
    .values({
      accountId: account.id,
      userId: account.userId,
      orderId: order.id,
      symbol: order.symbol,
      interval: order.interval,
      status: "OPEN",
      state: state as unknown as Record<string, unknown>,
      entryPrice: state.entryPrice,
      qty: state.qty,
      margin: state.margin,
      leverage: state.leverage,
      signalKey: order.signalKey,
      signalSnapshot: order.signalSnapshot,
      strategyVersion: input.signal?.strategyVersion ?? null,
      confidence: input.signal?.confidence ?? null,
      mode: order.mode,
      entryReason: input.signal?.entryReason ?? (order.mode === "MANUAL" ? "Manual" : null),
      openedAt: now,
      lastFundingAt: now,
      checkedAt: now,
      updatedAt: now,
    })
    .returning({ id: ptPositionsTable.id })
  return pos.id
}

export async function cancelOrder(db: Db, userId: string, orderId: string, now = Date.now()) {
  const rows = await db
    .update(ptOrdersTable)
    .set({ status: "CANCELLED", reservedMargin: "0", reason: "Dibatalkan user", updatedAt: now })
    .where(and(eq(ptOrdersTable.id, orderId), eq(ptOrdersTable.userId, userId), eq(ptOrdersTable.status, "PENDING")))
    .returning({ id: ptOrdersTable.id })
  if (!rows[0]) throw new PaperTradeError("ORDER", "Order tidak ditemukan atau sudah tidak menunggu")
}

// ── Posisi ───────────────────────────────────────────────────────────────────

/** Simpan state baru + fill; bila qty habis → tutup & tulis jurnal. */
async function persistPosition(
  tx: Db,
  account: PtAccount,
  row: PtPosition,
  state: PositionState,
  fills: Fill[],
  at: number
): Promise<{ account: PtAccount; closed: boolean }> {
  let acc = account
  for (const f of fills) acc = await bookFill(tx, acc, row.id, f, at)
  const closed = d(state.qty).lte(0)
  const lastFill = fills.at(-1)
  const liquidated = closed && lastFill?.reason === "LIQUIDATION"
  await tx
    .update(ptPositionsTable)
    .set({
      state: state as unknown as Record<string, unknown>,
      qty: state.qty,
      margin: state.margin,
      status: closed ? (liquidated ? "LIQUIDATED" : "CLOSED") : "OPEN",
      closedAt: closed ? at : null,
      exitReason: closed ? (lastFill?.reason ?? null) : null,
      updatedAt: at,
    })
    .where(eq(ptPositionsTable.id, row.id))
  if (closed) await writeJournal(tx, acc, { ...row, state: state as unknown as Record<string, unknown> }, at, lastFill?.reason ?? "MANUAL")
  return { account: acc, closed }
}

async function writeJournal(tx: Db, account: PtAccount, row: PtPosition, exitTime: number, exitReason: string) {
  const state = stateOf(row)
  const closes = await tx
    .select({ price: ptLedgerTable.price, qty: ptLedgerTable.qty })
    .from(ptLedgerTable)
    .where(and(eq(ptLedgerTable.positionId, row.id), eq(ptLedgerTable.kind, "CLOSE")))
  const totalQty = closes.reduce((s, c) => s.plus(c.qty ?? 0), ZERO)
  const exitPrice = totalQty.gt(0) ? closes.reduce((s, c) => s.plus(d(c.price ?? 0).mul(c.qty ?? 0)), ZERO).div(totalQty) : d(state.entryPrice)
  const net = d(state.realizedPnl).minus(state.fees).plus(state.funding)
  const [order] = await tx.select().from(ptOrdersTable).where(eq(ptOrdersTable.id, row.orderId))
  const stopAtEntry = order?.stopLoss ?? null
  const initialRisk = stopAtEntry ? d(stopAtEntry).minus(state.entryPrice).mul(state.initialQty) : null
  const snap = (row.signalSnapshot ?? null) as Record<string, unknown> | null
  const plan = (snap?.plan ?? null) as { riskReward?: number } | null
  await tx
    .insert(ptTradesTable)
    .values({
      accountId: account.id,
      userId: account.userId,
      positionId: row.id,
      session: account.session,
      symbol: row.symbol,
      interval: row.interval,
      signalKey: row.signalKey,
      strategyVersion: row.strategyVersion,
      mode: row.mode,
      entryPrice: state.entryPrice,
      exitPrice: str(exitPrice),
      qty: state.initialQty,
      leverage: state.leverage,
      entryTime: row.openedAt,
      exitTime,
      durationMs: exitTime - row.openedAt,
      stopLoss: stopAtEntry,
      takeProfits: (order?.exitPlan.takeProfits ?? []).map((t) => t.price),
      grossPnl: state.realizedPnl,
      netPnl: str(net),
      fees: state.fees,
      funding: state.funding,
      slippage: state.slippage,
      initialRisk: initialRisk ? str(initialRisk) : null,
      plannedRiskReward: typeof plan?.riskReward === "number" ? plan.riskReward : null,
      confidence: row.confidence,
      result: net.gt(0.01) ? "WIN" : net.lt(-0.01) ? "LOSS" : "BREAKEVEN",
      entryReason: row.entryReason,
      exitReason,
      marketConditions: snap
        ? {
            trend: snap.trend ?? null,
            htf: snap.htf ?? null,
            momentum: snap.momentum ?? null,
            market: snap.market ?? null,
            classification: snap.classification ?? null,
          }
        : null,
      indicators: (snap?.indicators as Record<string, unknown> | undefined) ?? null,
      signalSnapshot: snap,
    })
    .onConflictDoNothing()
}

export async function closePositionManual(
  db: Db,
  market: MarketPort,
  userId: string,
  positionId: string,
  opts: { fraction?: number; reason?: ExitReason } = {},
  now = Date.now()
) {
  const fraction = opts.fraction ?? 1
  if (!(fraction > 0 && fraction <= 1)) throw new PaperTradeError("QTY", "Porsi penutupan harus antara 0 dan 100%")
  const [row0] = await db.select().from(ptPositionsTable).where(and(eq(ptPositionsTable.id, positionId), eq(ptPositionsTable.userId, userId)))
  if (!row0 || row0.status !== "OPEN") throw new PaperTradeError("POSITION", "Posisi tidak ditemukan atau sudah ditutup")
  const spec = await market.spec(row0.symbol)
  if (!spec) throw new PaperTradeError("SYMBOL", "Spesifikasi kontrak tidak tersedia")
  const quote = await quoteFor(market, row0.symbol, now)
  return db.transaction(async (tx) => {
    const account = await lockAccount(tx, row0.accountId)
    const [row] = await tx.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, positionId)).for("update")
    if (!row || row.status !== "OPEN") throw new PaperTradeError("POSITION", "Posisi sudah ditutup")
    const state = stateOf(row)
    const qty = fraction >= 1 ? state.qty : str(d(state.qty).mul(fraction))
    const r = closeShort(state, { spec, costs: costsFor(account.settings, spec), price: quote.ask, qty, reason: opts.reason ?? "MANUAL" })
    const res = await persistPosition(tx, account, row, r.position, [r.fill], now)
    return { closed: res.closed, fill: r.fill }
  })
}

export interface RiskUpdate {
  stopLoss?: string | null
  takeProfits?: { price: string; fraction: string }[]
  trailing?: { distanceRate: string; activationPrice: string | null } | null
}

export async function updatePositionRisk(db: Db, market: MarketPort, userId: string, positionId: string, patch: RiskUpdate, now = Date.now()) {
  const [row0] = await db.select().from(ptPositionsTable).where(and(eq(ptPositionsTable.id, positionId), eq(ptPositionsTable.userId, userId)))
  if (!row0 || row0.status !== "OPEN") throw new PaperTradeError("POSITION", "Posisi tidak ditemukan atau sudah ditutup")
  const quote = await quoteFor(market, row0.symbol, now)
  return db.transaction(async (tx) => {
    await lockAccount(tx, row0.accountId)
    const [row] = await tx.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, positionId)).for("update")
    if (!row || row.status !== "OPEN") throw new PaperTradeError("POSITION", "Posisi sudah ditutup")
    let state = stateOf(row)
    const mark = d(quote.markPrice)
    if (patch.stopLoss !== undefined) {
      if (patch.stopLoss !== null) {
        const sl = d(patch.stopLoss)
        if (sl.lte(mark)) throw new PaperTradeError("STOP", "Stop loss short harus di atas harga mark saat ini")
        if (sl.gte(state.liquidationPrice)) throw new PaperTradeError("STOP_LIQ", "Stop loss di atas perkiraan harga likuidasi")
      }
      state = { ...state, stopLoss: patch.stopLoss === null ? null : str(patch.stopLoss) }
    }
    if (patch.takeProfits) {
      for (const t of patch.takeProfits)
        if (d(t.price).gte(mark)) throw new PaperTradeError("TP", "Take profit short harus di bawah harga mark saat ini")
      state = {
        ...state,
        takeProfits: [...patch.takeProfits]
          .sort((a, b) => d(b.price).cmp(a.price))
          .map((t) => ({ price: str(t.price), fraction: str(t.fraction), hit: false })),
      }
    }
    if (patch.trailing !== undefined)
      state = {
        ...state,
        trailing: patch.trailing
          ? {
              distanceRate: str(patch.trailing.distanceRate),
              activationPrice: patch.trailing.activationPrice,
              active: patch.trailing.activationPrice === null,
              extreme: patch.trailing.activationPrice === null ? str(mark) : null,
            }
          : null,
      }
    await tx
      .update(ptPositionsTable)
      .set({ state: state as unknown as Record<string, unknown>, updatedAt: now })
      .where(eq(ptPositionsTable.id, positionId))
    return state
  })
}

// ── Mesin (tick) ─────────────────────────────────────────────────────────────

export interface SymbolWindow extends PriceWindow {
  /** Waktu data terakhir. */
  ts: number
}

/** Ambil lease mesin (worker atau cron). false = proses lain sedang memegangnya. */
export async function acquireLease(db: Db, holder: string, source: "WORKER" | "CRON", ttlMs: number, now = Date.now()) {
  await db
    .insert(ptEngineTable)
    .values({ id: SINGLETON_ID, lastTickAt: 0, source, marketFeed: "idle", leaseHolder: null, leaseUntil: 0 })
    .onConflictDoNothing()
  const rows = await db
    .update(ptEngineTable)
    .set({ leaseHolder: holder, leaseUntil: now + ttlMs })
    .where(
      and(
        eq(ptEngineTable.id, SINGLETON_ID),
        sql`(${ptEngineTable.leaseUntil} < ${now} or ${ptEngineTable.leaseHolder} = ${holder})`
      )
    )
    .returning({ id: ptEngineTable.id })
  return rows.length > 0
}

export async function heartbeat(db: Db, source: "WORKER" | "CRON", marketFeed: string, error: string | null, now = Date.now()) {
  await db
    .update(ptEngineTable)
    .set({ lastTickAt: now, source, marketFeed, lastError: error })
    .where(eq(ptEngineTable.id, SINGLETON_ID))
}

const fundingCache = new Map<string, { at: number; since: number; rows: { time: number; rate: number }[] }>()

/** Jadwal funding berikutnya setelah `after` (kelipatan interval, UTC). */
export const nextFundingAfter = (after: number, intervalHours: number) => {
  const step = Math.max(1, intervalHours) * 3_600_000
  return Math.floor(after / step) * step + step
}

/**
 * Funding yang sudah diselesaikan sejak `since`. Riwayat hanya diambil setelah
 * jadwal funding berikutnya lewat, dan hasilnya dipakai bersama semua posisi
 * simbol itu selama 60 detik (satu request per simbol, bukan per posisi).
 */
async function fundingRowsFor(market: MarketPort, symbol: string, since: number, intervalHours: number, now: number) {
  if (now < nextFundingAfter(since, intervalHours) + 15_000) return []
  const c = fundingCache.get(symbol)
  if (c && now - c.at < 60_000 && c.since <= since) return c.rows.filter((r) => r.time > since)
  const rows = await market.fundingSince(symbol, since)
  fundingCache.set(symbol, { at: now, since, rows })
  return rows
}

const windowFromQuote = (q: Quote): SymbolWindow => ({
  open: String(q.markPrice),
  high: String(q.markPrice),
  low: String(q.markPrice),
  last: String(q.markPrice),
  ts: q.ts,
})

export interface TickStats {
  positions: number
  orders: number
  fills: number
  funding: number
  closed: number
  skippedStale: number
  caughtUp: number
}

/**
 * Satu putaran mesin: order limit, trigger posisi (SL/TP/trailing/likuidasi),
 * funding, lalu snapshot ekuitas. Idempoten: dijalankan dua kali dengan harga
 * yang sama tidak mengubah apa pun.
 */
export async function processMarket(
  db: Db,
  market: MarketPort,
  windows: Map<string, SymbolWindow>,
  now = Date.now(),
  log: Log = () => {}
): Promise<TickStats> {
  const stats: TickStats = { positions: 0, orders: 0, fills: 0, funding: 0, closed: 0, skippedStale: 0, caughtUp: 0 }
  const positions = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.status, "OPEN"))
  const orders = await db.select().from(ptOrdersTable).where(eq(ptOrdersTable.status, "PENDING"))
  if (positions.length === 0 && orders.length === 0) return stats
  const quotes = await market.quotes()
  const windowFor = (symbol: string): SymbolWindow | null => {
    const w = windows.get(symbol)
    if (w && now - w.ts <= MAX_QUOTE_AGE_MS) return w
    const q = quotes.get(symbol)
    return q ? windowFromQuote(q) : null
  }

  for (const order of orders) {
    stats.orders++
    try {
      const spec = await market.spec(order.symbol)
      if (!spec) continue
      // Kejar ketertinggalan: candle 1m sejak pemeriksaan terakhir.
      const replay: SymbolWindow[] = []
      if (now - order.checkedAt > CATCH_UP_AFTER_MS) {
        const candles = await market.minuteCandlesSince(order.symbol, order.checkedAt)
        for (const c of candles) replay.push({ open: String(c.open), high: String(c.high), low: String(c.low), last: String(c.close), ts: c.time + 60_000 })
        if (replay.length) stats.caughtUp++
      }
      const live = windowFor(order.symbol)
      if (live && now - live.ts <= MAX_QUOTE_AGE_MS) replay.push(live)
      else stats.skippedStale++
      const res = await db.transaction(async (tx) => {
        const account = await lockAccount(tx, order.accountId).catch(() => null)
        const [o] = await tx.select().from(ptOrdersTable).where(eq(ptOrdersTable.id, order.id)).for("update")
        if (!account || !o || o.status !== "PENDING") return null
        for (const w of replay) {
          if (o.expiresAt && w.ts > o.expiresAt) break
          if (d(w.high).gte(o.price)) return fillLimit(tx, account, o, spec, Math.min(w.ts, now))
        }
        if (o.expiresAt && now > o.expiresAt) {
          await tx.update(ptOrdersTable).set({ status: "EXPIRED", reservedMargin: "0", reason: "Kedaluwarsa", updatedAt: now }).where(eq(ptOrdersTable.id, o.id))
          return null
        }
        const last = replay.at(-1)
        if (last) await tx.update(ptOrdersTable).set({ checkedAt: Math.max(o.checkedAt, Math.min(last.ts, now)) }).where(eq(ptOrdersTable.id, o.id))
        return null
      })
      if (res) {
        stats.fills++
        log(`order limit ${order.symbol} terisi @ ${res}`)
      }
    } catch (e) {
      log(`order ${order.id}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  for (const pos of positions) {
    stats.positions++
    try {
      const spec = await market.spec(pos.symbol)
      if (!spec) continue
      const replay: SymbolWindow[] = []
      if (now - pos.checkedAt > CATCH_UP_AFTER_MS) {
        const candles = await market.minuteCandlesSince(pos.symbol, pos.checkedAt)
        for (const c of candles)
          if (c.time + 60_000 > pos.checkedAt)
            replay.push({ open: String(c.open), high: String(c.high), low: String(c.low), last: String(c.close), ts: c.time + 60_000 })
        if (replay.length) stats.caughtUp++
      }
      const live = windowFor(pos.symbol)
      const liveOk = !!live && now - live.ts <= MAX_QUOTE_AGE_MS
      if (liveOk) replay.push(live)
      else stats.skippedStale++
      const funding = (await fundingRowsFor(market, pos.symbol, pos.lastFundingAt, spec.fundingIntervalHours, now)).filter(
        (f) => f.time > pos.lastFundingAt && f.time > pos.openedAt && f.time <= now
      )
      if (replay.length === 0 && funding.length === 0) continue

      const outcome = await db.transaction(async (tx) => {
        let account = await lockAccount(tx, pos.accountId).catch(() => null)
        const [row] = await tx.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, pos.id)).for("update")
        if (!account || !row || row.status !== "OPEN") return null
        const costs = costsFor(account.settings, spec)
        let state = stateOf(row)
        let fundingAt = row.lastFundingAt
        let fundingCount = 0
        const events = [
          ...replay.map((w) => ({ t: w.ts, w })),
          ...funding.map((f) => ({ t: f.time, f })),
        ].sort((a, b) => a.t - b.t)
        let lastPrice = d(replay.at(-1)?.last ?? row.entryPrice)
        const allFills: Fill[] = []
        let closed = false
        for (const ev of events) {
          if ("w" in ev && ev.w) {
            if (ev.t <= row.checkedAt && ev !== events.at(-1)) continue
            const r = processTriggers(state, ev.w, spec, costs)
            state = r.position
            lastPrice = d(ev.w.last)
            if (r.fills.length) allFills.push(...r.fills)
            if (r.closed) {
              const res = await persistPosition(tx, account, row, state, allFills, Math.min(ev.t, now))
              account = res.account
              closed = true
              break
            }
          } else if ("f" in ev && ev.f) {
            const amount = fundingPayment(state, lastPrice, ev.f.rate)
            state = applyFunding(state, amount)
            account = await bookFunding(tx, account, row.id, amount, ev.f.rate, ev.f.time)
            fundingAt = Math.max(fundingAt, ev.f.time)
            fundingCount++
          }
        }
        if (!closed) await persistPosition(tx, account, row, state, allFills, now)
        const checkedAt = Math.max(row.checkedAt, Math.min(replay.at(-1)?.ts ?? row.checkedAt, now))
        await tx.update(ptPositionsTable).set({ lastFundingAt: fundingAt, checkedAt }).where(eq(ptPositionsTable.id, row.id))
        return { fills: allFills.length, closed, funding: fundingCount, reason: allFills.at(-1)?.reason }
      })
      if (outcome) {
        stats.fills += outcome.fills
        stats.funding += outcome.funding
        if (outcome.closed) {
          stats.closed++
          log(`${pos.symbol} ditutup: ${outcome.reason}`)
        }
      }
    } catch (e) {
      log(`posisi ${pos.id}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const accountIds = [...new Set([...positions.map((p) => p.accountId), ...orders.map((o) => o.accountId)])]
  for (const id of accountIds) await recordEquity(db, id, quotes, now).catch((e) => log(`equity ${id}: ${String(e)}`))
  return stats
}

async function fillLimit(tx: Db, account: PtAccount, order: PtOrder, spec: ContractSpec, at: number): Promise<string> {
  const costs = costsFor(account.settings, spec)
  const r = openShort({
    spec,
    costs,
    price: order.price,
    qty: order.qty,
    leverage: order.leverage,
    orderType: "LIMIT",
    stopLoss: order.stopLoss,
    takeProfits: order.exitPlan.takeProfits,
    trailing: order.exitPlan.trailing,
    breakevenAfterTp1: order.exitPlan.breakevenAfterTp1,
  })
  const snap = order.signalSnapshot as Record<string, unknown> | null
  const positionId = await insertPosition(
    tx,
    account,
    order,
    r.position,
    {
      signal: order.signalKey
        ? {
            key: order.signalKey,
            confidence: Number(snap?.confidence ?? 0),
            strategyVersion: String(snap?.strategyVersion ?? ""),
            expiresAt: Number(snap?.expiresAt ?? 0),
            entryReason: "Order limit terisi",
            snapshot: snap ?? {},
          }
        : null,
    },
    at
  )
  await bookFill(tx, account, positionId, r.fill, at)
  await tx
    .update(ptOrdersTable)
    .set({ status: "FILLED", reservedMargin: "0", positionId, updatedAt: at, checkedAt: at })
    .where(eq(ptOrdersTable.id, order.id))
  return r.fill.price
}

/** Snapshot ekuitas + perbarui puncak & drawdown maksimal akun. */
export async function recordEquity(db: Db, accountId: string, quotes: Map<string, Quote>, now = Date.now(), force = false) {
  const [last] = await db
    .select({ at: ptEquityTable.at })
    .from(ptEquityTable)
    .where(eq(ptEquityTable.accountId, accountId))
    .orderBy(desc(ptEquityTable.at))
    .limit(1)
  if (!force && last && now - last.at < EQUITY_EVERY_MS) return
  const [account] = await db.select().from(ptAccountsTable).where(eq(ptAccountsTable.id, accountId))
  if (!account || account.status !== "ACTIVE") return
  const { positions, orders } = await openState(db, accountId)
  const snap = snapshotOf(account, positions, orders, quotes)
  await db.insert(ptEquityTable).values({
    accountId,
    at: now,
    balance: snap.balance,
    equity: snap.equity,
    unrealizedPnl: snap.unrealizedPnl,
    usedMargin: snap.usedMargin,
  })
  const peak = dmax(account.peakEquity, snap.equity)
  const dd = peak.gt(0) ? toNum(peak.minus(snap.equity).div(peak)) : 0
  await db
    .update(ptAccountsTable)
    .set({ peakEquity: str(peak), maxDrawdown: Math.max(account.maxDrawdown, dd) })
    .where(eq(ptAccountsTable.id, accountId))
}

// ── Baca ─────────────────────────────────────────────────────────────────────

export async function getAccountOverview(db: Db, market: MarketPort, userId: string, now = Date.now()) {
  const account = await getOrCreateAccount(db, userId, now)
  const { positions, orders } = await openState(db, account.id)
  let quotes = new Map<string, Quote>()
  let marketError: string | null = null
  try {
    quotes = await market.quotes()
  } catch (e) {
    marketError = e instanceof Error ? e.message : "Data pasar tidak tersedia"
  }
  const snap = snapshotOf(account, positions, orders, quotes)
  const dayStart = Math.floor(now / 86_400_000) * 86_400_000
  const [dayRow] = await db
    .select({ equity: ptEquityTable.equity })
    .from(ptEquityTable)
    .where(and(eq(ptEquityTable.accountId, account.id), lt(ptEquityTable.at, dayStart)))
    .orderBy(desc(ptEquityTable.at))
    .limit(1)
  const dayStartEquity = dayRow?.equity ?? account.initialBalance
  const [engine] = await db.select().from(ptEngineTable).where(eq(ptEngineTable.id, SINGLETON_ID))
  return {
    account,
    snapshot: snap,
    dayStartEquity,
    dailyPnl: str(d(snap.equity).minus(dayStartEquity)),
    netPnl: str(d(snap.equity).minus(account.initialBalance)),
    roiPct: d(account.initialBalance).gt(0) ? toNum(d(snap.equity).minus(account.initialBalance).div(account.initialBalance).mul(100)) : 0,
    positions: positions.map((p) => {
      const q = quotes.get(p.symbol)
      const state = stateOf(p)
      const stop = effectiveStop(state)
      return {
        ...p,
        state,
        markPrice: q?.markPrice ?? null,
        quoteTs: q?.ts ?? null,
        effectiveStop: stop ? str(stop.price) : null,
        effectiveStopReason: stop?.reason ?? null,
        liquidationPrice: state.liquidationPrice,
      }
    }),
    orders,
    engine: engine ?? null,
    marketError,
    serverTime: now,
  }
}

export async function listEquity(db: Db, accountId: string, limit = 2000) {
  const rows = await db
    .select()
    .from(ptEquityTable)
    .where(eq(ptEquityTable.accountId, accountId))
    .orderBy(desc(ptEquityTable.at))
    .limit(limit)
  return rows.reverse()
}

export async function listTrades(db: Db, userId: string, opts: { accountIds?: string[] } = {}) {
  const where = opts.accountIds?.length
    ? and(eq(ptTradesTable.userId, userId), inArray(ptTradesTable.accountId, opts.accountIds))
    : eq(ptTradesTable.userId, userId)
  return db.select().from(ptTradesTable).where(where).orderBy(desc(ptTradesTable.exitTime)).limit(5000)
}

export async function listAccounts(db: Db, userId: string) {
  return db.select().from(ptAccountsTable).where(eq(ptAccountsTable.userId, userId)).orderBy(asc(ptAccountsTable.session))
}

export async function listOrderHistory(db: Db, accountId: string, limit = 100) {
  return db.select().from(ptOrdersTable).where(eq(ptOrdersTable.accountId, accountId)).orderBy(desc(ptOrdersTable.createdAt)).limit(limit)
}

export async function listClosedPositionsForSymbol(db: Db, userId: string, symbol: string, limit = 50) {
  return db
    .select()
    .from(ptTradesTable)
    .where(and(eq(ptTradesTable.userId, userId), eq(ptTradesTable.symbol, symbol)))
    .orderBy(desc(ptTradesTable.exitTime))
    .limit(limit)
}
