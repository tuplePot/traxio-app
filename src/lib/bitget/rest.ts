/**
 * Klien REST publik Bitget (server-side). Tanpa API key: semua endpoint di sini
 * adalah data pasar publik. Tidak ada fungsi order/akun — sengaja.
 */
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import {
  parseCandleRows,
  parseFundingHistory,
  parseFundingInfo,
  parseInstrument,
  parseOrderBook,
  parsePositionTiers,
  parseTicker,
} from "./parse"
import { RateLimiter, TtlCache } from "./rate-limit"
import {
  BITGET_CATEGORY,
  BITGET_REST_BASE,
  MAX_HISTORY_CANDLES,
  MAX_RECENT_CANDLES,
  REST_GRANULARITY,
} from "./types"
import type {
  BitgetCandles,
  BitgetFundingInfo,
  BitgetFundingPoint,
  BitgetInstrument,
  BitgetKlineType,
  BitgetOrderBook,
  BitgetPositionTier,
  BitgetTicker,
} from "./types"

export class BitgetApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number
  ) {
    super(`Bitget ${code}: ${message}`)
  }
}

interface Envelope<T> {
  code: string
  msg: string
  requestTime: number
  data: T
}

// Di bawah batas resmi (±20/s per endpoint, 5/s history-candles, 8000/menit per IP).
const limiters = {
  default: new RateLimiter(10, 1_000),
  history: new RateLimiter(4, 1_000),
  global: new RateLimiter(100, 1_000),
}

const RETRIES = 3
/** Kode error Bitget yang tidak akan berubah kalau diulang. */
const PERMANENT = new Set(["40020", "25100", "40034", "40404"])

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>
let fetchImpl: FetchLike = (url, init) => fetch(url, init)
/** Untuk test. */
export function setBitgetFetch(f: FetchLike | null) {
  fetchImpl = f ?? ((url, init) => fetch(url, init))
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function bitgetGet<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  limiter: keyof typeof limiters = "default"
): Promise<{ data: T; serverTime: number }> {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined) qs.set(k, String(v))
  const url = `${BITGET_REST_BASE}${path}?${qs}`
  let lastError: unknown = null
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    await limiters.global.take()
    await limiters[limiter].take()
    let res: Response
    try {
      res = await fetchImpl(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) })
    } catch (e) {
      lastError = e
      await sleep(500 * 2 ** attempt)
      continue
    }
    if (res.status === 429) {
      limiters[limiter].backoff(1_000 * 2 ** attempt)
      lastError = new BitgetApiError("429", "Too Many Requests", 429)
      continue
    }
    let body: Envelope<T> | null = null
    try {
      body = (await res.json()) as Envelope<T>
    } catch {
      body = null
    }
    if (body && body.code === "00000") return { data: body.data, serverTime: Number(body.requestTime) || Date.now() }
    const err = new BitgetApiError(body?.code ?? String(res.status), body?.msg ?? res.statusText, res.status)
    if (body && PERMANENT.has(body.code)) throw err
    if (res.status >= 400 && res.status < 500 && res.status !== 408) throw err
    lastError = err
    await sleep(500 * 2 ** attempt)
  }
  throw lastError instanceof Error ? lastError : new Error("Bitget tidak bisa dihubungi")
}

// ── Cache ────────────────────────────────────────────────────────────────────

const instrumentCache = new TtlCache<Map<string, BitgetInstrument>>(2)
const tickerCache = new TtlCache<{ tickers: Map<string, BitgetTicker>; serverTime: number }>(2)
const candleCache = new TtlCache<BitgetCandles>(2_000)
const bookCache = new TtlCache<BitgetOrderBook>(200)
const fundingCache = new TtlCache<BitgetFundingInfo>(500)
const tierCache = new TtlCache<BitgetPositionTier[]>(500)
const oiCache = new TtlCache<number>(500)

// ── Instrumen ────────────────────────────────────────────────────────────────

