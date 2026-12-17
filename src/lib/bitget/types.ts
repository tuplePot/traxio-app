/**
 * Bitget UTA (v3) public market data — USDT-margined perpetual futures.
 *
 * Every field name below was verified against live responses of
 * https://api.bitget.com/api/v3/market/* and wss://ws.bitget.com/v3/ws/public
 * (2026-12-17) and the official docs at https://www.bitget.com/docs/uta/.
 * Only PUBLIC endpoints are used: no API key, no trading, no account access.
 */
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"

export const BITGET_REST_BASE = "https://api.bitget.com"
export const BITGET_WS_PUBLIC = "wss://ws.bitget.com/v3/ws/public"
export const BITGET_CATEGORY = "USDT-FUTURES"
/** Nilai `instType` WebSocket untuk kategori yang sama (huruf kecil). */
export const BITGET_WS_INST_TYPE = "usdt-futures"

/** Spesifikasi kontrak (GET /api/v3/market/instruments). */
export interface BitgetInstrument {
  symbol: string
  baseCoin: string
  quoteCoin: string
  /** "online" = normal; selain itu tidak boleh dibuka posisi baru. */
  status: string
  /** Langkah harga (priceMultiplier), mis. 0.1. */
  tickSize: number
  pricePrecision: number
  /** Langkah kuantitas (quantityMultiplier), mis. 0.0001 BTC. */
  qtyStep: number
  quantityPrecision: number
  minOrderQty: number
  maxOrderQty: number
  maxMarketOrderQty: number
  /** Nilai order minimal dalam USDT (minOrderAmount). */
  minNotional: number
  makerFeeRate: number
  takerFeeRate: number
  minLeverage: number
  maxLeverage: number
  /** Jam antar funding (fundInterval). */
  fundingIntervalHours: number
}

/** Ticker (GET /api/v3/market/tickers dan channel WS `ticker`). */
export interface BitgetTicker {
  symbol: string
  lastPrice: number
  markPrice: number
  indexPrice: number
  bid1Price: number
  ask1Price: number
  bid1Size: number
  ask1Size: number
  openPrice24h: number
  highPrice24h: number
  lowPrice24h: number
  /** Perubahan 24 jam sebagai pecahan (0.05 = +5%). */
  price24hPcnt: number
  /** Volume 24 jam dalam koin dasar. */
  volume24h: number
  /** Nilai transaksi 24 jam dalam USDT. */
  turnover24h: number
  fundingRate: number
  /** Ms; hanya dikirim channel WS, REST tidak punya. */
  nextFundingTime: number | null
  /** Dalam koin dasar. */
  openInterest: number
  /** Waktu data menurut exchange (ms). */
  ts: number
}

export interface BitgetOrderBook {
  /** [harga, qty] naik. */
  asks: [number, number][]
  /** [harga, qty] turun. */
  bids: [number, number][]
  ts: number
}

export interface BitgetFundingInfo {
  symbol: string
  fundingRate: number
  intervalHours: number
  /** Ms waktu funding berikutnya (nextUpdate). */
  nextFundingTime: number
  minFundingRate: number
  maxFundingRate: number
}

export interface BitgetFundingPoint {
  rate: number
  time: number
}

/** Tingkat margin (GET /api/v3/market/position-tier). */
export interface BitgetPositionTier {
  tier: number
  minValue: number
  maxValue: number
  maxLeverage: number
  /** Maintenance margin rate. */
  mmr: number
}

export type BitgetKlineType = "MARKET" | "MARK" | "INDEX"

export interface BitgetCandles {
  symbol: string
  interval: MarketInterval
  candles: OHLCV[]
  /** Waktu server saat request dijawab (requestTime). */
  serverTime: number
}

/** Granularitas REST. Harian & mingguan memakai varian UTC supaya batas candle = 00:00 UTC (minggu mulai Senin). */
export const REST_GRANULARITY: Record<MarketInterval, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "30m": "30m",
  "1h": "1H",
  "4h": "4H",
  "1d": "1Dutc",
  "1w": "1Wutc",
}

/**
 * Interval kline WebSocket. Bitget WS tidak punya 1W sama sekali, dan 1D di WS
 * dimulai 16:00 UTC (tidak cocok dengan candle REST 1Dutc) — jadi 1d/1w
 * memakai polling REST + harga ticker untuk candle berjalan.
 */
export const WS_KLINE_INTERVAL: Partial<Record<MarketInterval, string>> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "30m": "30m",
  "1h": "1H",
  "4h": "4H",
}

/** Batas `limit` per request yang ditolak exchange di atas nilai ini (diuji: 1001 → 40020). */
export const MAX_RECENT_CANDLES = 1000
export const MAX_HISTORY_CANDLES = 100
