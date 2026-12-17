/**
 * Parsing + validasi respons Bitget. Data yang tidak valid (angka hilang,
 * high < low, harga ≤ 0) dibuang di sini supaya tidak pernah masuk ke engine.
 */
import type { OHLCV } from "@/types/trading"
import type {
  BitgetFundingInfo,
  BitgetFundingPoint,
  BitgetInstrument,
  BitgetOrderBook,
  BitgetPositionTier,
  BitgetTicker,
} from "./types"

type Raw = Record<string, unknown>

/** Angka dari string/number; "" dan nilai tak hingga → NaN. */
export function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN
  if (typeof v !== "string" || v.trim() === "") return NaN
  const n = Number(v)
  return Number.isFinite(n) ? n : NaN
}

const orZero = (v: unknown) => {
  const n = num(v)
  return Number.isNaN(n) ? 0 : n
}

export function isValidCandle(c: OHLCV): boolean {
  return (
    Number.isFinite(c.time) &&
    c.time > 0 &&
    [c.open, c.high, c.low, c.close].every((x) => Number.isFinite(x) && x > 0) &&
    Number.isFinite(c.volume) &&
    c.volume >= 0 &&
    c.high >= Math.max(c.open, c.close) &&
    c.low <= Math.min(c.open, c.close)
  )
}

/**
 * Baris REST candle: [startMs, open, high, low, close, baseVolume, quoteVolume],
 * urut naik. Hasil: valid saja, unik per waktu, urut naik.
 */
export function parseCandleRows(rows: unknown): OHLCV[] {
  if (!Array.isArray(rows)) return []
  const byTime = new Map<number, OHLCV>()
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 6) continue
    const c: OHLCV = {
      time: num(r[0]),
      open: num(r[1]),
      high: num(r[2]),
      low: num(r[3]),
      close: num(r[4]),
      volume: num(r[5]),
    }
    if (isValidCandle(c)) byTime.set(c.time, c)
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time)
}

/** Data channel WS `kline`: objek {start, open, close, high, low, volume, turnover}. */
export function parseWsKline(d: Raw): OHLCV | null {
  const c: OHLCV = {
    time: num(d.start),
    open: num(d.open),
    high: num(d.high),
    low: num(d.low),
    close: num(d.close),
    // Simbol RWA 1m tidak mengirim volume.
    volume: d.volume === undefined ? 0 : num(d.volume),
  }
  return isValidCandle(c) ? c : null
}

export function parseInstrument(d: Raw): BitgetInstrument | null {
  const inst: BitgetInstrument = {
    symbol: String(d.symbol ?? ""),
    baseCoin: String(d.baseCoin ?? ""),
    quoteCoin: String(d.quoteCoin ?? ""),
    status: String(d.status ?? ""),
    tickSize: num(d.priceMultiplier),
    pricePrecision: num(d.pricePrecision),
    qtyStep: num(d.quantityMultiplier),
    quantityPrecision: num(d.quantityPrecision),
    minOrderQty: num(d.minOrderQty),
    maxOrderQty: num(d.maxOrderQty),
    maxMarketOrderQty: orZero(d.maxMarketOrderQty),
    minNotional: orZero(d.minOrderAmount),
    makerFeeRate: num(d.makerFeeRate),
    takerFeeRate: num(d.takerFeeRate),
    minLeverage: orZero(d.minLeverage) || 1,
    maxLeverage: orZero(d.maxLeverage) || 1,
    fundingIntervalHours: orZero(d.fundInterval) || 8,
  }
  const required = [inst.tickSize, inst.qtyStep, inst.minOrderQty, inst.makerFeeRate, inst.takerFeeRate]
  if (!inst.symbol || required.some((x) => Number.isNaN(x)) || inst.tickSize <= 0 || inst.qtyStep <= 0) return null
  return inst
}

