import { MoreHorizontal, Trash2 } from "lucide-react"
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
import type { WatchlistGroup } from "@/db/schema/watchlist-groups"
import type { WatchlistItem } from "@/db/schema/watchlist"

const NO_GROUP = "__none__"

interface SymbolActionsMenuProps {
  item: WatchlistItem
  groups: WatchlistGroup[]
  onMove: (groupId: string | null) => void
  onRemove: () => void
}

/**
 * Menu aksi per simbol: pindah grup + hapus. Di layar sentuh ini satu-satunya
 * jalan untuk menghapus, jadi tidak ada ikon hapus kecil yang mudah tersentuh.
 */
export function SymbolActionsMenu({ item, groups, onMove, onRemove }: SymbolActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Aksi untuk ${item.symbol}`}
            className="text-muted-foreground/60 hover:text-muted-foreground"
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-[10px] font-semibold tracking-widest uppercase">
            Pindah ke grup
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={item.groupId ?? NO_GROUP}
            onValueChange={(value) => onMove(value === NO_GROUP ? null : (value as string))}
          >
            <DropdownMenuRadioItem value={NO_GROUP}>Tanpa grup</DropdownMenuRadioItem>
            {groups.map((g) => (
              <DropdownMenuRadioItem key={g.id} value={g.id}>
                <span className="truncate">{g.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onRemove}>
          <Trash2 />
          Hapus dari watchlist
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
