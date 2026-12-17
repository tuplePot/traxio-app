import type { MarketInterval } from "@/types/market"

/** Versi strategi — disimpan di setiap sinyal & trade supaya hasil lama tidak tercampur versi baru. */
export const SHORT_STRATEGY_VERSION = "short-v1"
export const SHORT_STRATEGY_ID = "SHORT_TREND_BREAKDOWN"

export type ShortClass = "STRONG_SHORT" | "SHORT" | "WAIT" | "AVOID_SHORT" | "CLOSE_SHORT"

export const SHORT_CLASS_LABEL: Record<ShortClass, string> = {
  STRONG_SHORT: "STRONG SHORT",
  SHORT: "SHORT",
  WAIT: "WAIT",
  AVOID_SHORT: "AVOID SHORT",
  CLOSE_SHORT: "CLOSE SHORT",
}

/**
 * Kelompok bukti. Satu kelompok = satu sumber informasi yang independen,
 * dan tiap kelompok punya batas poin — indikator yang mirip (mis. EMA stack
 * dan crossover) tidak bisa menggelembungkan skor.
 */
export type ScoreGroup = "htf" | "trend" | "structure" | "momentum" | "volume" | "volatility" | "market"

export const GROUP_MAX: Record<ScoreGroup, number> = {
  htf: 20,
  trend: 20,
  structure: 20,
  momentum: 15,
  volume: 10,
  volatility: 5,
  market: 10,
}

export const GROUP_LABEL: Record<ScoreGroup, string> = {
  htf: "Arah timeframe besar",
  trend: "Tren (EMA)",
  structure: "Struktur & breakdown",
  momentum: "Momentum",
  volume: "Volume & tekanan jual",
  volatility: "Volatilitas",
  market: "Funding / OI / order book",
}

export interface ScoreItem {
  group: ScoreGroup
  id: string
  label: string
  points: number
  max: number
  /** false = data tidak tersedia (mis. order book di backtest). */
  available: boolean
  detail: string
}

export interface GroupScore {
  points: number
  max: number
  /** Ada data untuk kelompok ini. */
  available: boolean
  /** Kelompok dihitung "mengonfirmasi" bila poin ≥ separuh maksimum. */
  confirms: boolean
}

export interface ShortIndicators {
  close: number
  ema9: number
  ema21: number
  ema50: number
  /** NaN sampai ±200 candle. */
  ema200: number
  rsi: number
  macdHist: number
  stochK: number
  stochD: number
  atr: number
  atrPct: number
  /** Peringkat 0–1 ATR% dalam 100 candle terakhir. */
  atrRank: number
  bbUpper: number
  bbMiddle: number
  bbLower: number
  /** Lebar BB relatif terhadap basis. */
  bbWidth: number
  /** Volume / rata-rata 20 candle sebelumnya. */
  rvol: number
}

export interface MarketInputs {
  /** Funding rate terakhir (pecahan, 0.0001 = 0,01%). */
  fundingRate?: number | null
  /** Perubahan open interest dalam persen pada jendela pengamatan. */
  oiChangePct?: number | null
  /** −1..1; negatif = ask lebih tebal. */
  bookImbalance?: number | null
}

export type Direction = "BEARISH" | "NEUTRAL" | "BULLISH"

export interface TradePlan {
  /** Harga referensi entry = close candle sinyal. */
  entry: number
  entryLow: number
  entryHigh: number
  stopLoss: number
  /** TP1 = 1R, TP2 = 2R (atau tengah TP1–TP3), TP3 = 3R atau di atas support yang lebih dekat. */
  takeProfits: [number, number, number]
  /** Risk-to-reward ke target akhir (TP3: 3R atau tepat di atas support terdekat) setelah fee & slippage. */
  riskReward: number
  /** RR kotor per target. */
  rrTargets: [number, number, number]
  /** Support terdekat di bawah entry (bisa menghalangi target). */
  nearestSupport: number | null
}

export interface ShortEvaluation {
  symbol: string
  interval: MarketInterval
  strategyVersion: string
  classification: ShortClass
  /** 0–100, jumlah poin transparan; BUKAN probabilitas profit. */
  confidence: number
  /** Jumlah kelompok independen yang mengonfirmasi. */
  confirmations: number
  groups: Record<ScoreGroup, GroupScore>
  items: ScoreItem[]
  /** Syarat wajib untuk SHORT; yang gagal menjelaskan WAIT. */
  gates: { id: string; label: string; passed: boolean; detail: string }[]
  /** Alasan AVOID SHORT. */
  vetoes: string[]
  reasons: string[]
  risks: string[]
  invalidation: string[]
  trend: Direction
  htf: { interval: MarketInterval | null; direction: Direction | null }
  momentum: Direction
  indicators: ShortIndicators
  market: MarketInputs
  plan: TradePlan | null
  /** Waktu buka candle yang dievaluasi. */
  barTime: number
  /** Waktu sinyal diketahui = close candle (tidak pernah sebelum candle close). */
  generatedAt: number
  /** Entry tidak berlaku lagi setelah waktu ini. */
  expiresAt: number
}

/** Sinyal SHORT/STRONG SHORT yang diterbitkan + kuncinya (idempoten). */
export interface ShortSignal extends ShortEvaluation {
  key: string
}

export interface ShortEngineConfig {
  strongMinConfidence: number
  shortMinConfidence: number
  strongMinConfirmations: number
  shortMinConfirmations: number
  /** RR minimal (TP2, net biaya) agar sinyal SHORT terbit. */
  minRiskReward: number
  /** Berapa candle entry masih berlaku. */
  expiryBars: number
  /** Candle jeda sebelum sinyal SHORT berikutnya di simbol yang sama. */
  cooldownBars: number
  /** Biaya per sisi untuk RR net (pecahan). */
  feeRate: number
  slippageRate: number
  tickSize: number | null
}

export const DEFAULT_SHORT_CONFIG: ShortEngineConfig = {
  strongMinConfidence: 75,
  shortMinConfidence: 60,
  strongMinConfirmations: 4,
  shortMinConfirmations: 3,
  minRiskReward: 1.5,
  expiryBars: 3,
  cooldownBars: 5,
  feeRate: 0.0006,
  slippageRate: 0.0005,
  tickSize: null,
}

/** Timeframe arah (lebih besar) untuk tiap timeframe entry. */
export const HTF_OF: Record<MarketInterval, MarketInterval | null> = {
  "1m": "15m",
  "5m": "1h",
  "15m": "4h",
  "30m": "4h",
  "1h": "4h",
  "4h": "1d",
  "1d": "1w",
  "1w": null,
}
