/**
 * Test integrasi layanan paper trading terhadap Postgres sungguhan (PGlite,
 * in-process) dengan migrasi 0004 yang sama dengan produksi. Data pasar dari
 * port palsu supaya skenario bisa diatur persis.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/pglite"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import * as schema from "@/db/schema"
import {
  ptAccountsTable,
  ptDecisionsTable,
  ptLedgerTable,
  ptOrdersTable,
  ptPositionsTable,
  ptTradesTable,
} from "@/db/schema/paper-trading"
import type { OHLCV } from "@/types/trading"
import { synth } from "@/features/short/engine/synth"
import type { ContractSpec } from "../core/types"
import { getOrCreateAutomation, runAutomationTick, setAutomationStatus, updateAutomationConfig, DEFAULT_AUTOMATION_CONFIG } from "./automation"
import type { MarketPort, Quote } from "./market"
import {
  acquireLease,
  cancelOrder,
  closePositionManual,
  getAccountOverview,
  getOrCreateAccount,
  placeShortOrder,
  processMarket,
  resetAccount,
  updateAccountSettings,
  updatePositionRisk,
} from "./service"
import type { Db } from "./service"

const BTC: ContractSpec = {
  symbol: "BTCUSDT",
  tickSize: "0.1",
  qtyStep: "0.0001",
  minQty: "0.0001",
  minNotional: "5",
  maxLeverage: 125,
  makerFeeRate: "0.0002",
  takerFeeRate: "0.0006",
  mmr: "0.004",
  fundingIntervalHours: 8,
}

const T0 = Date.UTC(2026, 11, 1, 1, 0, 0)

/** Candle sintetis yang berakhir (close) tepat pada `end`. */
function series(segs: { bars: number; drift: number }[], seed: number, ms: number, end: number): OHLCV[] {
  const c = synth(segs, seed, 100, ms)
  const shift = end - (c[c.length - 1].time + ms)
  return c.map((x) => ({ ...x, time: x.time + shift }))
}

function loadDowntrend(m: { candles: Map<string, OHLCV[]> }, end: number) {
  const H = 3_600_000
  m.candles.set("TESTUSDT:1h", series([{ bars: 200, drift: 0.002 }, { bars: 200, drift: -0.004 }], 7, H, end))
  m.candles.set("TESTUSDT:4h", series([{ bars: 200, drift: 0.004 }, { bars: 100, drift: -0.01 }], 9, 4 * H, end))
}

class FakeMarket implements MarketPort {
  quotesMap = new Map<string, Quote>()
  minute: OHLCV[] = []
  funding: { time: number; rate: number }[] = []
  candles = new Map<string, OHLCV[]>()
  setPrice(price: number, ts: number, symbol = "BTCUSDT") {
    this.quotesMap.set(symbol, {
      symbol,
      markPrice: price,
      lastPrice: price,
      bid: price,
      ask: price,
      fundingRate: 0.0001,
      openInterest: 1000,
      price24hPcnt: 0,
      turnover24h: 1e9,
      volume24h: 1e4,
      high24h: price,
      low24h: price,
      ts,
    })
  }
  async spec(symbol: string) {
    return symbol === "BTCUSDT" ? BTC : symbol === "TESTUSDT" ? { ...BTC, symbol, tickSize: "0.001", qtyStep: "0.01", minQty: "0.01" } : null
  }
  async status(symbol: string) {
    return (await this.spec(symbol)) ? "online" : null
  }
  async quotes() {
    return new Map(this.quotesMap)
  }
  async closedCandles(symbol: string, interval: string, limit: number) {
    return (this.candles.get(`${symbol}:${interval}`) ?? []).slice(-limit)
  }
  async minuteCandlesSince(_symbol: string, since: number) {
    return this.minute.filter((c) => c.time >= Math.floor(since / 60_000) * 60_000)
  }
  async fundingSince(_symbol: string, since: number) {
    return this.funding.filter((f) => f.time > since)
  }
  async liveInputs() {
    return { fundingRate: null, oiChangePct: null, bookImbalance: null }
  }
}

let pg: PGlite
let db: Db
let market: FakeMarket
let user: string

const NO_COSTS = { takerFeeRate: "0", makerFeeRate: "0", slippageRate: "0" }

beforeAll(async () => {
  pg = new PGlite()
  const sqlText = readFileSync(join(process.cwd(), "drizzle", "0004_paper_trading.sql"), "utf8")
  for (const stmt of sqlText.split("--> statement-breakpoint")) if (stmt.trim()) await pg.exec(stmt)
  db = drizzle({ client: pg, schema }) as unknown as Db
}, 60_000)

