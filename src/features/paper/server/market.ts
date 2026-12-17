/**
 * Port data pasar untuk mesin paper trading. Implementasi nyata membaca data
 * publik Bitget; test memakai implementasi palsu. TIDAK ada fungsi order.
 */
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { mmrFor } from "@/lib/bitget/parse"
import {
  getCandleRange,
  getFundingHistory,
  getFundingInfo,
  getInstrument,
  getOpenInterest,
  getOrderBook,
  getPositionTiers,
  getRecentCandles,
  getTickers,
} from "@/lib/bitget/rest"
import { bookImbalance } from "@/lib/bitget/parse"
import type { BitgetInstrument } from "@/lib/bitget/types"
import type { ContractSpec } from "../core/types"

export interface Quote {
  symbol: string
  markPrice: number
  lastPrice: number
  bid: number
  ask: number
  fundingRate: number
  openInterest: number
  price24hPcnt: number
  turnover24h: number
  volume24h: number
  high24h: number
  low24h: number
  /** Waktu data menurut exchange. */
  ts: number
}

export interface MarketPort {
  spec(symbol: string): Promise<ContractSpec | null>
  /** Status instrumen ("online" = boleh buka posisi). */
  status(symbol: string): Promise<string | null>
  quotes(): Promise<Map<string, Quote>>
  /** Candle CLOSE saja, naik. */
  closedCandles(symbol: string, interval: MarketInterval, limit: number): Promise<OHLCV[]>
  /** Candle 1m CLOSE sejak `since` (untuk mengejar ketertinggalan setelah worker mati). */
  minuteCandlesSince(symbol: string, since: number): Promise<OHLCV[]>
  /** Funding yang sudah diselesaikan setelah `since`. */
  fundingSince(symbol: string, since: number): Promise<{ time: number; rate: number }[]>
  /** Funding saat ini, OI change, imbalance order book — untuk skor live. Boleh null. */
  liveInputs(symbol: string): Promise<{ fundingRate: number | null; oiChangePct: number | null; bookImbalance: number | null }>
}

export function specFromInstrument(inst: BitgetInstrument, mmr: number | null): ContractSpec {
  return {
    symbol: inst.symbol,
    tickSize: String(inst.tickSize),
    qtyStep: String(inst.qtyStep),
    minQty: String(inst.minOrderQty),
    minNotional: String(inst.minNotional),
    maxLeverage: inst.maxLeverage,
    makerFeeRate: String(inst.makerFeeRate),
    takerFeeRate: String(inst.takerFeeRate),
    // Tanpa data tier, pakai MMR konservatif 1%.
    mmr: String(mmr ?? 0.01),
    fundingIntervalHours: inst.fundingIntervalHours,
  }
}

// ── Sampel OI di memori proses (untuk perubahan OI ±1 jam) ───────────────────
const OI_WINDOW_MS = 60 * 60_000
const oiSamples = new Map<string, { t: number; oi: number }[]>()

export function recordOi(symbol: string, oi: number, t: number) {
  if (!(oi > 0)) return
  const list = oiSamples.get(symbol) ?? []
  if (list.length === 0 || t - list[list.length - 1].t >= 60_000) list.push({ t, oi })
  while (list.length > 0 && t - list[0].t > OI_WINDOW_MS * 2) list.shift()
  oiSamples.set(symbol, list)
}

/** Perubahan OI (%) dibanding sampel ±1 jam lalu; null bila belum ada riwayat cukup (≥ 30 menit). */
export function oiChangePct(symbol: string, now: number, current: number): number | null {
  const list = oiSamples.get(symbol)
  if (!list || list.length === 0) return null
  const ref = list.find((s) => now - s.t <= OI_WINDOW_MS) ?? list[0]
  if (now - ref.t < 30 * 60_000 || !(ref.oi > 0)) return null
  return ((current - ref.oi) / ref.oi) * 100
}

export const bitgetMarket: MarketPort = {
  async spec(symbol) {
    const inst = await getInstrument(symbol)
    if (!inst) return null
    const tiers = await getPositionTiers(symbol).catch(() => [])
    return specFromInstrument(inst, mmrFor(tiers, 0))
  },
  async status(symbol) {
    return (await getInstrument(symbol))?.status ?? null
  },
  async quotes() {
    const { tickers } = await getTickers()
    const out = new Map<string, Quote>()
    for (const t of tickers.values()) {
      recordOi(t.symbol, t.openInterest, t.ts)
      out.set(t.symbol, {
        symbol: t.symbol,
        markPrice: t.markPrice,
        lastPrice: t.lastPrice,
        bid: t.bid1Price > 0 ? t.bid1Price : t.lastPrice,
        ask: t.ask1Price > 0 ? t.ask1Price : t.lastPrice,
        fundingRate: t.fundingRate,
        openInterest: t.openInterest,
        price24hPcnt: t.price24hPcnt,
        turnover24h: t.turnover24h,
        volume24h: t.volume24h,
        high24h: t.highPrice24h,
        low24h: t.lowPrice24h,
        ts: t.ts,
      })
    }
    return out
  },
  async closedCandles(symbol, interval, limit) {
    const r = await getRecentCandles(symbol, interval, limit + 1)
    const c = r.candles
    return c.at(-1)?.closed ? c : c.slice(0, -1)
  },
  async minuteCandlesSince(symbol, since) {
    const now = Date.now()
    const start = Math.floor(since / 60_000) * 60_000
    if (now - start <= 990 * 60_000) {
      const r = await getRecentCandles(symbol, "1m", 1000)
      return r.candles.filter((c) => c.time >= start && c.closed !== false)
    }
    // Maksimal 2 minggu ke belakang (±20.000 candle, ±40 dtk pada batas laju history).
    return getCandleRange(symbol, "1m", Math.max(start, now - 14 * 86_400_000), now)
  },
  fundingSince(symbol, since) {
    return getFundingHistory(symbol, since, 3)
  },
  async liveInputs(symbol) {
    const now = Date.now()
    const [funding, oi, book] = await Promise.all([
      getFundingInfo(symbol).catch(() => null),
      getOpenInterest(symbol).catch(() => null),
      getOrderBook(symbol, 50).catch(() => null),
    ])
    if (oi) recordOi(symbol, oi, now)
    return {
      fundingRate: funding?.fundingRate ?? null,
      oiChangePct: oi ? oiChangePct(symbol, now, oi) : null,
      bookImbalance: book ? bookImbalance(book, 0.5) : null,
    }
  },
}
