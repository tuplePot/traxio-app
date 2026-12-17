import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { getPaperOverview } from "@/server/paper"
import { useLivePrices } from "@/features/short/hooks/useBitgetLive"

export const PAPER_OVERVIEW_KEY = ["paper-overview"] as const

export type PaperOverview = Awaited<ReturnType<typeof getPaperOverview>>
export type PaperPosition = PaperOverview["positions"][number]

/** Mesin dianggap mati bila tidak ada tick selama ini. */
export const ENGINE_STALE_MS = 3 * 60_000

export function usePaperOverview() {
  return useQuery({
    queryKey: PAPER_OVERVIEW_KEY,
    queryFn: () => getPaperOverview(),
    refetchInterval: 5_000,
  })
}

export interface LivePosition extends PaperPosition {
  liveMark: number | null
  liveUnrealized: number | null
  liveRoiPct: number | null
}

/**
 * Posisi + PnL belum terealisasi real-time (harga mark dari WS Bitget).
 * Hanya tampilan; saldo & eksekusi tetap dihitung server dengan desimal presisi.
 */
export function useLivePositions(overview: PaperOverview | undefined) {
  const symbols = useMemo(() => overview?.positions.map((p) => p.symbol) ?? [], [overview])
  const prices = useLivePrices(symbols)
  return useMemo(() => {
    const positions: LivePosition[] = (overview?.positions ?? []).map((p) => {
      const mark = prices.get(p.symbol)?.mark ?? p.markPrice
      const qty = Number(p.state.qty)
      const unreal = mark != null ? (Number(p.state.entryPrice) - mark) * qty : null
      return {
        ...p,
        liveMark: mark,
        liveUnrealized: unreal,
        liveRoiPct: unreal != null && Number(p.state.margin) > 0 ? (unreal / Number(p.state.margin)) * 100 : null,
      }
    })
    const unrealized = positions.reduce((s, p) => s + (p.liveUnrealized ?? 0), 0)
    const balance = Number(overview?.snapshot.balance ?? 0)
    return { positions, unrealized, equity: balance + unrealized, live: prices.size > 0 }
  }, [overview, prices])
}