afterAll(async () => {
  await pg?.close()
})

beforeEach(() => {
  market = new FakeMarket()
  market.setPrice(100_000, T0)
  user = crypto.randomUUID()
})

const balanceOf = async (u: string) => (await getOrCreateAccount(db, u)).balance

describe("akun", () => {
  it("dibuat sekali dengan saldo awal 100 USDT, 1x, isolated", async () => {
    const a = await getOrCreateAccount(db, user, T0)
    const b = await getOrCreateAccount(db, user, T0)
    expect(a.id).toBe(b.id)
    expect(Number(a.balance)).toBe(100)
    expect(a.settings.leverage).toBe(1)
    expect(a.settings.marginMode).toBe("ISOLATED")
  })

  it("reset mengarsipkan sesi lama, membatalkan order, menutup posisi", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.0005", leverage: 1, mode: "MANUAL" }, T0)
    await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "LIMIT", limitPrice: "105000", qty: "0.0001", leverage: 1, mode: "MANUAL" }, T0)
    const old = await getOrCreateAccount(db, user)
    const fresh = await resetAccount(db, user, "250", T0 + 1000)
    expect(fresh.session).toBe(old.session + 1)
    expect(Number(fresh.balance)).toBe(250)
    const [archived] = await db.select().from(ptAccountsTable).where(eq(ptAccountsTable.id, old.id))
    expect(archived.status).toBe("ARCHIVED")
    const pos = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.accountId, old.id))
    expect(pos.every((p) => p.status === "CLOSED" && p.exitReason === "ACCOUNT_RESET")).toBe(true)
    const ord = await db.select().from(ptOrdersTable).where(eq(ptOrdersTable.accountId, old.id))
    expect(ord.find((o) => o.type === "LIMIT")?.status).toBe("CANCELLED")
    // Order baru masuk ke sesi baru.
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 1, mode: "MANUAL" }, T0 + 2000)
    const [p] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    expect(p.accountId).toBe(fresh.id)
  })
})

describe("contoh dari spesifikasi (100 USDT, short BTC 100k, margin 20 @5x)", () => {
  it("TP 98k → saldo 102 (tanpa biaya)", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    const r = await placeShortOrder(
      db,
      market,
      user,
      { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 5, stopLoss: "101000", takeProfits: [{ price: "98000", fraction: "1" }], mode: "MANUAL" },
      T0
    )
    expect(r.status).toBe("FILLED")
    const [pos] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    expect(Number(pos.margin)).toBe(20)
    expect(Number(await balanceOf(user))).toBe(100)
    const w = new Map([["BTCUSDT", { open: "100000", high: "100000", low: "97900", last: "97950", ts: T0 + 2000 }]])
    const stats = await processMarket(db, market, w, T0 + 2000)
    expect(stats.closed).toBe(1)
    expect(Number(await balanceOf(user))).toBe(102)
    const [trade] = await db.select().from(ptTradesTable).where(eq(ptTradesTable.positionId, r.positionId!))
    expect(trade.result).toBe("WIN")
    expect(Number(trade.netPnl)).toBe(2)
    expect(trade.exitReason).toBe("TAKE_PROFIT")
  })

  it("SL 101k → saldo 99 (tanpa biaya)", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    const r = await placeShortOrder(
      db,
      market,
      user,
      { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 5, stopLoss: "101000", takeProfits: [{ price: "98000", fraction: "1" }], mode: "MANUAL" },
      T0
    )
    await processMarket(db, market, new Map([["BTCUSDT", { open: "100000", high: "101050", low: "100000", last: "101020", ts: T0 + 2000 }]]), T0 + 2000)
    expect(Number(await balanceOf(user))).toBe(99)
    const [pos] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    expect(pos.status).toBe("CLOSED")
    expect(pos.exitReason).toBe("STOP_LOSS")
  })

  it("dengan biaya default, fee & slippage dicatat dan mengurangi hasil", async () => {
    const r = await placeShortOrder(
      db,
      market,
      user,
      { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 5, takeProfits: [{ price: "98000", fraction: "1" }], mode: "MANUAL" },
      T0
    )
    await processMarket(db, market, new Map([["BTCUSDT", { open: "99000", high: "99000", low: "97000", last: "97500", ts: T0 + 2000 }]]), T0 + 2000)
    const a = await getOrCreateAccount(db, user)
    expect(Number(a.totalFees)).toBeGreaterThan(0)
    expect(Number(a.balance)).toBeLessThan(102)
    expect(Number(a.balance)).toBeGreaterThan(101.5)
    const ledger = await db.select().from(ptLedgerTable).where(eq(ptLedgerTable.positionId, r.positionId!))
    expect(ledger.map((l) => l.kind).sort()).toEqual(["CLOSE", "OPEN"])
    // Buku besar konsisten: saldo akhir = 100 + Σ delta.
    const sum = ledger.reduce((s, l) => s + Number(l.balanceDelta), 0)
    expect(Number(a.balance)).toBeCloseTo(100 + sum, 10)
  })
})

