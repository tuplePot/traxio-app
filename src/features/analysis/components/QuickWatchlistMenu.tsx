import { useState } from "react"
import { Loader2, Star, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { useQuickWatchlist } from "../hooks/useQuickWatchlist"
import type { QuickWatchlistSymbol } from "../hooks/useQuickWatchlist"

const NO_GROUP = "__none__"

interface QuickWatchlistMenuProps {
  symbol: QuickWatchlistSymbol
  className?: string
}

/**
 * Jalan pintas dari kartu analisis: simpan simbol ke grup watchlist (atau
 * pindah grup / hapus kalau sudah tersimpan) tanpa membuka halaman watchlist.
 */
export function QuickWatchlistMenu({ symbol, className }: QuickWatchlistMenuProps) {
  const { groups, findItem, saveToGroup, remove } = useQuickWatchlist()
  const [busy, setBusy] = useState(false)
  const saved = findItem(symbol)
  const label = saved
    ? `${symbol.symbol} ada di watchlist — ubah grup`
    : `Simpan ${symbol.symbol} ke watchlist`

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  return (
    // Kartu induknya bisa diklik (expand); event dari menu (termasuk yang
    // lewat portal) jangan sampai ikut membuka/menutup kartu.
    <span
      className={cn("inline-flex", className)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={busy}
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              title={label}
              className={cn(
                "shrink-0",
                saved
                  ? "text-yellow-500 hover:text-yellow-500"
                  : "text-muted-foreground/60 hover:text-foreground"
              )}
            />
          }
        >
          {busy ? <Loader2 className="animate-spin" /> : <Star className={cn(saved && "fill-current")} />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-[10px] font-semibold tracking-widest uppercase">
              {saved ? "Pindah ke grup" : "Simpan ke grup"}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={saved ? (saved.groupId ?? NO_GROUP) : ""}
              onValueChange={(value) =>
                run(() => saveToGroup(symbol, value === NO_GROUP ? null : (value as string)))
              }
            >
              <DropdownMenuRadioItem value={NO_GROUP}>Tanpa grup</DropdownMenuRadioItem>
              {groups.map((g) => (
                <DropdownMenuRadioItem key={g.id} value={g.id}>
                  <span className="truncate">{g.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          {saved && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => run(() => remove(symbol))}>
                <Trash2 />
                Hapus dari watchlist
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
