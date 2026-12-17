import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { bookImbalance, mmrFor, parseCandleRows, parseInstrument, parseTicker } from "./parse"
import { RateLimiter, TtlCache } from "./rate-limit"
import { BitgetApiError, bitgetGet, isStale, markClosed, setBitgetFetch } from "./rest"
import { BitgetWsManager } from "./ws"

// Sampel nyata dari api.bitget.com (2026-12-17), dipangkas.
const INSTRUMENT = {
  symbol: "BTCUSDT", baseCoin: "BTC", quoteCoin: "USDT", makerFeeRate: "0.0002", takerFeeRate: "0.0006",
  minOrderQty: "0.0001", maxOrderQty: "1200", pricePrecision: "1", quantityPrecision: "4", priceMultiplier: "0.1",
  quantityMultiplier: "0.0001", minOrderAmount: "5", status: "online", fundInterval: "8", minLeverage: "1",
  maxLeverage: "150", maxMarketOrderQty: "220",
}
const TICKER = {
  category: "USDT-FUTURES", symbol: "BTCUSDT", ts: "1797520975444", lastPrice: "45389.5", openPrice24h: "43115",
  highPrice24h: "46288", lowPrice24h: "42482.4", ask1Price: "45389.5", bid1Price: "45389.4", bid1Size: "2.063",
  ask1Size: "3.2567", price24hPcnt: "0.05275", volume24h: "74475.8", turnover24h: "3306571430.05929",
  indexPrice: "45410.90", markPrice: "45390.7", fundingRate: "0.000012", openInterest: "37415.0051",
}

describe("parse", () => {
  it("candle: urut naik, buang yang tidak valid & duplikat", () => {
    const rows = [
      ["3000", "10", "12", "9", "11", "5", "50"],
      ["1000", "10", "12", "9", "11", "5", "50"],
      ["2000", "10", "9", "11", "10", "5", "50"], // high < low
      ["4000", "", "12", "9", "11", "5", "50"], // open kosong
      ["1000", "10", "13", "9", "12", "5", "50"], // duplikat waktu → versi terakhir
      ["5000", "10", "12", "9", "11", "-1", "50"], // volume negatif
    ]
    const c = parseCandleRows(rows)
    expect(c.map((x) => x.time)).toEqual([1000, 3000])
    expect(c[0].close).toBe(12)
  })

  it("instrumen & ticker memakai nama field Bitget", () => {
    const i = parseInstrument(INSTRUMENT)!
    expect(i.tickSize).toBe(0.1)
    expect(i.qtyStep).toBe(0.0001)
    expect(i.takerFeeRate).toBe(0.0006)
    expect(i.minNotional).toBe(5)
    const t = parseTicker(TICKER, 0)!
    expect(t.markPrice).toBe(45390.7)
    expect(t.price24hPcnt).toBeCloseTo(0.05275)
    expect(t.ts).toBe(1797520975444)
    expect(parseTicker({ ...TICKER, lastPrice: "" }, 0)).toBeNull()
  })

  it("instrumen tanpa langkah harga ditolak", () => {
    expect(parseInstrument({ ...INSTRUMENT, priceMultiplier: "" })).toBeNull()
  })

  it("imbalance order book negatif saat ask lebih tebal", () => {
    const book = { asks: [[100.1, 10]] as [number, number][], bids: [[100, 2]] as [number, number][], ts: 0 }
    expect(bookImbalance(book)).toBeLessThan(0)
  })

  it("mmr per tier", () => {
    const tiers = [
      { tier: 1, minValue: 0, maxValue: 300000, maxLeverage: 150, mmr: 0.004 },
      { tier: 2, minValue: 300000, maxValue: 1e6, maxLeverage: 100, mmr: 0.005 },
    ]
    expect(mmrFor(tiers, 100)).toBe(0.004)
    expect(mmrFor(tiers, 500000)).toBe(0.005)
    expect(mmrFor(tiers, 5e6)).toBe(0.005)
    expect(mmrFor([], 1)).toBeNull()
  })

  it("candle terakhir closed menurut jam server", () => {
    const c = [{ time: 0, open: 1, high: 1, low: 1, close: 1, volume: 0 }]
    expect(markClosed(c, "1m", 59_999).at(-1)!.closed).toBe(false)
    expect(markClosed(c, "1m", 60_000).at(-1)!.closed).toBe(true)
  })

  it("data basi", () => {
    expect(isStale(1000, 1000 + 31_000)).toBe(true)
    expect(isStale(1000, 1000 + 5_000)).toBe(false)
    expect(isStale(NaN, 0)).toBe(true)
  })
})

