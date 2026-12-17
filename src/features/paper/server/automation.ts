/**
 * Paper trading otomatis: memindai sinyal short di setiap candle yang baru
 * close, memeriksa aturan risiko, lalu membuka/menutup posisi SIMULASI.
 * Jalan di worker (atau cron) — tidak butuh browser terbuka.
 *
 * Setiap keputusan dicatat di pt_decisions: posisi dibuka, sinyal ditolak
 * (dengan alasannya), posisi ditutup, otomasi dijeda. Evaluasi WAIT/AVOID
 * diringkas satu baris per putaran supaya log tetap terbaca.
 */
import { and, desc, eq, gte } from "drizzle-orm"
import { INTERVAL_MS, MARKET_INTERVALS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import { ptAutomationTable, ptDecisionsTable, ptPositionsTable, ptSignalsTable, ptTradesTable } from "@/db/schema/paper-trading"
import type { AutomationStateJson, PtAutomation } from "@/db/schema/paper-trading"
import { evaluateShortAt, isEntryClass, roundToTick, signalKey } from "@/features/short/engine/evaluate"
import { computeShortSeries } from "@/features/short/engine/series"
import { DEFAULT_SHORT_CONFIG, HTF_OF } from "@/features/short/engine/types"
import type { ShortEvaluation } from "@/features/short/engine/types"
import { d, str } from "../core/decimal"
import { PaperTradeError } from "../core/position"
import { DEFAULT_AUTOMATION_RULES, checkAutomationRules, lossLimitBreach } from "../core/risk"
import type { AutomationRules } from "../core/risk"
import { buildExitPlan } from "../exit-plan"
import type { ExitStrategy } from "../exit-plan"
import type { MarketPort } from "./market"
import { MAX_QUOTE_AGE_MS, closePositionManual, getAccountOverview, getOrCreateAccount, placeShortOrder } from "./service"
import type { Db, Log } from "./service"

export interface AutomationConfig extends AutomationRules {
  exit: ExitStrategy
  /** STRUCTURE = stop dari engine (swing high); ATR = entry + N × ATR. */
  stopMode: "STRUCTURE" | "ATR"
  stopAtr: number
  /** Tutup posisi otomatis saat engine memberi CLOSE SHORT. */
  exitOnCloseSignal: boolean
  /** 0 = tanpa batas waktu. */
  maxHoldingHours: number
}

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  ...DEFAULT_AUTOMATION_RULES,
  exit: { mode: "SCALE_OUT", trailingRate: 0.015, breakevenAfterTp1: true },
  stopMode: "STRUCTURE",
  stopAtr: 1.5,
  exitOnCloseSignal: true,
  maxHoldingHours: 0,
}

const emptyState = (now: number, equity = "0"): AutomationStateJson => ({
  lastScan: {},
  consecutiveLosses: 0,
  day: Math.floor(now / 86_400_000),
  dayStartEquity: equity,
})

export async function getOrCreateAutomation(db: Db, userId: string, now = Date.now()): Promise<PtAutomation> {
  const [row] = await db.select().from(ptAutomationTable).where(eq(ptAutomationTable.userId, userId))
  if (row) return row
  await db
    .insert(ptAutomationTable)
    .values({
      userId,
      status: "STOPPED",
      rules: DEFAULT_AUTOMATION_CONFIG as unknown as Record<string, unknown>,
      state: emptyState(now),
      updatedAt: now,
    })
    .onConflictDoNothing()
  const [created] = await db.select().from(ptAutomationTable).where(eq(ptAutomationTable.userId, userId))
  return created
}

export const configOf = (a: PtAutomation): AutomationConfig => ({ ...DEFAULT_AUTOMATION_CONFIG, ...(a.rules as Partial<AutomationConfig>) })

async function decide(
  db: Db,
  row: {
    userId: string
    accountId: string | null
    action: (typeof ptDecisionsTable.$inferInsert)["action"]
    reasons: string[]
    symbol?: string | null
    interval?: string | null
    signalKey?: string | null
    classification?: string | null
    confidence?: number | null
    detail?: Record<string, unknown> | null
  },
  now: number
) {
  await db
    .insert(ptDecisionsTable)
    .values({ ...row, at: now })
    .onConflictDoNothing()
}

