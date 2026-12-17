import { useQuery } from "@tanstack/react-query"
import { getSymbolLogo } from "@/server/symbol-search"
import { symbolKey } from "../market"
import type { MarketSymbol } from "../market"

export const symbolLogoQueryKey = (s: Pick<MarketSymbol, "exchange" | "symbol">) =>
  ["symbol-logo", symbolKey(s)] as const

/** URL gambar dari id logo TradingView. */
export function symbolLogoUrl(logoid: string): string {
  return `https://s3-symbol-logo.tradingview.com/${logoid}.svg`
}

/**
 * URL logo simbol, atau null kalau tidak ada / belum dimuat. Logo hampir tidak
 * pernah berubah, jadi tidak pernah dianggap basi selama sesi berjalan.
 */
export function useSymbolLogo(item: Pick<MarketSymbol, "exchange" | "symbol">): string | null {
  const { data } = useQuery({
    queryKey: symbolLogoQueryKey(item),
    queryFn: () => getSymbolLogo({ data: { exchange: item.exchange, symbol: item.symbol } }),
    staleTime: Infinity,
    gcTime: 24 * 60 * 60 * 1000,
    retry: false,
  })
  return data ? symbolLogoUrl(data) : null
}
