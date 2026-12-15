import {
  ArrowLeft,
  ArrowRight,
  ChartArea,
  ChartCandlestick,
  ChartLine,
  ChartNoAxesCombined,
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
}: ChartTopToolbarProps) {
  const toggleIndicator = (id: IndicatorId, on: boolean) =>
    onIndicatorsChange(on ? [...indicators, id] : indicators.filter((i) => i !== id))

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          aria-label="Skala harga"
          value={[scaleMode]}
          onValueChange={single(onScaleModeChange)}
          className={toolbarGroupClass}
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
          className={toolbarGroupClass}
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
              Candles
            </ToggleGroupItem>
          </ChartTooltip>
        </ToggleGroup>
      </div>

      <div className="flex max-w-full flex-wrap items-center gap-2">
        <ChartToolbarGroup>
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

        <ChartToolbarGroup>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="sm" className={cn(toolbarItemClass, "px-2.5")} />
              }
            >
              <ChartNoAxesCombined />
              Indicators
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

        <ChartToolbarGroup className="max-w-full overflow-x-auto">
          {timeframes && timeframes.length > 0 && (
            <>
              <ToggleGroup
                aria-label="Timeframe"
                value={timeframe ? [timeframe] : []}
                onValueChange={single((v: string) => onTimeframeChange?.(v))}
                className="gap-0.5"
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
        </ChartToolbarGroup>
      </div>
    </div>
  )
}
