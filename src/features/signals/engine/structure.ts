import type { OHLCV } from "@/types/trading"
import type {
  Bias,
  OrderZone,
  StructureEvent,
  StructureSnapshot,
  Swing,
  Zone,
} from "./types"

/**
 * Struktur pasar yang bisa diuji. Pivot baru dianggap ada setelah `strength`
 * candle di kanannya close, dan semua event dicatat pada candle saat event itu
 * TERDETEKSI — tidak pernah ditempel mundur ke candle pivot.
 */

const MAX_SWINGS = 16
const EVENT_MEMORY_BARS = 20
const RETEST_WINDOW = 15
const FAILED_BREAKOUT_WINDOW = 3
const DIVERGENCE_MEMORY_BARS = 10
/** Lebar cluster swing menjadi satu zona S/R, dalam ATR. */
const ZONE_CLUSTER_ATR = 0.5
const ORDER_ZONE_LOOKBACK = 10

interface Bar {
  candle: OHLCV
  rsi: number
}

export interface StructureState {
  strength: number
  bar: number
  window: Bar[]
  swings: Swing[]
  /** RSI di candle pivot, sejajar dengan swings. */
  swingRsi: number[]
  trend: Bias
  events: StructureEvent[]
  sweptTimes: number[]
  retestedLevels: number[]
  demand: OrderZone | null
  supply: OrderZone | null
  divergence: { side: Bias; bar: number }
}

export function initStructure(strength: number): StructureState {
  return {
    strength,
    bar: 0,
    window: [],
    swings: [],
    swingRsi: [],
    trend: 0,
    events: [],
    sweptTimes: [],
    retestedLevels: [],
    demand: null,
    supply: null,
    divergence: { side: 0, bar: -1 },
  }
}

const lastOf = (swings: Swing[], kind: "H" | "L") => {
  for (let i = swings.length - 1; i >= 0; i--)
    if (swings[i].kind === kind) return swings[i]
  return null
}

function lastIndexOf(swings: Swing[], kind: "H" | "L", before = swings.length) {
  for (let i = before - 1; i >= 0; i--) if (swings[i].kind === kind) return i
  return -1
}

/** Pivot di tengah jendela 2k+1, dikonfirmasi oleh candle terakhir. */
function detectPivots(s: StructureState, intervalMs: number) {
  const k = s.strength
  const w = s.window
  if (w.length < 2 * k + 1) return
  const center = w.length - 1 - k
  const pivot = w[center].candle
  let isHigh = true
  let isLow = true
  for (let i = center - k; i < w.length; i++) {
    if (i === center) continue
    const c = w[i].candle
    const left = i < center
    if (left ? c.high >= pivot.high : c.high > pivot.high) isHigh = false
    if (left ? c.low <= pivot.low : c.low < pivot.low) isLow = false
  }
  const confirmedAt = w[w.length - 1].candle.time + intervalMs
  if (isHigh) addSwing(s, "H", pivot.high, pivot.time, confirmedAt, w[center].rsi)
  if (isLow) addSwing(s, "L", pivot.low, pivot.time, confirmedAt, w[center].rsi)
}

function addSwing(
  s: StructureState,
  kind: "H" | "L",
  price: number,
  time: number,
  confirmedAt: number,
  rsi: number
) {
  const prevIndex = lastIndexOf(s.swings, kind)
  const prev = prevIndex >= 0 ? s.swings[prevIndex] : null
  const label = prev
    ? kind === "H"
      ? price > prev.price
        ? "HH"
        : "LH"
      : price > prev.price
        ? "HL"
        : "LL"
    : null
  if (prev && Number.isFinite(rsi) && Number.isFinite(s.swingRsi[prevIndex])) {
    const prevRsi = s.swingRsi[prevIndex]
    if (kind === "L" && price < prev.price && rsi > prevRsi)
      s.divergence = { side: 1, bar: s.bar }
    if (kind === "H" && price > prev.price && rsi < prevRsi)
      s.divergence = { side: -1, bar: s.bar }
  }
  s.swings.push({ kind, price, time, confirmedAt, label, broken: false })
  s.swingRsi.push(rsi)
  if (s.swings.length > MAX_SWINGS) {
    s.swings.shift()
    s.swingRsi.shift()
  }
}

function pushEvent(s: StructureState, e: Omit<StructureEvent, "bar">) {
  s.events.push({ ...e, bar: s.bar })
}

/** Candle berlawanan terakhir sebelum dorongan = zona demand (atau supply). */
function orderZone(s: StructureState, side: 1 | -1): OrderZone | null {
  const w = s.window
  for (let i = w.length - 2; i >= Math.max(0, w.length - 1 - ORDER_ZONE_LOOKBACK); i--) {
    const c = w[i].candle
    const opposite = side === 1 ? c.close < c.open : c.close > c.open
    if (!opposite) continue
    return side === 1
      ? { side, low: c.low, high: Math.max(c.open, c.close), time: c.time, bar: s.bar }
      : { side, low: Math.min(c.open, c.close), high: c.high, time: c.time, bar: s.bar }
  }
  return null
}

