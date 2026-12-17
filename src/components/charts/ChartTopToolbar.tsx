import {
  ArrowLeft,
  ArrowRight,
  ChartArea,
  ChartCandlestick,
  ChartLine,
  ChartNoAxesCombined,
  ChevronDown,
  Maximize2,
  Minimize2,
  PencilRuler,
  SlidersHorizontal,
} from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { INDICATORS } from "./chart-indicators"
import type { IndicatorId } from "./chart-indicators"
import {
  ChartToolbarGroup,
  ChartTooltip,
  toolbarGroupClass,
  toolbarItemClass,
} from "./ChartToolbarGroup"

export type ChartType = "line" | "area" | "candles"
export type ScaleMode = "price" | "log" | "percent"

export interface ChartSettings {
  grid: boolean
  priceLine: boolean
}

export interface TimeframeOption {
  value: string
  label: string
}

interface ChartTopToolbarProps {
  scaleMode: ScaleMode
  onScaleModeChange: (mode: ScaleMode) => void
  chartType: ChartType
  onChartTypeChange: (type: ChartType) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  indicators: IndicatorId[]
  onIndicatorsChange: (ids: IndicatorId[]) => void
  settings: ChartSettings
  onSettingsChange: (settings: ChartSettings) => void
  timeframes?: TimeframeOption[]
  timeframe?: string
  onTimeframeChange?: (value: string) => void
  extra?: ReactNode
  fullscreen: boolean
  onFullscreenChange: (on: boolean) => void
  /** Mobile: sidebar drawing tools disembunyikan sampai tombol ini ditekan. */
  drawingToolsOpen: boolean
  onDrawingToolsOpenChange: (open: boolean) => void
}

const SCALE_MODES: { value: ScaleMode; label: string; hint: string }[] = [
  { value: "price", label: "Price", hint: "Skala harga normal" },
  { value: "log", label: "Log", hint: "Skala logaritmik" },
  { value: "percent", label: "%", hint: "Skala persentase" },
]

/** onValueChange ToggleGroup single-mode: abaikan klik ulang yang mengosongkan pilihan. */
function single<T extends string>(cb: (v: T) => void) {
  return (values: string[]) => {
    if (values[0]) cb(values[0] as T)
  }
}

