/**
 * Loop mesin paper trading untuk worker (`bun run bot`). Harga mark diterima
 * lewat WebSocket ticker Bitget (±200 ms) untuk simbol yang punya posisi/order;
 * high/low di antara tick dikumpulkan supaya stop/TP yang tersentuh sebentar
 * tetap terdeteksi. Bila WS putus/basi, mesin jatuh ke REST ticker.
 */
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { ptOrdersTable, ptPositionsTable } from "@/db/schema/paper-trading"
import { BitgetWsManager } from "@/lib/bitget/ws"
import { runAutomationTick } from "./automation"
import { bitgetMarket } from "./market"
import { acquireLease, heartbeat, processMarket } from "./service"
import type { Db, Log, SymbolWindow } from "./service"

const TICK_MS = 2_000
const AUTOMATION_EVERY_MS = 10_000
const LEASE_MS = 15_000

interface Agg {
  open: number
  high: number
  low: number
  last: number
  ts: number
}

export class PriceAggregator {
  private aggs = new Map<string, Agg>()

  push(symbol: string, price: number, ts: number) {
    if (!(price > 0)) return
    const a = this.aggs.get(symbol)
    if (!a) this.aggs.set(symbol, { open: price, high: price, low: price, last: price, ts })
    else {
      a.high = Math.max(a.high, price)
      a.low = Math.min(a.low, price)
      a.last = price
      a.ts = ts
    }
  }

  /** Ambil jendela harga sejak drain sebelumnya; jendela baru mulai dari harga terakhir. */
  drain(): Map<string, SymbolWindow> {
    const out = new Map<string, SymbolWindow>()
    for (const [symbol, a] of this.aggs) {
      out.set(symbol, { open: String(a.open), high: String(a.high), low: String(a.low), last: String(a.last), ts: a.ts })
      this.aggs.set(symbol, { open: a.last, high: a.last, low: a.last, last: a.last, ts: a.ts })
    }
    return out
  }

  forget(symbol: string) {
    this.aggs.delete(symbol)
  }
}

async function activeSymbols(database: Db): Promise<Set<string>> {
  const [p, o] = await Promise.all([
    database.selectDistinct({ s: ptPositionsTable.symbol }).from(ptPositionsTable).where(eq(ptPositionsTable.status, "OPEN")),
    database.selectDistinct({ s: ptOrdersTable.symbol }).from(ptOrdersTable).where(eq(ptOrdersTable.status, "PENDING")),
  ])
  return new Set([...p, ...o].map((r) => r.s))
}

export async function startPaperEngine(log: Log): Promise<never> {
  const holder = `worker-${process.pid}-${Math.random().toString(36).slice(2, 8)}`
  const ws = new BitgetWsManager(undefined, (m) => log(`bitget ws: ${m}`))
  const agg = new PriceAggregator()
  const subs = new Map<string, () => void>()
  let lastAutomation = 0
  log(`mesin paper trading mulai (${holder})`)

  for (;;) {
    const started = Date.now()
    let error: string | null = null
    try {
      if (await acquireLease(db, holder, "WORKER", LEASE_MS, started)) {
        const symbols = await activeSymbols(db)
        for (const s of symbols)
          if (!subs.has(s))
            subs.set(
              s,
              ws.subscribeTicker(s, (t) => agg.push(s, t.markPrice, Date.now()), {
                onError: (m) => log(`ticker ${s}: ${m}`),
              })
            )
        for (const [s, stop] of subs)
          if (!symbols.has(s)) {
            stop()
            subs.delete(s)
            agg.forget(s)
          }
        const stats = await processMarket(db, bitgetMarket, agg.drain(), Date.now(), log)
        if (stats.fills || stats.funding || stats.caughtUp)
          log(`tick: ${stats.fills} fill, ${stats.funding} funding, ${stats.closed} ditutup, ${stats.caughtUp} dikejar`)
        if (Date.now() - lastAutomation >= AUTOMATION_EVERY_MS) {
          lastAutomation = Date.now()
          const a = await runAutomationTick(db, bitgetMarket, Date.now(), log)
          if (a.opened || a.rejected || a.closed || a.paused)
            log(`otomasi: ${a.evaluated} dievaluasi, ${a.opened} dibuka, ${a.rejected} ditolak, ${a.closed} ditutup`)
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      log(`tick gagal: ${error}`)
    }
    await heartbeat(db, "WORKER", subs.size === 0 ? "idle" : ws.getStatus(), error).catch(() => {})
    await new Promise((r) => setTimeout(r, Math.max(200, TICK_MS - (Date.now() - started))))
  }
}
