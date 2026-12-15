import type { SeriesMarker, Time } from "lightweight-charts"

/** Panah di chart. Chart tidak tahu strategi di baliknya. */
export interface ChartMarker {
  id: string
  /** Waktu buka candle dalam ms (belum digeser ke zona lokal). */
  time: number
  direction: "up" | "down"
  label: string
  /** Candle belum close — digambar redup karena masih bisa batal. */
  preview?: boolean
}

/** Garis harga horizontal, mis. stop loss. */
export interface ChartLevel {
  price: number
  label: string
  tone: "up" | "down" | "neutral"
}

const COLORS = {
  up: "#16c784",
  down: "#ea3943",
  neutral: "#94a3b8",
} as const
const PREVIEW_COLORS = {
  up: "rgba(22,199,132,0.45)",
  down: "rgba(234,57,67,0.45)",
} as const

export const levelColor = (tone: ChartLevel["tone"]) => COLORS[tone]

/** Naik = panah hijau di bawah candle, turun = panah merah di atas candle. */
export function toSeriesMarkers(
  markers: ChartMarker[],
  toChartTime: (ms: number) => Time,
  hasBar: (time: Time) => boolean
): SeriesMarker<Time>[] {
  return markers
    .map(
      (m): SeriesMarker<Time> => ({
        id: m.id,
        time: toChartTime(m.time),
        position: m.direction === "up" ? "belowBar" : "aboveBar",
        shape: m.direction === "up" ? "arrowUp" : "arrowDown",
        color: (m.preview ? PREVIEW_COLORS : COLORS)[m.direction],
        text: m.label,
        size: 2,
      })
    )
    .filter((m) => hasBar(m.time))
    .sort((a, b) => Number(a.time) - Number(b.time))
}

/** Jumlah desimal yang masuk akal untuk harga ini (koin kecil butuh lebih banyak). */
export function precisionFor(price: number) {
  const abs = Math.abs(price)
  if (abs >= 1) return 2
  if (abs >= 0.01) return 4
  if (abs >= 0.0001) return 6
  return 8
}