/** Semua kontrak USDT-M perpetual (cache 10 menit). */
export function getInstruments(): Promise<Map<string, BitgetInstrument>> {
  return instrumentCache.getOrLoad("all", 10 * 60_000, async () => {
    const { data } = await bitgetGet<unknown[]>("/api/v3/market/instruments", { category: BITGET_CATEGORY })
    const out = new Map<string, BitgetInstrument>()
    for (const raw of data ?? []) {
      const inst = parseInstrument(raw as Record<string, unknown>)
      if (inst) out.set(inst.symbol, inst)
    }
    return out
  })
}

export async function getInstrument(symbol: string): Promise<BitgetInstrument | null> {
  return (await getInstruments()).get(symbol.toUpperCase()) ?? null
}

// ── Ticker ───────────────────────────────────────────────────────────────────

/** Semua ticker dalam satu request (±900 simbol), cache 2 detik. */
export function getTickers(): Promise<{ tickers: Map<string, BitgetTicker>; serverTime: number }> {
  return tickerCache.getOrLoad("all", 2_000, async () => {
    const { data, serverTime } = await bitgetGet<unknown[]>("/api/v3/market/tickers", { category: BITGET_CATEGORY })
    const tickers = new Map<string, BitgetTicker>()
    for (const raw of data ?? []) {
      const t = parseTicker(raw as Record<string, unknown>, serverTime)
      if (t) tickers.set(t.symbol, t)
    }
    return { tickers, serverTime }
  })
}

export async function getTicker(symbol: string): Promise<BitgetTicker | null> {
  return (await getTickers()).tickers.get(symbol.toUpperCase()) ?? null
}

// ── Candle ───────────────────────────────────────────────────────────────────

/** Tandai candle terakhir closed menurut jam SERVER exchange, bukan jam lokal. */
export function markClosed(candles: OHLCV[], interval: MarketInterval, serverTime: number): OHLCV[] {
  const last = candles.at(-1)
  if (!last) return candles
  const closed = last.time + INTERVAL_MS[interval] <= serverTime
  return [...candles.slice(0, -1), { ...last, closed }]
}

/** Cache sampai candle berjalan close (maks 10 detik), supaya candle close baru langsung terbaca. */
function candleTtl(r: BitgetCandles): number {
  const last = r.candles.at(-1)
  if (!last) return 2_000
  const untilClose = last.time + INTERVAL_MS[r.interval] - r.serverTime
  return Math.max(1_000, Math.min(10_000, untilClose + 1_500))
}

/** Candle terbaru (maks 1000). Endpoint `candles` hanya menyimpan histori pendek. */
export function getRecentCandles(
  symbol: string,
  interval: MarketInterval,
  limit = 500,
  type: BitgetKlineType = "MARKET"
): Promise<BitgetCandles> {
  const sym = symbol.toUpperCase()
  const size = Math.max(1, Math.min(limit, MAX_RECENT_CANDLES))
  return candleCache.getOrLoad(`${sym}:${interval}:${size}:${type}`, candleTtl, async () => {
    const { data, serverTime } = await bitgetGet<unknown[]>("/api/v3/market/candles", {
      category: BITGET_CATEGORY,
      symbol: sym,
      interval: REST_GRANULARITY[interval],
      limit: size,
      type,
    })
    return { symbol: sym, interval, candles: markClosed(parseCandleRows(data), interval, serverTime), serverTime }
  })
}

/**
 * Candle rentang waktu [start, end) dari `history-candles` (100 per request,
 * ±5 request/detik). Dipakai backtest. Semua candle hasilnya sudah close.
 */