export async function updateAutomationConfig(db: Db, userId: string, config: AutomationConfig, now = Date.now()) {
  await getOrCreateAutomation(db, userId, now)
  await db
    .update(ptAutomationTable)
    .set({ rules: config as unknown as Record<string, unknown>, updatedAt: now })
    .where(eq(ptAutomationTable.userId, userId))
}

export type AutomationAction = "START" | "PAUSE" | "RESUME" | "STOP"

export async function setAutomationStatus(db: Db, market: MarketPort, userId: string, action: AutomationAction, now = Date.now()) {
  const auto = await getOrCreateAutomation(db, userId, now)
  const account = await getOrCreateAccount(db, userId, now)
  const next = action === "PAUSE" ? "PAUSED" : action === "STOP" ? "STOPPED" : "RUNNING"
  const patch: Partial<typeof ptAutomationTable.$inferInsert> = { status: next, pauseReason: null, updatedAt: now }
  if (action === "START" || (action === "RESUME" && auto.status === "STOPPED")) {
    const overview = await getAccountOverview(db, market, userId, now)
    patch.startedAt = now
    patch.state = emptyState(now, overview.snapshot.equity)
  } else if (action === "RESUME") {
    // Lanjut: penghitung rugi beruntun direset, hari tetap.
    patch.state = { ...auto.state, consecutiveLosses: 0 }
    patch.startedAt = now
  }
  await db.update(ptAutomationTable).set(patch).where(eq(ptAutomationTable.userId, userId))
  const action2 = action === "START" ? "STARTED" : action === "PAUSE" ? "PAUSED" : action === "RESUME" ? "RESUMED" : "STOPPED"
  await decide(db, { userId, accountId: account.id, action: action2, reasons: [`Otomasi ${next} oleh user`] }, now)
}

/** Rugi beruntun trade otomatis sejak otomasi (re)start. */
async function consecutiveLosses(db: Db, accountId: string, since: number): Promise<number> {
  const rows = await db
    .select({ result: ptTradesTable.result })
    .from(ptTradesTable)
    .where(and(eq(ptTradesTable.accountId, accountId), eq(ptTradesTable.mode, "AUTO"), gte(ptTradesTable.exitTime, since)))
    .orderBy(desc(ptTradesTable.exitTime))
    .limit(50)
  let n = 0
  for (const r of rows) {
    if (r.result !== "LOSS") break
    n++
  }
  return n
}

async function lastExitAt(db: Db, accountId: string, symbol: string): Promise<number | null> {
  const [r] = await db
    .select({ t: ptTradesTable.exitTime })
    .from(ptTradesTable)
    .where(and(eq(ptTradesTable.accountId, accountId), eq(ptTradesTable.symbol, symbol)))
    .orderBy(desc(ptTradesTable.exitTime))
    .limit(1)
  return r?.t ?? null
}

async function usedKeys(db: Db, userId: string, keys: string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set()
  const rows = await db
    .select({ k: ptDecisionsTable.signalKey, a: ptDecisionsTable.action })
    .from(ptDecisionsTable)
    .where(and(eq(ptDecisionsTable.userId, userId), eq(ptDecisionsTable.action, "OPENED")))
    .orderBy(desc(ptDecisionsTable.at))
    .limit(500)
  return new Set(rows.map((r) => r.k).filter((k): k is string => !!k && keys.includes(k)))
}

/** Simpan snapshot sinyal (global, tidak pernah ditimpa). */
export async function persistSignal(db: Db, ev: ShortEvaluation) {
  await db
    .insert(ptSignalsTable)
    .values({
      signalKey: signalKey(ev),
      symbol: ev.symbol,
      interval: ev.interval,
      strategyVersion: ev.strategyVersion,
      classification: ev.classification,
      confidence: ev.confidence,
      barTime: ev.barTime,
      generatedAt: ev.generatedAt,
      expiresAt: ev.expiresAt,
      price: str(ev.indicators.close),
      plan: ev.plan as unknown as Record<string, unknown> | null,
      snapshot: ev as unknown as Record<string, unknown>,
    })
    .onConflictDoNothing()
}

