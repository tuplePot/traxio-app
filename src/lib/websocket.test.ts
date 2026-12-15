import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { WebSocketManager } from "./websocket"

class FakeSocket {
  static OPEN = 1
  static all: FakeSocket[] = []
  readyState = 0
  sent: { method: string; params: string[] }[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null

  constructor(readonly url: string) {
    FakeSocket.all.push(this)
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw))
  }
  close() {
    this.readyState = 3
    // Browser mengirim onclose belakangan, bukan saat close() dipanggil.
    setTimeout(() => this.onclose?.(), 50)
  }
  open() {
    this.readyState = 1
    this.onopen?.()
  }
  fail() {
    this.readyState = 3
    this.onclose?.()
  }
  kline(symbol: string, interval: string, closed = false) {
    const k = {
      t: 1,
      i: interval,
      o: "1",
      h: "2",
      l: "1",
      c: "2",
      v: "3",
      x: closed,
    }
    this.onmessage?.({ data: JSON.stringify({ e: "kline", s: symbol, k }) })
  }
}

const latest = () => FakeSocket.all[FakeSocket.all.length - 1]

describe("WebSocketManager", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("WebSocket", FakeSocket)
    FakeSocket.all = []
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("ganti timeframe memakai koneksi yang sama", () => {
    const m = new WebSocketManager(["a"])
    const stop = m.subscribeKline("BTCUSDT", "1h", vi.fn())
    vi.advanceTimersByTime(100)
    latest().open()

    stop()
    const cb = vi.fn()
    m.subscribeKline("BTCUSDT", "15m", cb)
    vi.advanceTimersByTime(60_000)

    expect(FakeSocket.all).toHaveLength(1)
    expect(latest().sent.map((s) => [s.method, s.params[0]])).toEqual([
      ["SUBSCRIBE", "btcusdt@kline_1h"],
      ["UNSUBSCRIBE", "btcusdt@kline_1h"],
      ["SUBSCRIBE", "btcusdt@kline_15m"],
    ])
    latest().kline("BTCUSDT", "1h")
    expect(cb).not.toHaveBeenCalled()
    latest().kline("BTCUSDT", "15m", true)
    expect(cb).toHaveBeenCalledWith(
      expect.objectContaining({ close: 2, closed: true })
    )
  })

  it("berhenti berlangganan tidak memutus pelanggan lain", () => {
    const m = new WebSocketManager(["a"])
    const other = vi.fn()
    const stop = m.subscribeKline("BTCUSDT", "1h", vi.fn())
    m.subscribeKline("BTCUSDT", "1h", other)
    m.subscribeKline("BTCUSDT", "4h", other)
    vi.advanceTimersByTime(100)
    latest().open()
    stop()
    vi.advanceTimersByTime(10_000)
    expect(latest().sent).toHaveLength(1)
    latest().kline("BTCUSDT", "1h")
    latest().kline("BTCUSDT", "4h")
    expect(other).toHaveBeenCalledTimes(2)
  })

  it("menutup koneksi setelah semua berhenti, tanpa reconnect", () => {
    const m = new WebSocketManager(["a"])
    const stop = m.subscribeKline("BTCUSDT", "1h", vi.fn())
    vi.advanceTimersByTime(100)
    latest().open()
    stop()
    vi.advanceTimersByTime(300_000)
    expect(latest().readyState).toBe(3)
    expect(FakeSocket.all).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("host gagal → host berikutnya; putus → berlangganan ulang & lapor", () => {
    const m = new WebSocketManager(["a", "b"])
    const onReconnect = vi.fn()
    m.subscribeKline("BTCUSDT", "1h", vi.fn(), onReconnect)
    vi.advanceTimersByTime(100)
    latest().fail()
    vi.advanceTimersByTime(1_000)
    expect(latest().url).toBe("b")
    latest().open()
    expect(onReconnect).not.toHaveBeenCalled()

    latest().fail()
    vi.advanceTimersByTime(1_000)
    expect(latest().url).toBe("b")
    latest().open()
    expect(latest().sent[0].params).toEqual(["btcusdt@kline_1h"])
    expect(onReconnect).toHaveBeenCalledTimes(1)
  })

  it("koneksi yang diam terlalu lama diganti", () => {
    const m = new WebSocketManager(["a"])
    m.subscribeKline("BTCUSDT", "1h", vi.fn())
    vi.advanceTimersByTime(100)
    latest().open()
    vi.advanceTimersByTime(121_500)
    expect(FakeSocket.all).toHaveLength(2)
    latest().open()
    expect(latest().sent[0].method).toBe("SUBSCRIBE")
  })
})
