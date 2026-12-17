import type { OHLCV } from "./trading"

export const MARKET_INTERVALS = ["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"] as const
export type MarketInterval = (typeof MARKET_INTERVALS)[number]

export const INTERVAL_MS: Record<MarketInterval, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
  "1w": 604_800_000,
}

export type CandleSource =
  | "binance"
  | "binance-futures"
  | "bybit"
  | "okx"
  | "gate"
  | "bitget"
  | "coingecko"
  | "yahoo"

export interface CandleResult {
  candles: OHLCV[]
  source: CandleSource | null
  /** Simbol yang dipakai di sumber data (mis. ETHUSDT, HYPE_USDT). */
  sourceSymbol: string | null
  /** Mata uang harga candle — IDR untuk saham IDX & pair *IDR. */
  currency: "USD" | "IDR"
}
