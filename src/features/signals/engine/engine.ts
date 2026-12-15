import { INTERVAL_MS } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { closedCount } from "@/utils/candles"
import type {
  EngineInput,
  Evaluation,
  HtfPoint,
  HtfTrend,
  OpenContext,
  Signal,
  SignalConfig,
} from "../types"
import { HIGHER_TIMEFRAME, buildHtfTrend, htfTrendAt } from "./htf"
import { INITIAL_INDICATORS, nextIndicators, warmupBars } from "./indicators"
import type { IndicatorState } from "./indicators"
import { classifyStrength, scoreDirection } from "./scoring"
import {
  checkStop,
  entryConditions,
  formatLevel,
  openContext,
  trailStop,
} from "./strategy"

export interface EngineState {
  indicators: IndicatorState
  open: OpenContext | null
  /** Jumlah candle saat SELL terakhir. */
  exitedAt: number | null
}

export const INITIAL_STATE: EngineState = {
  indicators: INITIAL_INDICATORS,
  open: null,
  exitedAt: null,
}

/**
 * Proses satu candle. Fungsi murni: dipakai untuk histori, realtime, preview
 * (hasil state-nya dibuang), dan backtest, sehingga logikanya tidak bisa beda.
 */
export function step(
  state: EngineState,
  candle: OHLCV,
  htf: HtfTrend | null,
  config: SignalConfig,
  status: Signal["status"] = "CONFIRMED"
): { state: EngineState; evaluation: Evaluation } {
  const { state: indicators, snapshot } = nextIndicators(
    state.indicators,
    candle,
    config
  )
  const base = { time: candle.time, price: candle.close, htfTrend: htf }

  if (indicators.count <= warmupBars(config)) {
    return {
      state: { ...state, indicators },
      evaluation: {
        ...base,
        ready: false,
        snapshot: null,
        bullish: null,
        bearish: null,
        conditions: [],
        open: null,
        signal: null,
      },
    }
  }

  const bullish = scoreDirection(candle, snapshot, htf, 1)
  const bearish = scoreDirection(candle, snapshot, htf, -1)
  let { open, exitedAt } = state
  let signal: Signal | null = null

  if (open) {
    const exitPrice = checkStop(open, candle)
    if (exitPrice === null) {
      open = trailStop(open, candle, snapshot.atr, config)
    } else {
      const trailing = open.stop > open.initialStop
      signal = {
        id: `SELL-${candle.time}`,
        type: "SELL",
        time: candle.time,
        price: exitPrice,
        score: bearish.total,
        strength: classifyStrength(bearish.total),
        status,
        reasons: [
          trailing
            ? `Harga menyentuh trailing stop ${formatLevel(open.stop)} (${config.trailAtr} ATR dari harga tertinggi)`
            : `Harga menyentuh stop loss awal ${formatLevel(open.stop)}`,
          `Keluar dari BUY di ${formatLevel(open.entryPrice)}`,
        ],
        snapshot,
        htfTrend: htf,
        htfConflict: htf === 1,
        stopLoss: null,
        exit: {
          reason: trailing ? "TRAILING_STOP" : "STOP_LOSS",
          entryTime: open.entryTime,
          entryPrice: open.entryPrice,
          resultR:
            (exitPrice - open.entryPrice) /
            (open.entryPrice - open.initialStop),
        },
      }
      open = null
      exitedAt = indicators.count
    }
  }

  const conditions = entryConditions({
    candle,
    snapshot,
    htf,
    bullishScore: bullish.total,
    barsSinceExit: exitedAt === null ? null : indicators.count - exitedAt,
    config,
  })

  // Satu candle paling banyak satu sinyal, dan tidak ada BUY saat BUY masih aktif.
  if (!open && !signal && conditions.every((c) => c.passed)) {
    const id = `BUY-${candle.time}`
    open = openContext(id, candle, snapshot.atr, config)
    if (open) {
      signal = {
        id,
        type: "BUY",
        time: candle.time,
        price: candle.close,
        score: bullish.total,
        strength: classifyStrength(bullish.total),
        status,
        reasons: conditions
          .filter((c) => c.id !== "score" && c.id !== "cooldown")
          .map((c) => `${c.label}: ${c.detail}`),
        snapshot,
        htfTrend: htf,
        htfConflict: htf === -1,
        stopLoss: open.initialStop,
        exit: null,
      }
    }
  }

  return {
    state: { indicators, open, exitedAt },
    evaluation: {
      ...base,
      ready: true,
      snapshot,
      bullish,
      bearish,
      conditions,
      open,
      signal,
    },
  }
}

/** Sesi engine untuk satu simbol + timeframe + config. Immutable. */
export interface SignalSession {
  config: SignalConfig
  interval: EngineInput["interval"]
  /** false = dihitung sebelum data timeframe besar tersedia → harus diulang. */
  hasHtf: boolean
  state: EngineState
  lastCandle: OHLCV | null
  /** Hanya sinyal CONFIRMED, urut waktu. */
  signals: Signal[]
  evaluation: Evaluation | null
}

