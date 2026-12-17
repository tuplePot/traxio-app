import { useState } from "react"
import { Loader2, Search, Star } from "lucide-react"
import { TextInput } from "@/components/inputs/TextInput"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Typography } from "@/components/ui/typography"
import type { WatchlistItem } from "@/db/schema/watchlist"
import type { WatchlistGroup } from "@/db/schema/watchlist-groups"
import { cn } from "@/lib/utils"
import type { useWatchlistGroups } from "../../hooks/useWatchlistGroups"
import { useSymbolSearch } from "../../hooks/useSymbolSearch"
import { POPULAR_MARKETS, symbolKey } from "../../market"
import type { MarketSymbol } from "../../market"
import { GroupFilter } from "../groups/GroupFilter"
import { SymbolActionsMenu } from "../symbols/SymbolActionsMenu"
import { MarketRow } from "./MarketRow"
import { SaveSymbolButton } from "./SaveSymbolButton"

type MarketTab = "favorites" | "popular" | "recent"

interface MarketPanelProps {
  items: WatchlistItem[]
  groups: WatchlistGroup[]
  groupsApi: ReturnType<typeof useWatchlistGroups>
  activeGroupId: string
  onSelectGroup: (id: string) => void
  activeKey: string
  recent: MarketSymbol[]
  onClearRecent: () => void
  onSelect: (sym: MarketSymbol) => void
  onToggleSave: (sym: MarketSymbol) => Promise<void>
  onMoveItem: (itemId: string, groupId: string | null) => Promise<void>
  onRemoveItem: (item: WatchlistItem) => Promise<void>
  /** Fokus otomatis ke kolom cari (mis. saat dibuka sebagai sheet). */
  autoFocusSearch?: boolean
  className?: string
}

/**
 * Daftar market ala exchange: cari simbol apa pun lalu buka chart-nya langsung;
 * menyimpan ke watchlist cukup lewat bintang. Dipakai di sidebar desktop dan
 * di sheet mobile.
 */
export function MarketPanel({
  items,
  groups,
  groupsApi,
  activeGroupId,
  onSelectGroup,
  activeKey,
  recent,
  onClearRecent,
  onSelect,
  onToggleSave,
  onMoveItem,
  onRemoveItem,
  autoFocusSearch,
  className,
}: MarketPanelProps) {
  const [query, setQuery] = useState("")
  const [tab, setTab] = useState<MarketTab>(items.length > 0 ? "favorites" : "popular")
  const { results, loading, error } = useSymbolSearch(query)

  const savedByKey = new Map(items.map((i) => [symbolKey(i), i]))
  const favorites = activeGroupId === "all" ? items : items.filter((i) => i.groupId === activeGroupId)
  const counts: Record<string, number> = { all: items.length }
  for (const i of items) if (i.groupId) counts[i.groupId] = (counts[i.groupId] ?? 0) + 1

  function select(sym: MarketSymbol) {
    onSelect(sym)
    setQuery("")
  }

  function row(sym: MarketSymbol, withMenu = false) {
    const key = symbolKey(sym)
    const saved = savedByKey.get(key)
    return (
      <MarketRow
        key={key}
        item={saved ?? sym}
        active={key === activeKey}
        onSelect={() => select(saved ?? sym)}
        actions={
          <>
            {withMenu && saved && (
              <SymbolActionsMenu
                item={saved}
                groups={groups}
                onMove={(gId) => onMoveItem(saved.id, gId)}
                onRemove={() => onRemoveItem(saved)}
              />
            )}
            <SaveSymbolButton symbol={sym.symbol} saved={!!saved} onToggle={() => onToggleSave(saved ?? sym)} />
          </>
        }
      />
    )
  }

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
        <TextInput
          type="search"
          aria-label="Cari simbol"
          placeholder="Cari koin, saham, forex…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) select(results[0])
            if (e.key === "Escape") setQuery("")
          }}
          enterKeyHint="search"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocusSearch}
          className="ps-9"
        />
        </div>
      </div>

      {query.trim() ? (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
          {loading && results.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              <Typography variant="caption">Mencari…</Typography>
            </div>
          ) : results.length === 0 ? (
            <Typography variant="muted" className="px-2 py-8 text-center text-xs">
              {error ? "Pencarian gagal. Coba lagi." : `Tidak ada simbol untuk “${query.trim()}”.`}
            </Typography>
          ) : (
            <ul aria-label="Hasil pencarian" className={cn("flex flex-col gap-0.5", loading && "opacity-60")}>
              {results.map((sym) => row(sym))}
            </ul>
          )}
        </div>
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as MarketTab)} className="min-h-0 flex-1 gap-0">
          <TabsList variant="line" className="w-full justify-start px-3">
            <TabsTrigger value="favorites">
              <Star className="size-3" />
              Favorit
              {items.length > 0 && <span className="text-[10px] text-muted-foreground">{items.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="popular">Populer</TabsTrigger>
            <TabsTrigger value="recent">Terakhir</TabsTrigger>
          </TabsList>

          <TabsContent value="favorites" className="flex min-h-0 flex-1 flex-col gap-2 pt-3">
            {groups.length > 0 || groupsApi.showNewGroup ? (
              <div className="px-3">
                <GroupFilter
                  activeGroupId={activeGroupId}
                  onSelectGroup={onSelectGroup}
                  groupsApi={groupsApi}
                  counts={counts}
                />
              </div>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
              {favorites.length > 0 ? (
                <ul aria-label="Favorit" className="flex flex-col gap-0.5">
                  {favorites.map((i) => row(i, true))}
                </ul>
              ) : (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <Typography variant="muted" className="text-xs">
                    {items.length === 0
                      ? "Belum ada simbol tersimpan. Cari atau buka simbol apa pun, lalu tekan ☆ untuk menyimpannya."
                      : "Grup ini belum punya simbol."}
                  </Typography>
                </div>
              )}
              {groups.length === 0 && !groupsApi.showNewGroup && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => groupsApi.setShowNewGroup(true)}
                  className="mx-1 mt-1 text-muted-foreground"
                >
                  + Buat grup
                </Button>
              )}
            </div>
          </TabsContent>

          <TabsContent value="popular" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-2 pb-3">
            {POPULAR_MARKETS.map((section) => (
              <section key={section.label} className="mb-2">
                <Typography
                  as="h3"
                  className="px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase"
                >
                  {section.label}
                </Typography>
                <ul aria-label={section.label} className="flex flex-col gap-0.5">
                  {section.items.map((sym) => row(sym))}
                </ul>
              </section>
            ))}
          </TabsContent>

          <TabsContent value="recent" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-2 pb-3">
            {recent.length > 0 ? (
              <>
                <ul aria-label="Terakhir dilihat" className="flex flex-col gap-0.5">
                  {recent.map((sym) => row(sym))}
                </ul>
                <Button variant="ghost" size="xs" onClick={onClearRecent} className="mx-1 mt-2 text-muted-foreground">
                  Hapus riwayat
                </Button>
              </>
            ) : (
              <Typography variant="muted" className="px-4 py-8 text-center text-xs">
                Simbol yang kamu buka akan muncul di sini.
              </Typography>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}
