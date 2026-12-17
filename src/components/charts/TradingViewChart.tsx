import { useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  createSeriesMarkers,
} from "lightweight-charts"
import type {
  IChartApi,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  LineData,
  MouseEventParams,
  SeriesType,
  Time,
} from "lightweight-charts"
import { ChevronsRight, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { OHLCV } from "@/types/trading"
import { useTheme } from "@/lib/theme-context"
import type { ResolvedMode } from "@/lib/theme-context"
import { cn } from "@/lib/utils"
import { DRAWING_POINTS, DrawingsPrimitive } from "./chart-drawings"
import type { Drawing, DrawingStyle, DrawingTool } from "./chart-drawings"
import { INDICATORS, bollinger, ema, sma } from "./chart-indicators"
import type { IndicatorId } from "./chart-indicators"
import { levelColor, precisionFor, toSeriesMarkers } from "./chart-signals"
import type { ChartLevel, ChartMarker } from "./chart-signals"
import { ChartDrawingToolbar } from "./ChartDrawingToolbar"
import { ChartTopToolbar } from "./ChartTopToolbar"
import type { ChartSettings, ChartType, ScaleMode, TimeframeOption } from "./ChartTopToolbar"

interface TradingViewChartProps {
  data: OHLCV[]
  /** Opsi timeframe di toolbar; kalau kosong grup timeframe tidak ditampilkan. */
  timeframes?: TimeframeOption[]
  timeframe?: string
  onTimeframeChange?: (value: string) => void
  /** Ganti nilai ini (mis. symbol + interval) untuk reset drawing & zoom. */
  resetKey?: string
  /** Konten yang ditumpuk di tengah area chart (loading / empty state). */
  overlay?: ReactNode
  /** Panah sinyal di atas/bawah candle. */
  markers?: ChartMarker[]
  /** Garis harga horizontal (stop loss, target, ...). */
  levels?: ChartLevel[]
  /** Isi kartu saat panah di-hover atau diklik. */
  renderMarkerCard?: (id: string) => ReactNode
  /** Tombol tambahan di toolbar atas, di sebelah Indicators. */
  toolbarExtra?: ReactNode
  /** Baris info di antara toolbar dan chart. */
  infoBar?: ReactNode
}

interface MarkerAnchor {
  id: string
  x: number
  y: number
}

const NO_MARKERS: ChartMarker[] = []
const NO_LEVELS: ChartLevel[] = []

/** Timestamp chart digeser ke zona lokal supaya sumbu waktu menampilkan jam lokal. */
function toChartTime(ms: number): Time {
  return (ms / 1000 - new Date().getTimezoneOffset() * 60) as Time
}

/** Candle yang terlihat saat chart dibuka; histori lebih lama bisa di-scroll. */
const INITIAL_BARS = 500

/** Lebar chart di bawah ini: kartu sinyal ditambatkan ke bawah, bukan melayang di samping. */
const NARROW_CHART_PX = 520

const UP = "#16c784"
const DOWN = "#ea3943"

const CHART_COLORS: Record<
  ResolvedMode,
  { text: string; grid: string; border: string; drawing: string }
> = {
  dark: {
    text: "#888888",
    grid: "rgba(255,255,255,0.05)",
    border: "rgba(255,255,255,0.1)",
    drawing: "#5b8cff",
  },
  light: {
    text: "#64748b",
    grid: "rgba(15,23,42,0.06)",
    border: "rgba(15,23,42,0.12)",
    drawing: "#2962ff",
  },
}

const SCALE_MODES: Record<ScaleMode, PriceScaleMode> = {
  price: PriceScaleMode.Normal,
  log: PriceScaleMode.Logarithmic,
  percent: PriceScaleMode.Percentage,
}

function themeOptions(mode: ResolvedMode, grid: boolean) {
  const c = CHART_COLORS[mode]
  return {
    layout: {
      background: { type: ColorType.Solid, color: "transparent" },
      textColor: c.text,
    },
    grid: {
      vertLines: { color: c.grid, visible: grid },
      horzLines: { color: c.grid, visible: grid },
    },
    timeScale: { borderColor: c.border },
    rightPriceScale: { borderColor: c.border },
  }
}

function drawingStyle(mode: ResolvedMode): DrawingStyle {
  const c = CHART_COLORS[mode]
  return { line: c.drawing, up: UP, down: DOWN, text: c.text }
}

function formatVolume(v: number) {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v)
}

