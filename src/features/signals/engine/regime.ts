import type { AssetProfile } from "./profiles"
import { isNum } from "./primitives"
import { recentEvent } from "./structure"
import type {
  Bias,
  IndicatorSnapshot,
  Regime,
  SetupFlag,
  StructureSnapshot,
  TrendRegime,
  VolatilityRegime,
} from "./types"

/** ADX di bawah ini = tidak ada tren berarti. */
export const ADX_TREND = 20
export const ADX_STRONG = 25
export const ER_TREND = 0.3

/**
 * Rezim pasar dalam tiga dimensi yang bisa muncul bersamaan: tren, volatilitas,
 * dan bendera setup — plus daftar alasan abnormal.
 */
export function detectTrend(
  s: IndicatorSnapshot,
  structure: Pick<StructureSnapshot, "trend" | "swingBias">
): { trend: TrendRegime; direction: Bias } {
  const { close, emaFast, emaMid, emaSlow, adx, plusDi, minusDi, er } = s
  if (!isNum(emaFast) || !isNum(emaMid))
    return { trend: "SIDEWAYS", direction: 0 }
  const trending = (isNum(adx) && adx >= ADX_TREND) || (isNum(er) && er >= ER_TREND)
  const strongAdx = isNum(adx) && adx >= ADX_STRONG

  const up = emaFast > emaMid && close > emaMid && structure.trend !== -1
  const down = emaFast < emaMid && close < emaMid && structure.trend !== 1
  if (up && trending) {
    const slowOk = !isNum(emaSlow) || (close > emaSlow && emaMid > emaSlow)
    const strong = strongAdx && plusDi > minusDi && slowOk && structure.swingBias !== -1
    return { trend: strong ? "STRONG_UPTREND" : "UPTREND", direction: 1 }
  }
  if (down && trending) {
    const slowOk = !isNum(emaSlow) || (close < emaSlow && emaMid < emaSlow)
    const strong = strongAdx && minusDi > plusDi && slowOk && structure.swingBias !== 1
    return { trend: strong ? "STRONG_DOWNTREND" : "DOWNTREND", direction: -1 }
  }
  return { trend: "SIDEWAYS", direction: 0 }
}

export function detectVolatility(s: IndicatorSnapshot): VolatilityRegime {
  if (!isNum(s.atrRank)) return "NORMAL"
  if (s.atrRank >= 0.97 && isNum(s.rangeAtr) && s.rangeAtr >= 2.5) return "EXTREME"
  if (s.atrRank >= 0.85) return "HIGH"
  if (s.atrRank <= 0.15) return "LOW"
  return "NORMAL"
}

export function detectRegime(
  s: IndicatorSnapshot,
  structure: StructureSnapshot,
  prevClose: number | null,
  profile: AssetProfile
): Regime {
  const { trend, direction } = detectTrend(s, structure)
  const volatility = detectVolatility(s)

  const flags: SetupFlag[] = []
  if (isNum(s.bbWidthRank) && s.bbWidthRank <= 0.2 && isNum(s.er) && s.er < ER_TREND)
    flags.push("CONSOLIDATION")
  const nearEdge =
    (isNum(s.donHigh) && s.close >= s.donHigh - 0.5 * s.atr) ||
    (isNum(s.donLow) && s.close <= s.donLow + 0.5 * s.atr)
  if ((s.squeezeBars >= 3 || (isNum(s.bbWidthRank) && s.bbWidthRank <= 0.1)) && nearEdge)
    flags.push("POTENTIAL_BREAKOUT")
  const against = (side: 1 | -1) =>
    recentEvent(structure, "CHOCH", side, 5) !== null ||
    recentEvent(structure, "SWEEP", side, 3) !== null ||
    structure.divergence === side
  if ((direction <= 0 && against(1)) || (direction >= 0 && against(-1)))
    flags.push("POTENTIAL_REVERSAL")

  const abnormal: string[] = []
  const a = profile.abnormal
  if (isNum(s.rangeAtr) && s.rangeAtr >= a.rangeAtr)
    abnormal.push(`Rentang candle ${s.rangeAtr.toFixed(1)}× ATR`)
  if (Math.abs(s.gapAtr) >= a.gapAtr)
    abnormal.push(`Gap ${s.gapAtr.toFixed(1)}× ATR dari close sebelumnya`)
  if (s.rvol >= a.rvol) abnormal.push(`Volume ${s.rvol.toFixed(0)}× rata-rata`)
  if (prevClose && prevClose > 0) {
    const move = (Math.abs(s.close / prevClose - 1) * 100)
    if (move >= a.movePct) abnormal.push(`Harga bergerak ${move.toFixed(0)}% dalam satu candle`)
  }
  if (s.zeroVolumeShare >= 0.3)
    abnormal.push(`${Math.round(s.zeroVolumeShare * 100)}% candle terakhir tanpa volume`)

  return { trend, direction, volatility, flags, abnormal }
}

export const TREND_LABEL: Record<TrendRegime, string> = {
  STRONG_UPTREND: "Uptrend kuat",
  UPTREND: "Uptrend",
  SIDEWAYS: "Sideways",
  DOWNTREND: "Downtrend",
  STRONG_DOWNTREND: "Downtrend kuat",
}

export const VOLATILITY_LABEL: Record<VolatilityRegime, string> = {
  LOW: "Rendah",
  NORMAL: "Normal",
  HIGH: "Tinggi",
  EXTREME: "Ekstrem",
}

export const FLAG_LABEL: Record<SetupFlag, string> = {
  CONSOLIDATION: "Konsolidasi",
  POTENTIAL_BREAKOUT: "Calon breakout",
  POTENTIAL_REVERSAL: "Calon pembalikan",
}

/** Nilai −1..1 untuk skor timeframe besar. */
export function trendValue(trend: TrendRegime | null | undefined): number {
  switch (trend) {
    case "STRONG_UPTREND":
      return 1
    case "UPTREND":
      return 0.7
    case "DOWNTREND":
      return -0.7
    case "STRONG_DOWNTREND":
      return -1
    default:
      return 0
  }
}
