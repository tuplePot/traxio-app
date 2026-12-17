/**
 * Manager WebSocket publik Bitget (wss://ws.bitget.com/v3/ws/public).
 * Jalan di browser dan di worker (Node ≥22 / Bun punya WebSocket global).
 *
 * - Satu koneksi; langganan dihitung per pelanggan → channel yang sama tidak
 *   pernah di-subscribe dua kali.
 * - Heartbeat: kirim "ping" tiap 25 dtk (server memutus setelah 2 menit tanpa
 *   ping), tunggu "pong"; tidak ada balasan = reconnect.
 * - Reconnect eksponensial + subscribe ulang semua channel + callback
 *   onReconnect supaya pemanggil mengambil ulang data yang terlewat (REST).
 * - Kline Bitget tidak punya flag "closed": candle dianggap final saat candle
 *   berikutnya mulai.
 */
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { parseOrderBook, parseTicker, parseWsKline } from "./parse"
import { BITGET_WS_INST_TYPE, BITGET_WS_PUBLIC, WS_KLINE_INTERVAL } from "./types"
import type { BitgetOrderBook, BitgetTicker } from "./types"

export type WsStatus = "idle" | "connecting" | "open" | "reconnecting"

interface Arg {
  instType: string
  topic: string
  symbol: string
  interval?: string
}

interface Channel {
  arg: Arg
  listeners: Set<Listener>
  /** Candle terakhir (khusus kline) untuk menandai close. */
  lastKline?: OHLCV
}

interface Listener {
  onData: (data: unknown) => void
  onReconnect?: () => void
  onError?: (msg: string) => void
}

const PING_MS = 25_000
const PONG_TIMEOUT_MS = 10_000
/** Tanpa pesan apa pun selama ini (padahal ada langganan) = koneksi mati diam-diam. */
const SILENT_MS = 70_000
const MAX_BACKOFF_MS = 30_000
const FLUSH_MS = 50
const IDLE_CLOSE_MS = 5_000
/** Bitget: 50 pesan subscribe per 5 detik; satu pesan boleh banyak arg. */
const ARGS_PER_MESSAGE = 20

const keyOf = (a: Arg) => `${a.topic}:${a.symbol}:${a.interval ?? ""}`

export class BitgetWsManager {
  private ws: WebSocket | null = null
  private channels = new Map<string, Channel>()
  /** Channel yang sudah di-subscribe di koneksi aktif. */
  private active = new Set<string>()
  private status: WsStatus = "idle"
  private statusListeners = new Set<(s: WsStatus) => void>()
  private attempts = 0
  private hasConnected = false
  private lastMessageAt = 0
  private timers: Record<"flush" | "ping" | "pong" | "silent" | "reconnect" | "idle", ReturnType<typeof setTimeout> | null> =
    { flush: null, ping: null, pong: null, silent: null, reconnect: null, idle: null }

  constructor(
    private readonly url = BITGET_WS_PUBLIC,
    private readonly log: (m: string) => void = () => {}
  ) {}

  getStatus(): WsStatus {
    return this.status
  }

  getLastMessageAt(): number {
    return this.lastMessageAt
  }

  onStatus(cb: (s: WsStatus) => void): () => void {
    this.statusListeners.add(cb)
    return () => this.statusListeners.delete(cb)
  }

  /** Jumlah channel unik yang sedang diminta (untuk test & diagnosa). */
  channelCount(): number {
    return this.channels.size
  }

  subscribeTicker(symbol: string, cb: (t: BitgetTicker) => void, opts: Omit<Listener, "onData"> = {}) {
    return this.subscribe({ instType: BITGET_WS_INST_TYPE, topic: "ticker", symbol: symbol.toUpperCase() }, {
      ...opts,
      onData: (d) => {
        const t = parseTicker({ ...(d as Record<string, unknown>), symbol: symbol.toUpperCase() }, Date.now())
        if (t) cb(t)
      },
    })
  }

