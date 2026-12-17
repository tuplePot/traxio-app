import type { SeriesMarker, Time } from "lightweight-charts"

/** Penanda di chart. Chart tidak tahu strategi di baliknya. */
export interface ChartMarker {
  id: string
  /** Waktu buka candle dalam ms (belum digeser ke zona lokal). */
  time: number
  direction: "up" | "down"
  label: string
  /** Candle belum close — digambar redup karena masih bisa batal. */
  preview?: boolean
  /** "arrow" = sinyal (bawaan), "circle" = hasil/keluar, "square" = peringatan. */
  shape?: "arrow" | "circle" | "square"
  /** Warna; bawaan mengikuti arah. */
  tone?: "up" | "down" | "neutral" | "warn"
  /** Belum tervalidasi / hanya analisis — digambar redup & kecil. */
  muted?: boolean
  /** Sinyal kuat (STRONG BUY / STRONG SELL) digambar lebih besar. */
  strong?: boolean
}

/** Garis harga horizontal, mis. stop loss. */
export interface ChartLevel {
  price: number
  label: string
  tone: "up" | "down" | "neutral" | "warn"
  /** Garis putus-putus (bawaan) atau solid. */
  solid?: boolean
}

const COLORS = {
  up: "#16c784",
  down: "#ea3943",
  neutral: "#94a3b8",
  warn: "#f59e0b",
} as const
const FADED = {
  up: "rgba(22,199,132,0.45)",
  down: "rgba(234,57,67,0.45)",
  neutral: "rgba(148,163,184,0.5)",
  warn: "rgba(245,158,11,0.5)",
} as const

export const levelColor = (tone: ChartLevel["tone"]) => COLORS[tone]

const SHAPE = {
  arrow: { up: "arrowUp", down: "arrowDown" },
  circle: { up: "circle", down: "circle" },
  square: { up: "square", down: "square" },
} as const

/** Naik = di bawah candle, turun = di atas candle. */
export function toSeriesMarkers(
  markers: ChartMarker[],
  toChartTime: (ms: number) => Time,
  hasBar: (time: Time) => boolean
): SeriesMarker<Time>[] {
  return markers
    .map((m): SeriesMarker<Time> => {
      const tone = m.tone ?? m.direction
      const shape = m.shape ?? "arrow"
      return {
        id: m.id,
        time: toChartTime(m.time),
        position: m.direction === "up" ? "belowBar" : "aboveBar",
        shape: SHAPE[shape][m.direction],
        color: (m.preview || m.muted ? FADED : COLORS)[tone],
        text: m.label,
        size: shape !== "arrow" ? 1 : m.muted ? 1 : m.strong ? 3 : 2,
      }
    })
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
