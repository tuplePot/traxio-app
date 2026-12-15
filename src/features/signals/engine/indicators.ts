import { rsiFromAverages } from "@/utils/indicators"
import type { OHLCV } from "@/types/trading"
import type { IndicatorSnapshot, SignalConfig } from "../types"

/**
 * Indikator inkremental: satu candle masuk, state baru keluar (state lama tidak
 * diubah). Histori, realtime, preview, dan backtest memakai fungsi yang sama.
 */

/** Rata-rata eksponensial yang diawali SMA. `alpha` menentukan EMA atau RMA. */
export interface AverageState {
  count: number
  sum: number
  value: number
}

export const EMPTY_AVERAGE: AverageState = { count: 0, sum: 0, value: NaN }

function smooth(
  s: AverageState,
  x: number,
  period: number,
  alpha: number
): AverageState {
  const count = s.count + 1
  if (count < period) return { count, sum: s.sum + x, value: NaN }
  if (count === period) return { count, sum: 0, value: (s.sum + x) / period }
  return { count, sum: 0, value: s.value + alpha * (x - s.value) }
}

export function nextEma(s: AverageState, x: number, period: number) {
  return smooth(s, x, period, 2 / (period + 1))
}

/** Smoothing Wilder, dipakai RSI dan ATR. */
export function nextRma(s: AverageState, x: number, period: number) {
  return smooth(s, x, period, 1 / period)
}

const MACD = { fast: 12, slow: 26, signal: 9 }
/** Pivot dikonfirmasi setelah 3 candle di kanannya close. */
const SWING_BARS = 3
const VOLATILITY_LOOKBACK = 100

export interface IndicatorState {
  count: number
  emaFast: AverageState
  emaMid: AverageState
  emaSlow: AverageState
  macdFast: AverageState
  macdSlow: AverageState
  macdSignal: AverageState
  gain: AverageState
  loss: AverageState
  atr: AverageState
  swingHigh: number | null
  swingLow: number | null
  /** Candle terakhir, terbaru di akhir. */
  window: OHLCV[]
  atrPercents: number[]
}

export const INITIAL_INDICATORS: IndicatorState = {
  count: 0,
  emaFast: EMPTY_AVERAGE,
  emaMid: EMPTY_AVERAGE,
  emaSlow: EMPTY_AVERAGE,
  macdFast: EMPTY_AVERAGE,
  macdSlow: EMPTY_AVERAGE,
  macdSignal: EMPTY_AVERAGE,
  gain: EMPTY_AVERAGE,
  loss: EMPTY_AVERAGE,
  atr: EMPTY_AVERAGE,
  swingHigh: null,
  swingLow: null,
  window: [],
  atrPercents: [],
}

/** Candle minimum sebelum sinyal boleh keluar: EMA paling lambat + cadangan 25%. */
export function warmupBars(config: SignalConfig): number {
  return Math.ceil(
    Math.max(
      config.emaSlow * 1.25,
      config.breakoutPeriod + 1,
      config.channelPeriod + 1,
      config.efficiencyPeriod + 1,
      config.volumePeriod + 1,
      config.atrPeriod * 4,
      config.rsiPeriod * 4,
      50
    )
  )
}

function highest(candles: OHLCV[], period: number): number {
  let out = -Infinity
  for (let i = Math.max(0, candles.length - period); i < candles.length; i++)
    out = Math.max(out, candles[i].high)
  return out
}

function lowest(candles: OHLCV[], period: number): number {
  let out = Infinity
  for (let i = Math.max(0, candles.length - period); i < candles.length; i++)
    out = Math.min(out, candles[i].low)
  return out
}

function efficiency(window: OHLCV[], period: number) {
  const end = window.length - 1
  const start = end - period
  if (start < 0) return { ratio: NaN, move: NaN }
  let path = 0
  for (let i = start + 1; i <= end; i++)
    path += Math.abs(window[i].close - window[i - 1].close)
  const move = window[end].close - window[start].close
  return { ratio: path === 0 ? 0 : Math.abs(move) / path, move }
}

