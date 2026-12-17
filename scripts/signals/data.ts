/**
 * Data historis untuk riset & backtest sinyal. Disimpan di .cache/signals
 * (di-gitignore). Crypto: Binance public data (data-api.binance.vision),
 * format biner Float64 [time, open, high, low, close, volume]. Saham: Yahoo
 * Finance chart API (OHLC disesuaikan split, BUKAN dividen).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { MarketInterval } from "../../src/types/market"
import { INTERVAL_MS } from "../../src/types/market"
import type { OHLCV } from "../../src/types/trading"
import { aggregateCandles } from "../../src/utils/candles"

export const DATA_DIR = process.env.SIGNALS_DATA_DIR ?? ".cache/signals"

export const CRYPTO = ["BTC", "ETH", "BNB", "XRP", "ADA", "DOGE", "LINK", "SOL", "LTC", "AVAX"]
/** Saham besar & likuid (bias survivorship: semuanya masih tercatat hari ini). */
export const IDX_STOCKS = ["BBCA", "BBRI", "BMRI", "TLKM", "ASII", "UNVR", "ICBP", "ADRO", "ANTM", "PGAS", "INDF", "KLBF"]
export const US_STOCKS = ["AAPL", "MSFT", "NVDA", "AMZN", "JPM", "XOM", "KO", "PFE", "INTC", "SPY", "TSLA", "WMT"]

function readBin(path: string): OHLCV[] {
  const buf = readFileSync(path)
  const f = new Float64Array(buf.buffer, buf.byteOffset, buf.byteLength / 8)
  const out: OHLCV[] = []
  for (let i = 0; i < f.length; i += 6)
    out.push({ time: f[i], open: f[i + 1], high: f[i + 2], low: f[i + 3], close: f[i + 4], volume: f[i + 5] })
  return out
}

function writeBin(path: string, candles: OHLCV[]) {
  const f = new Float64Array(candles.length * 6)
  candles.forEach((c, i) => f.set([c.time, c.open, c.high, c.low, c.close, c.volume], i * 6))
  mkdirSync(DATA_DIR, { recursive: true })
  writeFileSync(path, Buffer.from(f.buffer))
}

export type CryptoBase = "1m" | "5m" | "15m" | "1d"

export function loadCrypto(symbol: string, base: CryptoBase): OHLCV[] {
  const path = join(DATA_DIR, `${symbol}-${base}.bin`)
  if (!existsSync(path)) throw new Error(`Data ${path} belum ada. Jalankan: bun scripts/signals/download.ts`)
  return readBin(path)
}

/** Rakit timeframe besar dari candle dasar (zona UTC, minggu mulai Senin — sama dengan Binance). */
export function aggregate(candles: OHLCV[], interval: MarketInterval): OHLCV[] {
  return aggregateCandles(candles, INTERVAL_MS[interval]).map((c) => ({ ...c }))
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function binancePage(symbol: string, interval: string, start: number): Promise<number[][]> {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}USDT&interval=${interval}&startTime=${start}&limit=1000`,
        { signal: AbortSignal.timeout(20_000) }
      )
      if (res.ok) return ((await res.json()) as (string | number)[][]).map((r) => r.slice(0, 6).map(Number))
      if (res.status === 429 || res.status === 418) await sleep(30_000)
    } catch {
      // coba lagi
    }
    await sleep(1000 * (attempt + 1))
  }
  throw new Error(`Gagal mengambil ${symbol} ${interval} ${start}`)
}

/** Unduh / perbarui candle crypto sampai sekarang. */
export async function downloadCrypto(symbol: string, base: CryptoBase, from: number) {
  const path = join(DATA_DIR, `${symbol}-${base}.bin`)
  const existing = existsSync(path) ? readBin(path) : []
  const ms = INTERVAL_MS[base]
  let start = existing.length ? existing[existing.length - 1].time + ms : from
  const rows = new Map<number, OHLCV>(existing.map((c) => [c.time, c]))
  const end = Date.now() - ms
  while (start < end) {
    const page = await binancePage(symbol, base, start)
    if (page.length === 0) break
    for (const r of page) if (r[0] + ms <= Date.now()) rows.set(r[0], { time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] })
    start = page[page.length - 1][0] + ms
  }
  const candles = [...rows.values()].sort((a, b) => a.time - b.time)
  writeBin(path, candles)
  return candles
}

interface YahooChart {
  chart?: {
    result?: {
      timestamp?: number[]
      indicators?: { quote?: { open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }[] }
    }[]
  }
}

export const yahooTicker = (symbol: string, exchange: "IDX" | "US") =>
  exchange === "IDX" ? `${symbol}.JK` : symbol

/** Candle saham dari Yahoo (cache per hari). interval "1d" (sejak 2010) atau "60m" (730 hari). */
export async function loadStock(symbol: string, exchange: "IDX" | "US", interval: "1d" | "60m"): Promise<OHLCV[]> {
  const path = join(DATA_DIR, `${exchange}-${symbol}-${interval}.bin`)
  if (existsSync(path)) return readBin(path)
  const ticker = yahooTicker(symbol, exchange)
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}`)
  url.searchParams.set("interval", interval)
  if (interval === "1d") {
    url.searchParams.set("period1", String(Date.UTC(2010, 0, 1) / 1000))
    url.searchParams.set("period2", String(Math.floor(Date.now() / 1000)))
  } else url.searchParams.set("range", "730d")
  url.searchParams.set("includePrePost", "false")
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } })
  if (!res.ok) throw new Error(`Yahoo ${ticker} ${interval}: HTTP ${res.status}`)
  const json = (await res.json()) as YahooChart
  const r = json.chart?.result?.[0]
  const q = r?.indicators?.quote?.[0]
  const out: OHLCV[] = []
  for (let i = 0; i < (r?.timestamp?.length ?? 0); i++) {
    const [o, h, l, c] = [q?.open?.[i], q?.high?.[i], q?.low?.[i], q?.close?.[i]]
    if (o == null || h == null || l == null || c == null) continue
    out.push({ time: r!.timestamp![i] * 1000, open: o, high: h, low: l, close: c, volume: q?.volume?.[i] ?? 0 })
  }
  out.sort((a, b) => a.time - b.time)
  // Yahoo kadang mengirim candle hari ini yang belum selesai — buang.
  const ms = interval === "1d" ? 86_400_000 : 3_600_000
  const done = out.filter((c) => c.time + ms <= Date.now())
  writeBin(path, done)
  await sleep(400)
  return done
}
