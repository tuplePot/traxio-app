import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { MarketSymbol } from "../../market"
import { SymbolLogo } from "../SymbolLogo"
import { TypeBadge } from "../TypeBadge"

interface MarketRowProps {
  item: MarketSymbol
  active: boolean
  onSelect: () => void
  /** Bintang simpan + menu aksi (kalau tersimpan). */
  actions?: ReactNode
}

/** Satu baris di daftar market: klik = buka chart, tanpa perlu disimpan. */
export function MarketRow({ item, active, onSelect, actions }: MarketRowProps) {
  return (
    <li
      className={cn(
        "flex items-center gap-0.5 rounded-lg pe-1 transition-colors",
        active ? "bg-primary/10" : "hover:bg-muted/50"
      )}
    >
      <Button
        variant="ghost"
        onClick={onSelect}
        aria-current={active ? "true" : undefined}
        className="h-auto min-w-0 flex-1 justify-start gap-2.5 px-2.5 py-2 text-start font-normal hover:bg-transparent pointer-coarse:h-auto pointer-coarse:px-3 pointer-coarse:py-2.5"
      >
        <SymbolLogo item={item} size="default" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className={cn("truncate font-mono text-sm font-semibold", active && "text-primary")}>
              {item.symbol}
            </span>
            {item.symbolType && <TypeBadge type={item.symbolType} />}
          </span>
          <span className="truncate text-[11px] text-muted-foreground">
            {item.exchange}
            {item.description && ` · ${item.description}`}
          </span>
        </span>
      </Button>
      {actions}
    </li>
  )
}