describe("validasi order", () => {
  it("saldo tidak cukup ditolak tanpa menulis apa pun", async () => {
    await expect(
      placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.01", leverage: 1, mode: "MANUAL" }, T0)
    ).rejects.toMatchObject({ code: "BALANCE" })
    const a = await getOrCreateAccount(db, user)
    expect(Number(a.balance)).toBe(100)
    const orders = await db.select().from(ptOrdersTable).where(eq(ptOrdersTable.accountId, a.id))
    expect(orders).toHaveLength(0)
  })

  it("harga basi ditolak", async () => {
    await expect(
      placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.0001", leverage: 1, mode: "MANUAL" }, T0 + 60_000)
    ).rejects.toMatchObject({ code: "STALE" })
  })

  it("simbol bukan kontrak Bitget ditolak", async () => {
    await expect(
      placeShortOrder(db, market, user, { symbol: "FOOUSDT", type: "MARKET", qty: "1", mode: "MANUAL" }, T0)
    ).rejects.toMatchObject({ code: "SYMBOL" })
  })

  it("sinyal yang sama tidak bisa dieksekusi dua kali", async () => {
    const signal = { key: "short-v1|BTCUSDT|1h|123", confidence: 80, strategyVersion: "short-v1", expiresAt: T0 + 3_600_000, entryReason: "test", snapshot: {} }
    await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.0001", stopLoss: "101000", signal, mode: "AUTO" }, T0)
    await expect(
      placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.0001", stopLoss: "101000", signal, mode: "AUTO" }, T0 + 1000)
    ).rejects.toMatchObject({ code: "DUPLICATE" })
  })

  it("sinyal kedaluwarsa ditolak", async () => {
    const signal = { key: "k-exp", confidence: 80, strategyVersion: "short-v1", expiresAt: T0 - 1, entryReason: "", snapshot: {} }
    await expect(
      placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.0001", signal, mode: "AUTO" }, T0)
    ).rejects.toMatchObject({ code: "EXPIRED" })
  })

  it("ukuran berbasis risiko: rugi di stop ≈ 1% ekuitas", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", stopLoss: "102000", riskRate: 0.01, leverage: 5, mode: "MANUAL" }, T0)
    const [pos] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    const risk = (102000 - 100000) * Number(pos.qty)
    expect(risk).toBeLessThanOrEqual(1.0000001)
    expect(risk).toBeGreaterThan(0.9)
  })
})

describe("order limit", () => {
  it("menunggu, mencadangkan margin, terisi saat harga mencapai limit", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "LIMIT", limitPrice: "101000", qty: "0.0005", leverage: 1, mode: "MANUAL" }, T0)
    expect(r.status).toBe("PENDING")
    let ov = await getAccountOverview(db, market, user, T0)
    expect(Number(ov.snapshot.available)).toBeCloseTo(100 - 50.5, 8)
    // Belum tersentuh.
    await processMarket(db, market, new Map([["BTCUSDT", { open: "100000", high: "100900", low: "100000", last: "100800", ts: T0 + 2000 }]]), T0 + 2000)
    const [o1] = await db.select().from(ptOrdersTable).where(eq(ptOrdersTable.id, r.orderId))
    expect(o1.status).toBe("PENDING")
    market.setPrice(101_100, T0 + 4000)
    await processMarket(db, market, new Map([["BTCUSDT", { open: "100800", high: "101100", low: "100800", last: "101100", ts: T0 + 4000 }]]), T0 + 4000)
    const [o2] = await db.select().from(ptOrdersTable).where(eq(ptOrdersTable.id, r.orderId))
    expect(o2.status).toBe("FILLED")
    ov = await getAccountOverview(db, market, user, T0 + 4000)
    expect(ov.positions).toHaveLength(1)
    expect(Number(ov.positions[0].entryPrice)).toBe(101000)
  })

  it("dapat dibatalkan dan margin kembali tersedia", async () => {
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "LIMIT", limitPrice: "110000", qty: "0.0005", leverage: 1, mode: "MANUAL" }, T0)
    await cancelOrder(db, user, r.orderId, T0 + 1000)
    const ov = await getAccountOverview(db, market, user, T0 + 1000)
    expect(Number(ov.snapshot.available)).toBe(100)
    await expect(cancelOrder(db, user, r.orderId)).rejects.toMatchObject({ code: "ORDER" })
  })
})

