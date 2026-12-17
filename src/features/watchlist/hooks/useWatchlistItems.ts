import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { addToWatchlist, removeFromWatchlist } from "@/server/watchlist"
import { moveSymbolToGroup } from "@/server/watchlist-groups"
import type { MarketSymbol } from "../market"
import type { WatchlistItem } from "@/db/schema/watchlist"

interface UseWatchlistItemsOptions {
  initialItems: WatchlistItem[]
  /** Dipanggil setelah simbol berhasil ditambah (atau ternyata sudah ada). */
  onItemAdded: (item: WatchlistItem) => void
  /** Dipanggil setelah item dihapus. `remaining` = sisa item yang sedang tampil. */
  onItemRemoved: (item: WatchlistItem, remaining: WatchlistItem[]) => void
}

export function useWatchlistItems({
  initialItems,
  onItemAdded,
  onItemRemoved,
}: UseWatchlistItemsOptions) {
  const queryClient = useQueryClient()

  const [items, setItems] = useState<WatchlistItem[]>(initialItems)

  async function addSymbol(sym: MarketSymbol, groupId: string | null) {
    const item = await addToWatchlist({
      data: {
        symbol: sym.symbol,
        exchange: sym.exchange,
        description: sym.description ?? undefined,
        symbolType: sym.symbolType ?? undefined,
        groupId,
      },
    })
    setItems((prev) =>
      prev.find((i) => i.id === item.id) ? prev : [...prev, item]
    )
    onItemAdded(item)
    queryClient.invalidateQueries({ queryKey: ["watchlist"] })
  }

  async function removeItem(item: WatchlistItem, visibleItems: WatchlistItem[]) {
    await removeFromWatchlist({ data: { id: item.id } })
    setItems((prev) => prev.filter((i) => i.id !== item.id))
    onItemRemoved(
      item,
      visibleItems.filter((i) => i.id !== item.id)
    )
    queryClient.invalidateQueries({ queryKey: ["watchlist"] })
  }

  async function moveItemToGroup(itemId: string, groupId: string | null) {
    const updated = await moveSymbolToGroup({ data: { itemId, groupId } })
    setItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, groupId: updated.groupId } : i))
    )
    queryClient.invalidateQueries({ queryKey: ["watchlist"] })
  }

  /** Lepas referensi grup yang sudah dihapus, supaya item-nya jatuh ke "Tanpa grup". */
  function clearGroupReferences(groupId: string) {
    setItems((prev) =>
      prev.map((i) => (i.groupId === groupId ? { ...i, groupId: null } : i))
    )
  }

  return {
    items,
    addSymbol,
    removeItem,
    moveItemToGroup,
    clearGroupReferences,
  }
}
