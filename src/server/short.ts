import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import { and, desc, eq } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/db"
import { ptPositionsTable, ptTradesTable } from "@/db/schema/paper-trading"
import { auth } from "@/lib/auth"
import { bookImbalance } from "@/lib/bitget/parse"
import { getFundingInfo, getInstrument, getInstruments, getOpenInterest, getOrderBook, getTicker } from "@/lib/bitget/rest"
import { MARKET_INTERVALS } from "@/types/market"
import type { PositionState } from "@/features/paper/core/types"
import { persistSignal } from "@/features/paper/server/automation"
import { oiChangePct, recordOi } from "@/features/paper/server/market"
import { isEntryClass, signalKey } from "@/features/short/engine/evaluate"
import { analyzeSymbol, nextCloseAt, scanShorts, topUniverse } from "@/features/short/server/scan"

async function requireUserId(): Promise<string> {
  const request = getRequest()
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user.id) throw new Error("Unauthorized")
  return session.user.id
}

const intervalSchema = z.enum(MARKET_INTERVALS)
const symbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,30}USDT$/, "Simbol harus pair USDT-M, mis. BTCUSDT")

/** Pindai pair USDT-M Bitget untuk peluang short pada satu timeframe. */
export const getShortScanner = createServerFn()
  .validator(
    z.object({
      interval: intervalSchema,
      universe: z.number().int().min(5).max(60).default(30),
      symbols: z.array(symbolSchema).max(60).optional(),
    })
  )
  .handler(async ({ data }) => {
    await requireUserId()
    const symbols = data.symbols?.length ? [...new Set(data.symbols)].sort() : await topUniverse(data.universe)
    return scanShorts(data.interval, symbols)
  })

/** Daftar kontrak Bitget USDT-M yang online (untuk pemilih pair). */
export const getShortUniverse = createServerFn().handler(async () => {
  await requireUserId()
  const instruments = await getInstruments()
  return [...instruments.values()]
    .filter((i) => i.status === "online" && i.quoteCoin === "USDT")
    .map((i) => ({ symbol: i.symbol, baseCoin: i.baseCoin, maxLeverage: i.maxLeverage }))
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
})

/**
 * Detail satu pair: candle, seluruh sinyal & close historis (urutan sama
 * dengan backtest), evaluasi terbaru dengan funding / OI / order book live,
 * serta posisi & trade paper user di pair itu.
 */
export const getShortDetail = createServerFn()
  .validator(z.object({ symbol: symbolSchema, interval: intervalSchema }))
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    const now = Date.now()
    const inst = await getInstrument(data.symbol)
    if (!inst) throw new Error(`${data.symbol} bukan kontrak USDT-M perpetual Bitget`)
    const [ticker, funding, oi, book] = await Promise.all([
      getTicker(data.symbol),
      getFundingInfo(data.symbol).catch(() => null),
      getOpenInterest(data.symbol).catch(() => null),
      getOrderBook(data.symbol, 50).catch(() => null),
    ])
    if (oi) recordOi(data.symbol, oi, now)
    const market = {
      fundingRate: funding?.fundingRate ?? ticker?.fundingRate ?? null,
      oiChangePct: oi ? oiChangePct(data.symbol, now, oi) : null,
      bookImbalance: book ? bookImbalance(book, 0.5) : null,
    }
    const r = await analyzeSymbol(data.symbol, data.interval, {
      market,
      candles: 1000,
      sequenceBars: 940,
      tickSize: inst.tickSize,
    })
    // Sinyal entry disimpan (sekali, tidak ditimpa) supaya order manual dari
    // chart ikut menyimpan snapshot sinyal di jurnal.
    let lastKey: string | null = null
    if (r.last && isEntryClass(r.last.classification) && r.last.plan) {
      await persistSignal(db, r.last)
      lastKey = signalKey(r.last)
    }
    const [positions, trades] = await Promise.all([
      db
        .select()
        .from(ptPositionsTable)
        .where(and(eq(ptPositionsTable.userId, userId), eq(ptPositionsTable.symbol, data.symbol), eq(ptPositionsTable.status, "OPEN"))),
      db
        .select()
        .from(ptTradesTable)
        .where(and(eq(ptTradesTable.userId, userId), eq(ptTradesTable.symbol, data.symbol)))
        .orderBy(desc(ptTradesTable.exitTime))
        .limit(50),
    ])
    return {
      symbol: data.symbol,
      interval: data.interval,
      instrument: inst,
      ticker,
      funding,
      openInterest: oi,
      bookImbalance: market.bookImbalance,
      candles: r.candles,
      evaluation: r.last,
      evaluationKey: lastKey,
      active: r.active ? { key: r.active.key, barTime: r.active.barTime, plan: r.active.plan, confidence: r.active.confidence, classification: r.active.classification } : null,
      signals: r.signals.map((s) => ({
        key: s.key,
        barTime: s.barTime,
        classification: s.classification,
        confidence: s.confidence,
        plan: s.plan,
        reasons: s.reasons.slice(0, 3),
      })),
      closes: r.closes,
      positions: positions.map((p) => ({ id: p.id, mode: p.mode, openedAt: p.openedAt, state: p.state as unknown as PositionState, signalKey: p.signalKey })),
      trades: trades.map((t) => ({
        id: t.id,
        entryTime: t.entryTime,
        exitTime: t.exitTime,
        entryPrice: t.entryPrice,
        exitPrice: t.exitPrice,
        netPnl: t.netPnl,
        result: t.result,
        exitReason: t.exitReason,
        mode: t.mode,
      })),
      nextCloseAt: nextCloseAt(data.interval, now),
      serverTime: now,
    }
  })
