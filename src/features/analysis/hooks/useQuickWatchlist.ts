import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import type { WatchlistItem } from "@/db/schema/watchlist"
import { addToWatchlist, removeFromWatchlist } from "@/server/watchlist"
import { getWatchlistData, moveSymbolToGroup } from "@/server/watchlist-groups"

export const watchlistDataQueryOptions = () =>
  queryOptions({
    queryKey: ["watchlist-data"],
    queryFn: () => getWatchlistData(),
  })

export interface QuickWatchlistSymbol {
  symbol: string
  exchange: string
  name?: string
}

function symbolTypeFor(exchange: string): string | undefined {
  if (exchange === "IDX") return "stock"
  if (exchange === "BINANCE") return "crypto"
  return undefined
}

/**
 * Simpan/pindah/hapus simbol watchlist langsung dari halaman lain (mis. kartu
 * analisis) tanpa membuka halaman watchlist.
 */
export function useQuickWatchlist() {
  const queryClient = useQueryClient()
  const { data } = useQuery(watchlistDataQueryOptions())
  const items = data?.items ?? []
  const groups = data?.groups ?? []

  function findItem(sym: QuickWatchlistSymbol): WatchlistItem | undefined {
    return items.find((i) => i.exchange === sym.exchange && i.symbol === sym.symbol)
  }

  function groupName(groupId: string | null) {
    return groups.find((g) => g.id === groupId)?.name ?? "Tanpa grup"
  }

  async function refresh() {
    // Halaman watchlist menyalin data loader ke state lokal saat mount, jadi
    // cache-nya dibuang (bukan sekadar di-invalidate) agar loader ambil data baru.
    queryClient.removeQueries({ queryKey: ["watchlist"], exact: true })
    await queryClient.invalidateQueries({ queryKey: ["watchlist-data"] })
  }

  async function saveToGroup(sym: QuickWatchlistSymbol, groupId: string | null) {
    const existing = findItem(sym)
    if (existing?.groupId === groupId) return
    try {
      if (existing) {
        await moveSymbolToGroup({ data: { itemId: existing.id, groupId } })
        toast.success(`${sym.symbol} dipindah ke ${groupName(groupId)}`)
      } else {
        await addToWatchlist({
          data: {
            symbol: sym.symbol,
            exchange: sym.exchange,
            description: sym.name,
            symbolType: symbolTypeFor(sym.exchange),
            groupId,
          },
        })
        toast.success(`${sym.symbol} disimpan ke ${groupName(groupId)}`)
      }
    } catch (e) {
      console.error(e)
      toast.error(`Gagal menyimpan ${sym.symbol}`)
    } finally {
      await refresh()
    }
  }

  async function remove(sym: QuickWatchlistSymbol) {
    const existing = findItem(sym)
    if (!existing) return
    try {
      await removeFromWatchlist({ data: { id: existing.id } })
      toast.success(`${sym.symbol} dihapus dari watchlist`)
    } catch (e) {
      console.error(e)
      toast.error(`Gagal menghapus ${sym.symbol}`)
    } finally {
      await refresh()
    }
  }

  return { items, groups, findItem, saveToGroup, remove }
}
