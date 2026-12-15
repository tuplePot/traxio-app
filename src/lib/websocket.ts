import type { OHLCV } from "@/types/trading"
import { BINANCE_WS_URLS } from "./binance"

type KlineCallback = (kline: OHLCV) => void

interface Subscriber {
  onKline: KlineCallback
  onReconnect?: () => void
}

interface KlineMessage {
  e?: string
  s: string
  k: {
    t: number
    i: string
    o: string
    h: string
    l: string
    c: string
    v: string
    x: boolean
  }
}

/** Binance membatasi 5 pesan/detik per koneksi → perubahan stream digabung dulu. */
const FLUSH_DELAY_MS = 100
/** Koneksi dibiarkan terbuka sebentar supaya ganti timeframe tidak reconnect. */
const IDLE_CLOSE_MS = 5_000
/** Tidak ada pesan selama ini = koneksi mati diam-diam (mis. laptop habis sleep). */
const STALE_MS = 120_000
const MAX_RECONNECT_MS = 30_000

/**
 * Satu koneksi Binance untuk seluruh app. Tiap pemanggil subscribeKline hanya
 * mengatur langganannya sendiri; koneksi dibuka & ditutup otomatis.
 */
export class WebSocketManager {
  private ws: WebSocket | null = null
  private urlIndex = 0
  private attempts = 0
  private hasConnected = false
  private messageId = 0
  /** Stream yang sudah dikirim SUBSCRIBE di koneksi aktif. */
  private active = new Set<string>()
  private subscribers = new Map<string, Set<Subscriber>>()
  private flushTimer: ReturnType<typeof setTimeout> | null = null
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private staleTimer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly urls: string[] = BINANCE_WS_URLS) {}

  /**
   * Berlangganan kline. `onReconnect` dipanggil setelah koneksi pulih, supaya
   * pemanggil bisa mengambil ulang candle yang terlewat.
   * @returns fungsi untuk berhenti berlangganan.
   */
  subscribeKline(
    symbol: string,
    interval: string,
    onKline: KlineCallback,
    onReconnect?: () => void
  ): () => void {
    const stream = `${symbol.toLowerCase()}@kline_${interval}`
    const subscriber: Subscriber = { onKline, onReconnect }
    const set = this.subscribers.get(stream) ?? new Set<Subscriber>()
    set.add(subscriber)
    this.subscribers.set(stream, set)
    this.scheduleFlush()

    return () => {
      set.delete(subscriber)
      if (set.size === 0 && this.subscribers.get(stream) === set) {
        this.subscribers.delete(stream)
      }
      this.scheduleFlush()
    }
  }

  private scheduleFlush() {
    this.flushTimer ??= setTimeout(() => {
      this.flushTimer = null
      this.flush()
    }, FLUSH_DELAY_MS)
  }

  /** Samakan stream di koneksi dengan daftar pelanggan saat ini. */
  private flush() {
    if (this.subscribers.size === 0) {
      this.idleTimer ??= setTimeout(() => {
        this.idleTimer = null
        if (this.subscribers.size === 0) this.close()
      }, IDLE_CLOSE_MS)
    } else if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }

    if (!this.ws) {
      if (this.subscribers.size > 0 && !this.reconnectTimer) this.open()
      return
    }
    if (this.ws.readyState !== WebSocket.OPEN) return

    const removed = [...this.active].filter((s) => !this.subscribers.has(s))
    const added = [...this.subscribers.keys()].filter(
      (s) => !this.active.has(s)
    )
    this.send(this.ws, "UNSUBSCRIBE", removed)
    this.send(this.ws, "SUBSCRIBE", added)
    this.active = new Set(this.subscribers.keys())
  }

  private send(
    ws: WebSocket,
    method: "SUBSCRIBE" | "UNSUBSCRIBE",
    params: string[]
  ) {
    if (params.length === 0) return
    ws.send(JSON.stringify({ method, params, id: ++this.messageId }))
  }

  private open() {
    let ws: WebSocket
    try {
      ws = new WebSocket(this.urls[this.urlIndex])
    } catch {
      this.scheduleReconnect()
      return
    }
    this.ws = ws
    let opened = false

    // Semua handler dicek terhadap socket aktif: event telat dari socket lama
    // tidak boleh menyentuh koneksi yang baru.
    ws.onopen = () => {
      if (this.ws !== ws) return
      opened = true
      this.attempts = 0
      this.active.clear()
      this.flush()
      this.watchStale(ws)
      if (this.hasConnected) {
        for (const set of this.subscribers.values())
          for (const s of set) s.onReconnect?.()
      }
      this.hasConnected = true
    }
    ws.onmessage = (event) => {
      if (this.ws !== ws) return
      this.watchStale(ws)
      this.dispatch(JSON.parse(event.data as string) as KlineMessage)
    }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.detach()
      // Host ini tidak pernah tersambung → coba host berikutnya.
      if (!opened) this.urlIndex = (this.urlIndex + 1) % this.urls.length
      this.scheduleReconnect()
    }
  }

  private dispatch(msg: KlineMessage) {
    if (msg.e !== "kline") return
    const k = msg.k
    const set = this.subscribers.get(`${msg.s.toLowerCase()}@kline_${k.i}`)
    if (!set) return
    const candle: OHLCV = {
      time: k.t,
      open: parseFloat(k.o),
      high: parseFloat(k.h),
      low: parseFloat(k.l),
      close: parseFloat(k.c),
      volume: parseFloat(k.v),
      closed: k.x,
    }
    for (const s of set) s.onKline(candle)
  }

  private watchStale(ws: WebSocket) {
    if (this.staleTimer) clearTimeout(this.staleTimer)
    this.staleTimer = setTimeout(() => {
      if (this.ws !== ws) return
      this.detach()
      ws.close()
      this.scheduleReconnect()
    }, STALE_MS)
  }

  private scheduleReconnect() {
    if (this.subscribers.size === 0 || this.reconnectTimer) return
    const delay = Math.min(1_000 * 2 ** this.attempts, MAX_RECONNECT_MS)
    this.attempts++
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (this.subscribers.size > 0 && !this.ws) this.open()
    }, delay)
  }

  private detach() {
    this.ws = null
    this.active.clear()
    if (this.staleTimer) clearTimeout(this.staleTimer)
    this.staleTimer = null
  }

  private close() {
    const ws = this.ws
    this.detach()
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.attempts = 0
    this.hasConnected = false
    ws?.close()
  }
}

export const wsManager = new WebSocketManager()
