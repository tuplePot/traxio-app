import { useState } from "react"
import type { WatchlistItem } from "@/db/schema/watchlist"
import type { WatchlistGroup } from "@/db/schema/watchlist-groups"
import { useWatchlistGroups } from "../hooks/useWatchlistGroups"
import { useWatchlistItems } from "../hooks/useWatchlistItems"
import { useWatchlistSearch } from "../hooks/useWatchlistSearch"
import type { Interval } from "../types"
import { WatchlistDetailPanel } from "./detail/WatchlistDetailPanel"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { GroupTabs } from "./groups/GroupTabs"
import { SymbolChipList } from "./symbols/SymbolChipList"

const STOCK_TYPES = new Set(["stock", "fund", "dr", "bond"])

function defaultInterval(item: WatchlistItem): Interval {
  return item.symbolType && STOCK_TYPES.has(item.symbolType) ? "1d" : "1h"
}

interface WatchlistClientProps {
  initialItems: WatchlistItem[]
  initialGroups: WatchlistGroup[]
}

export function WatchlistClient({
  initialItems,
  initialGroups,
}: WatchlistClientProps) {
  const { search, updateSearch } = useWatchlistSearch()
  const [showSearch, setShowSearch] = useState(false)

  const itemsApi = useWatchlistItems({
    initialItems,
    // tab & timeframe milik simbol sebelumnya, jadi tidak ikut dibawa
    onItemAdded: (item) =>
      updateSearch((prev) => ({ group: prev.group, item: item.id })),
    onItemRemoved: (item, remaining) =>
      updateSearch((prev) =>
        prev.item && prev.item !== item.id
          ? prev
          : { group: prev.group, item: remaining.at(0)?.id }
      ),
  })
  const groupsApi = useWatchlistGroups({
    initialGroups,
    onGroupDeleted: (groupId) => {
      itemsApi.clearGroupReferences(groupId)
      updateSearch((prev) =>
        prev.group === groupId ? { ...prev, group: undefined } : prev
      )
    },
  })

  // Grup/item di URL bisa saja sudah dihapus — jatuh ke default.
  const activeGroupId =
    groupsApi.groups.find((g) => g.id === search.group)?.id ?? "all"
  const visibleItems =
    activeGroupId === "all"
      ? itemsApi.items
      : itemsApi.items.filter((i) => i.groupId === activeGroupId)
  const activeItem =
    itemsApi.items.find((i) => i.id === search.item) ??
    visibleItems.at(0) ??
    null

  function selectGroup(groupId: string | null) {
    // Ganti grup hanya memfilter daftar; simbol yang terbuka tetap sama.
    updateSearch((prev) => ({
      ...prev,
      group: groupId === null || groupId === "all" ? undefined : groupId,
      item: activeItem?.id,
    }))
  }

  function selectItem(itemId: string) {
    if (itemId === activeItem?.id) return
    updateSearch((prev) => ({ group: prev.group, item: itemId }))
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <GroupTabs
        activeGroupId={activeGroupId}
        onSelectGroup={selectGroup}
        groupsApi={groupsApi}
      />

      <SymbolChipList
        items={visibleItems}
        groups={groupsApi.groups}
        activeItemId={activeItem?.id ?? null}
        activeGroupId={activeGroupId}
        showSearch={showSearch}
        onShowSearchChange={setShowSearch}
        onSelectItem={selectItem}
        onAddSymbol={itemsApi.addSymbol}
        onRemoveItem={(item) => itemsApi.removeItem(item, visibleItems)}
        onMoveItem={itemsApi.moveItemToGroup}
      />

      {activeItem ? (
        <WatchlistDetailPanel
          activeItem={activeItem}
          activeTab={search.tab ?? "chart"}
          onTabChange={(tab) =>
            updateSearch((prev) => ({ ...prev, item: activeItem.id, tab }))
          }
          interval={search.interval ?? defaultInterval(activeItem)}
          onIntervalChange={(interval) =>
            updateSearch((prev) => ({ ...prev, item: activeItem.id, interval }))
          }
        />
      ) : (
        <EmptyState
          title={
            activeGroupId !== "all"
              ? "Grup ini belum punya simbol."
              : "Watchlist kamu kosong."
          }
          action={
            <Button
              variant="link"
              size="sm"
              onClick={() => setShowSearch(true)}
            >
              Tambah simbol pertama
            </Button>
          }
        />
      )}
    </div>
  )
}
