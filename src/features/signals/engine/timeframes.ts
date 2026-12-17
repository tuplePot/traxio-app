import type { MarketInterval } from "@/types/market"
import type { IndicatorParams } from "./indicators"
import { DEFAULT_INDICATOR_PARAMS } from "./indicators"
import type { ContextInterval } from "./types"

/**
 * Parameter per timeframe. Indikator inti sengaja sama di semua timeframe:
 * uji sensitivitas di data latih (docs/BACKTESTING.md bagian "Sensitivitas")
 * tidak menunjukkan perbedaan berarti antar periode EMA/Donchian, jadi beda
 * per timeframe hanya pada kekuatan pivot, umur sinyal, dan jeda.
 */
export interface TimeframeProfile {
  interval: MarketInterval
  useCase: string
  confirmation: ContextInterval | null
  major: ContextInterval | null
  indicators: IndicatorParams
  /** Candle di kanan pivot sebelum swing dianggap terkonfirmasi. */
  pivotStrength: number
  /** Candle setelah konfirmasi di mana entry masih berlaku. */
  expiryBars: number
  /** Jeda minimal antar sinyal searah. */
  cooldownBars: number
  /** Jeda minimal sebelum sinyal berlawanan arah. */
  flipGuardBars: number
  horizon: string
}

const base = (
  interval: MarketInterval,
  useCase: string,
  confirmation: ContextInterval | null,
  major: ContextInterval | null,
  rest: Omit<TimeframeProfile, "interval" | "useCase" | "confirmation" | "major" | "indicators"> & {
    indicators?: Partial<IndicatorParams>
  }
): TimeframeProfile => ({
  interval,
  useCase,
  confirmation,
  major,
  ...rest,
  indicators: { ...DEFAULT_INDICATOR_PARAMS, ...rest.indicators },
})

export const TIMEFRAMES: Record<MarketInterval, TimeframeProfile> = {
  "1m": base("1m", "Scalping", "5m", "15m", {
    pivotStrength: 5,
    expiryBars: 3,
    cooldownBars: 15,
    flipGuardBars: 30,
    horizon: "beberapa menit – 1 jam",
  }),
  "5m": base("5m", "Scalping jangka pendek", "15m", "1h", {
    pivotStrength: 4,
    expiryBars: 3,
    cooldownBars: 12,
    flipGuardBars: 24,
    horizon: "30 menit – beberapa jam",
  }),
  "15m": base("15m", "Intraday", "1h", "4h", {
    pivotStrength: 3,
    expiryBars: 3,
    cooldownBars: 10,
    flipGuardBars: 20,
    horizon: "beberapa jam",
  }),
  "30m": base("30m", "Tren intraday", "1h", "4h", {
    pivotStrength: 3,
    expiryBars: 3,
    cooldownBars: 8,
    flipGuardBars: 16,
    horizon: "beberapa jam – 1 hari",
  }),
  "1h": base("1h", "Swing jangka pendek", "4h", "1d", {
    pivotStrength: 3,
    expiryBars: 3,
    cooldownBars: 6,
    flipGuardBars: 12,
    horizon: "1 – 5 hari",
  }),
  "4h": base("4h", "Swing", "1d", "1w", {
    pivotStrength: 3,
    expiryBars: 2,
    cooldownBars: 5,
    flipGuardBars: 10,
    horizon: "beberapa hari – beberapa minggu",
  }),
  "1d": base("1d", "Position", "1w", "1M", {
    pivotStrength: 3,
    expiryBars: 2,
    cooldownBars: 5,
    flipGuardBars: 10,
    horizon: "beberapa minggu – beberapa bulan",
  }),
  "1w": base("1w", "Tren jangka panjang", "1M", null, {
    pivotStrength: 2,
    expiryBars: 1,
    cooldownBars: 3,
    flipGuardBars: 6,
    horizon: "beberapa bulan",
  }),
}

export const CONTEXT_LABEL: Record<ContextInterval, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "30m": "30m",
  "1h": "1H",
  "4h": "4H",
  "1d": "1D",
  "1w": "1W",
  "1M": "1M",
}