  /** null bila interval tidak tersedia di WS (1d, 1w) — pemanggil harus polling REST. */
  subscribeKline(
    symbol: string,
    interval: MarketInterval,
    cb: (c: OHLCV) => void,
    opts: Omit<Listener, "onData"> = {}
  ): (() => void) | null {
    const wsInterval = WS_KLINE_INTERVAL[interval]
    if (!wsInterval) return null
    return this.subscribe(
      { instType: BITGET_WS_INST_TYPE, topic: "kline", symbol: symbol.toUpperCase(), interval: wsInterval },
      { ...opts, onData: (d) => cb(d as OHLCV) }
    )
  }

  subscribeBook(symbol: string, cb: (b: BitgetOrderBook) => void, opts: Omit<Listener, "onData"> = {}) {
    return this.subscribe({ instType: BITGET_WS_INST_TYPE, topic: "books5", symbol: symbol.toUpperCase() }, {
      ...opts,
      onData: (d) => {
        const b = parseOrderBook(d as Record<string, unknown>)
        if (b) cb(b)
      },
    })
  }

  private subscribe(arg: Arg, listener: Listener): () => void {
    const key = keyOf(arg)
    let ch = this.channels.get(key)
    if (!ch) {
      ch = { arg, listeners: new Set() }
      this.channels.set(key, ch)
    }
    ch.listeners.add(listener)
    this.scheduleFlush()
    const channel = ch
    return () => {
      channel.listeners.delete(listener)
      if (channel.listeners.size === 0 && this.channels.get(key) === channel) this.channels.delete(key)
      this.scheduleFlush()
    }
  }

  private setStatus(s: WsStatus) {
    if (this.status === s) return
    this.status = s
    for (const cb of this.statusListeners) cb(s)
  }

  private clear(name: keyof BitgetWsManager["timers"]) {
    const t = this.timers[name]
    if (t) clearTimeout(t)
    this.timers[name] = null
  }

  private scheduleFlush() {
    this.timers.flush ??= setTimeout(() => {
      this.timers.flush = null
      this.flush()
    }, FLUSH_MS)
  }

  private flush() {
    if (this.channels.size === 0) {
      this.timers.idle ??= setTimeout(() => {
        this.timers.idle = null
        if (this.channels.size === 0) this.close()
      }, IDLE_CLOSE_MS)
    } else this.clear("idle")

    if (!this.ws) {
      if (this.channels.size > 0 && !this.timers.reconnect) this.open()
      return
    }
    if (this.ws.readyState !== 1) return
    const removed = [...this.active].filter((k) => !this.channels.has(k))
    const added = [...this.channels.keys()].filter((k) => !this.active.has(k))
    const removedArgs = removed.map((k) => argFromKey(k))
    this.sendOp("unsubscribe", removedArgs)
    this.sendOp(
      "subscribe",
      added.map((k) => this.channels.get(k)!.arg)
    )
    for (const k of removed) this.active.delete(k)
    for (const k of added) this.active.add(k)
  }

  private sendOp(op: "subscribe" | "unsubscribe", args: Arg[]) {
    if (!this.ws || args.length === 0) return
    for (let i = 0; i < args.length; i += ARGS_PER_MESSAGE)
      this.ws.send(JSON.stringify({ op, args: args.slice(i, i + ARGS_PER_MESSAGE) }))
  }

