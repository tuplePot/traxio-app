import { rsiFromAverages } from "@/utils/indicators"
import type { OHLCV } from "@/types/trading"
import type { IndicatorSnapshot } from "./types"
import {
  ema,
  percentRank,
  pushRolling,
  pushSmooth,
  rma,
  rolling,
  rollingMean,
  rollingStd,
} from "./primitives"
import type { Rolling, Smooth } from "./primitives"

/**
 * Indikator inti engine v2, dihitung satu candle per langkah. Indikator yang
 * diuji tapi tidak dipakai (Stoch RSI, CCI, MFI, Supertrend, Ichimoku, VWAP,
 * ROC) ada di scripts/signals/features.ts — lihat docs/SIGNAL_SCORING.md.
 */

export interface IndicatorParams {
  emaFast: number
  emaMid: number
  emaSlow: number
  rsi: number
  atr: number
  adx: number
  bb: number
  bbMult: number
  kcMult: number
  volume: number
  er: number
  donchian: number
  donchianLong: number
  /** Jendela peringkat volatilitas. */
  rankWindow: number
}

export const DEFAULT_INDICATOR_PARAMS: IndicatorParams = {
  emaFast: 20,
  emaMid: 50,
  emaSlow: 200,
  rsi: 14,
  atr: 14,
  adx: 14,
  bb: 20,
  bbMult: 2,
  kcMult: 1.5,
  volume: 20,
  er: 20,
  donchian: 20,
  donchianLong: 55,
  rankWindow: 120,
}

const MACD = { fast: 12, slow: 26, signal: 9 }
const SLOPE_BARS = 10
const SQUEEZE_WINDOW = 10

export interface IndicatorState {
  params: IndicatorParams
  count: number
  prev: OHLCV | null
  emaFast: Smooth
  emaMid: Smooth
  emaSlow: Smooth
  emaMidHistory: number[]
  macdFast: Smooth
  macdSlow: Smooth
  macdSignal: Smooth
  macdHist: number
  gain: Smooth
  loss: Smooth
  rsi: number
  atr: Smooth
  plusDm: Smooth
  minusDm: Smooth
  trAdx: Smooth
  dx: Smooth
  closes: Rolling
  volumes: Rolling
  quoteVolumes: Rolling
  obv: number
  obvEma: Smooth
  mfv: Rolling
  cmfVolume: Rolling
  /** Candle terakhir (untuk Donchian & ER), terbaru di akhir. */
  window: OHLCV[]
  atrPcts: number[]
  bbWidths: number[]
  squeezes: boolean[]
}

export function initIndicators(
  params: IndicatorParams = DEFAULT_INDICATOR_PARAMS
): IndicatorState {
  return {
    params,
    count: 0,
    prev: null,
    emaFast: ema(params.emaFast),
    emaMid: ema(params.emaMid),
    emaSlow: ema(params.emaSlow),
    emaMidHistory: [],
    macdFast: ema(MACD.fast),
    macdSlow: ema(MACD.slow),
    macdSignal: ema(MACD.signal),
    macdHist: NaN,
    gain: rma(params.rsi),
    loss: rma(params.rsi),
    rsi: NaN,
    atr: rma(params.atr),
    plusDm: rma(params.adx),
    minusDm: rma(params.adx),
    trAdx: rma(params.adx),
    dx: rma(params.adx),
    closes: rolling(params.bb),
    volumes: rolling(params.volume),
    quoteVolumes: rolling(params.volume),
    obv: 0,
    obvEma: ema(params.volume),
    mfv: rolling(params.volume),
    cmfVolume: rolling(params.volume),
    window: [],
    atrPcts: [],
    bbWidths: [],
    squeezes: [],
  }
}

/** Candle minimum sebelum engine boleh memberi sinyal. EMA lambat boleh belum siap. */
export function minReadyBars(params: IndicatorParams): number {
  return Math.max(
    params.emaMid * 2,
    params.donchianLong + 1,
    params.adx * 3,
    params.rsi * 4,
    params.rankWindow / 2
  )
}