describe("posisi", () => {
  it("partial close menyisakan posisi & melepas margin proporsional", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 5, mode: "MANUAL" }, T0)
    market.setPrice(99_000, T0 + 1000)
    const res = await closePositionManual(db, market, user, r.positionId!, { fraction: 0.5 }, T0 + 1000)
    expect(res.closed).toBe(false)
    const [pos] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    expect(Number(pos.qty)).toBeCloseTo(0.0005, 12)
    expect(Number(pos.margin)).toBeCloseTo(10, 10)
    expect(Number(await balanceOf(user))).toBeCloseTo(100.5, 10)
    await closePositionManual(db, market, user, r.positionId!, {}, T0 + 2000)
    expect(Number(await balanceOf(user))).toBeCloseTo(101, 10)
    const trades = await db.select().from(ptTradesTable).where(eq(ptTradesTable.positionId, r.positionId!))
    expect(trades).toHaveLength(1)
    expect(Number(trades[0].netPnl)).toBeCloseTo(1, 10)
  })

  it("stop loss baru harus di atas mark & di bawah likuidasi", async () => {
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.0005", leverage: 5, mode: "MANUAL" }, T0)
    await expect(updatePositionRisk(db, market, user, r.positionId!, { stopLoss: "99000" }, T0)).rejects.toMatchObject({ code: "STOP" })
    await expect(updatePositionRisk(db, market, user, r.positionId!, { stopLoss: "200000" }, T0)).rejects.toMatchObject({ code: "STOP_LIQ" })
    const s = await updatePositionRisk(db, market, user, r.positionId!, { stopLoss: "101500" }, T0)
    expect(s.stopLoss).toBe("101500")
  })

  it("likuidasi kehilangan seluruh margin", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 10, mode: "MANUAL" }, T0)
    const [pos] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    await processMarket(db, market, new Map([["BTCUSDT", { open: "100000", high: "120000", low: "100000", last: "119000", ts: T0 + 2000 }]]), T0 + 2000)
    const [after] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    expect(after.status).toBe("LIQUIDATED")
    expect(Number(await balanceOf(user))).toBeCloseTo(100 - Number(pos.margin), 10)
  })

  it("funding dibayarkan sesuai riwayat dan tidak diulang", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 1, mode: "MANUAL" }, T0)
    const fundTime = Date.UTC(2026, 11, 1, 8, 0, 0)
    market.funding = [{ time: fundTime, rate: 0.0001 }]
    const now = fundTime + 60_000
    market.setPrice(100_000, now)
    market.minute = [{ time: fundTime, open: 100000, high: 100000, low: 100000, close: 100000, volume: 1 }]
    const s1 = await processMarket(db, market, new Map(), now)
    expect(s1.funding).toBeGreaterThanOrEqual(1)
    // short menerima funding positif: 0.001 × 100000 × 0.0001 = 0.01
    expect(Number(await balanceOf(user))).toBeCloseTo(100.01, 10)
    const s2 = await processMarket(db, market, new Map(), now + 120_000)
    expect(s2.funding).toBe(0)
    expect(Number(await balanceOf(user))).toBeCloseTo(100.01, 10)
  })
})

describe("pemulihan setelah restart", () => {
  it("stop yang tersentuh saat worker mati dieksekusi dari candle 1m, pada harga stop", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.001", leverage: 5, stopLoss: "101000", mode: "MANUAL" }, T0)
    // Worker mati 30 menit. Selama itu harga naik ke 101.2k lalu turun lagi ke 99k.
    market.minute = Array.from({ length: 30 }, (_, i) => {
      const t = Math.floor(T0 / 60_000) * 60_000 + (i + 1) * 60_000
      const high = i === 10 ? 101_200 : 100_200
      const close = i < 20 ? 100_100 : 99_000
      return { time: t, open: 100_000, high, low: 99_000, close, volume: 1 }
    })
    const now = T0 + 31 * 60_000
    market.setPrice(99_000, now)
    const stats = await processMarket(db, market, new Map(), now)
    expect(stats.caughtUp).toBe(1)
    const [pos] = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.id, r.positionId!))
    expect(pos.status).toBe("CLOSED")
    expect(pos.exitReason).toBe("STOP_LOSS")
    expect(Number(await balanceOf(user))).toBe(99)
    // Ditutup pada waktu candle yang menyentuh stop, bukan saat restart.
    expect(pos.closedAt).toBeLessThan(now - 15 * 60_000)
  })

  it("state tersimpan di DB — instance koneksi baru melihat posisi yang sama", async () => {
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.0002", leverage: 2, mode: "MANUAL" }, T0)
    const db2 = drizzle({ client: pg, schema }) as unknown as Db
    const ov = await getAccountOverview(db2, market, user, T0)
    expect(ov.positions.map((p) => p.id)).toEqual([r.positionId])
    // Menjalankan tick dua kali dengan harga sama tidak mengubah apa pun.
    const w = new Map([["BTCUSDT", { open: "100000", high: "100100", low: "99900", last: "100000", ts: T0 + 2000 }]])
    await processMarket(db2, market, w, T0 + 2000)
    const b1 = await balanceOf(user)
    await processMarket(db2, market, w, T0 + 2000)
    expect(await balanceOf(user)).toBe(b1)
  })
})

