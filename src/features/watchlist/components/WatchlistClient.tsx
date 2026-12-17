import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { WatchlistItem } from "@/db/schema/watchlist"
import type { WatchlistGroup } from "@/db/schema/watchlist-groups"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useRecentSymbols } from "../hooks/useRecentSymbols"
import { useWatchlistGroups } from "../hooks/useWatchlistGroups"
import { useWatchlistItems } from "../hooks/useWatchlistItems"
import { useWatchlistSearch } from "../hooks/useWatchlistSearch"
import { DEFAULT_SYMBOL, POPULAR_MARKETS, parseSymbolKey, symbolKey } from "../market"
import type { MarketSymbol } from "../market"
import type { Interval } from "../types"
import { WatchlistDetailPanel } from "./detail/WatchlistDetailPanel"
import { MarketPanel } from "./market/MarketPanel"
import { SaveSymbolButton } from "./market/SaveSymbolButton"
import { SymbolActionsMenu } from "./symbols/SymbolActionsMenu"

const STOCK_TYPES = new Set(["stock", "fund", "dr", "bond"])
const POPULAR_BY_KEY = new Map(POPULAR_MARKETS.flatMap((s) => s.items).map((i) => [symbolKey(i), i]))

function defaultInterval(sym: MarketSymbol): Interval {
  return sym.symbolType && STOCK_TYPES.has(sym.symbolType) ? "1d" : "1h"
}

interface WatchlistClientProps {
  initialItems: WatchlistItem[]
  initialGroups: WatchlistGroup[]
}

export function WatchlistClient({ initialItems, initialGroups }: WatchlistClientProps) {
  const { search, updateSearch } = useWatchlistSearch()
  const { recent, remember, clear: clearRecent } = useRecentSymbols()
  const [marketsOpen, setMarketsOpen] = useState(false)
  const sheetFromLeft = useMediaQuery("(min-width: 48rem)")

  // Simpan/lepas tidak memindahkan simbol yang sedang dibuka.
  const itemsApi = useWatchlistItems({
    initialItems,
    onItemAdded: () => {},
    onItemRemoved: () => {},
  })
  const groupsApi = useWatchlistGroups({
    initialGroups,
    onGroupDeleted: (groupId) => {
      itemsApi.clearGroupReferences(groupId)
      updateSearch((prev) => (prev.group === groupId ? { ...prev, group: undefined } : prev))
    },
  })

  const { items } = itemsApi
  const savedByKey = new Map(items.map((i) => [symbolKey(i), i]))
  // Grup di URL bisa saja sudah dihapus — jatuh ke "Semua".
  const activeGroupId = groupsApi.groups.find((g) => g.id === search.group)?.id ?? "all"
  const visibleItems = activeGroupId === "all" ? items : items.filter((i) => i.groupId === activeGroupId)

  // `item` = format URL lama (id watchlist); `s` = format baru (EXCHANGE:SYMBOL).
  const legacyItem = search.s ? undefined : items.find((i) => i.id === search.item)
  const requestedKey = search.s ?? (legacyItem ? symbolKey(legacyItem) : undefined)
  const selected: MarketSymbol = resolveSymbol(requestedKey) ?? visibleItems.at(0) ?? items.at(0) ?? DEFAULT_SYMBOL
  const selectedKey = symbolKey(selected)
  const savedItem = savedByKey.get(selectedKey) ?? null

  function resolveSymbol(key: string | undefined): MarketSymbol | null {
    if (!key) return null
    const parsed = parseSymbolKey(key)
    if (!parsed) return null
    const k = symbolKey(parsed)
    return savedByKey.get(k) ?? recent.find((r) => symbolKey(r) === k) ?? POPULAR_BY_KEY.get(k) ?? parsed
  }

  // Catat simbol yang dibuka ke "Terakhir dilihat" (termasuk dari link/URL).
  // selectedKey cukup sebagai pemicu; objek `selected` berganti tiap render.
  useEffect(() => {
    remember(selected)
  }, [selectedKey, remember])

  function selectSymbol(sym: MarketSymbol) {
    setMarketsOpen(false)
    remember(sym)
    if (symbolKey(sym) === selectedKey) return
    // Tab & timeframe milik simbol sebelumnya, jadi tidak ikut dibawa.
    updateSearch((prev) => ({ group: prev.group, s: symbolKey(sym) }))
  }

  function selectGroup(groupId: string) {
    // Ganti grup hanya memfilter daftar; simbol yang terbuka tetap sama.
    updateSearch((prev) => ({ ...prev, group: groupId === "all" ? undefined : groupId }))
  }

  async function toggleSave(sym: MarketSymbol) {
    const saved = savedByKey.get(symbolKey(sym))
    if (saved) await itemsApi.removeItem(saved, visibleItems)
    else await itemsApi.addSymbol(sym, activeGroupId === "all" ? null : activeGroupId)
  }

  const panelProps = {
    items,
    groups: groupsApi.groups,
    groupsApi,
    activeGroupId,
    onSelectGroup: selectGroup,
    activeKey: selectedKey,
    recent,
    onClearRecent: clearRecent,
    onSelect: selectSymbol,
    onToggleSave: toggleSave,
    onMoveItem: itemsApi.moveItemToGroup,
    onRemoveItem: (item: WatchlistItem) => itemsApi.removeItem(item, visibleItems),
  }

  return (
    <div className="flex h-full min-h-0 gap-4">
      {/* Desktop lebar: daftar market selalu terlihat di kiri. */}
      <aside aria-label="Daftar market" className="hidden w-72 shrink-0 xl:flex 2xl:w-80">
        <Card className="flex min-h-0 flex-1 flex-col gap-0 py-0">
          <MarketPanel {...panelProps} />
        </Card>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <WatchlistDetailPanel
          activeItem={selected}
          activeTab={search.tab ?? "chart"}
          onTabChange={(tab) => updateSearch((prev) => ({ ...prev, s: selectedKey, tab }))}
          interval={search.interval ?? defaultInterval(selected)}
          onIntervalChange={(interval) => updateSearch((prev) => ({ ...prev, s: selectedKey, interval }))}
          onOpenMarkets={() => setMarketsOpen(true)}
          headerActions={
            <>
              <SaveSymbolButton
                symbol={selected.symbol}
                saved={!!savedItem}
                onToggle={() => toggleSave(selected)}
                size="icon-xs"
              />
              {savedItem && (
                <SymbolActionsMenu
                  item={savedItem}
                  groups={groupsApi.groups}
                  onMove={(gId) => itemsApi.moveItemToGroup(savedItem.id, gId)}
                  onRemove={() => itemsApi.removeItem(savedItem, visibleItems)}
                />
              )}
            </>
          }
        />
      </div>

      {/* Layar < xl: daftar market yang sama, dibuka dari nama simbol. */}
      <Sheet open={marketsOpen} onOpenChange={setMarketsOpen}>
        <SheetContent
          side={sheetFromLeft ? "left" : "bottom"}
          className={
            sheetFromLeft ? "w-[22rem] max-w-[90vw] gap-0 p-0 xl:hidden" : "h-[85dvh] gap-0 p-0 xl:hidden"
          }
        >
          <SheetHeader className="border-b px-4 py-3 pe-12">
            <SheetTitle>Market</SheetTitle>
            <SheetDescription className="text-xs">
              Buka simbol apa pun tanpa menyimpannya. Tekan ☆ untuk menyimpan ke watchlist.
            </SheetDescription>
          </SheetHeader>
          <MarketPanel {...panelProps} />
        </SheetContent>
      </Sheet>
    </div>
  )
}