export function ChartTopToolbar({
  scaleMode,
  onScaleModeChange,
  chartType,
  onChartTypeChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  indicators,
  onIndicatorsChange,
  settings,
  onSettingsChange,
  timeframes,
  timeframe,
  onTimeframeChange,
  extra,
  fullscreen,
  onFullscreenChange,
  drawingToolsOpen,
  onDrawingToolsOpenChange,
}: ChartTopToolbarProps) {
  const toggleIndicator = (id: IndicatorId, on: boolean) =>
    onIndicatorsChange(on ? [...indicators, id] : indicators.filter((i) => i !== id))

  return (
    <div
      role="toolbar"
      aria-label="Toolbar chart"
      className="flex scrollbar-none items-center gap-2 overflow-x-auto px-2 py-2 sm:flex-wrap sm:justify-between sm:overflow-visible"
    >
      <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
        <ToggleGroup
          aria-label="Skala harga"
          value={[scaleMode]}
          onValueChange={single(onScaleModeChange)}
          className={cn(toolbarGroupClass, "max-sm:order-3")}
        >
          {SCALE_MODES.map((m) => (
            <ChartTooltip key={m.value} label={m.hint}>
              <ToggleGroupItem value={m.value} className={toolbarItemClass}>
                {m.label}
              </ToggleGroupItem>
            </ChartTooltip>
          ))}
        </ToggleGroup>

        <ToggleGroup
          aria-label="Tipe chart"
          value={[chartType]}
          onValueChange={single(onChartTypeChange)}
          className={cn(toolbarGroupClass, "max-sm:order-2")}
        >
          <ChartTooltip label="Line">
            <ToggleGroupItem value="line" aria-label="Line" className={toolbarItemClass}>
              <ChartLine />
            </ToggleGroupItem>
          </ChartTooltip>
          <ChartTooltip label="Area">
            <ToggleGroupItem value="area" aria-label="Area" className={toolbarItemClass}>
              <ChartArea />
            </ToggleGroupItem>
          </ChartTooltip>
          <ChartTooltip label="Candlestick">
            <ToggleGroupItem value="candles" className={toolbarItemClass}>
              <ChartCandlestick />
              <span className="@max-4xl:sr-only">Candles</span>
            </ToggleGroupItem>
          </ChartTooltip>
        </ToggleGroup>
      </div>

      <div className="contents sm:flex sm:max-w-full sm:flex-wrap sm:items-center sm:gap-2">
        <ChartToolbarGroup className="max-sm:order-4">
          <ChartTooltip label="Undo">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Undo"
              disabled={!canUndo}
              onClick={onUndo}
              className={toolbarItemClass}
            >
              <ArrowLeft />
            </Button>
          </ChartTooltip>
          <Separator orientation="vertical" className="h-4" />
          <ChartTooltip label="Redo">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Redo"
              disabled={!canRedo}
              onClick={onRedo}
              className={toolbarItemClass}
            >
              <ArrowRight />
            </Button>
          </ChartTooltip>
        </ChartToolbarGroup>

        <ChartToolbarGroup className="max-sm:order-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Drawing tools"
            aria-pressed={drawingToolsOpen}
            onClick={() => onDrawingToolsOpenChange(!drawingToolsOpen)}
            className={cn(toolbarItemClass, "sm:hidden")}
          >
            <PencilRuler />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="sm" className={cn(toolbarItemClass, "px-2.5")} />
              }
            >
              <ChartNoAxesCombined />
              <span className="@max-4xl:sr-only">Indicators</span>
              {indicators.length > 0 && (
                <span className="rounded bg-primary px-1 text-[10px] text-primary-foreground">
                  {indicators.length}
                </span>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Indicators</DropdownMenuLabel>
                {INDICATORS.map((ind) => (
                  <DropdownMenuCheckboxItem
                    key={ind.id}
                    checked={indicators.includes(ind.id)}
                    onCheckedChange={(on) => toggleIndicator(ind.id, on)}
                  >
                    <span className="size-2 rounded-full" style={{ backgroundColor: ind.color }} />
                    {ind.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          {extra}
        </ChartToolbarGroup>

        <ChartToolbarGroup className="max-sm:order-first sm:max-w-full sm:overflow-x-auto">
          {timeframes && timeframes.length > 0 && (
            <>
              {/* Chart sempit (< 896px): 8 tombol timeframe jadi satu dropdown. */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Timeframe: ${timeframes.find((t) => t.value === timeframe)?.label ?? "-"}`}
                      className={cn(toolbarItemClass, "gap-1 px-2 font-mono @4xl:hidden")}
                    />
                  }
                >
                  {timeframes.find((t) => t.value === timeframe)?.label ?? "TF"}
                  <ChevronDown className="text-muted-foreground" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-32">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Timeframe</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={timeframe ?? ""}
                      onValueChange={(v) => onTimeframeChange?.(v as string)}
                    >
                      {timeframes.map((tf) => (
                        <DropdownMenuRadioItem key={tf.value} value={tf.value} className="font-mono">
                          {tf.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <ToggleGroup
                aria-label="Timeframe"
                value={timeframe ? [timeframe] : []}
                onValueChange={single((v: string) => onTimeframeChange?.(v))}
                className="gap-0.5 @max-4xl:hidden"
              >
                {timeframes.map((tf) => (
                  <ToggleGroupItem
                    key={tf.value}
                    value={tf.value}
                    className={cn(toolbarItemClass, "font-mono")}
                  >
                    {tf.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <Separator orientation="vertical" className="h-4" />
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Pengaturan chart"
                  className={toolbarItemClass}
                />
              }
            >
              <SlidersHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Pengaturan chart</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={settings.grid}
                  onCheckedChange={(grid) => onSettingsChange({ ...settings, grid })}
                >
                  Grid lines
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={settings.priceLine}
                  onCheckedChange={(priceLine) => onSettingsChange({ ...settings, priceLine })}
                >
                  Garis harga terakhir
                </DropdownMenuCheckboxItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <ChartTooltip label={fullscreen ? "Keluar layar penuh" : "Layar penuh"}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={fullscreen ? "Keluar layar penuh" : "Layar penuh"}
              aria-pressed={fullscreen}
              onClick={() => onFullscreenChange(!fullscreen)}
              className={toolbarItemClass}
            >
              {fullscreen ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </ChartTooltip>
        </ChartToolbarGroup>
      </div>
    </div>
  )
}
