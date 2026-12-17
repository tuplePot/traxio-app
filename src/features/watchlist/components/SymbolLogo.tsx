import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import type { MarketSymbol } from "../market"
import { useSymbolLogo } from "../hooks/useSymbolLogo"

interface SymbolLogoProps {
  item: Pick<MarketSymbol, "exchange" | "symbol">
  size?: "sm" | "default"
  className?: string
}

/** Logo koin / saham; huruf awal simbol selama memuat atau kalau tidak ada. */
export function SymbolLogo({ item, size = "sm", className }: SymbolLogoProps) {
  const src = useSymbolLogo(item)

  return (
    <Avatar size={size} className={cn("bg-muted", className)}>
      {src && <AvatarImage src={src} alt="" loading="lazy" decoding="async" />}
      <AvatarFallback className="font-mono text-[10px] font-semibold">
        {item.symbol.slice(0, 2)}
      </AvatarFallback>
    </Avatar>
  )
}
