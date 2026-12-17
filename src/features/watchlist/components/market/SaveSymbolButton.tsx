import { useState } from "react"
import { Loader2, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface SaveSymbolButtonProps {
  symbol: string
  saved: boolean
  onToggle: () => Promise<void>
  size?: "icon-xs" | "icon-sm"
  className?: string
}

/** Bintang simpan/lepas dari watchlist — melihat simbol tidak perlu menyimpannya. */
export function SaveSymbolButton({ symbol, saved, onToggle, size = "icon-sm", className }: SaveSymbolButtonProps) {
  const [busy, setBusy] = useState(false)
  const label = saved ? `Hapus ${symbol} dari watchlist` : `Simpan ${symbol} ke watchlist`

  async function handleClick(e: React.MouseEvent) {
    e.stopPropagation()
    if (busy) return
    setBusy(true)
    try {
      await onToggle()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button
      variant="ghost"
      size={size}
      aria-label={label}
      aria-pressed={saved}
      title={label}
      onClick={handleClick}
      className={cn(
        "shrink-0",
        saved ? "text-yellow-500 hover:text-yellow-500" : "text-muted-foreground/60 hover:text-foreground",
        className
      )}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Star className={cn(saved && "fill-current")} />}
    </Button>
  )
}
