/**
 * Paper trading futures (SHORT) — SIMULASI SAJA. Tidak ada tabel/kolom yang
 * menyimpan API key exchange atau terhubung ke order nyata. Saldo di sini
 * adalah dana virtual dan tidak pernah dicampur dengan saldo exchange.
 *
 * Angka uang/harga/qty: numeric (string di JS) supaya tepat (Decimal).
 * Waktu domain: epoch ms (bigint). createdAt teks mengikuti pola tabel lain.
 */
import { sql } from "drizzle-orm"
import {
  bigint,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { nowText } from "./_common"

const money = (name: string) => numeric(name, { precision: 38, scale: 18 })
const ms = (name: string) => bigint(name, { mode: "number" })

export interface PaperAccountSettings {
  leverage: number
  /** Pecahan ekuitas per trade (manual: saran ukuran; otomatis: wajib). */
  riskPerTrade: number
  /** null = pakai fee kontrak Bitget. */
  takerFeeRate: string | null
  makerFeeRate: string | null
  slippageRate: string
  marginMode: "ISOLATED"
  exit: { mode: "SCALE_OUT" | "SINGLE_TP2" | "SINGLE_TP3" | "TRAILING"; trailingRate: number; breakevenAfterTp1: boolean }
}

export const ptAccountsTable = pgTable(
  "pt_accounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    /** Nomor sesi simulasi; reset = sesi baru, sesi lama diarsipkan (riwayat tetap ada). */
    session: integer().notNull().default(1),
    status: text({ enum: ["ACTIVE", "ARCHIVED"] }).notNull().default("ACTIVE"),
    initialBalance: money("initial_balance").notNull(),
    /** Saldo wallet virtual = awal + PnL terealisasi − fee + funding. */
    balance: money("balance").notNull(),
    realizedPnl: money("realized_pnl").notNull().default("0"),
    totalFees: money("total_fees").notNull().default("0"),
    totalFunding: money("total_funding").notNull().default("0"),
    totalSlippage: money("total_slippage").notNull().default("0"),
    peakEquity: money("peak_equity").notNull(),
    /** Pecahan, mis. 0.12 = 12%. */
    maxDrawdown: doublePrecision("max_drawdown").notNull().default(0),
    settings: jsonb().$type<PaperAccountSettings>().notNull(),
    createdAt: ms("created_at").notNull(),
    archivedAt: ms("archived_at"),
  },
  (t) => [
    uniqueIndex("pt_accounts_active_user_idx").on(t.userId).where(sql`status = 'ACTIVE'`),
    index("pt_accounts_user_idx").on(t.userId, t.session),
  ]
)

export interface ExitPlanJson {
  takeProfits: { price: string; fraction: string }[]
  trailing: { distanceRate: string; activationPrice: string | null } | null
  breakevenAfterTp1: boolean
}

export const ptOrdersTable = pgTable(
  "pt_orders",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull(),
    userId: uuid("user_id").notNull(),
    symbol: text().notNull(),
    interval: text(),
    side: text({ enum: ["SHORT"] }).notNull().default("SHORT"),
    type: text({ enum: ["MARKET", "LIMIT"] }).notNull(),
    status: text({ enum: ["PENDING", "FILLED", "CANCELLED", "EXPIRED", "REJECTED"] }).notNull(),
    /** Harga limit (LIMIT) atau harga referensi saat order dibuat (MARKET). */
    price: money("price").notNull(),
    qty: money("qty").notNull(),
    leverage: integer().notNull(),
    /** Margin + fee yang dicadangkan selama order limit menunggu. */
    reservedMargin: money("reserved_margin").notNull().default("0"),
    stopLoss: money("stop_loss"),
    exitPlan: jsonb("exit_plan").$type<ExitPlanJson>().notNull(),
    /** Kunci sinyal — unik per akun supaya satu sinyal tidak pernah dieksekusi dua kali. */
    signalKey: text("signal_key"),
    signalSnapshot: jsonb("signal_snapshot").$type<Record<string, unknown> | null>(),
    mode: text({ enum: ["MANUAL", "AUTO"] }).notNull(),
    reason: text(),
    expiresAt: ms("expires_at"),
    positionId: uuid("position_id"),
    /** Harga sudah diperiksa sampai waktu ini (untuk mengejar ketertinggalan setelah restart). */
    checkedAt: ms("checked_at").notNull(),
    createdAt: ms("created_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("pt_orders_account_signal_idx").on(t.accountId, t.signalKey).where(sql`signal_key is not null`),
    index("pt_orders_status_idx").on(t.status, t.symbol),
    index("pt_orders_account_idx").on(t.accountId, t.createdAt),
  ]
)

