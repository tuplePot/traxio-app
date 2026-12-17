import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"

/** 1 = long / bullish, -1 = short / bearish. */
export type Side = 1 | -1
export type Bias = 1 | 0 | -1

/** Timeframe konteks boleh bulanan, yang tidak dipakai sebagai timeframe chart. */
export type ContextInterval = MarketInterval | "1M"

// ── Profil aset ──────────────────────────────────────────────────────────────

export type AssetClass = "CRYPTO" | "STOCK"
export type Venue = "CRYPTO_SPOT" | "CRYPTO_PERP" | "IDX" | "US" | "OTHER_STOCK"

/**
 * Pasar tempat strategi divalidasi. IDX & US diuji terpisah karena hasilnya
 * berbeda jauh; saham bursa lain belum pernah diuji.
 */
export type ValidationMarket = "CRYPTO" | "IDX" | "US"

/** Biaya per sisi dalam persen harga (0.1 = 0,1%). */
export interface CostModel {
  buyFeePct: number
  sellFeePct: number
  slippagePct: number
  /** Setengah spread bid-ask per sisi; null = dihitung dari tick size. */
  halfSpreadPct: number | null
}

// ── Indikator ────────────────────────────────────────────────────────────────

export interface IndicatorSnapshot {
  close: number
  emaFast: number
  emaMid: number
  /** NaN sampai histori cukup (EMA200 butuh ±250 candle). */
  emaSlow: number
  /** Kemiringan EMA menengah 10 candle terakhir, dalam ATR per candle. */
  emaMidSlope: number
  rsi: number
  rsiPrev: number
  atr: number
  /** ATR sebelum candle ini — dasar ukuran gap & rentang yang tidak bias. */
  atrPrev: number
  atrPct: number
  /** Peringkat 0–1 ATR% terhadap jendela volatilitas. */
  atrRank: number
  adx: number
  plusDi: number
  minusDi: number
  macdHist: number
  macdHistPrev: number
  bbBasis: number
  bbUpper: number
  bbLower: number
  bbWidth: number
  /** Peringkat 0–1 lebar Bollinger: rendah = kontraksi. */
  bbWidthRank: number
  kcUpper: number
  kcLower: number
  /** Bollinger di dalam Keltner = volatilitas tertekan (squeeze). */
  squeeze: boolean
  /** Jumlah candle squeeze dalam 10 candle terakhir. */
  squeezeBars: number
  /** Volume / rata-rata volume SEBELUM candle ini. 0 = sumber tanpa volume. */
  rvol: number
  obv: number
  obvEma: number
  /** Chaikin Money Flow −1..1. */
  cmf: number
  /** Efficiency Ratio 0–1: rendah = choppy. */
  er: number
  erMove: number
  /** High/low tertinggi N candle SEBELUM candle ini. */
  donHigh: number
  donLow: number
  donHighLong: number
  donLowLong: number
  /** (open − close sebelumnya) / ATR sebelumnya. */
  gapAtr: number
  /** (high − low) / ATR sebelumnya. */
  rangeAtr: number
  /** Rata-rata nilai transaksi per candle (volume × harga). */
  avgQuoteVolume: number
  /** Persen candle tanpa volume di jendela volume. */
  zeroVolumeShare: number
}

// ── Struktur pasar ───────────────────────────────────────────────────────────

export type SwingLabel = "HH" | "LH" | "HL" | "LL"

export interface Swing {
  kind: "H" | "L"
  price: number
  /** Waktu buka candle pivot. */
  time: number
  /** Waktu tutup candle yang mengonfirmasi pivot (pivot + N candle). */
  confirmedAt: number
  label: SwingLabel | null
  /** Sudah ditembus close. */
  broken: boolean
}

export type StructureEventType =
  | "BOS"
  | "CHOCH"
  | "SWEEP"
  | "FAILED_BREAKOUT"
  | "RETEST"

export interface StructureEvent {
  type: StructureEventType
  side: Side
  level: number
  /** Waktu buka candle saat event terdeteksi (bukan waktu pivot). */
  time: number
  /** Nomor candle saat terdeteksi, untuk menghitung umur event. */
  bar: number
}

