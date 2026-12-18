/**
 * Mengubah hasil getShortDetail menjadi penanda & garis harga chart. Fungsi
 * murni — chart sendiri tidak tahu apa pun tentang strategi short.
 */
import type { ChartLevel, ChartMarker } from "@/components/charts/chart-signals"
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import type { PositionState } from "@/features/paper/core/types"
import type { ShortClass, TradePlan } from "./engine/types"

export type Overlay = "signals" | "closes" | "trades" | "plan" | "positions"

export const OVERLAY_LABEL: Record<Overlay, string> = {
  signals: "Sinyal SHORT",
  closes: "CLOSE SHORT",
  trades: "Trade paper",
  plan: "Rencana aktif",
  positions: "Posisi terbuka",
}

export interface ChartSignal {
  key: string
  barTime: number
  classification: ShortClass
  confidence: number
  plan: TradePlan | null
  reasons: string[]
}
export interface ChartClose {
  signalKey: string
  barTime: number
  price: number
  reason: string
}
export interface ChartTrade {
  id: string
  entryTime: number
  exitTime: number
  entryPrice: string
  exitPrice: string
  netPnl: string
  exitReason: string
}
export interface ChartPosition {
  id: string
  openedAt: number
  state: PositionState
}

/** Candle mingguan Bitget (UTC) mulai Senin; epoch jatuh pada Kamis. */
const WEEK_OFFSET = 4 * 86_400_000

/** Waktu buka candle yang memuat `ms`. */
export function barOpen(ms: number, interval: MarketInterval): number {
  const step = INTERVAL_MS[interval]
  const offset = interval === "1w" ? WEEK_OFFSET : 0
  return Math.floor((ms - offset) / step) * step + offset
}

export const markerId = {
  signal: (key: string) => `sig:${key}`,
  close: (key: string, bar: number) => `close:${bar}:${key}`,
  entry: (id: string) => `te:${id}`,
  exit: (id: string) => `tx:${id}`,
}

export function buildShortMarkers(
  input: { signals: ChartSignal[]; closes: ChartClose[]; trades: ChartTrade[]; positions: ChartPosition[] },
  interval: MarketInterval,
  show: ReadonlySet<Overlay>
): ChartMarker[] {
  const out: ChartMarker[] = []
  if (show.has("signals"))
    for (const s of input.signals)
      out.push({
        id: markerId.signal(s.key),
        time: s.barTime,
        direction: "down",
        label: `${s.classification === "STRONG_SHORT" ? "STRONG " : ""}SHORT ${s.confidence}`,
        strong: s.classification === "STRONG_SHORT",
      })
  if (show.has("closes"))
    for (const c of input.closes)
      out.push({ id: markerId.close(c.signalKey, c.barTime), time: c.barTime, direction: "up", label: "CLOSE", shape: "circle", tone: "up" })
  if (show.has("trades")) {
    for (const t of input.trades) {
      const pnl = Number(t.netPnl)
      out.push({ id: markerId.entry(t.id), time: barOpen(t.entryTime, interval), direction: "down", label: "Entry", shape: "square", tone: "neutral" })
      out.push({
        id: markerId.exit(t.id),
        time: barOpen(t.exitTime, interval),
        direction: "up",
        label: `Exit ${pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toFixed(2)}`,
        shape: "circle",
        tone: pnl >= 0 ? "up" : "down",
      })
    }
  }
  if (show.has("positions"))
    for (const p of input.positions)
      out.push({ id: `pe:${p.id}`, time: barOpen(p.openedAt, interval), direction: "down", label: "Posisi", shape: "square", tone: "warn" })
  return out
}

export function buildShortLevels(plan: TradePlan | null, positions: ChartPosition[], show: ReadonlySet<Overlay>): ChartLevel[] {
  const out: ChartLevel[] = []
  if (plan && show.has("plan")) {
    out.push({ price: plan.entry, label: "Entry", tone: "neutral" })
    out.push({ price: plan.stopLoss, label: "SL", tone: "down" })
    plan.takeProfits.forEach((tp, i) => out.push({ price: tp, label: `TP${i + 1}`, tone: "up" }))
  }
  if (show.has("positions"))
    for (const p of positions) {
      const s = p.state
      out.push({ price: Number(s.entryPrice), label: "Posisi entry", tone: "neutral", solid: true })
      if (s.stopLoss) out.push({ price: Number(s.stopLoss), label: "Posisi SL", tone: "down", solid: true })
      s.takeProfits.forEach((t, i) => !t.hit && out.push({ price: Number(t.price), label: `Posisi TP${i + 1}`, tone: "up", solid: true }))
      out.push({ price: Number(s.liquidationPrice), label: "Likuidasi", tone: "warn", solid: true })
    }
  return out.filter((l) => Number.isFinite(l.price) && l.price > 0)
}

/**
 * Gabungkan candle close dari server dengan candle live dari WebSocket.
 * Candle live hanya dipakai bila lebih baru dari candle close terakhir.
 */
export function mergeLive(closed: OHLCV[], live: OHLCV[]): OHLCV[] {
  const lastClosed = closed.at(-1)?.time ?? -Infinity
  const fresh = live.filter((c) => c.time > lastClosed).sort((a, b) => a.time - b.time)
  return fresh.length ? [...closed, ...fresh] : closed
}

/** Simpan/perbarui satu candle live (maks. beberapa candle terakhir). */
export function upsertLive(list: OHLCV[], c: OHLCV, keep = 3): OHLCV[] {
  const next = list.filter((x) => x.time !== c.time)
  next.push(c)
  return next.sort((a, b) => a.time - b.time).slice(-keep)
}
