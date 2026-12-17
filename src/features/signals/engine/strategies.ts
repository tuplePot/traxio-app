import type { OHLCV } from "@/types/trading"
import { PATTERN_LABEL } from "./patterns"
import { isNum } from "./primitives"
import { recentEvent } from "./structure"
import type {
  ExitPolicy,
  IndicatorSnapshot,
  Pattern,
  Regime,
  Setup,
  Side,
  StrategyId,
  StructureSnapshot,
} from "./types"

/**
 * Tiap strategi berdiri sendiri: kondisi masuk + stop + aturan keluar. Strategi
 * hanya MENGUSULKAN setup; filter & validasi historis yang memutuskan apakah
 * setup itu jadi sinyal (filters.ts, validation.ts).
 */

export interface StrategyContext {
  candle: OHLCV
  /** Candle sebelumnya, terbaru di akhir (maks 6, tidak termasuk candle ini). */
  recent: OHLCV[]
  /** EMA cepat & menengah untuk candle `recent`, sejajar. */
  recentEmaFast: number[]
  recentEmaMid: number[]
  s: IndicatorSnapshot
  structure: StructureSnapshot
  patterns: Pattern[]
  regime: Regime
  minBreakoutRvol: number
  minTrendEr: number
}

type Detector = (ctx: StrategyContext, d: Side) => Setup | null

const fmt = (n: number) => (n >= 100 ? n.toFixed(2) : n.toPrecision(5))
const dirWord = (d: Side, up: string, down: string) => (d === 1 ? up : down)

const TRAILING = (trailAtr: number): ExitPolicy => ({
  trailAtr,
  targetsR: [1.5, 3, 5],
  scaleOut: [0, 0, 0],
  maxBars: null,
  breakevenR: null,
})

/** Jarak stop dibatasi supaya tidak terlalu rapat (noise) atau terlalu lebar. */
function clampStop(close: number, raw: number, atr: number, d: Side, min: number, max: number) {
  const dist = d * (close - raw)
  const clamped = Math.min(max * atr, Math.max(min * atr, dist))
  return close - d * clamped
}

const trendAligned = (s: IndicatorSnapshot, close: number, d: Side) =>
  d * (s.emaFast - s.emaMid) > 0 && (!isNum(s.emaSlow) || d * (close - s.emaSlow) > 0)

/** v1 yang sudah diuji: breakout Donchian searah tren, keluar dengan trailing 5 ATR. */
const trendBreakout: Detector = ({ candle: c, s, minBreakoutRvol, minTrendEr }, d) => {
  const level = d === 1 ? s.donHigh : s.donLow
  if (!isNum(level) || d * (c.close - level) <= 0) return null
  if (!trendAligned(s, c.close, d)) return null
  if (minBreakoutRvol > 0 && !(s.rvol > minBreakoutRvol)) return null
  if (minTrendEr > 0 && !(s.er > minTrendEr && d * s.erMove > 0)) return null
  return {
    strategy: "TREND_BREAKOUT",
    side: d,
    invalidation: level,
    stop: c.close - d * 3 * s.atr,
    evidence: [
      `Close ${fmt(c.close)} menembus ${dirWord(d, "high", "low")} 20 candle ${fmt(level)}`,
      `EMA20 ${dirWord(d, "di atas", "di bawah")} EMA50${isNum(s.emaSlow) ? `, harga ${dirWord(d, "di atas", "di bawah")} EMA200` : ""}`,
      `Volume ${s.rvol.toFixed(2)}× rata-rata, efisiensi tren ${s.er.toFixed(2)}`,
    ],
    exit: TRAILING(5),
  }
}

/** Pullback ke EMA cepat dalam tren yang sudah berjalan, lalu lanjut. */
const trendPullback: Detector = (ctx, d) => {
  const { candle: c, s, regime, recent, recentEmaFast, recentEmaMid } = ctx
  if (regime.direction !== d || !(s.adx >= 20)) return null
  if (!trendAligned(s, c.close, d)) return null
  if (isNum(s.emaSlow) && d * (s.emaMid - s.emaSlow) <= 0) return null
  const prev = recent.at(-1)
  if (!prev || recent.length < 5) return null
  const look = recent.slice(-5)
  let touched = false
  let extreme = d === 1 ? Infinity : -Infinity
  for (let i = 0; i < look.length; i++) {
    const bar = look[i]
    const fast = recentEmaFast[recentEmaFast.length - look.length + i]
    const mid = recentEmaMid[recentEmaMid.length - look.length + i]
    if (!isNum(fast) || !isNum(mid)) return null
    if (d === 1 ? bar.low <= fast + 0.25 * s.atr : bar.high >= fast - 0.25 * s.atr) touched = true
    if (d * (bar.close - mid) < 0) return null
    extreme = d === 1 ? Math.min(extreme, bar.low) : Math.max(extreme, bar.high)
  }
  if (!touched) return null
  const resumed = d === 1 ? c.close > prev.high : c.close < prev.low
  if (!resumed || d * (c.close - s.emaFast) <= 0) return null
  const rsiOk = d === 1 ? s.rsi >= 45 && s.rsi <= 70 : s.rsi <= 55 && s.rsi >= 30
  if (!rsiOk) return null
  return {
    strategy: "TREND_PULLBACK",
    side: d,
    invalidation: extreme,
    stop: clampStop(c.close, extreme - d * 0.25 * s.atr, s.atr, d, 1, 3),
    evidence: [
      `${dirWord(d, "Uptrend", "Downtrend")} dengan ADX ${s.adx.toFixed(0)}`,
      `Harga sempat kembali ke EMA20 lalu close ${dirWord(d, "di atas high", "di bawah low")} candle sebelumnya`,
      `RSI ${s.rsi.toFixed(0)} — momentum pulih tanpa jenuh`,
    ],
    exit: TRAILING(4),
  }
}