  private open() {
    this.setStatus(this.hasConnected ? "reconnecting" : "connecting")
    let ws: WebSocket
    try {
      ws = new WebSocket(this.url)
    } catch {
      this.scheduleReconnect()
      return
    }
    this.ws = ws
    ws.onopen = () => {
      if (this.ws !== ws) return
      this.attempts = 0
      this.active.clear()
      this.lastMessageAt = Date.now()
      this.setStatus("open")
      this.flush()
      this.startHeartbeat(ws)
      if (this.hasConnected) {
        this.log("reconnected")
        for (const ch of this.channels.values()) {
          ch.lastKline = undefined
          for (const l of ch.listeners) l.onReconnect?.()
        }
      }
      this.hasConnected = true
    }
    ws.onmessage = (e) => {
      if (this.ws !== ws) return
      this.lastMessageAt = Date.now()
      this.armSilent(ws)
      const raw = String(e.data)
      if (raw === "pong") {
        this.clear("pong")
        return
      }
      let msg: { event?: string; code?: unknown; msg?: string; arg?: Arg; data?: unknown[] }
      try {
        msg = JSON.parse(raw)
      } catch {
        return
      }
      this.dispatch(msg)
    }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.detach()
      this.scheduleReconnect()
    }
    ws.onerror = () => {
      // onclose menyusul; reconnect diatur di sana.
    }
  }

  private dispatch(msg: { event?: string; code?: unknown; msg?: string; arg?: Arg; data?: unknown[] }) {
    if (msg.event === "error") {
      // Pesan error Bitget memuat arg dalam teks; cocokkan ke channel yang dikenal.
      for (const [key, ch] of this.channels)
        if (msg.msg?.includes(`"topic":"${ch.arg.topic}"`) && msg.msg.includes(`"symbol":"${ch.arg.symbol}"`) &&
          (!ch.arg.interval || msg.msg.includes(`"interval":"${ch.arg.interval}"`))) {
          for (const l of ch.listeners) l.onError?.(String(msg.msg))
          this.channels.delete(key)
          this.active.delete(key)
        }
      this.log(`error ${String(msg.code)} ${msg.msg}`)
      return
    }
    if (msg.event || !msg.arg || !Array.isArray(msg.data)) return
    const ch = this.channels.get(keyOf(msg.arg))
    if (!ch) return
    if (ch.arg.topic === "kline") {
      for (const d of msg.data) {
        const c = parseWsKline(d as Record<string, unknown>)
        if (!c) continue
        const prev = ch.lastKline
        if (prev && c.time < prev.time) continue
        if (prev && c.time > prev.time) for (const l of ch.listeners) l.onData({ ...prev, closed: true })
        ch.lastKline = c
        for (const l of ch.listeners) l.onData({ ...c, closed: false })
      }
      return
    }
    for (const d of msg.data) for (const l of ch.listeners) l.onData(d)
  }

  private startHeartbeat(ws: WebSocket) {
    this.clear("ping")
    const beat = () => {
      if (this.ws !== ws) return
      ws.send("ping")
      this.clear("pong")
      this.timers.pong = setTimeout(() => {
        if (this.ws !== ws) return
        this.log("pong timeout")
        this.forceReconnect(ws)
      }, PONG_TIMEOUT_MS)
      this.timers.ping = setTimeout(beat, PING_MS)
    }
    this.timers.ping = setTimeout(beat, PING_MS)
    this.armSilent(ws)
  }

  private armSilent(ws: WebSocket) {
    this.clear("silent")
    this.timers.silent = setTimeout(() => {
      if (this.ws !== ws || this.channels.size === 0) return
      this.log("silent connection")
      this.forceReconnect(ws)
    }, SILENT_MS)
  }

  private forceReconnect(ws: WebSocket) {
    this.detach()
    try {
      ws.close()
    } catch {
      /* sudah tertutup */
    }
    this.scheduleReconnect()
  }

  private scheduleReconnect() {
    if (this.channels.size === 0) {
      this.setStatus("idle")
      return
    }
    if (this.timers.reconnect) return
    this.setStatus("reconnecting")
    const delay = Math.min(1_000 * 2 ** this.attempts, MAX_BACKOFF_MS)
    this.attempts++
    this.timers.reconnect = setTimeout(() => {
      this.timers.reconnect = null
      if (this.channels.size > 0 && !this.ws) this.open()
    }, delay)
  }

  private detach() {
    this.ws = null
    this.active.clear()
    this.clear("ping")
    this.clear("pong")
    this.clear("silent")
  }

  close() {
    const ws = this.ws
    this.detach()
    this.clear("reconnect")
    this.attempts = 0
    this.hasConnected = false
    this.setStatus("idle")
    try {
      ws?.close()
    } catch {
      /* abaikan */
    }
  }
}

function argFromKey(key: string): Arg {
  const [topic, symbol, interval] = key.split(":")
  return { instType: BITGET_WS_INST_TYPE, topic, symbol, ...(interval ? { interval } : {}) }
}

let shared: BitgetWsManager | null = null
/** Satu manager per proses / tab. */
export function bitgetWs(): BitgetWsManager {
  shared ??= new BitgetWsManager()
  return shared
}