/** Evaluasi candle close terbaru untuk satu simbol/timeframe (dipakai otomasi & scanner). */
export async function evaluateLatest(
  market: MarketPort,
  symbol: string,
  interval: MarketInterval,
  opts: { activeShort?: { entry: number; stopLoss: number } | null; live?: boolean; tickSize?: number | null; feeRate?: number; slippageRate?: number } = {}
): Promise<{ evaluation: ShortEvaluation; lastClosedTime: number } | null> {
  const htfInterval = HTF_OF[interval]
  const [candles, htf] = await Promise.all([
    market.closedCandles(symbol, interval, 400),
    htfInterval ? market.closedCandles(symbol, htfInterval, 300) : Promise.resolve(null),
  ])
  if (candles.length < 2) return null
  const series = computeShortSeries(candles, interval, htf, htfInterval)
  const live = opts.live !== false ? await market.liveInputs(symbol).catch(() => null) : null
  const config = {
    ...DEFAULT_SHORT_CONFIG,
    tickSize: opts.tickSize ?? null,
    feeRate: opts.feeRate ?? DEFAULT_SHORT_CONFIG.feeRate,
    slippageRate: opts.slippageRate ?? DEFAULT_SHORT_CONFIG.slippageRate,
  }
  const evaluation = evaluateShortAt(series, candles.length - 1, {
    symbol,
    config,
    market: live ?? undefined,
    activeShort: opts.activeShort ?? null,
  })
  return { evaluation, lastClosedTime: candles[candles.length - 1].time }
}

/** Open time candle terakhir yang SUDAH close pada `now`. */
export const lastClosedOpen = (interval: MarketInterval, now: number) => {
  const ms = INTERVAL_MS[interval]
  // Minggu Bitget (1Wutc) mulai Senin → offset 4 hari dari epoch (Kamis).
  const offset = interval === "1w" ? 4 * 86_400_000 : 0
  return Math.floor((now - offset) / ms) * ms + offset - ms
}

export interface AutomationTickStats {
  automations: number
  evaluated: number
  opened: number
  rejected: number
  closed: number
  paused: number
}

export async function runAutomationTick(db: Db, market: MarketPort, now = Date.now(), log: Log = () => {}): Promise<AutomationTickStats> {
  const stats: AutomationTickStats = { automations: 0, evaluated: 0, opened: 0, rejected: 0, closed: 0, paused: 0 }
  const autos = await db.select().from(ptAutomationTable).where(eq(ptAutomationTable.status, "RUNNING"))
  for (const auto of autos) {
    stats.automations++
    try {
      await runOne(db, market, auto, now, log, stats)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      log(`otomasi ${auto.userId}: ${msg}`)
      await decide(db, { userId: auto.userId, accountId: null, action: "ERROR", reasons: [msg] }, now)
    }
  }
  return stats
}

