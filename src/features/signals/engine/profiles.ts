import type { CandleSource } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { IDX_SESSION, US_SESSION } from "./sessions"
import type { SessionSpec } from "./sessions"
import type { AssetClass, CostModel, Venue } from "./types"

/**
 * Karakter per kelas aset. Biaya adalah ASUMSI yang bisa diubah user, bukan
 * data dari broker/exchange — lihat docs/RISK_MANAGEMENT.md.
 */
export interface AssetProfile {
  assetClass: AssetClass
  venue: Venue
  currency: "USD" | "IDR"
  /** Short hanya didukung di perpetual/futures. Saham & spot = tidak. */
  shortable: boolean
  trades24x7: boolean
  costs: CostModel
  /** Nilai transaksi harian minimal (mata uang harga) supaya sinyal boleh keluar. */
  minDailyTurnover: number
  /** Saham IDX diperdagangkan per lot 100 lembar. */
  lotSize: number
  session: SessionSpec | null
  /** Batas kondisi abnormal untuk detektor rezim. */
  abnormal: { rangeAtr: number; gapAtr: number; rvol: number; movePct: number }
  /** Tick size dari aturan bursa; null = tidak diketahui (disimpulkan dari data). */
  tickRule: ((price: number) => number) | null
}

const US_EXCHANGES = new Set(["NYSE", "NASDAQ", "AMEX"])
const STOCK_EXCHANGES = new Set([
  "IDX",
  "NYSE",
  "NASDAQ",
  "AMEX",
  "LSE",
  "TSE",
  "ASX",
  "TSX",
  "HKEX",
  "SSE",
  "SZSE",
  "BSE",
  "NSE",
  "SGX",
  "KRX",
  "XETR",
  "EPA",
  "BIT",
  "BME",
])

/** Fraksi harga IDX (idx.id, Peraturan II-A, dicek 16 Des 2026). */
export function idxTickSize(price: number): number {
  if (price < 200) return 1
  if (price < 500) return 2
  if (price < 2000) return 5
  if (price < 5000) return 10
  return 25
}

const usTickSize = (price: number) => (price >= 1 ? 0.01 : 0.0001)

const CRYPTO_ABNORMAL = { rangeAtr: 6, gapAtr: 3, rvol: 20, movePct: 25 }
const STOCK_ABNORMAL = { rangeAtr: 6, gapAtr: 5, rvol: 20, movePct: 25 }

export function resolveAssetProfile(
  exchange: string,
  symbol: string,
  source: CandleSource | null
): AssetProfile {
  const ex = exchange.toUpperCase()
  const sym = symbol.toUpperCase()
  if (STOCK_EXCHANGES.has(ex) || source === "yahoo") {
    if (ex === "IDX")
      return {
        assetClass: "STOCK",
        venue: "IDX",
        currency: "IDR",
        shortable: false,
        trades24x7: false,
        // Fee beli ±0,15%, jual ±0,25% (termasuk PPh final 0,1%) — tipikal broker online.
        costs: { buyFeePct: 0.15, sellFeePct: 0.25, slippagePct: 0.05, halfSpreadPct: null },
        minDailyTurnover: 5e9,
        lotSize: 100,
        session: IDX_SESSION,
        abnormal: STOCK_ABNORMAL,
        tickRule: idxTickSize,
      }
    const us = US_EXCHANGES.has(ex)
    return {
      assetClass: "STOCK",
      venue: us ? "US" : "OTHER_STOCK",
      currency: "USD",
      shortable: false,
      trades24x7: false,
      costs: us
        ? { buyFeePct: 0, sellFeePct: 0.01, slippagePct: 0.03, halfSpreadPct: 0.02 }
        : { buyFeePct: 0.1, sellFeePct: 0.1, slippagePct: 0.05, halfSpreadPct: 0.05 },
      minDailyTurnover: us ? 5e6 : 1e6,
      lotSize: 1,
      session: us ? US_SESSION : null,
      abnormal: STOCK_ABNORMAL,
      tickRule: us ? usTickSize : null,
    }
  }
  const perp = sym.endsWith(".P") || source === "binance-futures"
  const idr = sym.replace(/\.P$/, "").endsWith("IDR")
  return {
    assetClass: "CRYPTO",
    venue: perp ? "CRYPTO_PERP" : "CRYPTO_SPOT",
    currency: idr ? "IDR" : "USD",
    shortable: perp,
    trades24x7: true,
    costs: perp
      ? { buyFeePct: 0.05, sellFeePct: 0.05, slippagePct: 0.03, halfSpreadPct: 0.01 }
      : { buyFeePct: 0.1, sellFeePct: 0.1, slippagePct: 0.05, halfSpreadPct: 0.01 },
    minDailyTurnover: idr ? 15e9 : 1e6,
    lotSize: 1,
    session: null,
    abnormal: CRYPTO_ABNORMAL,
    tickRule: null,
  }
}

/** Biaya satu sisi dalam persen (fee + slippage + setengah spread). */
export function sideCostPct(
  costs: CostModel,
  side: "buy" | "sell",
  price: number,
  tick: number
): number {
  const fee = side === "buy" ? costs.buyFeePct : costs.sellFeePct
  const spread =
    costs.halfSpreadPct ?? (price > 0 && tick > 0 ? (50 * tick) / price : 0)
  return fee + costs.slippagePct + spread
}

/** Tick size disimpulkan dari jumlah desimal harga di data (kalau aturan tidak ada). */
export function inferTickSize(candles: OHLCV[]): number {
  let decimals = 0
  const tail = candles.slice(-200)
  for (const c of tail)
    for (const v of [c.open, c.high, c.low, c.close]) {
      const s = String(v)
      if (s.includes("e")) continue
      const dot = s.indexOf(".")
      if (dot >= 0) decimals = Math.max(decimals, Math.min(10, s.length - dot - 1))
    }
  return Number((10 ** -decimals).toFixed(decimals))
}

export interface TickInfo {
  size: number
  source: "rule" | "inferred" | "exchange"
}

export function resolveTick(
  profile: AssetProfile,
  candles: OHLCV[],
  price: number,
  exchangeTick?: number | null
): TickInfo {
  if (exchangeTick && exchangeTick > 0) return { size: exchangeTick, source: "exchange" }
  if (profile.tickRule) return { size: profile.tickRule(price), source: "rule" }
  return { size: inferTickSize(candles), source: "inferred" }
}

/** Bulatkan ke tick: "down" / "up" / "nearest". */
export function roundToTick(
  price: number,
  tick: number,
  mode: "down" | "up" | "nearest"
): number {
  if (!(tick > 0)) return price
  const n = price / tick
  // Toleransi kecil supaya 0.1/0.01 tidak jadi 9.999…
  const k =
    mode === "down"
      ? Math.floor(n + 1e-9)
      : mode === "up"
        ? Math.ceil(n - 1e-9)
        : Math.round(n)
  const decimals = Math.max(0, Math.ceil(-Math.log10(tick)))
  return Number((k * tick).toFixed(Math.min(12, decimals + 2)))
}

/** Candle per hari perdagangan, untuk mengubah rata-rata per candle jadi harian. */
export function barsPerDay(profile: AssetProfile, intervalMs: number): number {
  const day = 86_400_000
  if (intervalMs >= 7 * day) return profile.trades24x7 ? 1 / 7 : 1 / 5
  if (intervalMs >= day) return 1
  const tradingMs = profile.trades24x7
    ? day
    : profile.venue === "IDX"
      ? 5.5 * 3_600_000
      : 6.5 * 3_600_000
  return Math.max(1, tradingMs / intervalMs)
}
