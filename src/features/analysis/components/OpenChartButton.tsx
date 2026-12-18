import { Link } from "@tanstack/react-router"
import { ChartCandlestick } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { symbolKey } from "@/features/watchlist/market"

interface OpenChartButtonProps {
  symbol: string
  exchange: string
  className?: string
}

/**
 * Jalan pintas dari kartu analisis langsung ke chart simbol di halaman
 * Market/Watchlist (`?s=EXCHANGE:SYMBOL&tab=chart`) — simbol tidak perlu
 * tersimpan di watchlist.
 */
export function OpenChartButton({ symbol, exchange, className }: OpenChartButtonProps) {
  const label = `Buka chart ${symbol}`
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      className={cn("shrink-0 text-muted-foreground/60 hover:text-foreground", className)}
      // Kartu induknya bisa diklik (expand) — jangan ikut toggle.
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      render={
        <Link
          to="/watchlist"
          search={{ s: symbolKey({ symbol, exchange }), tab: "chart" }}
        />
      }
    >
      <ChartCandlestick />
    </Button>
  )
}
