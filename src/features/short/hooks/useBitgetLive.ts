import { useEffect, useRef, useState } from "react"
import { bitgetWs } from "@/lib/bitget/ws"
import type { WsStatus } from "@/lib/bitget/ws"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"

export interface LivePrice {
  last: number
  mark: number
  /** Waktu tick diterima (ms). */
  at: number
}

/** Status koneksi WebSocket publik Bitget. */
export function useBitgetStatus(): WsStatus {
  const [status, setStatus] = useState<WsStatus>(() => bitgetWs().getStatus())
  useEffect(() => bitgetWs().onStatus(setStatus), [])
  return status
}

/**
 * Harga live (ticker WS) untuk beberapa simbol. Update di-batch per 500 ms
 * supaya tabel tidak re-render 5×/detik per simbol.
 */
export function useLivePrices(symbols: string[]): Map<string, LivePrice> {
  const [prices, setPrices] = useState<Map<string, LivePrice>>(new Map())
  const pending = useRef(new Map<string, LivePrice>())
  const key = [...new Set(symbols)].sort().join(",")

  useEffect(() => {
    if (!key) return
    const list = key.split(",")
    const stops = list.map((s) =>
      bitgetWs().subscribeTicker(s, (t) => {
        pending.current.set(s, { last: t.lastPrice, mark: t.markPrice, at: Date.now() })
      })
    )
    const timer = setInterval(() => {
      if (pending.current.size === 0) return
      const batch = pending.current
      pending.current = new Map()
      setPrices((prev) => {
        const next = new Map(prev)
        for (const [k, v] of batch) next.set(k, v)
        return next
      })
    }, 500)
    return () => {
      clearInterval(timer)
      for (const stop of stops) stop()
    }
  }, [key])

  return prices
}

/**
 * Candle live via WS kline. Mengembalikan candle terbaru (berjalan) atau null
 * untuk 1d/1w (tidak tersedia di WS Bitget — data di-refresh lewat REST).
 */
export function useLiveKline(symbol: string | undefined, interval: MarketInterval, onCandle: (c: OHLCV) => void) {
  const cb = useRef(onCandle)
  cb.current = onCandle
  const [supported, setSupported] = useState(true)
  useEffect(() => {
    if (!symbol) return
    const stop = bitgetWs().subscribeKline(symbol, interval, (c) => cb.current(c))
    setSupported(stop !== null)
    return () => stop?.()
  }, [symbol, interval])
  return supported
}