async function runOne(db: Db, market: MarketPort, auto: PtAutomation, now: number, log: Log, stats: AutomationTickStats) {
  const cfg = configOf(auto)
  const userId = auto.userId
  const overview = await getAccountOverview(db, market, userId, now)
  const account = overview.account
  const state: AutomationStateJson = { ...emptyState(now), ...auto.state, lastScan: { ...auto.state.lastScan } }
  const today = Math.floor(now / 86_400_000)
  if (state.day !== today || d(state.dayStartEquity).lte(0)) {
    state.day = today
    state.dayStartEquity = overview.snapshot.equity
  }
  state.consecutiveLosses = await consecutiveLosses(db, account.id, auto.startedAt ?? 0)

  const autoPositions = overview.positions.filter((p) => p.mode === "AUTO")

  // Batas rugi dicek tiap putaran, tidak menunggu sinyal berikutnya.
  const breach = lossLimitBreach(cfg, { dayStartEquity: state.dayStartEquity, equity: overview.snapshot.equity, consecutiveLosses: state.consecutiveLosses })
  if (breach) {
    stats.paused++
    await db
      .update(ptAutomationTable)
      .set({ status: "PAUSED", pauseReason: breach, state, lastTickAt: now, updatedAt: now })
      .where(eq(ptAutomationTable.id, auto.id))
    await decide(db, { userId, accountId: account.id, action: "PAUSED", reasons: [breach] }, now)
    log(`otomasi ${userId} dijeda: ${breach}`)
    return
  }

  // Batas waktu posisi.
  if (cfg.maxHoldingHours > 0)
    for (const p of autoPositions)
      if (now - p.openedAt >= cfg.maxHoldingHours * 3_600_000) {
        try {
          await closePositionManual(db, market, userId, p.id, { reason: "TIME_EXIT" }, now)
          stats.closed++
          await decide(db, { userId, accountId: account.id, action: "CLOSED", symbol: p.symbol, interval: p.interval, signalKey: p.signalKey ? `${p.signalKey}#time` : null, reasons: [`Batas waktu ${cfg.maxHoldingHours} jam tercapai`] }, now)
        } catch (e) {
          log(`tutup ${p.symbol}: ${String(e)}`)
        }
      }

  const quotes = await market.quotes()
  const intervals = cfg.allowedIntervals.filter((i): i is MarketInterval => (MARKET_INTERVALS as readonly string[]).includes(i))
  const quiet: string[] = []
  let paused: string | null = null

  outer: for (const interval of intervals) {
    const due = lastClosedOpen(interval, now)
    // Beri exchange 3 detik setelah close supaya candle final tersedia.
    if (now < due + INTERVAL_MS[interval] + 3_000) continue
    for (const symbol of cfg.allowedSymbols) {
      const key = `${symbol}:${interval}`
      if ((state.lastScan[key] ?? 0) >= due) continue
      const spec = await market.spec(symbol)
      if (!spec) {
        state.lastScan[key] = due
        await decide(db, { userId, accountId: account.id, action: "ERROR", symbol, interval, reasons: [`${symbol} bukan kontrak Bitget USDT-M`] }, now)
        continue
      }
      const open = autoPositions.find((p) => p.symbol === symbol && d(p.qty).gt(0))
      const openState = open ? (open.state as { entryPrice: string; stopLoss: string | null }) : null
      const res = await evaluateLatest(market, symbol, interval, {
        activeShort: openState ? { entry: Number(openState.entryPrice), stopLoss: Number(openState.stopLoss ?? Infinity) } : null,
        tickSize: Number(spec.tickSize),
        feeRate: Number(account.settings.takerFeeRate ?? spec.takerFeeRate),
        slippageRate: Number(account.settings.slippageRate),
      })
      if (!res) continue
      if (res.lastClosedTime < due) {
        // Candle terbaru belum tersedia dari exchange; coba lagi tick berikutnya (maks 2 menit).
        if (now - (due + INTERVAL_MS[interval]) > 120_000) {
          state.lastScan[key] = due
          await decide(db, { userId, accountId: account.id, action: "REJECTED", symbol, interval, reasons: ["Candle terbaru tidak tersedia (data hilang/basi)"] }, now)
          stats.rejected++
        }
        continue
      }
      state.lastScan[key] = due
      stats.evaluated++
      const ev = res.evaluation
      const k = signalKey(ev)

      if (ev.classification === "CLOSE_SHORT" && open && cfg.exitOnCloseSignal) {
        try {
          await closePositionManual(db, market, userId, open.id, { reason: "SIGNAL_CLOSE" }, now)
          stats.closed++
          await decide(db, { userId, accountId: account.id, action: "CLOSED", symbol, interval, signalKey: k, classification: ev.classification, confidence: ev.confidence, reasons: ["Engine memberi CLOSE SHORT", ...ev.reasons.slice(0, 3)] }, now)
        } catch (e) {
          await decide(db, { userId, accountId: account.id, action: "ERROR", symbol, interval, signalKey: k, reasons: [String(e)] }, now)
        }
        continue
      }
      if (!isEntryClass(ev.classification) || !ev.plan) {
        quiet.push(`${symbol} ${interval}: ${ev.classification} (${ev.confidence})`)
        continue
      }
      await persistSignal(db, ev)

      const q = quotes.get(symbol)
      const positionsNow = (await db.select({ symbol: ptPositionsTable.symbol }).from(ptPositionsTable).where(and(eq(ptPositionsTable.accountId, account.id), eq(ptPositionsTable.status, "OPEN"))))
      const check = checkAutomationRules(cfg, {
        now,
        signal: {
          key: k,
          symbol,
          interval,
          confidence: ev.confidence,
          riskReward: ev.plan.riskReward,
          expiresAt: ev.expiresAt,
          classification: ev.classification,
        },
        openPositions: positionsNow,
        dayStartEquity: state.dayStartEquity,
        equity: overview.snapshot.equity,
        consecutiveLosses: state.consecutiveLosses,
        lastExitAt: await lastExitAt(db, account.id, symbol),
        usedSignalKeys: await usedKeys(db, userId, [k]),
        dataAgeMs: q ? now - q.ts : Infinity,
      })
      const base = { userId, accountId: account.id, symbol, interval, signalKey: k, classification: ev.classification, confidence: ev.confidence }
      if (!check.ok) {
        stats.rejected++
        await decide(db, { ...base, action: "REJECTED", reasons: check.reasons, detail: { riskReward: ev.plan.riskReward } }, now)
        if (check.pause) {
          paused = check.pause
          break outer
        }
        continue
      }

      // Stop & target sesuai strategi stop.
      let stop = ev.plan.stopLoss
      let tps = ev.plan.takeProfits
      const entry = q?.bid ?? ev.indicators.close
      if (cfg.stopMode === "ATR") {
        stop = roundToTick(entry + cfg.stopAtr * ev.indicators.atr, Number(spec.tickSize), "up")
        const r = stop - entry
        tps = [1, 2, 3].map((m) => roundToTick(entry - m * r, Number(spec.tickSize), "down")) as [number, number, number]
      }
      if (!(stop > entry)) {
        stats.rejected++
        await decide(db, { ...base, action: "REJECTED", reasons: ["Harga sudah di atas stop saat eksekusi"] }, now)
        continue
      }
      const exit = buildExitPlan(cfg.exit, { takeProfits: tps })
      try {
        const placed = await placeShortOrder(
          db,
          market,
          userId,
          {
            symbol,
            interval,
            type: "MARKET",
            riskRate: cfg.riskPerTrade,
            leverage: Math.min(cfg.leverage, cfg.maxLeverage),
            stopLoss: String(stop),
            takeProfits: exit.takeProfits.filter((t) => t.price < entry).map((t) => ({ price: String(t.price), fraction: String(t.fraction) })),
            trailing: exit.trailing ? { distanceRate: String(exit.trailing.distanceRate), activationPrice: exit.trailing.activationPrice !== null ? String(exit.trailing.activationPrice) : null } : null,
            breakevenAfterTp1: exit.breakevenAfterTp1,
            signal: {
              key: k,
              confidence: ev.confidence,
              strategyVersion: ev.strategyVersion,
              expiresAt: ev.expiresAt,
              entryReason: ev.reasons.slice(0, 4).join(" · "),
              snapshot: ev as unknown as Record<string, unknown>,
            },
            mode: "AUTO",
          },
          now
        )
        stats.opened++
        await decide(db, { ...base, action: "OPENED", reasons: ev.reasons.slice(0, 6), detail: { orderId: placed.orderId, positionId: placed.positionId, price: placed.fill?.price ?? null, qty: placed.fill?.qty ?? null, stop, takeProfits: tps } }, now)
        log(`OPEN SHORT ${symbol} ${interval} @ ${placed.fill?.price} (confidence ${ev.confidence})`)
      } catch (e) {
        stats.rejected++
        const msg = e instanceof PaperTradeError ? e.message : e instanceof Error ? e.message : String(e)
        await decide(db, { ...base, action: "REJECTED", reasons: [msg] }, now)
      }
    }
  }

  if (quiet.length > 0)
    await decide(db, { userId, accountId: account.id, action: "INFO", reasons: [`${quiet.length} evaluasi tanpa entry`], detail: { evaluations: quiet } }, now)

  const patch: Partial<typeof ptAutomationTable.$inferInsert> = { state, lastTickAt: now, updatedAt: now }
  if (stats.evaluated > 0) patch.lastScanAt = now
  if (paused) {
    patch.status = "PAUSED"
    patch.pauseReason = paused
    stats.paused++
    await decide(db, { userId, accountId: account.id, action: "PAUSED", reasons: [paused] }, now)
    log(`otomasi ${userId} dijeda: ${paused}`)
  }
  await db.update(ptAutomationTable).set(patch).where(eq(ptAutomationTable.id, auto.id))
}

/** Data stale dianggap tidak layak untuk otomasi. */
export const AUTOMATION_MAX_DATA_AGE_MS = MAX_QUOTE_AGE_MS