export const ptPositionsTable = pgTable(
  "pt_positions",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull(),
    userId: uuid("user_id").notNull(),
    orderId: uuid("order_id").notNull(),
    symbol: text().notNull(),
    interval: text(),
    status: text({ enum: ["OPEN", "CLOSED", "LIQUIDATED"] }).notNull(),
    /** PositionState lengkap (features/paper/core/types.ts) — sumber kebenaran. */
    state: jsonb().$type<Record<string, unknown>>().notNull(),
    entryPrice: money("entry_price").notNull(),
    qty: money("qty").notNull(),
    margin: money("margin").notNull(),
    leverage: integer().notNull(),
    signalKey: text("signal_key"),
    signalSnapshot: jsonb("signal_snapshot").$type<Record<string, unknown> | null>(),
    strategyVersion: text("strategy_version"),
    confidence: integer(),
    mode: text({ enum: ["MANUAL", "AUTO"] }).notNull(),
    entryReason: text("entry_reason"),
    exitReason: text("exit_reason"),
    exitPrice: money("exit_price"),
    openedAt: ms("opened_at").notNull(),
    closedAt: ms("closed_at"),
    /** Timestamp funding terakhir yang sudah diselesaikan. */
    lastFundingAt: ms("last_funding_at").notNull(),
    /** Harga sudah diperiksa sampai waktu ini (untuk mengejar ketertinggalan setelah restart). */
    checkedAt: ms("checked_at").notNull(),
    updatedAt: ms("updated_at").notNull(),
  },
  (t) => [
    index("pt_positions_account_status_idx").on(t.accountId, t.status),
    index("pt_positions_status_symbol_idx").on(t.status, t.symbol),
  ]
)

/** Buku besar: setiap perubahan saldo tercatat (fill, funding, reset). */
export const ptLedgerTable = pgTable(
  "pt_ledger",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull(),
    positionId: uuid("position_id"),
    kind: text({ enum: ["OPEN", "CLOSE", "FUNDING", "DEPOSIT"] }).notNull(),
    reason: text().notNull(),
    orderType: text("order_type"),
    refPrice: money("ref_price"),
    price: money("price"),
    qty: money("qty"),
    notional: money("notional"),
    fee: money("fee").notNull().default("0"),
    slippage: money("slippage").notNull().default("0"),
    grossPnl: money("gross_pnl").notNull().default("0"),
    balanceDelta: money("balance_delta").notNull(),
    balanceAfter: money("balance_after").notNull(),
    at: ms("at").notNull(),
  },
  (t) => [index("pt_ledger_account_idx").on(t.accountId, t.at)]
)

/** Jurnal trade tertutup. Ditulis sekali, tidak pernah diubah (snapshot sinyal ikut disimpan). */
export const ptTradesTable = pgTable(
  "pt_trades",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull(),
    userId: uuid("user_id").notNull(),
    positionId: uuid("position_id").notNull().unique(),
    session: integer().notNull(),
    symbol: text().notNull(),
    interval: text(),
    signalKey: text("signal_key"),
    strategyVersion: text("strategy_version"),
    direction: text({ enum: ["SHORT"] }).notNull().default("SHORT"),
    mode: text({ enum: ["MANUAL", "AUTO"] }).notNull(),
    entryPrice: money("entry_price").notNull(),
    /** Harga keluar rata-rata tertimbang qty. */
    exitPrice: money("exit_price").notNull(),
    qty: money("qty").notNull(),
    leverage: integer().notNull(),
    entryTime: ms("entry_time").notNull(),
    exitTime: ms("exit_time").notNull(),
    durationMs: ms("duration_ms").notNull(),
    stopLoss: money("stop_loss"),
    takeProfits: jsonb("take_profits").$type<string[]>().notNull(),
    grossPnl: money("gross_pnl").notNull(),
    netPnl: money("net_pnl").notNull(),
    fees: money("fees").notNull(),
    funding: money("funding").notNull(),
    slippage: money("slippage").notNull(),
    initialRisk: money("initial_risk"),
    plannedRiskReward: doublePrecision("planned_risk_reward"),
    confidence: integer(),
    result: text({ enum: ["WIN", "LOSS", "BREAKEVEN"] }).notNull(),
    entryReason: text("entry_reason"),
    exitReason: text("exit_reason").notNull(),
    marketConditions: jsonb("market_conditions").$type<Record<string, unknown> | null>(),
    indicators: jsonb().$type<Record<string, unknown> | null>(),
    signalSnapshot: jsonb("signal_snapshot").$type<Record<string, unknown> | null>(),
    createdAt: text("created_at").notNull().default(nowText),
  },
  (t) => [index("pt_trades_user_exit_idx").on(t.userId, t.exitTime), index("pt_trades_account_idx").on(t.accountId)]
)

export const ptEquityTable = pgTable(
  "pt_equity",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull(),
    at: ms("at").notNull(),
    balance: money("balance").notNull(),
    equity: money("equity").notNull(),
    unrealizedPnl: money("unrealized_pnl").notNull(),
    usedMargin: money("used_margin").notNull(),
  },
  (t) => [index("pt_equity_account_idx").on(t.accountId, t.at)]
)

