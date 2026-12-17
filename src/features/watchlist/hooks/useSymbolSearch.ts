import { useEffect, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { searchSymbols } from "@/server/symbol-search"
import type { MarketSymbol } from "../market"

/** Cari simbol di semua market (crypto, saham, forex, ...) — debounce 300ms. */
export function useSymbolSearch(query: string) {
  const trimmed = query.trim()
  const [debounced, setDebounced] = useState(trimmed)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(trimmed), 300)
    return () => clearTimeout(t)
  }, [trimmed])

  const result = useQuery({
    queryKey: ["symbol-search", debounced],
    queryFn: async (): Promise<MarketSymbol[]> => {
      const rows = await searchSymbols({ data: { query: debounced } })
      return rows.map((r) => ({
        symbol: r.symbol,
        exchange: r.exchange,
        description: r.description || null,
        symbolType: r.type || null,
      }))
    },
    enabled: debounced.length > 0,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  })

  return {
    results: trimmed ? (result.data ?? []) : [],
    loading: trimmed.length > 0 && (trimmed !== debounced || result.isFetching),
    error: result.isError,
  }
}
