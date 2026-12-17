import { useEffect, useRef } from "react"
import {
  AreaSeries,
  BaselineSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
} from "lightweight-charts"
import type { IChartApi, Time } from "lightweight-charts"
import { useTheme } from "@/lib/theme-context"
import { cn } from "@/lib/utils"

export interface TimePoint {
  /** ms epoch. */
  time: number
  value: number
}

interface TimeSeriesChartProps {
  data: TimePoint[]
  /**
   * line = satu garis, area = isi di bawah garis (mis. drawdown),
   * baseline = hijau di atas / merah di bawah `baseline` (mis. ekuitas vs modal awal),
   * histogram = batang naik/turun (mis. PnL harian).
   */
  kind: "line" | "area" | "baseline" | "histogram"
  baseline?: number
  height?: number
  /** Format angka di sumbu & crosshair. */
  format?: (v: number) => string
  className?: string
  /** Satu titik per hari → sumbu tanpa jam. */
  daily?: boolean
}

const UP = "#16c784"
const DOWN = "#ea3943"
const LINE = "#3861fb"

const toTime = (ms: number) => (ms / 1000 - new Date().getTimezoneOffset() * 60) as Time

/**
 * Grafik deret waktu satu seri (lightweight-charts). Crosshair + label harga
 * bawaan chart menjadi lapisan hover. Satu sumbu Y saja.
 */
export function TimeSeriesChart({ data, kind, baseline = 0, height = 220, format, className, daily }: TimeSeriesChartProps) {
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const { resolvedMode } = useTheme()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const dark = resolvedMode === "dark"
    const text = dark ? "#888888" : "#64748b"
    const grid = dark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.06)"
    const border = dark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.12)"
    const chart = createChart(el, {
      height,
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: text, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: border },
      timeScale: { borderColor: border, timeVisible: !daily, secondsVisible: false },
      crosshair: { mode: CrosshairMode.Magnet },
      localization: format ? { priceFormatter: format } : undefined,
      handleScroll: { vertTouchDrag: false },
    })
    chartRef.current = chart
    // Satu titik per waktu, urut naik (syarat lightweight-charts).
    const seen = new Map<number, number>()
    for (const p of data) if (Number.isFinite(p.value)) seen.set(Math.floor(toTime(p.time) as number), p.value)
    const points = [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t as Time, value: v }))

    if (kind === "histogram") {
      const s = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false })
      s.setData(points.map((p) => ({ ...p, color: p.value >= 0 ? UP : DOWN })))
    } else if (kind === "baseline") {
      const s = chart.addSeries(BaselineSeries, {
        baseValue: { type: "price", price: baseline },
        topLineColor: UP,
        topFillColor1: "rgba(22,199,132,0.22)",
        topFillColor2: "rgba(22,199,132,0.02)",
        bottomLineColor: DOWN,
        bottomFillColor1: "rgba(234,57,67,0.02)",
        bottomFillColor2: "rgba(234,57,67,0.22)",
        lineWidth: 2,
        priceLineVisible: false,
      })
      s.setData(points)
    } else if (kind === "area") {
      const s = chart.addSeries(AreaSeries, {
        lineColor: DOWN,
        topColor: "rgba(234,57,67,0.04)",
        bottomColor: "rgba(234,57,67,0.25)",
        lineWidth: 2,
        priceLineVisible: false,
        invertFilledArea: true,
      })
      s.setData(points)
    } else {
      const s = chart.addSeries(LineSeries, { color: LINE, lineWidth: 2, priceLineVisible: false })
      s.setData(points)
    }
    chart.timeScale().fitContent()
    return () => {
      chart.remove()
      chartRef.current = null
    }
  }, [data, kind, baseline, height, resolvedMode, format, daily])

  return <div ref={ref} className={cn("w-full", className)} style={{ height }} />
}