export interface AutomationStateJson {
  /** Waktu buka candle terakhir yang sudah dipindai per "SYMBOL:interval". */
  lastScan: Record<string, number>
  consecutiveLosses: number
  /** Hari UTC (epoch hari) & ekuitas awal hari itu. */
  day: number
  dayStartEquity: string
}

export const ptAutomationTable = pgTable("pt_automation", {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().unique(),
  status: text({ enum: ["RUNNING", "PAUSED", "STOPPED"] }).notNull().default("STOPPED"),
  pauseReason: text("pause_reason"),
  /** AutomationRules (features/paper/core/risk.ts). */
  rules: jsonb().$type<Record<string, unknown>>().notNull(),
  state: jsonb().$type<AutomationStateJson>().notNull(),
  startedAt: ms("started_at"),
  lastTickAt: ms("last_tick_at"),
  lastScanAt: ms("last_scan_at"),
  updatedAt: ms("updated_at").notNull(),
})

/** Setiap keputusan otomasi (termasuk yang ditolak) — untuk audit. */
export const ptDecisionsTable = pgTable(
  "pt_decisions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    accountId: uuid("account_id"),
    at: ms("at").notNull(),
    symbol: text(),
    interval: text(),
    signalKey: text("signal_key"),
    action: text({ enum: ["OPENED", "REJECTED", "CLOSED", "PAUSED", "RESUMED", "STARTED", "STOPPED", "ERROR", "INFO"] }).notNull(),
    classification: text(),
    confidence: integer(),
    reasons: jsonb().$type<string[]>().notNull(),
    detail: jsonb().$type<Record<string, unknown> | null>(),
  },
  (t) => [
    index("pt_decisions_user_idx").on(t.userId, t.at),
    // Satu penolakan per sinyal per user cukup — tick berikutnya tidak menulis ulang.
    uniqueIndex("pt_decisions_user_signal_action_idx").on(t.userId, t.signalKey, t.action).where(sql`signal_key is not null`),
  ]
)

/** Snapshot sinyal short yang terbit (global, bukan per user). Tidak pernah ditimpa. */
export const ptSignalsTable = pgTable(
  "pt_signals",
  {
    id: uuid().primaryKey().defaultRandom(),
    signalKey: text("signal_key").notNull().unique(),
    symbol: text().notNull(),
    interval: text().notNull(),
    strategyVersion: text("strategy_version").notNull(),
    classification: text().notNull(),
    confidence: integer().notNull(),
    barTime: ms("bar_time").notNull(),
    generatedAt: ms("generated_at").notNull(),
    expiresAt: ms("expires_at").notNull(),
    price: money("price").notNull(),
    plan: jsonb().$type<Record<string, unknown> | null>(),
    snapshot: jsonb().$type<Record<string, unknown>>().notNull(),
    createdAt: text("created_at").notNull().default(nowText),
  },
  (t) => [index("pt_signals_symbol_idx").on(t.symbol, t.interval, t.generatedAt)]
)

export const ptBacktestsTable = pgTable(
  "pt_backtests",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    symbol: text().notNull(),
    interval: text().notNull(),
    fromTime: ms("from_time").notNull(),
    toTime: ms("to_time").notNull(),
    strategyVersion: text("strategy_version").notNull(),
    config: jsonb().$type<Record<string, unknown>>().notNull(),
    summary: jsonb().$type<Record<string, unknown>>().notNull(),
    result: jsonb().$type<Record<string, unknown>>().notNull(),
    createdAt: ms("created_at").notNull(),
  },
  (t) => [index("pt_backtests_user_idx").on(t.userId, t.createdAt)]
)

/** Detak jantung mesin paper trading (worker atau cron). Satu baris. */
export const ptEngineTable = pgTable("pt_engine", {
  id: uuid().primaryKey(),
  lastTickAt: ms("last_tick_at").notNull(),
  source: text({ enum: ["WORKER", "CRON"] }).notNull(),
  /** Status WebSocket Bitget di worker (cron selalu REST). */
  marketFeed: text("market_feed").notNull(),
  lastError: text("last_error"),
  /** Lease: hanya satu proses (worker ATAU cron) yang boleh memproses tick dalam satu waktu. */
  leaseHolder: text("lease_holder"),
  leaseUntil: ms("lease_until").notNull().default(0),
})

export type PtAccount = typeof ptAccountsTable.$inferSelect
export type PtOrder = typeof ptOrdersTable.$inferSelect
export type PtPosition = typeof ptPositionsTable.$inferSelect
export type PtTrade = typeof ptTradesTable.$inferSelect
export type PtAutomation = typeof ptAutomationTable.$inferSelect
export type PtDecision = typeof ptDecisionsTable.$inferSelect