function detectBreaks(s: StructureState, c: OHLCV, atr: number) {
  const high = lastOf(s.swings, "H")
  const low = lastOf(s.swings, "L")

  if (high && !high.broken) {
    if (c.close > high.price) {
      high.broken = true
      pushEvent(s, { type: s.trend === -1 ? "CHOCH" : "BOS", side: 1, level: high.price, time: c.time })
      s.trend = 1
      s.demand = orderZone(s, 1) ?? s.demand
    } else if (c.high > high.price && !s.sweptTimes.includes(high.time)) {
      s.sweptTimes.push(high.time)
      pushEvent(s, { type: "SWEEP", side: -1, level: high.price, time: c.time })
    }
  }
  if (low && !low.broken) {
    if (c.close < low.price) {
      low.broken = true
      pushEvent(s, { type: s.trend === 1 ? "CHOCH" : "BOS", side: -1, level: low.price, time: c.time })
      s.trend = -1
      s.supply = orderZone(s, -1) ?? s.supply
    } else if (c.low < low.price && !s.sweptTimes.includes(low.time)) {
      s.sweptTimes.push(low.time)
      pushEvent(s, { type: "SWEEP", side: 1, level: low.price, time: c.time })
    }
  }
  if (s.sweptTimes.length > MAX_SWINGS) s.sweptTimes.shift()

  // Breakout gagal & retest dari BOS/CHoCH yang masih baru.
  for (const e of s.events) {
    if (e.type !== "BOS" && e.type !== "CHOCH") continue
    const age = s.bar - e.bar
    if (age === 0) continue
    const failed = s.events.some(
      (x) => x.type === "FAILED_BREAKOUT" && x.level === e.level
    )
    if (failed) continue
    const backInside = e.side === 1 ? c.close < e.level : c.close > e.level
    if (age <= FAILED_BREAKOUT_WINDOW && backInside) {
      pushEvent(s, { type: "FAILED_BREAKOUT", side: e.side === 1 ? -1 : 1, level: e.level, time: c.time })
      continue
    }
    if (age > RETEST_WINDOW || s.retestedLevels.includes(e.level)) continue
    const touched =
      e.side === 1
        ? c.low <= e.level + 0.25 * atr && c.close > e.level
        : c.high >= e.level - 0.25 * atr && c.close < e.level
    if (touched) {
      s.retestedLevels.push(e.level)
      if (s.retestedLevels.length > MAX_SWINGS) s.retestedLevels.shift()
      pushEvent(s, { type: "RETEST", side: e.side, level: e.level, time: c.time })
    }
  }

  // Zona yang sudah ditembus close tidak berlaku lagi.
  if (s.demand && c.close < s.demand.low) s.demand = null
  if (s.supply && c.close > s.supply.high) s.supply = null
}

/** Cluster level swing yang berdekatan menjadi zona support/resistance. */
export function buildZones(swings: Swing[], atr: number): Zone[] {
  if (!(atr > 0) || swings.length === 0) return []
  const sorted = [...swings].sort((a, b) => a.price - b.price)
  const zones: Zone[] = []
  for (const sw of sorted) {
    const last = zones.at(-1)
    if (last && sw.price - last.high <= ZONE_CLUSTER_ATR * atr) {
      last.high = sw.price
      last.touches++
      last.lastTime = Math.max(last.lastTime, sw.time)
    } else {
      zones.push({ low: sw.price, high: sw.price, touches: 1, lastTime: sw.time })
    }
  }
  return zones
}

export function pushStructure(
  s: StructureState,
  c: OHLCV,
  rsi: number,
  atr: number,
  intervalMs: number
): StructureSnapshot {
  s.bar++
  s.window.push({ candle: c, rsi })
  const keep = Math.max(2 * s.strength + 1, ORDER_ZONE_LOOKBACK + 1)
  if (s.window.length > keep) s.window.shift()

  // Break dicek terhadap swing yang sudah diketahui SEBELUM candle ini.
  if (atr > 0) detectBreaks(s, c, atr)
  detectPivots(s, intervalMs)
  s.events = s.events.filter((e) => s.bar - e.bar <= EVENT_MEMORY_BARS)

  const lastH = lastOf(s.swings, "H")
  const lastL = lastOf(s.swings, "L")
  const swingBias: Bias =
    lastH?.label === "HH" && lastL?.label === "HL"
      ? 1
      : lastH?.label === "LH" && lastL?.label === "LL"
        ? -1
        : 0

  const zones = buildZones(s.swings, atr)
  let support: Zone | null = null
  let resistance: Zone | null = null
  for (const z of zones) {
    const mid = (z.low + z.high) / 2
    if (mid <= c.close) support = z
    else if (!resistance) resistance = z
  }

  const divergence =
    s.bar - s.divergence.bar <= DIVERGENCE_MEMORY_BARS ? s.divergence.side : 0

  return {
    bar: s.bar,
    swingBias,
    trend: s.trend,
    lastHigh: lastH && { ...lastH },
    lastLow: lastL && { ...lastL },
    events: s.events,
    support,
    resistance,
    zones,
    demand: s.demand,
    supply: s.supply,
    divergence,
  }
}

/** Event terbaru dengan tipe & sisi tertentu dalam N candle terakhir. */
export function recentEvent(
  snap: StructureSnapshot,
  type: StructureEvent["type"],
  side: 1 | -1,
  withinBars: number
): StructureEvent | null {
  for (let i = snap.events.length - 1; i >= 0; i--) {
    const e = snap.events[i]
    if (snap.bar - e.bar > withinBars) break
    if (e.type === type && e.side === side) return e
  }
  return null
}
