import type { MarketInterval } from "@/types/market"
import type { Bias, TrendRegime } from "./types"

/**
 * Bias keseluruhan dari 8 timeframe. Bukan voting mayoritas dan bukan rata-rata
 * biasa: timeframe yang berdekatan sangat berkorelasi (1m & 5m hampir selalu
 * searah), jadi dirata-rata dulu per tingkatan, lalu tingkatan diberi bobot
 * hierarkis (timeframe besar lebih berat). Konflik antara tingkatan makro dan
 * swing memotong keyakinan setengah. Ini deskripsi keadaan, BUKAN ramalan.
 */

export interface TimeframeReading {
  interval: MarketInterval
  /** Skor arah 0–100; null = data tidak cukup. */
  directional: number | null
  trend: TrendRegime | null
  /** Data terlambat / tidak segar → tidak dipakai. */
  stale: boolean
}

export type TierId = "macro" | "swing" | "intraday" | "scalp"

export const TIERS: { id: TierId; label: string; intervals: MarketInterval[]; weight: number }[] = [
  { id: "macro", label: "Makro (1W, 1D)", intervals: ["1w", "1d"], weight: 0.4 },
  { id: "swing", label: "Swing (4H, 1H)", intervals: ["4h", "1h"], weight: 0.3 },
  { id: "intraday", label: "Intraday (30m, 15m)", intervals: ["30m", "15m"], weight: 0.2 },
  { id: "scalp", label: "Scalping (5m, 1m)", intervals: ["5m", "1m"], weight: 0.1 },
]

/** Deviasi (skor − 50) minimal agar satu tingkatan dianggap punya arah. */
export const TIER_THRESHOLD = 10
/** Deviasi gabungan minimal untuk bias bullish/bearish. */
export const BIAS_THRESHOLD = 8

export interface TierReading {
  id: TierId
  label: string
  /** Rata-rata (skor − 50) timeframe yang tersedia; null = tidak ada data. */
  deviation: number | null
  direction: Bias
  used: MarketInterval[]
}

export type Alignment = "ALIGNED_UP" | "ALIGNED_DOWN" | "MIXED" | "UNKNOWN"

export interface OverallBias {
  bias: Bias
  /** 0–100, 50 = netral. */
  score: number
  /** 0–100: seberapa jauh dari netral. */
  strength: number
  tiers: TierReading[]
  /** Kesepakatan makro & swing. */
  htfAlignment: Alignment
  /** Arah tingkatan scalping + intraday. */
  shortTermMomentum: Bias
  conflicts: string[]
  reasoning: string[]
  /** Bagian bobot yang punya data (0–1). */
  coverage: number
}

const dir = (dev: number | null, threshold = TIER_THRESHOLD): Bias =>
  dev === null ? 0 : dev >= threshold ? 1 : dev <= -threshold ? -1 : 0

const word = (b: Bias) => (b === 1 ? "bullish" : b === -1 ? "bearish" : "netral")

export function overallBias(readings: TimeframeReading[]): OverallBias {
  const byInterval = new Map(readings.map((r) => [r.interval, r]))
  const reasoning: string[] = []
  const conflicts: string[] = []
  const skipped = readings.filter((r) => r.stale && r.directional !== null).map((r) => r.interval)
  if (skipped.length) reasoning.push(`Diabaikan karena data tidak segar: ${skipped.join(", ")}`)

  const tiers: TierReading[] = TIERS.map((t) => {
    const used = t.intervals.filter((iv) => {
      const r = byInterval.get(iv)
      return r && r.directional !== null && !r.stale
    })
    const deviation = used.length
      ? used.reduce((a, iv) => a + (byInterval.get(iv)!.directional! - 50), 0) / used.length
      : null
    return { id: t.id, label: t.label, deviation, direction: dir(deviation), used }
  })

  let weight = 0
  let sum = 0
  TIERS.forEach((t, i) => {
    const d = tiers[i].deviation
    if (d === null) return
    weight += t.weight
    sum += t.weight * d
  })
  const coverage = weight
  let composite = weight > 0 ? sum / weight : 0

  const [macro, swing, intraday, scalp] = tiers
  if (macro.direction !== 0 && swing.direction !== 0 && macro.direction !== swing.direction) {
    composite *= 0.5
    conflicts.push(`Tren makro ${word(macro.direction)} tetapi swing ${word(swing.direction)} — keyakinan dipotong setengah`)
  }
  const shortDev =
    intraday.deviation !== null && scalp.deviation !== null
      ? (intraday.deviation * 2 + scalp.deviation) / 3
      : (intraday.deviation ?? scalp.deviation)
  const shortTermMomentum = dir(shortDev)
  const anchor = macro.direction !== 0 ? macro : swing
  if (shortTermMomentum !== 0 && anchor.direction !== 0 && shortTermMomentum !== anchor.direction)
    conflicts.push(
      `Momentum jangka pendek ${word(shortTermMomentum)} melawan tren ${anchor.id === "macro" ? "makro" : "swing"} ${word(anchor.direction)} (bisa koreksi sementara)`
    )

  const htfAlignment: Alignment =
    macro.deviation === null || swing.deviation === null
      ? "UNKNOWN"
      : macro.direction === 1 && swing.direction === 1
        ? "ALIGNED_UP"
        : macro.direction === -1 && swing.direction === -1
          ? "ALIGNED_DOWN"
          : "MIXED"

  if (coverage < 0.5) reasoning.push("Kurang dari separuh bobot timeframe punya data — bias kurang dapat diandalkan")
  for (const t of tiers)
    if (t.deviation !== null)
      reasoning.push(`${t.label}: ${word(t.direction)} (${t.deviation >= 0 ? "+" : ""}${t.deviation.toFixed(0)})`)

  const bias = coverage > 0 ? dir(composite, BIAS_THRESHOLD) : 0
  const score = Math.round(Math.max(0, Math.min(100, 50 + composite)))
  return {
    bias,
    score,
    strength: Math.round(Math.min(100, Math.abs(composite) * 2)),
    tiers,
    htfAlignment,
    shortTermMomentum,
    conflicts,
    reasoning,
    coverage,
  }
}

export const BIAS_LABEL: Record<string, string> = { "1": "Bullish", "0": "Netral", "-1": "Bearish" }

export const ALIGNMENT_LABEL: Record<Alignment, string> = {
  ALIGNED_UP: "Searah naik",
  ALIGNED_DOWN: "Searah turun",
  MIXED: "Campuran",
  UNKNOWN: "Data kurang",
}