function highest(w: OHLCV[], period: number, skipLast: boolean): number {
  const end = skipLast ? w.length - 1 : w.length
  let out = -Infinity
  for (let i = Math.max(0, end - period); i < end; i++)
    out = Math.max(out, w[i].high)
  return out
}

function lowest(w: OHLCV[], period: number, skipLast: boolean): number {
  const end = skipLast ? w.length - 1 : w.length
  let out = Infinity
  for (let i = Math.max(0, end - period); i < end; i++)
    out = Math.min(out, w[i].low)
  return out
}

/** Masukkan satu candle. State diubah di tempat; snapshot dikembalikan. */
export function pushIndicators(
  s: IndicatorState,
  c: OHLCV
): IndicatorSnapshot {
  const p = s.params
  const prev = s.prev
  const atrPrev = s.atr.value

  const emaFast = pushSmooth(s.emaFast, c.close)
  const emaMid = pushSmooth(s.emaMid, c.close)
  const emaSlow = pushSmooth(s.emaSlow, c.close)
  s.emaMidHistory.push(emaMid)
  if (s.emaMidHistory.length > SLOPE_BARS + 1) s.emaMidHistory.shift()

  const fast = pushSmooth(s.macdFast, c.close)
  const slow = pushSmooth(s.macdSlow, c.close)
  const macd = fast - slow
  const macdHistPrev = s.macdHist
  if (Number.isFinite(macd)) {
    const signal = pushSmooth(s.macdSignal, macd)
    s.macdHist = macd - signal
  }

  // RSI Wilder
  const rsiPrev = s.rsi
  if (prev) {
    const diff = c.close - prev.close
    pushSmooth(s.gain, Math.max(diff, 0))
    pushSmooth(s.loss, Math.max(-diff, 0))
    if (Number.isFinite(s.gain.value))
      s.rsi = rsiFromAverages(s.gain.value, s.loss.value)
  }

  // ATR & ADX Wilder
  const tr = prev
    ? Math.max(
        c.high - c.low,
        Math.abs(c.high - prev.close),
        Math.abs(c.low - prev.close)
      )
    : c.high - c.low
  const atr = pushSmooth(s.atr, tr)
  let adx = NaN
  let plusDi = NaN
  let minusDi = NaN
  if (prev) {
    const up = c.high - prev.high
    const down = prev.low - c.low
    const pdm = up > down && up > 0 ? up : 0
    const mdm = down > up && down > 0 ? down : 0
    const trs = pushSmooth(s.trAdx, tr)
    const pds = pushSmooth(s.plusDm, pdm)
    const mds = pushSmooth(s.minusDm, mdm)
    if (Number.isFinite(trs) && trs > 0) {
      plusDi = (100 * pds) / trs
      minusDi = (100 * mds) / trs
      const sum = plusDi + minusDi
      adx = pushSmooth(s.dx, sum > 0 ? (100 * Math.abs(plusDi - minusDi)) / sum : 0)
    }
  }

  // Bollinger & Keltner
  pushRolling(s.closes, c.close)
  const bbBasis = rollingMean(s.closes)
  const std = rollingStd(s.closes)
  const bbUpper = bbBasis + p.bbMult * std
  const bbLower = bbBasis - p.bbMult * std
  const bbWidth = bbBasis > 0 ? (bbUpper - bbLower) / bbBasis : NaN
  if (Number.isFinite(bbWidth)) {
    s.bbWidths.push(bbWidth)
    if (s.bbWidths.length > p.rankWindow) s.bbWidths.shift()
  }
  const kcUpper = emaFast + p.kcMult * atr
  const kcLower = emaFast - p.kcMult * atr
  const squeeze =
    Number.isFinite(bbUpper) &&
    Number.isFinite(kcUpper) &&
    bbUpper < kcUpper &&
    bbLower > kcLower
  s.squeezes.push(squeeze)
  if (s.squeezes.length > SQUEEZE_WINDOW) s.squeezes.shift()

  // Volume: rata-rata dihitung dari candle SEBELUMNYA.
  const avgVolume = rollingMean(s.volumes)
  const avgQuote = rollingMean(s.quoteVolumes)
  let zeros = 0
  for (const v of s.volumes.values) if (v === 0) zeros++
  const zeroVolumeShare =
    s.volumes.values.length > 0 ? zeros / s.volumes.values.length : 0
  pushRolling(s.volumes, c.volume)
  pushRolling(s.quoteVolumes, c.volume * c.close)

  if (prev) {
    if (c.close > prev.close) s.obv += c.volume
    else if (c.close < prev.close) s.obv -= c.volume
  }
  const obvEma = pushSmooth(s.obvEma, s.obv)
  const range = c.high - c.low
  const clv = range > 0 ? (c.close - c.low - (c.high - c.close)) / range : 0
  pushRolling(s.mfv, clv * c.volume)
  pushRolling(s.cmfVolume, c.volume)
  const cmf =
    s.cmfVolume.values.length >= p.volume && s.cmfVolume.sum > 0
      ? s.mfv.sum / s.cmfVolume.sum
      : NaN

  // Jendela candle untuk Donchian & ER (candle ini ada di akhir).
  s.window.push(c)
  const keep = Math.max(p.donchianLong, p.er) + 1
  if (s.window.length > keep) s.window.shift()
  const w = s.window
  let er = NaN
  let erMove = NaN
  if (w.length > p.er) {
    const start = w.length - 1 - p.er
    let path = 0
    for (let i = start + 1; i < w.length; i++)
      path += Math.abs(w[i].close - w[i - 1].close)
    erMove = c.close - w[start].close
    er = path === 0 ? 0 : Math.abs(erMove) / path
  }

  const atrPct = atr / c.close
  if (Number.isFinite(atrPct)) {
    s.atrPcts.push(atrPct)
    if (s.atrPcts.length > p.rankWindow) s.atrPcts.shift()
  }

  const midHist = s.emaMidHistory
  const emaMidSlope =
    midHist.length > SLOPE_BARS && atr > 0
      ? (midHist[midHist.length - 1] - midHist[0]) / SLOPE_BARS / atr
      : NaN

  s.prev = c
  s.count++

  const enoughWindow = w.length > p.donchian
  return {
    close: c.close,
    emaFast,
    emaMid,
    emaSlow,
    emaMidSlope,
    rsi: s.rsi,
    rsiPrev,
    atr,
    atrPrev,
    atrPct,
    atrRank: percentRank(s.atrPcts, atrPct),
    adx,
    plusDi,
    minusDi,
    macdHist: s.macdHist,
    macdHistPrev,
    bbBasis,
    bbUpper,
    bbLower,
    bbWidth,
    bbWidthRank: percentRank(s.bbWidths, bbWidth),
    kcUpper,
    kcLower,
    squeeze,
    squeezeBars: s.squeezes.filter(Boolean).length,
    rvol: avgVolume > 0 ? c.volume / avgVolume : 0,
    obv: s.obv,
    obvEma,
    cmf,
    er,
    erMove,
    donHigh: enoughWindow ? highest(w, p.donchian, true) : NaN,
    donLow: enoughWindow ? lowest(w, p.donchian, true) : NaN,
    donHighLong: w.length > p.donchianLong ? highest(w, p.donchianLong, true) : NaN,
    donLowLong: w.length > p.donchianLong ? lowest(w, p.donchianLong, true) : NaN,
    gapAtr: prev && atrPrev > 0 ? (c.open - prev.close) / atrPrev : 0,
    rangeAtr: atrPrev > 0 ? range / atrPrev : NaN,
    avgQuoteVolume: avgQuote,
    zeroVolumeShare,
  }
}
