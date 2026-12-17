import { useEffect, useState } from "react"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { searchSymbols } from "@/server/symbol-search"
import type { MarketSymbol } from "../market"
import { symbolLogoQueryKey } from "./useSymbolLogo"

/** Cari simbol di semua market (crypto, saham, forex, ...) — debounce 300ms. */
export function useSymbolSearch(query: string) {
  const queryClient = useQueryClient()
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
      return rows.map((r) => {
        const item: MarketSymbol = {
          symbol: r.symbol,
          exchange: r.exchange,
          description: r.description || null,
          symbolType: r.type || null,
        }
        // Hasil cari sudah membawa logo — isi cache supaya tidak fetch lagi.
        queryClient.setQueryData(symbolLogoQueryKey(item), r.logoid)
        return item
      })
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
