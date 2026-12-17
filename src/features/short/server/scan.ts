/**
 * Scanner short (server). Data dari Bitget USDT-M perpetual (publik).
 * Status setiap pair = hasil engine pada candle TERAKHIR YANG SUDAH CLOSE,
 * dijalankan berurutan dari histori (urutan sama dengan backtest & chart),
 * jadi tidak ada repaint: sinyal hanya berubah saat candle baru close.
 */
import { TtlCache } from "@/lib/bitget/rate-limit"
import { getInstruments, getRecentCandles, getTickers } from "@/lib/bitget/rest"
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { oiChangePct, recordOi } from "@/features/paper/server/market"
import { runShortSequence } from "../engine/sequence"
import type { ShortCloseEvent } from "../engine/sequence"
import { MIN_BARS, computeShortSeries } from "../engine/series"
import { DEFAULT_SHORT_CONFIG, HTF_OF } from "../engine/types"
import type { MarketInputs, ShortClass, ShortEvaluation, ShortSignal } from "../engine/types"

/** Candle yang dievaluasi berurutan untuk menentukan sinyal aktif & cooldown. */
const SEQUENCE_BARS = 300
const CANDLES_FOR_SCAN = SEQUENCE_BARS + 250

export interface ScannerRow {
  symbol: string
  baseCoin: string
  price: number
  markPrice: number
  change24hPct: number
  turnover24h: number
  fundingRate: number
  oiChangePct: number | null
  /** Data ticker basi / tidak ada. */
  stale: boolean
  classification: ShortClass
  confidence: number
  confirmations: number
  trend: ShortEvaluation["trend"]
  htfDirection: ShortEvaluation["htf"]["direction"]
  /** Skor momentum bearish 0–100 (kelompok momentum). */
  bearishMomentum: number
  atrPct: number
  rsi: number
  plan: ShortEvaluation["plan"]
  /** Sinyal SHORT yang masih aktif (dari urutan histori). */
  activeSignal: { key: string; barTime: number; entry: number; stopLoss: number } | null
  barTime: number
  generatedAt: number
  expiresAt: number
  reasons: string[]
  vetoes: string[]
  error?: string
}

export interface ScanResult {
  interval: MarketInterval
  rows: ScannerRow[]
  /** Waktu scan selesai. */
  scannedAt: number
  /** Candle close berikutnya (hasil berubah setelah ini). */
  nextCloseAt: number
  universe: number
  errors: number
}

const scanCache = new TtlCache<ScanResult>(16)

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      for (;;) {
        const i = next++
        if (i >= items.length) return
        out[i] = await fn(items[i])
      }
    })
  )
  return out
}

async function closed(symbol: string, interval: MarketInterval, limit: number): Promise<OHLCV[]> {
  const r = await getRecentCandles(symbol, interval, Math.min(1000, limit + 1))
  const c = r.candles
  return c.length && c[c.length - 1].closed === false ? c.slice(0, -1) : c
}

export interface SequenceOutput {
  candles: OHLCV[]
  htfCandles: OHLCV[] | null
  signals: ShortSignal[]
  closes: ShortCloseEvent[]
  last: ShortEvaluation | null
  active: ShortSignal | null
}

/** Jalankan engine untuk satu pair. `market` hanya dipakai untuk candle terakhir. */
export async function analyzeSymbol(
  symbol: string,
  interval: MarketInterval,
  opts: { market?: MarketInputs; candles?: number; sequenceBars?: number; tickSize?: number | null } = {}
): Promise<SequenceOutput> {
  const htfInterval = HTF_OF[interval]
  const want = opts.candles ?? CANDLES_FOR_SCAN
  const [candles, htfCandles] = await Promise.all([
    closed(symbol, interval, want),
    htfInterval ? closed(symbol, htfInterval, 300).catch(() => null) : Promise.resolve(null),
  ])
  if (candles.length < MIN_BARS) return { candles, htfCandles, signals: [], closes: [], last: null, active: null }
  const series = computeShortSeries(candles, interval, htfCandles, htfInterval)
  const seqBars = opts.sequenceBars ?? SEQUENCE_BARS
  const r = runShortSequence(series, {
    symbol,
    config: { ...DEFAULT_SHORT_CONFIG, tickSize: opts.tickSize ?? null },
    market: opts.market,
    from: Math.max(MIN_BARS, candles.length - seqBars),
    marketForLast: true,
  })
  return { candles, htfCandles, ...r }
}

/** Pair paling likuid (turnover 24 jam) yang sedang online. */
export async function topUniverse(size: number): Promise<string[]> {
  const [instruments, { tickers }] = await Promise.all([getInstruments(), getTickers()])
  return [...tickers.values()]
    .filter((t) => instruments.get(t.symbol)?.status === "online" && t.symbol.endsWith("USDT"))
    .sort((a, b) => b.turnover24h - a.turnover24h)
    .slice(0, size)
    .map((t) => t.symbol)
}