/** Kontraksi volatilitas (squeeze) lalu ekspansi dengan volume. */
const squeezeBreakout: Detector = ({ candle: c, s, regime, minBreakoutRvol }, d) => {
  if (s.squeezeBars < 4) return null
  const band = d === 1 ? s.bbUpper : s.bbLower
  const level = d === 1 ? s.donHigh : s.donLow
  if (!isNum(band) || !isNum(level)) return null
  if (d * (c.close - band) <= 0 || d * (c.close - level) <= 0) return null
  if (!(s.rvol >= Math.max(1.5, minBreakoutRvol))) return null
  if (regime.direction === -d) return null
  return {
    strategy: "SQUEEZE_BREAKOUT",
    side: d,
    invalidation: s.bbBasis,
    stop: c.close - d * 2.5 * s.atr,
    evidence: [
      `Bollinger di dalam Keltner ${s.squeezeBars} dari 10 candle terakhir (volatilitas tertekan)`,
      `Close ${dirWord(d, "di atas", "di bawah")} Bollinger & kanal 20 candle`,
      `Volume ${s.rvol.toFixed(2)}× rata-rata`,
    ],
    exit: TRAILING(4),
  }
}

/** Tren kuat yang momentumnya kembali menguat (histogram MACD berbalik searah). */
const momentum: Detector = ({ candle: c, s, regime }, d) => {
  const strong = d === 1 ? regime.trend === "STRONG_UPTREND" : regime.trend === "STRONG_DOWNTREND"
  if (!strong || !(s.adx >= 30)) return null
  if (!isNum(s.macdHistPrev) || !(d * s.macdHistPrev <= 0 && d * s.macdHist > 0)) return null
  if (d * (c.close - s.emaFast) <= 0 || !(s.rvol >= 1)) return null
  const rsiOk = d === 1 ? s.rsi >= 55 && s.rsi <= 78 : s.rsi <= 45 && s.rsi >= 22
  if (!rsiOk) return null
  return {
    strategy: "MOMENTUM",
    side: d,
    invalidation: s.emaMid,
    stop: c.close - d * 2.5 * s.atr,
    evidence: [
      `${dirWord(d, "Uptrend", "Downtrend")} kuat, ADX ${s.adx.toFixed(0)}`,
      `Histogram MACD berbalik ${dirWord(d, "positif", "negatif")}`,
      `RSI ${s.rsi.toFixed(0)}, volume ${s.rvol.toFixed(2)}× rata-rata`,
    ],
    exit: TRAILING(4),
  }
}

const REJECTION = {
  1: new Set<Pattern["id"]>(["HAMMER", "BULLISH_PIN", "BULLISH_ENGULFING", "MORNING_STAR"]),
  [-1]: new Set<Pattern["id"]>(["SHOOTING_STAR", "BEARISH_PIN", "BEARISH_ENGULFING", "EVENING_STAR"]),
} as const

/** Mean reversion di pasar sideways: pantulan dari tepi range ke tengah. */
const rangeReversion: Detector = ({ candle: c, s, structure, patterns, regime }, d) => {
  if (regime.trend !== "SIDEWAYS" || !(s.adx < 20) || !(s.er < 0.25)) return null
  if (regime.volatility === "HIGH" || regime.volatility === "EXTREME") return null
  const edge = d === 1 ? structure.support : structure.resistance
  const atBand = d === 1 ? c.low <= s.bbLower : c.high >= s.bbUpper
  const atZone =
    edge !== null &&
    (d === 1 ? c.low <= edge.high + 0.25 * s.atr : c.high >= edge.low - 0.25 * s.atr)
  if (!atBand && !atZone) return null
  const rejection = patterns.find((p) => REJECTION[d].has(p.id))
  const turning =
    d * (c.close - c.open) > 0 &&
    isNum(s.rsiPrev) &&
    (d === 1 ? s.rsiPrev < 35 : s.rsiPrev > 65) &&
    d * (s.rsi - s.rsiPrev) > 0
  if (!rejection && !turning) return null
  if (d === 1 ? s.rsi > 45 : s.rsi < 55) return null
  const anchor = d === 1 ? Math.min(c.low, edge?.low ?? c.low) : Math.max(c.high, edge?.high ?? c.high)
  const stop = clampStop(c.close, anchor - d * 0.5 * s.atr, s.atr, d, 0.75, 2.5)
  const risk = Math.abs(c.close - stop)
  // Harus ada ruang minimal 1R ke tengah range.
  if (!(d * (s.bbBasis - c.close) >= risk)) return null
  return {
    strategy: "RANGE_REVERSION",
    side: d,
    invalidation: stop,
    stop,
    evidence: [
      `Pasar sideways (ADX ${s.adx.toFixed(0)}, efisiensi ${s.er.toFixed(2)})`,
      `Harga di ${dirWord(d, "tepi bawah", "tepi atas")} range${atZone ? ` (zona ${fmt(edge.low)}–${fmt(edge.high)})` : " (Bollinger)"}`,
      rejection
        ? `Pola ${PATTERN_LABEL[rejection.id]} sebagai penolakan`
        : `RSI berbalik dari ${s.rsiPrev.toFixed(0)} ke ${s.rsi.toFixed(0)}`,
    ],
    exit: { trailAtr: null, targetsR: [1, 2, 3], scaleOut: [0.5, 0.5, 0], maxBars: 20, breakevenR: null },
  }
}