export interface Zone {
  low: number
  high: number
  /** Jumlah swing yang membentuk zona. */
  touches: number
  lastTime: number
}

/** Zona demand/supply: candle berlawanan terakhir sebelum dorongan yang menembus struktur. */
export interface OrderZone {
  side: Side
  low: number
  high: number
  time: number
  bar: number
}

export interface StructureSnapshot {
  /** Nomor candle internal modul struktur (umur event = bar − event.bar). */
  bar: number
  /** +1 HH+HL, −1 LH+LL, 0 campuran — dari dua swing terakhir. */
  swingBias: Bias
  /** Arah setelah BOS/CHoCH terakhir. */
  trend: Bias
  lastHigh: Swing | null
  lastLow: Swing | null
  /** Event 20 candle terakhir, terbaru di akhir. */
  events: StructureEvent[]
  support: Zone | null
  resistance: Zone | null
  zones: Zone[]
  demand: OrderZone | null
  supply: OrderZone | null
  /** Divergensi RSI di swing terakhir: +1 bullish, −1 bearish. */
  divergence: Bias
}

// ── Pola candle ──────────────────────────────────────────────────────────────

export type PatternId =
  | "BULLISH_ENGULFING"
  | "BEARISH_ENGULFING"
  | "HAMMER"
  | "SHOOTING_STAR"
  | "BULLISH_PIN"
  | "BEARISH_PIN"
  | "MORNING_STAR"
  | "EVENING_STAR"
  | "DOJI"
  | "INSIDE_BAR"
  | "BULLISH_BREAKOUT_CANDLE"
  | "BEARISH_BREAKOUT_CANDLE"

export interface Pattern {
  id: PatternId
  /** 0 = netral (doji, inside bar). */
  side: Bias
}

// ── Rezim ────────────────────────────────────────────────────────────────────

export type TrendRegime =
  | "STRONG_UPTREND"
  | "UPTREND"
  | "SIDEWAYS"
  | "DOWNTREND"
  | "STRONG_DOWNTREND"

export type VolatilityRegime = "LOW" | "NORMAL" | "HIGH" | "EXTREME"

export type SetupFlag =
  | "CONSOLIDATION"
  | "POTENTIAL_BREAKOUT"
  | "POTENTIAL_REVERSAL"

export interface Regime {
  trend: TrendRegime
  direction: Bias
  volatility: VolatilityRegime
  flags: SetupFlag[]
  /** Alasan kondisi abnormal; kosong = normal. */
  abnormal: string[]
}

// ── Multi-timeframe ──────────────────────────────────────────────────────────

/** Keadaan satu timeframe konteks pada satu titik waktu (hanya candle close). */
export interface ContextPoint {
  closeTime: number
  trend: TrendRegime
  direction: Bias
  structure: Bias
  /** Sebagian indikator belum siap (mis. EMA200 di data bulanan pendek). */
  partial: boolean
}

export interface MtfContext {
  confirmationInterval: ContextInterval | null
  majorInterval: ContextInterval | null
  confirmation: ContextPoint | null
  major: ContextPoint | null
}

// ── Skor ─────────────────────────────────────────────────────────────────────

export type ScoreComponent =
  | "htf"
  | "structure"
  | "momentum"
  | "volume"
  | "levels"
  | "priceAction"
  | "volatility"

export type Evidence = Record<ScoreComponent, number>

export type Classification =
  | "STRONG_BUY"
  | "BUY"
  | "WEAK_BUY"
  | "NEUTRAL"
  | "WEAK_SELL"
  | "SELL"
  | "STRONG_SELL"

export interface ScoreResult {
  /** Bukti bullish 0–100 (dihitung terpisah dari bearish). */
  bull: number
  bear: number
  bullParts: Evidence
  bearParts: Evidence
  /** 0 = sangat bearish, 50 = netral, 100 = sangat bullish. Bukan probabilitas. */
  directional: number
  classification: Classification
}