interface Bar {
  time: Time
  open: number
  high: number
  low: number
  close: number
  volume: number
  prevClose: number
}

interface History {
  past: Drawing[][]
  present: Drawing[]
  future: Drawing[][]
}

const INDICATOR_COLOR = Object.fromEntries(
  INDICATORS.map((i) => [i.id, i.color])
) as Record<IndicatorId, string>

const EMPTY_HISTORY: History = { past: [], present: [], future: [] }

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function addMainSeries(chart: IChartApi, type: ChartType): ISeriesApi<SeriesType> {
  switch (type) {
    case "line":
      return chart.addSeries(LineSeries, { color: UP, lineWidth: 2 })
    case "area":
      return chart.addSeries(AreaSeries, {
        lineColor: UP,
        topColor: "rgba(22,199,132,0.35)",
        bottomColor: "rgba(22,199,132,0.02)",
        lineWidth: 2,
      })
    case "candles":
      return chart.addSeries(CandlestickSeries, {
        upColor: UP,
        downColor: DOWN,
        borderVisible: false,
        wickUpColor: UP,
        wickDownColor: DOWN,
      })
  }
}

/**
 * Chart workspace bergaya CoinMarketCap: toolbar atas (skala, tipe chart,
 * undo/redo, indicators, timeframe), sidebar drawing tools di kiri, dan
 * legend OHLC yang mengikuti crosshair.
 */