/** Retest level yang baru ditembus (BOS) dan bertahan. */
const srRetest: Detector = ({ candle: c, s, structure, regime }, d) => {
  const retest = recentEvent(structure, "RETEST", d, 0)
  if (!retest || structure.trend !== d || regime.direction === -d) return null
  if (d * (c.close - c.open) <= 0) return null
  return {
    strategy: "SR_RETEST",
    side: d,
    invalidation: retest.level,
    stop: clampStop(c.close, retest.level - d * s.atr, s.atr, d, 1, 3),
    evidence: [
      `Level ${fmt(retest.level)} yang ditembus diuji ulang dan bertahan`,
      `Struktur ${dirWord(d, "bullish", "bearish")} setelah BOS`,
    ],
    exit: TRAILING(4),
  }
}

/** Pembalikan: CHoCH + divergensi atau sapuan likuiditas, dengan volume. */
const reversal: Detector = ({ candle: c, s, structure }, d) => {
  const choch = recentEvent(structure, "CHOCH", d, 3)
  if (!choch) return null
  const sweep = recentEvent(structure, "SWEEP", d, 10)
  if (structure.divergence !== d && !sweep) return null
  if (!(s.rvol >= 1.2)) return null
  const swing = d === 1 ? structure.lastLow : structure.lastHigh
  if (!swing) return null
  return {
    strategy: "REVERSAL",
    side: d,
    invalidation: swing.price,
    stop: clampStop(c.close, swing.price - d * 0.25 * s.atr, s.atr, d, 1, 3.5),
    evidence: [
      `Change of character ${dirWord(d, "naik", "turun")} di ${fmt(choch.level)}`,
      structure.divergence === d
        ? `Divergensi RSI ${dirWord(d, "bullish", "bearish")} di swing terakhir`
        : `Sapuan likuiditas di ${fmt(sweep!.level)} sebelum berbalik`,
      `Volume ${s.rvol.toFixed(2)}× rata-rata`,
    ],
    exit: { trailAtr: null, targetsR: [2, 3, 4], scaleOut: [0.5, 0.5, 0], maxBars: 40, breakevenR: null },
  }
}

export const STRATEGIES: Record<StrategyId, Detector> = {
  TREND_BREAKOUT: trendBreakout,
  TREND_PULLBACK: trendPullback,
  SQUEEZE_BREAKOUT: squeezeBreakout,
  MOMENTUM: momentum,
  RANGE_REVERSION: rangeReversion,
  SR_RETEST: srRetest,
  REVERSAL: reversal,
}

export const ALL_STRATEGIES = Object.keys(STRATEGIES) as StrategyId[]

/** Strategi yang mengikuti tren: dikenai filter chop & overextension. */
export const TREND_FAMILY = new Set<StrategyId>([
  "TREND_BREAKOUT",
  "TREND_PULLBACK",
  "SQUEEZE_BREAKOUT",
  "MOMENTUM",
  "SR_RETEST",
])

export const BREAKOUT_FAMILY = new Set<StrategyId>(["TREND_BREAKOUT", "SQUEEZE_BREAKOUT"])

export const STRATEGY_LABEL: Record<StrategyId, string> = {
  TREND_BREAKOUT: "Trend breakout",
  TREND_PULLBACK: "Pullback dalam tren",
  SQUEEZE_BREAKOUT: "Breakout squeeze",
  MOMENTUM: "Momentum",
  RANGE_REVERSION: "Mean reversion",
  SR_RETEST: "Retest S/R",
  REVERSAL: "Reversal",
}

export function detectSetups(
  ctx: StrategyContext,
  enabled: StrategyId[],
  sides: Side[]
): Setup[] {
  const out: Setup[] = []
  if (!(ctx.s.atr > 0)) return out
  for (const id of enabled)
    for (const d of sides) {
      const setup = STRATEGIES[id](ctx, d)
      if (setup && d * (ctx.candle.close - setup.stop) > 0) out.push(setup)
    }
  return out
}
