import type { LucideIcon } from "lucide-react"
import {
  AlignJustify,
  Crosshair,
  Eye,
  EyeOff,
  Magnet,
  Minus,
  Ruler,
  Slash,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import type { DrawingTool } from "./chart-drawings"
import { ChartTooltip } from "./ChartToolbarGroup"

interface ChartDrawingToolbarProps {
  tool: DrawingTool
  onToolChange: (tool: DrawingTool) => void
  magnet: boolean
  onMagnetChange: (on: boolean) => void
  drawingsVisible: boolean
  onDrawingsVisibleChange: (on: boolean) => void
  hasDrawings: boolean
  onClearDrawings: () => void
  onZoom: (direction: "in" | "out") => void
  className?: string
}

const TOOLS: { value: DrawingTool; label: string; icon: LucideIcon }[] = [
  { value: "cursor", label: "Crosshair", icon: Crosshair },
  { value: "trendline", label: "Trend line", icon: Slash },
  { value: "hline", label: "Horizontal line", icon: Minus },
  { value: "fib", label: "Fib retracement", icon: AlignJustify },
  { value: "measure", label: "Measure", icon: Ruler },
]

const itemClass =
  "size-8 min-w-8 pointer-coarse:size-10 pointer-coarse:min-w-10 rounded-md p-0 text-muted-foreground hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-primary [&_svg:not([class*='size-'])]:size-[18px]"

/** Sidebar kiri: drawing tools + zoom + magnet/visibility (ala CoinMarketCap / TradingView). */
export function ChartDrawingToolbar({
  tool,
  onToolChange,
  magnet,
  onMagnetChange,
  drawingsVisible,
  onDrawingsVisibleChange,
  hasDrawings,
  onClearDrawings,
  onZoom,
  className,
}: ChartDrawingToolbarProps) {
  return (
    <div
      className={cn(
        "flex w-10 shrink-0 flex-col items-center gap-1 overflow-y-auto overscroll-contain border-e py-2 pointer-coarse:w-12",
        className
      )}
    >
      <ToggleGroup
        aria-label="Drawing tools"
        orientation="vertical"
        value={[tool]}
        onValueChange={(v) => onToolChange((v[0] as DrawingTool | undefined) ?? "cursor")}
        className="gap-1"
      >
        {TOOLS.map(({ value, label, icon: Icon }) => (
          <ChartTooltip key={value} label={label} side="right">
            <ToggleGroupItem value={value} aria-label={label} className={itemClass}>
              <Icon />
            </ToggleGroupItem>
          </ChartTooltip>
        ))}
      </ToggleGroup>

      <Separator className="my-1 w-6" />

      <ChartTooltip label="Zoom in" side="right">
        <Button variant="ghost" size="icon" aria-label="Zoom in" className={itemClass} onClick={() => onZoom("in")}>
          <ZoomIn />
        </Button>
      </ChartTooltip>
      <ChartTooltip label="Zoom out" side="right">
        <Button variant="ghost" size="icon" aria-label="Zoom out" className={itemClass} onClick={() => onZoom("out")}>
          <ZoomOut />
        </Button>
      </ChartTooltip>

      <Separator className="my-1 w-6" />

      <ChartTooltip label="Magnet (snap ke OHLC)" side="right">
        <Toggle aria-label="Magnet" pressed={magnet} onPressedChange={onMagnetChange} className={itemClass}>
          <Magnet />
        </Toggle>
      </ChartTooltip>
      <ChartTooltip label={drawingsVisible ? "Sembunyikan drawing" : "Tampilkan drawing"} side="right">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Visibilitas drawing"
          className={itemClass}
          onClick={() => onDrawingsVisibleChange(!drawingsVisible)}
        >
          {drawingsVisible ? <Eye /> : <EyeOff />}
        </Button>
      </ChartTooltip>
      <ChartTooltip label="Hapus semua drawing" side="right">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Hapus semua drawing"
          disabled={!hasDrawings}
          className={cn(itemClass, "hover:text-destructive")}
          onClick={onClearDrawings}
        >
          <Trash2 />
        </Button>
      </ChartTooltip>
    </div>
  )
}