export function parseTicker(d: Raw, fallbackTs: number): BitgetTicker | null {
  const t: BitgetTicker = {
    symbol: String(d.symbol ?? ""),
    lastPrice: num(d.lastPrice),
    markPrice: num(d.markPrice),
    indexPrice: num(d.indexPrice),
    bid1Price: num(d.bid1Price),
    ask1Price: num(d.ask1Price),
    bid1Size: orZero(d.bid1Size),
    ask1Size: orZero(d.ask1Size),
    openPrice24h: num(d.openPrice24h),
    highPrice24h: num(d.highPrice24h),
    lowPrice24h: num(d.lowPrice24h),
    price24hPcnt: orZero(d.price24hPcnt),
    volume24h: orZero(d.volume24h),
    turnover24h: orZero(d.turnover24h),
    fundingRate: orZero(d.fundingRate),
    nextFundingTime: num(d.nextFundingTime) || null,
    openInterest: orZero(d.openInterest),
    ts: num(d.ts) || fallbackTs,
  }
  if (!t.symbol || !(t.lastPrice > 0)) return null
  // Mark price adalah dasar PnL & likuidasi; tanpa mark, pakai last (ditandai lewat ts).
  if (!(t.markPrice > 0)) t.markPrice = t.lastPrice
  if (!(t.indexPrice > 0)) t.indexPrice = t.markPrice
  return t
}

export function parseOrderBook(d: Raw): BitgetOrderBook | null {
  const side = (v: unknown): [number, number][] =>
    Array.isArray(v)
      ? v
          .map((l) => (Array.isArray(l) ? ([num(l[0]), num(l[1])] as [number, number]) : null))
          .filter((l): l is [number, number] => !!l && l[0] > 0 && l[1] >= 0)
      : []
  const asks = side(d.a).sort((x, y) => x[0] - y[0])
  const bids = side(d.b).sort((x, y) => y[0] - x[0])
  if (asks.length === 0 || bids.length === 0) return null
  return { asks, bids, ts: num(d.ts) || Date.now() }
}

export function parseFundingInfo(d: Raw): BitgetFundingInfo | null {
  const f: BitgetFundingInfo = {
    symbol: String(d.symbol ?? ""),
    fundingRate: num(d.fundingRate),
    intervalHours: orZero(d.fundingRateInterval) || 8,
    nextFundingTime: num(d.nextUpdate),
    minFundingRate: orZero(d.minFundingRate),
    maxFundingRate: orZero(d.maxFundingRate),
  }
  if (!f.symbol || Number.isNaN(f.fundingRate) || Number.isNaN(f.nextFundingTime)) return null
  return f
}

export function parseFundingHistory(list: unknown): BitgetFundingPoint[] {
  if (!Array.isArray(list)) return []
  return (list as Raw[])
    .map((d) => ({ rate: num(d.fundingRate), time: num(d.fundingRateTimestamp) }))
    .filter((p) => !Number.isNaN(p.rate) && p.time > 0)
    .sort((a, b) => a.time - b.time)
}

export function parsePositionTiers(list: unknown): BitgetPositionTier[] {
  if (!Array.isArray(list)) return []
  return (list as Raw[])
    .map((d) => ({
      tier: num(d.tier),
      minValue: num(d.minTierValue),
      maxValue: num(d.maxTierValue),
      maxLeverage: num(d.leverage),
      mmr: num(d.mmr),
    }))
    .filter((t) => [t.tier, t.minValue, t.maxValue, t.maxLeverage, t.mmr].every((x) => !Number.isNaN(x)))
    .sort((a, b) => a.tier - b.tier)
}

/** MMR untuk nilai posisi tertentu; di luar tabel → tier terakhir. */
export function mmrFor(tiers: BitgetPositionTier[], notional: number): number | null {
  if (tiers.length === 0) return null
  return (tiers.find((t) => notional >= t.minValue && notional < t.maxValue) ?? tiers.at(-1)!).mmr
}

/**
 * Ketidakseimbangan order book −1..1 dari nilai (harga × qty) bid vs ask dalam
 * `depthPct` dari mid. Negatif = tekanan jual lebih besar.
 */
export function bookImbalance(book: BitgetOrderBook, depthPct = 0.5): number {
  const mid = (book.asks[0][0] + book.bids[0][0]) / 2
  const lo = mid * (1 - depthPct / 100)
  const hi = mid * (1 + depthPct / 100)
  const bid = book.bids.filter(([p]) => p >= lo).reduce((s, [p, q]) => s + p * q, 0)
  const ask = book.asks.filter(([p]) => p <= hi).reduce((s, [p, q]) => s + p * q, 0)
  return bid + ask === 0 ? 0 : (bid - ask) / (bid + ask)
}
