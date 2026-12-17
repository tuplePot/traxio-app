import type { ReactElement, ReactNode } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/** Container pill per grup tombol toolbar chart (gaya CoinMarketCap). */
export const toolbarGroupClass = "shrink-0 gap-0.5 rounded-lg bg-muted p-0.5"

/** Item di dalam grup: muted saat idle, "terangkat" saat aktif. */
export const toolbarItemClass =
  "h-7 min-w-7 pointer-coarse:h-9 pointer-coarse:min-w-9 rounded-md px-2 text-xs font-semibold text-muted-foreground hover:bg-background/60 hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"

interface ChartToolbarGroupProps {
  className?: string
  children: ReactNode
}

/** Grup untuk tombol biasa (non-toggle) — tampil sama dengan ToggleGroup. */
export function ChartToolbarGroup({ className, children }: ChartToolbarGroupProps) {
  return (
    <div role="group" className={cn("flex w-fit items-center", toolbarGroupClass, className)}>
      {children}
    </div>
  )
}

interface ChartTooltipProps {
  label: string
  side?: "top" | "right" | "bottom" | "left"
  children: ReactElement
}

export function ChartTooltip({ label, side = "bottom", children }: ChartTooltipProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}