// ── Strategi & sinyal ────────────────────────────────────────────────────────

export type StrategyId =
  | "TREND_BREAKOUT"
  | "TREND_PULLBACK"
  | "SQUEEZE_BREAKOUT"
  | "MOMENTUM"
  | "RANGE_REVERSION"
  | "SR_RETEST"
  | "REVERSAL"

export interface ExitPolicy {
  /** Trailing stop dalam ATR dari harga ekstrem sejak entry; null = tanpa trailing. */
  trailAtr: number | null
  /** Target dalam kelipatan risiko awal (R). */
  targetsR: number[]
  /** Porsi posisi yang ditutup di tiap target; sisanya ikut trailing / batas waktu. */
  scaleOut: number[]
  /** Tutup posisi setelah N candle; null = tanpa batas. */
  maxBars: number | null
  /** Geser stop ke harga entry setelah untung mencapai R ini; null = tidak. */
  breakevenR: number | null
}

export interface Setup {
  strategy: StrategyId
  side: Side
  /** Level yang menjadi dasar setup (mis. level breakout); close melewatinya = batal. */
  invalidation: number
  stop: number
  evidence: string[]
  exit: ExitPolicy
}

export type FilterId =
  | "data_quality"
  | "liquidity"
  | "spread"
  | "abnormal"
  | "volatility"
  | "chop"
  | "htf_conflict"
  | "score"
  | "momentum"
  | "overextended"
  | "volume"
  | "fake_breakout"
  | "room"
  | "cost"
  | "cooldown"
  | "flip"
  | "duplicate"
  | "session"
  | "corporate_action"
  | "validation"
  | "side"

export interface FilterResult {
  id: FilterId
  label: string
  passed: boolean
  /** block = menggagalkan sinyal; warn = hanya peringatan. */
  severity: "block" | "warn"
  detail: string
}

export type SignalStatus =
  | "DEVELOPING"
  | "CONFIRMED"
  | "ACTIVE"
  | "TARGET_REACHED"
  | "STOP_LOSS_REACHED"
  | "INVALIDATED"
  | "EXPIRED"
  | "CANCELLED"
  /** Ditutup karena batas waktu posisi (bukan target/stop). */
  | "CLOSED"

export const TERMINAL_STATUSES: ReadonlySet<SignalStatus> = new Set([
  "TARGET_REACHED",
  "STOP_LOSS_REACHED",
  "INVALIDATED",
  "EXPIRED",
  "CANCELLED",
  "CLOSED",
])

export type SignalKind = "LONG_ENTRY" | "SHORT_ENTRY" | "BEARISH_WARNING"

export type ExitReason =
  | "STOP_LOSS"
  | "TRAILING_STOP"
  | "BREAKEVEN_STOP"
  | "TARGET"
  | "TIME"
  | "DATA_CORRECTION"

export interface TradePlan {
  entryLow: number
  entryHigh: number
  stop: number
  /** TP1–TP3. Untuk strategi trailing, ini level referensi. */
  targets: number[]
  /** Target dipotong karena ada resistance/support kuat sebelum level R-nya. */
  targetCapped: boolean[]
  invalidation: number
  /** Risiko per unit pada harga tengah zona entry. */
  risk: number
  /** Risk-to-reward TP2 setelah biaya. */
  netRewardRisk: number
  /** Biaya bolak-balik dalam R. */
  costR: number
  expiresAfterBars: number
  /** Candle tambahan sebelum entry boleh diisi (simulasi keterlambatan eksekusi). */
  delayBars: number
  /** Perkiraan lama posisi, teks. */
  horizon: string
  tickSize: number
  tickSource: "exchange" | "rule" | "inferred"
}

export interface StatusChange {
  status: SignalStatus
  time: number
  price: number
  reason: string
}

export interface PartialExit {
  time: number
  price: number
  fraction: number
  reason: ExitReason
  grossR: number
}

export interface Outcome {
  /** R sebelum biaya, tertimbang porsi. */
  grossR: number
  /** R setelah fee, slippage & spread. */
  netR: number
  exitTime: number
  exitPrice: number
  reason: ExitReason
  bars: number
}

