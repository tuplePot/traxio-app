import type { OHLCV } from "@/types/trading"
import type {
  Condition,
  HtfTrend,
  IndicatorSnapshot,
  OpenContext,
  SignalConfig,
} from "../types"

const HTF_LABEL: Record<HtfTrend, string> = {
  1: "naik",
  0: "campuran",
  [-1]: "turun",
}

/** Harga dengan presisi secukupnya untuk teks alasan. */
export function formatLevel(n: number): string {
  return n >= 100 ? n.toFixed(2) : n.toPrecision(5)
}

interface EntryInput {
  candle: OHLCV
  snapshot: IndicatorSnapshot
  htf: HtfTrend | null
  bullishScore: number
  /** Candle sejak SELL terakhir; null kalau belum pernah. */
  barsSinceExit: number | null
  config: SignalConfig
}

/** Semua syarat BUY beserta statusnya. BUY = semuanya lolos. */
export function entryConditions({
  candle,
  snapshot: s,
  htf,
  bullishScore,
  barsSinceExit,
  config,
}: EntryInput): Condition[] {
  const conditions: Condition[] = [
    {
      id: "breakout",
      label: `Breakout ${config.breakoutPeriod} candle`,
      passed: candle.close > s.breakoutHigh,
      detail: `Close ${formatLevel(candle.close)}, batas ${formatLevel(s.breakoutHigh)}`,
    },
    {
      id: "trend",
      label: "Tren naik",
      passed: s.emaFast > s.emaMid && candle.close > s.emaSlow,
      detail:
        `EMA${config.emaFast} ${s.emaFast > s.emaMid ? ">" : "≤"} EMA${config.emaMid}, ` +
        `harga ${candle.close > s.emaSlow ? "di atas" : "di bawah"} EMA${config.emaSlow}`,
    },
    {
      id: "htf",
      label: "Timeframe besar searah",
      passed: !config.requireHtf || htf === 1,
      detail: htf === null ? "Data belum cukup" : `Tren ${HTF_LABEL[htf]}`,
    },
  ]
  if (config.minRvol > 0)
    conditions.push({
      id: "volume",
      label: `Volume > ${config.minRvol}× rata-rata`,
      passed: s.rvol > config.minRvol,
      detail: `${s.rvol.toFixed(2)}× rata-rata`,
    })
  if (config.minEfficiency > 0)
    conditions.push({
      id: "efficiency",
      label: "Market tidak sideways",
      passed: s.efficiency > config.minEfficiency,
      detail: `Efisiensi ${s.efficiency.toFixed(2)}, minimal ${config.minEfficiency}`,
    })
  conditions.push(
    {
      id: "score",
      label: `Skor minimal ${config.minScore}`,
      passed: bullishScore >= config.minScore,
      detail: `${Math.round(bullishScore)}/100`,
    },
    {
      id: "cooldown",
      label: "Jeda setelah SELL",
      passed: barsSinceExit === null || barsSinceExit >= config.cooldownBars,
      detail:
        barsSinceExit === null
          ? "Belum ada SELL"
          : `${barsSinceExit} dari ${config.cooldownBars} candle`,
    }
  )
  return conditions
}

/** Buka konteks BUY. null kalau stop jatuh di bawah nol (volatilitas ekstrem). */
export function openContext(
  signalId: string,
  candle: OHLCV,
  atr: number,
  config: SignalConfig
): OpenContext | null {
  const initialStop = candle.close - config.stopAtr * atr
  if (!(initialStop > 0)) return null
  return {
    signalId,
    entryTime: candle.time,
    entryPrice: candle.close,
    initialStop,
    stop: initialStop,
    highest: candle.close,
  }
}

/**
 * Cek stop terhadap candle ini. Harga keluar = stop, atau open kalau candle
 * langsung dibuka di bawah stop (gap).
 */
export function checkStop(open: OpenContext, candle: OHLCV): number | null {
  return candle.low <= open.stop ? Math.min(candle.open, open.stop) : null
}

/** Naikkan trailing stop setelah candle selesai. Tidak pernah turun. */
export function trailStop(
  open: OpenContext,
  candle: OHLCV,
  atr: number,
  config: SignalConfig
): OpenContext {
  const highest = Math.max(open.highest, candle.high)
  return {
    ...open,
    highest,
    stop: Math.max(open.stop, highest - config.trailAtr * atr),
  }
}
