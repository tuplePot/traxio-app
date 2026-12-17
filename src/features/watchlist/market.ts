import type { WatchlistItem } from "@/db/schema/watchlist"

/**
 * Simbol yang bisa dibuka di halaman market, tersimpan di watchlist atau tidak.
 * Chart, news, analisis, dan sinyal hanya butuh field ini — bukan id watchlist.
 */
export type MarketSymbol = Pick<WatchlistItem, "symbol" | "exchange" | "description" | "symbolType">

/** "BINANCE:BTCUSDT" — kunci unik simbol, juga dipakai di URL (`?s=`). */
export function symbolKey(s: Pick<MarketSymbol, "exchange" | "symbol">): string {
  return `${s.exchange}:${s.symbol}`
}

/** Kebalikan symbolKey. Nama & tipe tidak ikut di URL, jadi kosong. */
export function parseSymbolKey(key: string): MarketSymbol | null {
  const i = key.indexOf(":")
  if (i <= 0 || i === key.length - 1) return null
  return {
    exchange: key.slice(0, i).toUpperCase(),
    symbol: key.slice(i + 1).toUpperCase(),
    description: null,
    symbolType: null,
  }
}

const crypto = (symbol: string, description: string): MarketSymbol => ({
  symbol,
  exchange: "BINANCE",
  description,
  symbolType: "crypto",
})
const stock = (exchange: string, symbol: string, description: string): MarketSymbol => ({
  symbol,
  exchange,
  description,
  symbolType: "stock",
})

/** Dibuka saat watchlist kosong dan URL tidak menunjuk simbol apa pun. */
export const DEFAULT_SYMBOL = crypto("BTCUSDT", "Bitcoin / TetherUS")

/** Daftar "Populer": bisa dilihat tanpa disimpan dulu. */
export const POPULAR_MARKETS: ReadonlyArray<{ label: string; items: MarketSymbol[] }> = [
  {
    label: "Crypto",
    items: [
      DEFAULT_SYMBOL,
      crypto("ETHUSDT", "Ethereum / TetherUS"),
      crypto("SOLUSDT", "Solana / TetherUS"),
      crypto("BNBUSDT", "BNB / TetherUS"),
      crypto("XRPUSDT", "XRP / TetherUS"),
      crypto("DOGEUSDT", "Dogecoin / TetherUS"),
      crypto("ADAUSDT", "Cardano / TetherUS"),
      crypto("LINKUSDT", "Chainlink / TetherUS"),
    ],
  },
  {
    label: "Saham IDX",
    items: [
      stock("IDX", "BBCA", "Bank Central Asia"),
      stock("IDX", "BBRI", "Bank Rakyat Indonesia"),
      stock("IDX", "BMRI", "Bank Mandiri"),
      stock("IDX", "TLKM", "Telkom Indonesia"),
      stock("IDX", "ASII", "Astra International"),
      stock("IDX", "ANTM", "Aneka Tambang"),
    ],
  },
  {
    label: "Saham US",
    items: [
      stock("NASDAQ", "AAPL", "Apple Inc."),
      stock("NASDAQ", "NVDA", "NVIDIA Corporation"),
      stock("NASDAQ", "MSFT", "Microsoft Corporation"),
      stock("NASDAQ", "TSLA", "Tesla, Inc."),
    ],
  },
]
