import { useEffect } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { wsManager } from "@/lib/websocket"
import { fetchCandles } from "@/server/market-data"
import { INTERVAL_MS } from "@/types/market"
import type { CandleResult } from "@/types/market"
import type { MarketSymbol } from "@/features/watchlist/market"
import { mergeCandle } from "@/utils/candles"
import { LIMIT } from "../constants"
import type { Interval } from "../types"

const INTRADAY = new Set<Interval>(["1m", "5m", "15m", "30m", "1h"])

/**
 * Ambil candle data untuk satu item dari sumber mana pun (server yang resolve:
 * Binance spot/futures, Bybit, OKX, Gate, CoinGecko, Yahoo). Kalau sumbernya
 * Binance spot, update realtime lewat websocket; selain itu polling berkala.
 * Boleh dipakai beberapa kali bersamaan (mis. timeframe chart + timeframe besar).
 */
export function useCandleStream(
  activeItem: MarketSymbol,
  interval: Interval,
  { enabled = true }: { enabled?: boolean } = {}
) {
  const queryClient = useQueryClient()
  const { symbol, exchange } = activeItem

  const candleQuery = useQuery({
    queryKey: ["candles", symbol, exchange, interval],
    enabled,
    queryFn: () =>
      fetchCandles({
        data: {
          symbol,
          exchange,
          interval,
          description: activeItem.description ?? undefined,
          limit: LIMIT,
        },
      }),
    refetchInterval: (query) => {
      const source = query.state.data?.source
      if (!source || source === "binance") return false
      return INTRADAY.has(interval) ? 15_000 : 60_000
    },
  })

  const source = candleQuery.data?.source ?? null
  const sourceSymbol = candleQuery.data?.sourceSymbol ?? null
  const isRealtime = source === "binance"

  useEffect(() => {
    if (!enabled || !isRealtime || !sourceSymbol) return
    const queryKey = ["candles", symbol, exchange, interval]
    // cancelRefetch: false → tick beruntun tidak membatalkan request yang jalan.
    const refetch = () =>
      void queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false })

    return wsManager.subscribeKline(
      sourceSymbol,
      interval,
      (candle) => {
        const prev = queryClient.getQueryData<CandleResult>(queryKey)
        const last = prev?.candles.at(-1)
        if (!prev || !last) return
        const step = candle.time - last.time
        // Ada candle terlewat, atau candle terakhir diganti tanpa pernah
        // menerima versi finalnya → ambil ulang supaya datanya pasti final.
        if (step > INTERVAL_MS[interval] || (step > 0 && !last.closed)) {
          refetch()
          return
        }
        queryClient.setQueryData<CandleResult>(queryKey, {
          ...prev,
          candles: mergeCandle(prev.candles, candle, LIMIT),
        })
      },
      refetch
    )
  }, [
    symbol,
    exchange,
    interval,
    enabled,
    isRealtime,
    sourceSymbol,
    queryClient,
  ])

  return {
    candleQuery,
    candles: candleQuery.data?.candles ?? [],
    source,
    sourceSymbol,
    isRealtime,
    isIDR: candleQuery.data?.currency === "IDR",
  }
}