export function nextCloseAt(interval: MarketInterval, now: number) {
  const ms = INTERVAL_MS[interval]
  const offset = interval === "1w" ? 4 * 86_400_000 : 0
  return Math.floor((now - offset) / ms) * ms + offset + ms
}

export async function scanShorts(interval: MarketInterval, symbols: string[], now = Date.now()): Promise<ScanResult> {
  const key = `${interval}|${symbols.join(",")}`
  const closeAt = nextCloseAt(interval, now)
  // Hasil engine berubah hanya saat candle close; harga/funding di-refresh per request.
  const base = await scanCache.getOrLoad(key, Math.max(5_000, Math.min(closeAt - now + 3_000, 300_000)), async () => {
    const [instruments, { tickers }] = await Promise.all([getInstruments(), getTickers()])
    let errors = 0
    const rows = await mapLimit(symbols, 6, async (symbol): Promise<ScannerRow | null> => {
      const inst = instruments.get(symbol)
      const t = tickers.get(symbol)
      if (!inst || !t) return null
      recordOi(symbol, t.openInterest, t.ts)
      try {
        const r = await analyzeSymbol(symbol, interval, {
          market: { fundingRate: t.fundingRate, oiChangePct: oiChangePct(symbol, now, t.openInterest), bookImbalance: null },
          tickSize: inst.tickSize,
        })
        if (!r.last) throw new Error(`Histori ${symbol} kurang dari ${MIN_BARS} candle`)
        return toRow(symbol, inst.baseCoin, r.last, r.active, t, now)
      } catch (e) {
        errors++
        return {
          ...emptyRow(symbol, inst.baseCoin, t, now),
          error: e instanceof Error ? e.message : String(e),
        }
      }
    })
    return {
      interval,
      rows: rows.filter((r): r is ScannerRow => r !== null),
      scannedAt: Date.now(),
      nextCloseAt: closeAt,
      universe: symbols.length,
      errors,
    }
  })
  // Harga terbaru di atas hasil engine yang di-cache.
  const { tickers } = await getTickers()
  return {
    ...base,
    rows: base.rows.map((r) => {
      const t = tickers.get(r.symbol)
      if (!t) return { ...r, stale: true }
      return {
        ...r,
        price: t.lastPrice,
        markPrice: t.markPrice,
        change24hPct: t.price24hPcnt * 100,
        turnover24h: t.turnover24h,
        fundingRate: t.fundingRate,
        stale: now - t.ts > 30_000,
      }
    }),
  }
}

type Ticker = Awaited<ReturnType<typeof getTickers>>["tickers"] extends Map<string, infer T> ? T : never

function emptyRow(symbol: string, baseCoin: string, t: Ticker, now: number): ScannerRow {
  return {
    symbol,
    baseCoin,
    price: t.lastPrice,
    markPrice: t.markPrice,
    change24hPct: t.price24hPcnt * 100,
    turnover24h: t.turnover24h,
    fundingRate: t.fundingRate,
    oiChangePct: null,
    stale: now - t.ts > 30_000,
    classification: "WAIT",
    confidence: 0,
    confirmations: 0,
    trend: "NEUTRAL",
    htfDirection: null,
    bearishMomentum: 0,
    atrPct: 0,
    rsi: NaN,
    plan: null,
    activeSignal: null,
    barTime: 0,
    generatedAt: 0,
    expiresAt: 0,
    reasons: [],
    vetoes: [],
  }
}

function toRow(symbol: string, baseCoin: string, ev: ShortEvaluation, active: ShortSignal | null, t: Ticker, now: number): ScannerRow {
  const m = ev.groups.momentum
  return {
    ...emptyRow(symbol, baseCoin, t, now),
    oiChangePct: ev.market.oiChangePct ?? null,
    classification: ev.classification,
    confidence: ev.confidence,
    confirmations: ev.confirmations,
    trend: ev.trend,
    htfDirection: ev.htf.direction,
    bearishMomentum: m.max > 0 ? Math.round((m.points / m.max) * 100) : 0,
    atrPct: ev.indicators.atrPct,
    rsi: ev.indicators.rsi,
    plan: ev.plan,
    activeSignal: active?.plan
      ? { key: active.key, barTime: active.barTime, entry: active.plan.entry, stopLoss: active.plan.stopLoss }
      : null,
    barTime: ev.barTime,
    generatedAt: ev.generatedAt,
    expiresAt: ev.expiresAt,
    reasons: ev.reasons.slice(0, 4),
    vetoes: ev.vetoes,
  }
}