describe("RateLimiter & TtlCache", () => {
  it("tidak melebihi N request per jendela", async () => {
    let t = 0
    const sleeps: number[] = []
    const rl = new RateLimiter(2, 1000, () => t, async (ms) => {
      sleeps.push(ms)
      t += ms
    })
    await rl.take()
    await rl.take()
    await rl.take()
    expect(sleeps.length).toBe(1)
    expect(t).toBeGreaterThanOrEqual(1000)
  })

  it("request bersamaan untuk kunci sama hanya memanggil loader sekali", async () => {
    const cache = new TtlCache<number>()
    const load = vi.fn(async () => 42)
    const [a, b] = await Promise.all([cache.getOrLoad("k", 1000, load), cache.getOrLoad("k", 1000, load)])
    expect(a).toBe(42)
    expect(b).toBe(42)
    expect(load).toHaveBeenCalledTimes(1)
  })
})

describe("bitgetGet", () => {
  afterEach(() => setBitgetFetch(null))
  const json = (status: number, body: unknown) =>
    ({ status, statusText: "", json: async () => body }) as unknown as Response

  it("mengulang setelah 429 lalu berhasil", async () => {
    const calls: string[] = []
    let n = 0
    setBitgetFetch(async (url) => {
      calls.push(url)
      return n++ === 0 ? json(429, {}) : json(200, { code: "00000", msg: "success", requestTime: 7, data: [1] })
    })
    const r = await bitgetGet<number[]>("/api/v3/market/tickers", { category: "USDT-FUTURES" })
    expect(r.data).toEqual([1])
    expect(r.serverTime).toBe(7)
    expect(calls.length).toBe(2)
  }, 10_000)

  it("error permanen (simbol tidak ada) tidak diulang", async () => {
    const f = vi.fn(async () => json(400, { code: "25100", msg: "Trading pair NOPE does not exist", requestTime: 1, data: null }))
    setBitgetFetch(f)
    await expect(bitgetGet("/api/v3/market/candles", { symbol: "NOPE" })).rejects.toBeInstanceOf(BitgetApiError)
    expect(f).toHaveBeenCalledTimes(1)
  })
})

// ── WebSocket ────────────────────────────────────────────────────────────────