function newSession(input: EngineInput, hasHtf: boolean): SignalSession {
  return {
    config: input.config,
    interval: input.interval,
    hasHtf,
    state: INITIAL_STATE,
    lastCandle: null,
    signals: [],
    evaluation: null,
  }
}

/**
 * Di awal window, engine belum tahu BUY/cooldown yang sudah berjalan sebelumnya,
 * jadi sinyal di ujung kiri bisa beda setelah reload. Pada uji data 2020–2026
 * dengan window 2000: setelah 500 candle, Balanced & Conservative identik dengan
 * histori penuh (Aggressive beda ±0,1%); setelah 1000 candle, semuanya identik.
 */
const BURN_IN_BARS = 500
const MAX_STABLE_BARS = 1000
const MIN_STABLE_BARS = 500

/**
 * Waktu candle pertama yang sinyalnya aman ditampilkan, yaitu tidak akan berubah
 * setelah halaman dimuat ulang. null kalau belum ada candle.
 */
export function stableSince(candles: OHLCV[]): number | null {
  const bars = Math.min(
    MAX_STABLE_BARS,
    Math.max(MIN_STABLE_BARS, candles.length - BURN_IN_BARS)
  )
  return candles.at(-bars)?.time ?? candles.at(0)?.time ?? null
}

const sameCandle = (a: OHLCV, b: OHLCV) =>
  a.open === b.open &&
  a.high === b.high &&
  a.low === b.low &&
  a.close === b.close &&
  a.volume === b.volume

/** Index candle pertama yang belum diproses; -1 kalau sesi lama tidak nyambung. */
function resumeIndex(session: SignalSession, candles: OHLCV[]): number {
  const last = session.lastCandle
  if (!last) return 0
  for (let i = candles.length - 1; i >= 0 && candles[i].time >= last.time; i--)
    if (candles[i].time === last.time)
      return sameCandle(candles[i], last) ? i + 1 : -1
  return -1
}

/**
 * Sumber realtime mengirim close 4H dan close 1D sebagai dua pesan terpisah.
 * Kalau candle timeframe besar yang tutup bersamaan belum tiba, candle ini
 * ditunda — kalau tidak, hasil realtime bisa beda dengan hasil setelah reload.
 */
function htfPending(
  points: HtfPoint[],
  closeTime: number,
  input: EngineInput
): boolean {
  const htf = HIGHER_TIMEFRAME[input.interval]
  const last = points.at(-1)
  if (!htf || !last || input.source === "yahoo") return false
  return last.closeTime <= closeTime - INTERVAL_MS[htf]
}

/**
 * Majukan sesi dengan data terbaru. Candle yang sudah diproses tidak dihitung
 * ulang, jadi sinyal yang sudah terkonfirmasi tidak berubah.
 */
export function advanceSession(
  previous: SignalSession | null,
  input: EngineInput
): { session: SignalSession; preview: Evaluation | null } {
  const { candles, interval, config } = input
  const htfInterval = HIGHER_TIMEFRAME[interval]
  const points = htfInterval
    ? buildHtfTrend(input.htfCandles, htfInterval, config)
    : []
  const ms = INTERVAL_MS[interval]
  const closed = candles.slice(0, closedCount(candles))

  const hasHtf = points.length > 0
  let session =
    previous &&
    previous.config === config &&
    previous.interval === interval &&
    (previous.hasHtf || !hasHtf)
      ? previous
      : newSession(input, hasHtf)
  let start = resumeIndex(session, closed)
  if (start < 0) {
    session = newSession(input, hasHtf)
    start = 0
  }

  let { state, evaluation, lastCandle } = session
  const added: Signal[] = []
  let pending = false
  for (let i = start; i < closed.length; i++) {
    const closeTime = closed[i].time + ms
    // Hanya candle terbaru yang bisa menunggu; histori selalu sudah lengkap.
    if (i === closed.length - 1 && htfPending(points, closeTime, input)) {
      pending = true
      break
    }
    const next = step(state, closed[i], htfTrendAt(points, closeTime), config)
    state = next.state
    evaluation = next.evaluation
    lastCandle = closed[i]
    if (next.evaluation.signal) added.push(next.evaluation.signal)
  }

  if (lastCandle !== session.lastCandle)
    session = {
      ...session,
      state,
      evaluation,
      lastCandle,
      signals: added.length ? [...session.signals, ...added] : session.signals,
    }

  const running = candles.at(-1)
  const preview =
    !pending && running && candles.length > closed.length
      ? step(state, running, points.at(-1)?.trend ?? null, config, "PREVIEW")
          .evaluation
      : null
  return { session, preview }
}