export async function getCandleRange(
  symbol: string,
  interval: MarketInterval,
  start: number,
  end: number,
  maxBars = 20_000
): Promise<OHLCV[]> {
  const ms = INTERVAL_MS[interval]
  const sym = symbol.toUpperCase()
  const out = new Map<number, OHLCV>()
  let cursorEnd = end
  let serverTime = Date.now()
  while (cursorEnd > start && out.size < maxBars) {
    const pageStart = Math.max(start, cursorEnd - MAX_HISTORY_CANDLES * ms)
    const res = await bitgetGet<unknown[]>(
      "/api/v3/market/history-candles",
      {
        category: BITGET_CATEGORY,
        symbol: sym,
        interval: REST_GRANULARITY[interval],
        startTime: pageStart,
        endTime: cursorEnd - 1,
        limit: MAX_HISTORY_CANDLES,
      },
      "history"
    )
    serverTime = res.serverTime
    const rows = parseCandleRows(res.data)
    for (const c of rows) if (c.time >= start && c.time < end) out.set(c.time, c)
    // Halaman kosong di awal histori simbol = selesai; kosong di tengah (maintenance) = lompati.
    if (rows.length === 0 && pageStart <= start) break
    cursorEnd = pageStart
  }
  // Hanya candle yang sudah close saat request.
  return [...out.values()].filter((c) => c.time + ms <= serverTime).sort((a, b) => a.time - b.time)
}

// ── Order book, funding, OI, tier ────────────────────────────────────────────

export function getOrderBook(symbol: string, limit: 5 | 15 | 50 = 50): Promise<BitgetOrderBook | null> {
  const sym = symbol.toUpperCase()
  return bookCache.getOrLoad(`${sym}:${limit}`, 1_000, async () => {
    const { data } = await bitgetGet<Record<string, unknown>>("/api/v3/market/orderbook", {
      category: BITGET_CATEGORY,
      symbol: sym,
      limit,
    })
    return parseOrderBook(data ?? {}) as BitgetOrderBook
  })
}

export function getFundingInfo(symbol: string): Promise<BitgetFundingInfo | null> {
  const sym = symbol.toUpperCase()
  return fundingCache.getOrLoad(sym, 15_000, async () => {
    const { data } = await bitgetGet<unknown[]>("/api/v3/market/current-fund-rate", { symbol: sym })
    return parseFundingInfo((data?.[0] ?? {}) as Record<string, unknown>) as BitgetFundingInfo
  })
}

/**
 * Riwayat funding yang SUDAH diselesaikan, naik. Exchange mengirim terbaru
 * dulu, 100 per halaman, halaman lewat `cursor` (1, 2, ...).
 */
export async function getFundingHistory(symbol: string, since: number, maxPages = 20): Promise<BitgetFundingPoint[]> {
  const sym = symbol.toUpperCase()
  const out = new Map<number, BitgetFundingPoint>()
  for (let page = 1; page <= maxPages; page++) {
    const { data } = await bitgetGet<{ resultList?: unknown[] }>("/api/v3/market/history-fund-rate", {
      category: BITGET_CATEGORY,
      symbol: sym,
      limit: 100,
      cursor: page,
    })
    const points = parseFundingHistory(data?.resultList)
    for (const p of points) if (p.time >= since) out.set(p.time, p)
    if (points.length < 100 || (points[0] && points[0].time < since)) break
  }
  return [...out.values()].sort((a, b) => a.time - b.time)
}

export function getOpenInterest(symbol: string): Promise<number | null> {
  const sym = symbol.toUpperCase()
  return oiCache.getOrLoad(sym, 5_000, async () => {
    const { data } = await bitgetGet<{ list?: { openInterest?: string }[] }>("/api/v3/market/open-interest", {
      category: BITGET_CATEGORY,
      symbol: sym,
    })
    const v = Number(data?.list?.[0]?.openInterest)
    return Number.isFinite(v) ? v : (null as unknown as number)
  })
}

export function getPositionTiers(symbol: string): Promise<BitgetPositionTier[]> {
  const sym = symbol.toUpperCase()
  return tierCache.getOrLoad(sym, 60 * 60_000, async () => {
    const { data } = await bitgetGet<unknown[]>("/api/v3/market/position-tier", {
      category: BITGET_CATEGORY,
      symbol: sym,
    })
    return parsePositionTiers(data)
  })
}

/** Data dianggap basi kalau lebih tua dari batas ini. */
export const STALE_TICKER_MS = 30_000

export function isStale(ts: number, now = Date.now(), maxAgeMs = STALE_TICKER_MS): boolean {
  return !Number.isFinite(ts) || now - ts > maxAgeMs
}