class FakeSocket {
  static all: FakeSocket[] = []
  readyState = 0
  sent: string[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  constructor(readonly url: string) {
    FakeSocket.all.push(this)
  }
  send(raw: string) {
    this.sent.push(raw)
  }
  close() {
    this.readyState = 3
    setTimeout(() => this.onclose?.(), 10)
  }
  open() {
    this.readyState = 1
    this.onopen?.()
  }
  drop() {
    this.readyState = 3
    this.onclose?.()
  }
  push(msg: unknown) {
    this.onmessage?.({ data: typeof msg === "string" ? msg : JSON.stringify(msg) })
  }
  subs() {
    return this.sent
      .filter((s) => s.startsWith("{"))
      .map((s) => JSON.parse(s) as { op: string; args: { topic: string; symbol: string }[] })
  }
}
const latest = () => FakeSocket.all[FakeSocket.all.length - 1]

describe("BitgetWsManager", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("WebSocket", FakeSocket)
    FakeSocket.all = []
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("dua pelanggan channel sama = satu subscribe", () => {
    const m = new BitgetWsManager("x")
    m.subscribeTicker("btcusdt", vi.fn())
    m.subscribeTicker("BTCUSDT", vi.fn())
    vi.advanceTimersByTime(60)
    latest().open()
    const subs = latest().subs()
    expect(subs).toHaveLength(1)
    expect(subs[0].args).toHaveLength(1)
    expect(m.channelCount()).toBe(1)
  })

  it("reconnect: subscribe ulang & panggil onReconnect", () => {
    const m = new BitgetWsManager("x")
    const onReconnect = vi.fn()
    m.subscribeKline("BTCUSDT", "1m", vi.fn(), { onReconnect })
    vi.advanceTimersByTime(60)
    latest().open()
    const first = latest()
    first.drop()
    expect(m.getStatus()).toBe("reconnecting")
    vi.advanceTimersByTime(1_000)
    expect(FakeSocket.all.length).toBe(2)
    latest().open()
    expect(latest().subs()[0].args[0].topic).toBe("kline")
    expect(onReconnect).toHaveBeenCalledTimes(1)
    expect(m.getStatus()).toBe("open")
  })

  it("tanpa pong → koneksi diganti", () => {
    const m = new BitgetWsManager("x")
    m.subscribeTicker("BTCUSDT", vi.fn())
    vi.advanceTimersByTime(60)
    latest().open()
    vi.advanceTimersByTime(25_000)
    expect(latest().sent).toContain("ping")
    vi.advanceTimersByTime(10_000)
    vi.advanceTimersByTime(2_000)
    expect(FakeSocket.all.length).toBe(2)
  })

  it("pong menahan koneksi tetap hidup", () => {
    const m = new BitgetWsManager("x")
    m.subscribeTicker("BTCUSDT", vi.fn())
    vi.advanceTimersByTime(60)
    latest().open()
    vi.advanceTimersByTime(25_000)
    latest().push("pong")
    vi.advanceTimersByTime(11_000)
    expect(FakeSocket.all.length).toBe(1)
  })

  it("kline: candle sebelumnya ditandai closed saat candle baru mulai", () => {
    const m = new BitgetWsManager("x")
    const got: { time: number; closed?: boolean; close: number }[] = []
    m.subscribeKline("BTCUSDT", "1m", (c) => got.push(c))
    vi.advanceTimersByTime(60)
    latest().open()
    const arg = { instType: "usdt-futures", topic: "kline", symbol: "BTCUSDT", interval: "1m" }
    const k = (start: number, close: string) => ({ start: String(start), open: "1", high: "3", low: "1", close, volume: "1", turnover: "1" })
    latest().push({ action: "update", arg, data: [k(60_000, "2")], ts: 1 })
    latest().push({ action: "update", arg, data: [k(60_000, "2.5")], ts: 2 })
    latest().push({ action: "update", arg, data: [k(120_000, "2")], ts: 3 })
    expect(got.map((c) => [c.time, c.closed, c.close])).toEqual([
      [60_000, false, 2],
      [60_000, false, 2.5],
      [60_000, true, 2.5],
      [120_000, false, 2],
    ])
  })

  it("1d tidak tersedia di WS → null (pakai polling)", () => {
    const m = new BitgetWsManager("x")
    expect(m.subscribeKline("BTCUSDT", "1d", vi.fn())).toBeNull()
  })

  it("error channel memanggil onError dan tidak di-subscribe ulang", () => {
    const m = new BitgetWsManager("x")
    const onError = vi.fn()
    m.subscribeTicker("NOPEUSDT", vi.fn(), { onError })
    vi.advanceTimersByTime(60)
    latest().open()
    latest().push({
      event: "error",
      code: 30001,
      msg: '{"instType":"usdt-futures","symbol":"NOPEUSDT","topic":"ticker"} doesn\'t exist',
    })
    expect(onError).toHaveBeenCalled()
    expect(m.channelCount()).toBe(0)
  })

  it("berhenti berlangganan terakhir → unsubscribe lalu koneksi ditutup", () => {
    const m = new BitgetWsManager("x")
    const stop = m.subscribeTicker("BTCUSDT", vi.fn())
    vi.advanceTimersByTime(60)
    latest().open()
    stop()
    vi.advanceTimersByTime(60)
    expect(latest().subs().at(-1)!.op).toBe("unsubscribe")
    vi.advanceTimersByTime(6_000)
    expect(m.getStatus()).toBe("idle")
  })
})
