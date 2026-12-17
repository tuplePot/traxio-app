import type { LineData, Time } from "lightweight-charts"

export type IndicatorId = "ma20" | "ema9" | "ema21" | "ema50" | "ema200" | "bb" | "volume"

export const INDICATORS: { id: IndicatorId; label: string; color: string }[] = [
  { id: "ma20", label: "MA 20", color: "#f7a600" },
  { id: "ema9", label: "EMA 9", color: "#22d3ee" },
  { id: "ema21", label: "EMA 21", color: "#e879f9" },
  { id: "ema50", label: "EMA 50", color: "#3861fb" },
  { id: "ema200", label: "EMA 200", color: "#f43f5e" },
  { id: "bb", label: "Bollinger Bands 20, 2", color: "#a855f7" },
  { id: "volume", label: "Volume", color: "#64748b" },
]

interface Point {
  time: Time
  close: number
}

export function sma(points: Point[], period: number): LineData[] {
  const out: LineData[] = []
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    sum += points[i].close
    if (i >= period) sum -= points[i - period].close
    if (i >= period - 1) out.push({ time: points[i].time, value: sum / period })
  }
  return out
}

export function ema(points: Point[], period: number): LineData[] {
  const out: LineData[] = []
  if (points.length < period) return out
  const k = 2 / (period + 1)
  let prev = points.slice(0, period).reduce((s, p) => s + p.close, 0) / period
  out.push({ time: points[period - 1].time, value: prev })
  for (let i = period; i < points.length; i++) {
    prev = points[i].close * k + prev * (1 - k)
    out.push({ time: points[i].time, value: prev })
  }
  return out
}

export function bollinger(points: Point[], period = 20, mult = 2) {
  const upper: LineData[] = []
  const middle: LineData[] = []
  const lower: LineData[] = []
  for (let i = period - 1; i < points.length; i++) {
    const window = points.slice(i - period + 1, i + 1)
    const mean = window.reduce((s, p) => s + p.close, 0) / period
    const sd = Math.sqrt(
      window.reduce((s, p) => s + (p.close - mean) ** 2, 0) / period
    )
    const time = points[i].time
    upper.push({ time, value: mean + mult * sd })
    middle.push({ time, value: mean })
    lower.push({ time, value: mean - mult * sd })
  }
  return { upper, middle, lower }
}