export function TradingViewChart({
  data,
  timeframes,
  timeframe,
  onTimeframeChange,
  resetKey,
  overlay,
  markers = NO_MARKERS,
  levels = NO_LEVELS,
  renderMarkerCard,
  toolbarExtra,
  infoBar,
}: TradingViewChartProps) {
  const { resolvedMode } = useTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const mainRef = useRef<ISeriesApi<SeriesType> | null>(null)
  const indicatorRef = useRef<Map<string, ISeriesApi<SeriesType>>>(new Map())
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  /** Data yang terakhir digambar, untuk memilih update() atau setData(). */
  const drawnRef = useRef<OHLCV[]>([])
  const primitiveRef = useRef<DrawingsPrimitive | null>(null)
  const draftRef = useRef<Drawing | null>(null)
  const hasFitContent = useRef(false)

  const [chartType, setChartType] = useState<ChartType>("candles")
  const [scaleMode, setScaleMode] = useState<ScaleMode>("price")
  const [indicators, setIndicators] = useState<IndicatorId[]>(["volume"])
  const [settings, setSettings] = useState<ChartSettings>({ grid: true, priceLine: true })
  const [tool, setTool] = useState<DrawingTool>("cursor")
  const [magnet, setMagnet] = useState(false)
  const [drawingsVisible, setDrawingsVisible] = useState(true)
  const [history, setHistory] = useState<History>(EMPTY_HISTORY)
  const [hoverTime, setHoverTime] = useState<number | null>(null)
  const [atRealtime, setAtRealtime] = useState(true)
  const [hoveredMarker, setHoveredMarker] = useState<MarkerAnchor | null>(null)
  const [pinnedMarker, setPinnedMarker] = useState<MarkerAnchor | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [drawingToolsOpen, setDrawingToolsOpen] = useState(false)

  const bars = useMemo<Bar[]>(() => {
    return data.map((d, i) => ({
      time: toChartTime(d.time),
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
      volume: d.volume,
      prevClose: i > 0 ? data[i - 1].close : d.open,
    }))
  }, [data])

  const barByTime = useMemo(
    () => new Map(bars.map((b) => [b.time as number, b])),
    [bars]
  )

  const lines = useMemo(() => {
    const bb = bollinger(bars)
    return {
      ma20: sma(bars, 20),
      ema9: ema(bars, 9),
      ema21: ema(bars, 21),
      ema50: ema(bars, 50),
      ema200: ema(bars, 200),
      bbUpper: bb.upper,
      bbMiddle: bb.middle,
      bbLower: bb.lower,
    }
  }, [bars])

  const precision = precisionFor(bars.at(-1)?.close ?? 1)
  const formatPrice = useMemo(
    () => (p: number) =>
      p.toLocaleString("en-US", {
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
      }),
    [precision]
  )

  // Ref untuk dibaca dari event handler chart (subscribe sekali saat mount).
  const live = useRef({ tool, magnet, barByTime, barCount: bars.length })
  live.current = { tool, magnet, barByTime, barCount: bars.length }

  const pushDrawing = (d: Drawing) => {
    setHistory((h) => ({ past: [...h.past, h.present], present: [...h.present, d], future: [] }))
    setTool("cursor")
  }
  const pushDrawingRef = useRef(pushDrawing)
  pushDrawingRef.current = pushDrawing

  // ── Chart lifecycle ────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return

    const theme = themeOptions(resolvedMode, settings.grid)
    const chart = createChart(containerRef.current, {
      ...theme,
      autoSize: true,
      crosshair: { mode: CrosshairMode.Normal },
      // Sentuhan: geser horizontal = scroll chart, geser vertikal = scroll
      // halaman (kecuali layar penuh, lihat efek di bawah). Pinch tetap zoom.
      handleScroll: { vertTouchDrag: false },
      timeScale: {
        ...theme.timeScale,
        timeVisible: true,
        secondsVisible: false,
      },
    })
    chartRef.current = chart
    primitiveRef.current ??= new DrawingsPrimitive(drawingStyle(resolvedMode))
    const primitive = primitiveRef.current

    const snap = (time: Time, price: number) => {
      const bar = live.current.barByTime.get(time as number)
      if (!live.current.magnet || !bar) return price
      return [bar.open, bar.high, bar.low, bar.close].reduce((best, v) =>
        Math.abs(v - price) < Math.abs(best - price) ? v : best
      )
    }

    const pointFrom = (param: MouseEventParams<Time>) => {
      const series = mainRef.current
      if (!series || !param.point || param.time === undefined) return null
      const price = series.coordinateToPrice(param.point.y)
      return price === null ? null : { time: param.time, price: snap(param.time, price) }
    }

    const markerAt = (param: MouseEventParams<Time>): MarkerAnchor | null => {
      const info = param.hoveredInfo
      const id = info?.objectKind === "series-marker" ? info.objectId : undefined
      return typeof id === "string" && param.point
        ? { id, x: param.point.x, y: param.point.y }
        : null
    }

    const onClick = (param: MouseEventParams<Time>) => {
      const kind = live.current.tool
      if (kind === "cursor") {
        setPinnedMarker(markerAt(param))
        return
      }
      const point = pointFrom(param)
      if (!point) return

      const draft = draftRef.current
      if (draft) {
        draftRef.current = null
        primitive.update({ draft: null })
        pushDrawingRef.current({ ...draft, points: [draft.points[0], point] })
      } else if (DRAWING_POINTS[kind] === 1) {
        pushDrawingRef.current({ id: newId(), kind, points: [point] })
      } else {
        draftRef.current = { id: newId(), kind, points: [point, point] }
        primitive.update({ draft: draftRef.current })
      }
    }

    const onMove = (param: MouseEventParams<Time>) => {
      setHoverTime(param.time === undefined ? null : (param.time as number))
      const marker = live.current.tool === "cursor" ? markerAt(param) : null
      // Kartu tetap di posisi pertama supaya tidak bergetar mengikuti kursor.
      setHoveredMarker((prev) => (prev?.id === marker?.id ? prev : marker))
      const draft = draftRef.current
      const point = draft && pointFrom(param)
      if (!draft || !point) return
      draftRef.current = { ...draft, points: [draft.points[0], point] }
      primitive.update({ draft: draftRef.current })
    }

    // Saat tab lain dibuka, panel chart disembunyikan (display: none) dan
    // lebar chart jadi 0 — time scale bisa menggeser/menjepit zoom. Simpan
    // range terakhir selagi terlihat, lalu pulihkan saat chart tampil lagi.
    const container = containerRef.current
    let savedRange: { from: number; to: number } | null = null
    let wasHidden = false
    let restoreFrame = 0

    const onRange = (range: { from: number; to: number } | null) => {
      if (container.clientWidth > 0 && !wasHidden) savedRange = range
      setAtRealtime(!range || range.to >= live.current.barCount - 2)
    }

    const visibility = new ResizeObserver(() => {
      const hidden = container.clientWidth === 0
      if (hidden) {
        wasHidden = true
        return
      }
      if (!wasHidden) return
      cancelAnimationFrame(restoreFrame)
      // Tunggu autoSize chart menyesuaikan lebar dulu, baru pulihkan zoom.
      restoreFrame = requestAnimationFrame(() => {
        wasHidden = false
        if (savedRange) chart.timeScale().setVisibleLogicalRange(savedRange)
      })
    })
    visibility.observe(container)

    chart.subscribeClick(onClick)
    chart.subscribeCrosshairMove(onMove)
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange)

    return () => {
      visibility.disconnect()
      cancelAnimationFrame(restoreFrame)
      chartRef.current = null
      mainRef.current = null
      markersRef.current = null
      indicatorRef.current.clear()
      chart.remove()
    }
    // Theme/grid changes are applied in place below; recreating would lose zoom.
  }, [])

  // ── Layar penuh ────────────────────────────────────────────────────
  useEffect(() => {
    chartRef.current?.applyOptions({ handleScroll: { vertTouchDrag: fullscreen } })
    if (!fullscreen) return
    // Kartu glass memakai backdrop-filter, yang membuat `position: fixed`
    // relatif ke kartu, bukan viewport — dinonaktifkan selama layar penuh.
    const root = document.documentElement
    root.dataset.chartFullscreen = ""
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => {
      delete root.dataset.chartFullscreen
      window.removeEventListener("keydown", onKey)
    }
  }, [fullscreen])

  useEffect(() => {
    chartRef.current?.applyOptions(themeOptions(resolvedMode, settings.grid))
    primitiveRef.current?.update({ style: drawingStyle(resolvedMode) })
  }, [resolvedMode, settings.grid])

  // ── Main series (recreated when chart type changes) ─────────────────
  useEffect(() => {
    const chart = chartRef.current
    const primitive = primitiveRef.current
    if (!chart || !primitive) return

    const series = addMainSeries(chart, chartType)
    series.attachPrimitive(primitive)
    mainRef.current = series
    syncMain()
    markersRef.current = createSeriesMarkers(series, [], { zOrder: "top" })

    return () => {
      if (chartRef.current !== chart) return
      markersRef.current?.detach()
      markersRef.current = null
      series.detachPrimitive(primitive)
      chart.removeSeries(series)
      mainRef.current = null
    }
  }, [chartType])

  useEffect(() => {
    mainRef.current?.applyOptions({
      priceLineVisible: settings.priceLine,
      priceFormat: { type: "price", precision, minMove: 10 ** -precision },
    })
    primitiveRef.current?.update({ formatPrice })
  }, [settings.priceLine, precision, formatPrice, chartType])

  useEffect(() => {
    chartRef.current?.priceScale("right").applyOptions({ mode: SCALE_MODES[scaleMode] })
  }, [scaleMode])

  // ── Indicator series ───────────────────────────────────────────────
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const created = indicatorRef.current
    const color = (id: IndicatorId) => INDICATOR_COLOR[id]
    const line = (key: string, c: string, dashed = false) =>
      created.set(
        key,
        chart.addSeries(LineSeries, {
          color: c,
          lineWidth: 1,
          lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        })
      )

    if (indicators.includes("ma20")) line("ma20", color("ma20"))
    if (indicators.includes("ema50")) line("ema50", color("ema50"))
    if (indicators.includes("bb")) {
      line("bbUpper", color("bb"))
      line("bbMiddle", color("bb"), true)
      line("bbLower", color("bb"))
    }
    const hasVolume = indicators.includes("volume")
    if (hasVolume) {
      created.set(
        "volume",
        chart.addSeries(HistogramSeries, {
          priceScaleId: "volume",
          priceFormat: { type: "volume" },
          priceLineVisible: false,
          lastValueVisible: false,
        })
      )
      chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
    }
    chart.priceScale("right").applyOptions({
      scaleMargins: { top: 0.1, bottom: hasVolume ? 0.22 : 0.08 },
    })
    syncIndicators()

    return () => {
      if (chartRef.current !== chart) return
      for (const s of created.values()) chart.removeSeries(s)
      created.clear()
    }
  }, [indicators])

  // ── Data ───────────────────────────────────────────────────────────
  const mainPoint = ({ time, open, high, low, close }: Bar) =>
    chartType === "candles"
      ? { time, open, high, low, close }
      : { time, value: close }

  const volumePoint = (b: Bar) => ({
    time: b.time,
    value: b.volume,
    color: b.close >= b.open ? "rgba(22,199,132,0.4)" : "rgba(234,57,67,0.4)",
  })

  function syncMain() {
    mainRef.current?.setData(bars.map(mainPoint))
  }

  function syncIndicators() {
    for (const [key, series] of indicatorRef.current) {
      if (key === "volume") {
        series.setData(bars.map(volumePoint))
      } else {
        series.setData(lines[key as keyof typeof lines])
      }
    }
  }

  /** Tick realtime: hanya candle terakhir yang berubah, jadi cukup update(). */
  function updateLast() {
    const last = bars[bars.length - 1]
    mainRef.current?.update(mainPoint(last))
    for (const [key, series] of indicatorRef.current) {
      const point =
        key === "volume"
          ? volumePoint(last)
          : lines[key as keyof typeof lines].at(-1)
      if (point) series.update(point)
    }
  }

  useEffect(() => {
    const drawn = drawnRef.current
    drawnRef.current = data
    const grown = data.length - drawn.length
    const onlyLastChanged =
      drawn.length > 1 &&
      (grown === 0 || grown === 1) &&
      data.slice(0, -1).every((c, i) => c === drawn[i])
    if (onlyLastChanged) updateLast()
    else {
      syncMain()
      syncIndicators()
    }
    if (bars.length === 0) {
      hasFitContent.current = false
      return
    }
    if (!hasFitContent.current) {
      const timeScale = chartRef.current?.timeScale()
      if (bars.length > INITIAL_BARS) {
        timeScale?.setVisibleLogicalRange({
          from: bars.length - INITIAL_BARS,
          to: bars.length + 2,
        })
      } else {
        timeScale?.fitContent()
      }
      hasFitContent.current = true
    }
  }, [bars, lines])

  // ── Signal markers & levels ────────────────────────────────────────
  const firstTime = bars.at(0)?.time
  useEffect(() => {
    markersRef.current?.setMarkers(
      toSeriesMarkers(markers, toChartTime, (t) => barByTime.has(t as number))
    )
    // barByTime berubah tiap tick; panah cukup disusun ulang saat candle bergeser.
  }, [markers, chartType, firstTime, bars.length])

  useEffect(() => {
    const series = mainRef.current
    if (!series) return
    const created = levels.map((l) =>
      series.createPriceLine({
        price: l.price,
        color: levelColor(l.tone),
        lineWidth: 1,
        lineStyle: l.solid ? LineStyle.Solid : LineStyle.Dashed,
        axisLabelVisible: true,
        title: l.label,
      })
    )
    return () => {
      // Series yang sudah dihapus membawa garisnya sendiri.
      if (mainRef.current !== series) return
      for (const line of created) series.removePriceLine(line)
    }
  }, [levels, chartType])

  // ── Drawings ───────────────────────────────────────────────────────
  useEffect(() => {
    primitiveRef.current?.update({ drawings: history.present, visible: drawingsVisible })
  }, [history.present, drawingsVisible])

  useEffect(() => {
    // Ganti tool = batalkan drawing yang belum selesai.
    draftRef.current = null
    primitiveRef.current?.update({ draft: null })
  }, [tool])

  useEffect(() => {
    if (tool === "cursor") return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTool("cursor")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [tool])

  const prevResetKey = useRef(resetKey)
  useEffect(() => {
    if (prevResetKey.current === resetKey) return
    prevResetKey.current = resetKey
    setHistory(EMPTY_HISTORY)
    setTool("cursor")
    setHoveredMarker(null)
    setPinnedMarker(null)
    hasFitContent.current = false
  }, [resetKey])

  const undo = () =>
    setHistory((h) =>
      h.past.length === 0
        ? h
        : { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
    )
  const redo = () =>
    setHistory((h) =>
      h.future.length === 0
        ? h
        : { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
    )
  const clearDrawings = () =>
    setHistory((h) => ({ past: [...h.past, h.present], present: [], future: [] }))

  const zoom = (direction: "in" | "out") => {
    const ts = chartRef.current?.timeScale()
    const range = ts?.getVisibleLogicalRange()
    if (!ts || !range) return
    const span = (range.to - range.from) * (direction === "in" ? 0.75 : 1.33)
    ts.setVisibleLogicalRange({ from: range.to - Math.max(span, 5), to: range.to })
  }

  // ── Legend ─────────────────────────────────────────────────────────
  const bar = (hoverTime !== null ? barByTime.get(hoverTime) : undefined) ?? bars.at(-1)
  const valueAt = (series: LineData[]) =>
    bar ? series.find((p) => p.time === bar.time)?.value : undefined
  const change = bar ? bar.close - bar.prevClose : 0
  const changePct = bar && bar.prevClose !== 0 ? (change / bar.prevClose) * 100 : 0
  const tone = change >= 0 ? "text-[#16c784]" : "text-[#ea3943]"
  const legendLines = [
    indicators.includes("ma20") && { label: "MA 20", color: INDICATOR_COLOR.ma20, value: valueAt(lines.ma20) },
    ...(["ema9", "ema21", "ema50", "ema200"] as const).map(
      (id) => indicators.includes(id) && { label: `EMA ${id.slice(3)}`, color: INDICATOR_COLOR[id], value: valueAt(lines[id]) }
    ),
    indicators.includes("bb") && {
      label: "BB 20 2",
      color: INDICATOR_COLOR.bb,
      value: valueAt(lines.bbMiddle),
      extra: [valueAt(lines.bbUpper), valueAt(lines.bbLower)],
    },
  ].filter(Boolean) as { label: string; color: string; value?: number; extra?: (number | undefined)[] }[]

  const activeMarker = pinnedMarker ?? hoveredMarker
  const markerCard = activeMarker && renderMarkerCard?.(activeMarker.id)
  const chartWidth = containerRef.current?.clientWidth ?? 0
  const narrow = chartWidth > 0 && chartWidth < NARROW_CHART_PX

  return (
    <div
      className={cn(
        // @container: toolbar menyesuaikan lebar chart, bukan lebar layar.
        "@container flex h-full w-full flex-col",
        fullscreen
          ? "fixed inset-0 z-50 bg-background pt-safe ps-safe pe-safe pb-safe"
          : "min-h-[360px] sm:min-h-[460px]"
      )}
    >
      <ChartTopToolbar
        scaleMode={scaleMode}
        onScaleModeChange={setScaleMode}
        chartType={chartType}
        onChartTypeChange={setChartType}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={undo}
        onRedo={redo}
        indicators={indicators}
        onIndicatorsChange={setIndicators}
        settings={settings}
        onSettingsChange={setSettings}
        timeframes={timeframes}
        timeframe={timeframe}
        onTimeframeChange={onTimeframeChange}
        extra={toolbarExtra}
        fullscreen={fullscreen}
        onFullscreenChange={setFullscreen}
        drawingToolsOpen={drawingToolsOpen}
        onDrawingToolsOpenChange={setDrawingToolsOpen}
      />
      {infoBar}

      <div className="flex min-h-0 flex-1 border-t">
        <ChartDrawingToolbar
          tool={tool}
          onToolChange={setTool}
          magnet={magnet}
          onMagnetChange={setMagnet}
          drawingsVisible={drawingsVisible}
          onDrawingsVisibleChange={setDrawingsVisible}
          hasDrawings={history.present.length > 0}
          onClearDrawings={clearDrawings}
          onZoom={zoom}
          // Mobile: lebar layar dipakai chart; tools muncul lewat tombol di toolbar.
          className={drawingToolsOpen ? undefined : "max-sm:hidden"}
        />

        <div className="relative min-w-0 flex-1">
          <div ref={containerRef} className="absolute inset-0" />

          {bar && (
            <div className="pointer-events-none absolute start-2 top-1.5 z-10 flex flex-col gap-0.5 font-mono text-[11px] sm:text-xs">
              <div className="flex flex-wrap items-center gap-x-2">
                {(["open", "high", "low", "close"] as const).map((k) => (
                  <span key={k} className="text-muted-foreground">
                    {k[0].toUpperCase()}
                    <span className={cn("ms-0.5", tone)}>{formatPrice(bar[k])}</span>
                  </span>
                ))}
                <span className={tone}>
                  {change >= 0 ? "+" : ""}
                  {formatPrice(change)} ({change >= 0 ? "+" : ""}
                  {changePct.toFixed(2)}%)
                </span>
              </div>
              {indicators.includes("volume") && (
                <span className="text-muted-foreground">
                  Vol <span className={tone}>{formatVolume(bar.volume)}</span>
                </span>
              )}
              {legendLines.map((l) => (
                <span key={l.label} className="text-muted-foreground">
                  {l.label}{" "}
                  <span style={{ color: l.color }}>
                    {[l.value, ...(l.extra ?? [])]
                      .map((v) => (v === undefined ? "—" : formatPrice(v)))
                      .join("  ")}
                  </span>
                </span>
              ))}
            </div>
          )}

          {!atRealtime && bars.length > 0 && (
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label="Scroll ke candle terbaru"
              className="absolute end-20 bottom-10 z-10 shadow-md"
              onClick={() => chartRef.current?.timeScale().scrollToRealTime()}
            >
              <ChevronsRight />
            </Button>
          )}

          {markerCard && (
            <div
              className={cn(
                "absolute z-20 overflow-y-auto overscroll-contain rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10",
                // Chart sempit: ditambatkan ke bawah selebar chart (seperti sheet).
                narrow
                  ? "inset-x-2 bottom-2 max-h-[60%]"
                  : "top-2 max-h-[calc(100%-1rem)] w-72 max-w-[calc(100%-1rem)]",
                !pinnedMarker && "pointer-events-none"
              )}
              // Di sisi seberang panah supaya candle-nya tetap terlihat.
              style={
                narrow
                  ? undefined
                  : activeMarker.x > chartWidth / 2
                    ? { left: 8 }
                    : { right: 72 }
              }
            >
              {pinnedMarker && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Tutup detail sinyal"
                  className="absolute end-1 top-1"
                  onClick={() => setPinnedMarker(null)}
                >
                  <X />
                </Button>
              )}
              {markerCard}
            </div>
          )}

          {overlay && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-card/70">
              {overlay}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