export interface TrackedSignal {
  id: string
  kind: SignalKind
  side: Side
  strategy: StrategyId | null
  status: SignalStatus
  history: StatusChange[]
  /** Waktu buka candle konfirmasi. */
  time: number
  /** Waktu tutup candle konfirmasi = saat sinyal diketahui. */
  confirmedAt: number
  price: number
  score: ScoreResult
  regime: Regime
  mtf: MtfContext
  snapshot: IndicatorSnapshot
  structure: Pick<StructureSnapshot, "swingBias" | "trend" | "support" | "resistance">
  plan: TradePlan | null
  exitPolicy: ExitPolicy | null
  filters: FilterResult[]
  /** Bukti searah (✓), dari angka hasil perhitungan. */
  evidence: string[]
  /** Faktor risiko & bukti berlawanan (⚠). */
  risks: string[]
  /** Kapan ide trade ini dianggap batal, dalam kalimat. */
  invalidationText: string | null
  /** Strategi lain yang juga cocok di candle yang sama. */
  alsoMatched: StrategyId[]
  validation: ValidationStatus
  engineVersion: string
  /** Bar ke berapa sinyal dibuat (internal). */
  bar: number
  entry: { time: number; price: number; bar: number } | null
  stop: number | null
  extreme: number | null
  remaining: number
  exits: PartialExit[]
  mfeR: number
  maeR: number
  outcome: Outcome | null
}

// ── Validasi historis ────────────────────────────────────────────────────────

export type ValidationStatus =
  | "VALIDATED"
  | "PROMISING"
  | "NOT_VALIDATED"
  | "INSUFFICIENT_DATA"

export interface ValidationRecord {
  status: ValidationStatus
  /** Jumlah trade pada periode uji. */
  trades: number
  expectancyR: number
  ciLowR: number
  ciHighR: number
  winRate: number
  profitFactor: number
  period: string
}

// ── Konfigurasi ──────────────────────────────────────────────────────────────

export type PresetId = "conservative" | "balanced" | "aggressive"

export interface EngineConfig {
  /** Skor arah minimal untuk BUY (maks untuk SELL = 100 − ini). */
  minDirectionalScore: number
  /** "major" = timeframe tren utama wajib tidak berlawanan; "both" = konfirmasi juga; "none". */
  htfAlignment: "none" | "major" | "both"
  /** Volume relatif minimal untuk strategi breakout. 0 = mati. */
  minBreakoutRvol: number
  /** ER minimal untuk strategi tren. 0 = mati. */
  minTrendEr: number
  /** Jarak maksimal close ke EMA cepat dalam ATR sebelum dianggap terlalu jauh. */
  maxExtensionAtr: number
  /** Ruang minimal ke level lawan (resistance untuk BUY), dalam R. */
  minRoomR: number
  /** Biaya maksimal dalam R. */
  maxCostR: number
  strategies: StrategyId[]
  /** false = semua strategi dievaluasi (dipakai riset/backtest). */
  validationGate: boolean
  /** true = strategi yang belum tervalidasi tetap boleh memberi sinyal (berlabel). */
  allowUnvalidated: boolean
  /** Sinyal short hanya kalau instrumen bisa di-short (perp/futures). */
  allowShort: boolean
  /** Riset: filter yang diabaikan (uji ablasi). */
  skipFilters?: FilterId[]
  /** Riset: ubah aturan keluar per strategi (analisis sensitivitas). */
  exitOverrides?: Partial<Record<StrategyId, Partial<ExitPolicy>>>
  /** Riset: tunda eksekusi N candle tambahan setelah candle berikutnya. */
  executionDelayBars?: number
}

export interface EngineInput {
  candles: OHLCV[]
  interval: MarketInterval
  source: CandleSource | null
  exchange: string
  symbol: string
  /** Candle per timeframe konteks (boleh kosong). */
  context: Partial<Record<ContextInterval, OHLCV[]>>
  config: EngineConfig
}