function confirmedSwing(window: OHLCV[]) {
  const size = SWING_BARS * 2 + 1
  if (window.length < size) return { high: null, low: null }
  const part = window.slice(-size)
  const pivot = part[SWING_BARS]
  return {
    high: part.every((c) => c.high <= pivot.high) ? pivot.high : null,
    low: part.every((c) => c.low >= pivot.low) ? pivot.low : null,
  }
}

export function nextIndicators(
  s: IndicatorState,
  candle: OHLCV,
  config: SignalConfig
): { state: IndicatorState; snapshot: IndicatorSnapshot } {
  const { close, high, low, volume } = candle
  const prev = s.window.at(-1)

  const emaFast = nextEma(s.emaFast, close, config.emaFast)
  const emaMid = nextEma(s.emaMid, close, config.emaMid)
  const emaSlow = nextEma(s.emaSlow, close, config.emaSlow)

  const macdFast = nextEma(s.macdFast, close, MACD.fast)
  const macdSlow = nextEma(s.macdSlow, close, MACD.slow)
  const macd = macdFast.value - macdSlow.value
  const macdSignal = Number.isNaN(macd)
    ? s.macdSignal
    : nextEma(s.macdSignal, macd, MACD.signal)

  const diff = prev ? close - prev.close : 0
  const gain = prev
    ? nextRma(s.gain, Math.max(diff, 0), config.rsiPeriod)
    : s.gain
  const loss = prev
    ? nextRma(s.loss, Math.max(-diff, 0), config.rsiPeriod)
    : s.loss

  const trueRange = prev
    ? Math.max(
        high - low,
        Math.abs(high - prev.close),
        Math.abs(low - prev.close)
      )
    : high - low
  const atr = nextRma(s.atr, trueRange, config.atrPeriod)

  // Semua yang dibandingkan dengan candle ini dihitung dari candle SEBELUMNYA.
  const past = s.window
  const volumes = past.slice(-config.volumePeriod)
  const avgVolume =
    volumes.length < config.volumePeriod
      ? NaN
      : volumes.reduce((sum, c) => sum + c.volume, 0) / volumes.length

  const keep =
    Math.max(
      config.breakoutPeriod,
      config.channelPeriod,
      config.volumePeriod,
      config.efficiencyPeriod,
      SWING_BARS * 2
    ) + 1
  const window = [...past, candle].slice(-keep)
  const er = efficiency(window, config.efficiencyPeriod)
  const swing = confirmedSwing(window)
  const swingHigh = swing.high ?? s.swingHigh
  const swingLow = swing.low ?? s.swingLow

  const atrPercent = atr.value / close
  const atrPercents = Number.isNaN(atrPercent)
    ? s.atrPercents
    : [...s.atrPercents, atrPercent].slice(-VOLATILITY_LOOKBACK)
  const volatilityRank =
    atrPercents.length === 0
      ? NaN
      : atrPercents.filter((x) => x <= atrPercent).length / atrPercents.length

  return {
    state: {
      count: s.count + 1,
      emaFast,
      emaMid,
      emaSlow,
      macdFast,
      macdSlow,
      macdSignal,
      gain,
      loss,
      atr,
      swingHigh,
      swingLow,
      window,
      atrPercents,
    },
    snapshot: {
      emaFast: emaFast.value,
      emaMid: emaMid.value,
      emaSlow: emaSlow.value,
      rsi: Number.isNaN(gain.value)
        ? NaN
        : rsiFromAverages(gain.value, loss.value),
      atr: atr.value,
      macdHist: macd - macdSignal.value,
      // Sumber tanpa volume → 0, sehingga filter volume tidak pernah lolos.
      rvol: avgVolume > 0 ? volume / avgVolume : 0,
      efficiency: er.ratio,
      efficiencyMove: er.move,
      breakoutHigh: highest(past, config.breakoutPeriod),
      channelHigh: highest(past, config.channelPeriod),
      channelLow: lowest(past, config.channelPeriod),
      swingHigh,
      swingLow,
      volatilityRank,
    },
  }
}
