import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"

export type Direction = 1 | -1
/** 1 = naik, -1 = turun, 0 = campuran. null = datanya belum cukup. */
export type HtfTrend = 1 | 0 | -1
export type SignalType = "BUY" | "SELL"
export type SignalStrength = "STRONG" | "MODERATE" | "WEAK" | "NONE"
export type PresetId = "conservative" | "balanced" | "aggressive"

export interface SignalConfig {
  /** BUY saat close menembus high tertinggi N candle sebelumnya. */
  breakoutPeriod: number
  /** Rentang kanal untuk skor posisi harga. */
  channelPeriod: number
  emaFast: number
  emaMid: number
  emaSlow: number
  rsiPeriod: number
  atrPeriod: number
  volumePeriod: number
  efficiencyPeriod: number
  /** true = timeframe besar wajib searah; false = hanya peringatan. */
  requireHtf: boolean
  /** 0 = filter mati. */
  minRvol: number
  /** 0 = filter mati. */
  minEfficiency: number
  minScore: number
  stopAtr: number
  trailAtr: number
  /** Jeda candle setelah SELL sebelum BUY berikutnya. */
  cooldownBars: number
}

export interface IndicatorSnapshot {
  emaFast: number
  emaMid: number
  emaSlow: number
  rsi: number
  atr: number
  macdHist: number
  /** Volume candle ini / rata-rata volume sebelumnya. */
  rvol: number
  /** Efficiency Ratio 0–1: rendah = sideways. */
  efficiency: number
  /** Arah harga selama periode efisiensi. */
  efficiencyMove: number
  /** High tertinggi sebelum candle ini (periode breakout). */
  breakoutHigh: number
  channelHigh: number
  channelLow: number
  /** Swing terakhir yang sudah terkonfirmasi; null kalau belum ada. */
  swingHigh: number | null
  swingLow: number | null
  /** Peringkat 0–1 ATR% terhadap 100 candle terakhir. */
  volatilityRank: number
}

export interface ScoreBreakdown {
  trend: number
  channel: number
  momentum: number
  volume: number
  efficiency: number
  total: number
}

export type ConditionId =
  | "breakout"
  | "trend"
  | "htf"
  | "volume"
  | "efficiency"
  | "score"
  | "cooldown"

export interface Condition {
  id: ConditionId
  label: string
  passed: boolean
  detail: string
}

/** Konteks BUY yang sedang berjalan (bukan posisi sungguhan di exchange). */
export interface OpenContext {
  signalId: string
  entryTime: number
  entryPrice: number
  initialStop: number
  stop: number
  highest: number
}

export interface ExitInfo {
  reason: "STOP_LOSS" | "TRAILING_STOP"
  entryTime: number
  entryPrice: number
  /** Hasil dalam kelipatan risiko awal, sebelum biaya. */
  resultR: number
}

export interface Signal {
  id: string
  type: SignalType
  /** Waktu buka candle sinyal (ms). */
  time: number
  price: number
  /** Skor searah sinyal: bullish untuk BUY, bearish untuk SELL. */
  score: number
  strength: SignalStrength
  status: "CONFIRMED" | "PREVIEW"
  reasons: string[]
  snapshot: IndicatorSnapshot
  htfTrend: HtfTrend | null
  /** Arah sinyal berlawanan dengan timeframe besar. */
  htfConflict: boolean
  /** Stop awal untuk BUY. */
  stopLoss: number | null
  exit: ExitInfo | null
}

/** Hasil evaluasi satu candle. */
export interface Evaluation {
  time: number
  price: number
  ready: boolean
  snapshot: IndicatorSnapshot | null
  htfTrend: HtfTrend | null
  bullish: ScoreBreakdown | null
  bearish: ScoreBreakdown | null
  conditions: Condition[]
  open: OpenContext | null
  signal: Signal | null
}

export interface HtfPoint {
  closeTime: number
  trend: HtfTrend
}

export interface EngineInput {
  candles: OHLCV[]
  interval: MarketInterval
  source: CandleSource | null
  htfCandles: OHLCV[]
  config: SignalConfig
}