describe("lease mesin", () => {
  it("hanya satu pemegang dalam satu waktu; kedaluwarsa bisa diambil alih", async () => {
    const t = T0 + 10_000_000
    expect(await acquireLease(db, "worker-a", "WORKER", 15_000, t)).toBe(true)
    expect(await acquireLease(db, "cron", "CRON", 50_000, t + 1000)).toBe(false)
    expect(await acquireLease(db, "worker-a", "WORKER", 15_000, t + 2000)).toBe(true)
    expect(await acquireLease(db, "cron", "CRON", 50_000, t + 20_000)).toBe(true)
  })
})

describe("otomasi", () => {
  it("tidak jalan saat STOPPED; saat RUNNING mencatat keputusan dan tidak memindai candle yang sama dua kali", async () => {
    await getOrCreateAutomation(db, user, T0)
    await updateAutomationConfig(db, user, { ...DEFAULT_AUTOMATION_CONFIG, allowedSymbols: ["TESTUSDT"], allowedIntervals: ["1h"], minConfidence: 0, minRiskReward: 0 })
    // Downtrend sintetis — data candle dari port, sama seperti dari Bitget.
    const end = Date.UTC(2026, 11, 10, 5, 0, 0)
    loadDowntrend(market, end)
    const now = end + 10_000
    market.setPrice(market.candles.get("TESTUSDT:1h")!.at(-1)!.close, now, "TESTUSDT")

    let s = await runAutomationTick(db, market, now)
    expect(s.evaluated).toBe(0)

    await setAutomationStatus(db, market, user, "START", now)
    s = await runAutomationTick(db, market, now)
    expect(s.evaluated).toBe(1)
    const s2 = await runAutomationTick(db, market, now + 5000)
    expect(s2.evaluated).toBe(0)
    const decisions = await db.select().from(ptDecisionsTable).where(eq(ptDecisionsTable.userId, user))
    expect(decisions.some((d) => d.action === "STARTED")).toBe(true)
    expect(decisions.length).toBeGreaterThanOrEqual(2)
    // Setiap posisi otomatis berasal dari satu sinyal unik.
    const pos = await db.select().from(ptPositionsTable).where(eq(ptPositionsTable.userId, user))
    expect(new Set(pos.map((p) => p.signalKey)).size).toBe(pos.length)
    for (const p of pos) expect(p.mode).toBe("AUTO")
  })

  it("dijeda saat batas rugi harian tercapai, walau tidak ada sinyal", async () => {
    await updateAccountSettings(db, user, NO_COSTS)
    await getOrCreateAutomation(db, user, T0)
    const start = T0
    await setAutomationStatus(db, market, user, "START", start)
    // Rugi 6 USDT hari ini (> 5% dari 100).
    const r = await placeShortOrder(db, market, user, { symbol: "BTCUSDT", type: "MARKET", qty: "0.003", leverage: 5, mode: "MANUAL" }, start)
    market.setPrice(102_000, start + 1000)
    await closePositionManual(db, market, user, r.positionId!, {}, start + 1000)
    const s = await runAutomationTick(db, market, start + 2000)
    expect(s.paused).toBe(1)
    expect(s.evaluated).toBe(0)
    const a = await getOrCreateAutomation(db, user)
    expect(a.status).toBe("PAUSED")
    expect(a.pauseReason).toMatch(/harian/i)
    const decisions = await db.select().from(ptDecisionsTable).where(eq(ptDecisionsTable.userId, user))
    expect(decisions.some((x) => x.action === "PAUSED")).toBe(true)
    // Tick berikutnya tidak memproses otomasi yang dijeda.
    await runAutomationTick(db, market, start + 3000)
    expect((await getOrCreateAutomation(db, user)).lastTickAt).toBe(start + 2000)
  })
})
