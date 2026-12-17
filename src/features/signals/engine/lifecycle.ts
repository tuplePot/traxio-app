import type { OHLCV } from "@/types/trading"
import { sideCostPct } from "./profiles"
import type {
  CostModel,
  ExitReason,
  Outcome,
  PartialExit,
  Side,
  SignalStatus,
  StatusChange,
  TrackedSignal,
} from "./types"

/**
 * Siklus hidup sinyal & simulasi eksekusi hipotetis. Fungsi yang sama dipakai
 * untuk sinyal live di chart dan untuk backtest, jadi hasil keduanya tidak
 * bisa berbeda logika.
 *
 * Aturan eksekusi (konservatif):
 * - Sinyal diketahui saat candle close → entry paling cepat di OPEN candle berikutnya.
 * - Open di dalam zona → isi di open. Open di luar zona → isi saat harga kembali
 *   ke tepi zona. Isi di tengah candle tidak boleh memakai target di candle itu.
 * - Stop & target tersentuh di candle yang sama → stop dianggap lebih dulu,
 *   kecuali `intrabar` (data timeframe kecil) membuktikan sebaliknya.
 * - Gap melewati stop/target → isi di harga open.
 */

/** Urutan stop vs target di dalam satu candle dari data timeframe lebih kecil. */
export type IntrabarResolver = (
  candle: OHLCV,
  side: Side,
  stop: number,
  target: number
) => "stop" | "target" | "unknown"

export interface LifecycleContext {
  candle: OHLCV
  /** ATR pada close candle ini (untuk trailing). */
  atr: number
  bar: number
  costs: CostModel
  intrabar?: IntrabarResolver
}

function change(
  sig: TrackedSignal,
  status: SignalStatus,
  time: number,
  price: number,
  reason: string
): StatusChange {
  const c = { status, time, price, reason }
  sig.status = status
  sig.history.push(c)
  return c
}

export function costR(
  sig: TrackedSignal,
  costs: CostModel,
  exitPrice: number
): number {
  if (!sig.entry || !sig.plan) return 0
  const d = sig.side
  const risk = d * (sig.entry.price - sig.plan.stop)
  if (!(risk > 0)) return 0
  const tick = sig.plan.tickSize
  const entryPct = sideCostPct(costs, d === 1 ? "buy" : "sell", sig.entry.price, tick)
  const exitPct = sideCostPct(costs, d === 1 ? "sell" : "buy", exitPrice, tick)
  return ((sig.entry.price * entryPct) / 100 + (exitPrice * exitPct) / 100) / risk
}

function exitPart(
  sig: TrackedSignal,
  time: number,
  price: number,
  fraction: number,
  reason: ExitReason
): PartialExit {
  const d = sig.side
  const risk = d * (sig.entry!.price - sig.plan!.stop)
  const part = { time, price, fraction, reason, grossR: (d * (price - sig.entry!.price)) / risk }
  sig.exits.push(part)
  sig.remaining = Math.max(0, sig.remaining - fraction)
  return part
}

function finish(sig: TrackedSignal, ctx: LifecycleContext, reason: ExitReason): StatusChange {
  const last = sig.exits.at(-1)!
  let gross = 0
  let net = 0
  for (const e of sig.exits) {
    gross += e.fraction * e.grossR
    net += e.fraction * (e.grossR - costR(sig, ctx.costs, e.price))
  }
  const outcome: Outcome = {
    grossR: gross,
    netR: net,
    exitTime: last.time,
    exitPrice: last.price,
    reason,
    bars: ctx.bar - sig.entry!.bar,
  }
  sig.outcome = outcome
  const status: SignalStatus =
    reason === "TARGET" ? "TARGET_REACHED" : reason === "TIME" ? "CLOSED" : "STOP_LOSS_REACHED"
  const text =
    reason === "TARGET"
      ? "Target terakhir tercapai"
      : reason === "TIME"
        ? "Batas waktu posisi"
        : reason === "TRAILING_STOP"
          ? "Trailing stop tersentuh"
          : reason === "BREAKEVEN_STOP"
            ? "Stop di harga entry tersentuh"
            : "Stop loss tersentuh"
  return change(sig, status, ctx.candle.time, last.price, `${text} (${net >= 0 ? "+" : ""}${net.toFixed(2)}R setelah biaya)`)
}

/** Coba isi entry. Mengembalikan harga isi dan apakah di open. */
function tryFill(sig: TrackedSignal, c: OHLCV): { price: number; atOpen: boolean } | null {
  const { entryLow, entryHigh } = sig.plan!
  if (c.open >= entryLow && c.open <= entryHigh) return { price: c.open, atOpen: true }
  if (c.open > entryHigh && c.low <= entryHigh) return { price: entryHigh, atOpen: false }
  if (c.open < entryLow && c.high >= entryLow) return { price: entryLow, atOpen: false }
  return null
}

function updateExcursion(sig: TrackedSignal, favorable: number, adverse: number) {
  const d = sig.side
  const risk = d * (sig.entry!.price - sig.plan!.stop)
  if (!(risk > 0)) return
  sig.mfeR = Math.max(sig.mfeR, (d * (favorable - sig.entry!.price)) / risk)
  sig.maeR = Math.max(sig.maeR, (d * (sig.entry!.price - adverse)) / risk)
}

function processActive(sig: TrackedSignal, ctx: LifecycleContext, atOpen: boolean): StatusChange[] {
  const out: StatusChange[] = []
  const { candle: c } = ctx
  const plan = sig.plan!
  const policy = sig.exitPolicy!
  const d = sig.side
  const stop = sig.stop!
  const hi = d === 1 ? c.high : c.low
  const lo = d === 1 ? c.low : c.high
  const stopHit = d * (lo - stop) <= 0
  const stopPrice = d * (c.open - stop) <= 0 ? c.open : stop
  const reasonFor = (): ExitReason =>
    d * (stop - plan.stop) > 0
      ? sig.entry && Math.abs(stop - sig.entry.price) < plan.tickSize / 2
        ? "BREAKEVEN_STOP"
        : "TRAILING_STOP"
      : "STOP_LOSS"

  // Target yang masih punya porsi untuk ditutup.
  const pending: number[] = []
  const hitTargets = sig.exits.filter((e) => e.reason === "TARGET").length
  for (let i = hitTargets; i < plan.targets.length; i++)
    if ((policy.scaleOut[i] ?? 0) > 0) pending.push(i)
  const reachable = atOpen ? pending.filter((i) => d * (hi - plan.targets[i]) >= 0) : []

  let stopFirst = stopHit
  if (stopHit && reachable.length > 0) {
    const order = ctx.intrabar?.(c, d, stop, plan.targets[reachable[0]]) ?? "unknown"
    stopFirst = order !== "target"
  }

  if (!stopFirst || !stopHit) {
    for (const i of reachable) {
      if (sig.remaining <= 1e-9) break
      const target = plan.targets[i]
      const price = d * (c.open - target) >= 0 ? c.open : target
      const isLast = i === plan.targets.length - 1 || pending.at(-1) === i
      const fraction = isLast && policy.trailAtr === null && policy.maxBars === null
        ? sig.remaining
        : Math.min(sig.remaining, policy.scaleOut[i])
      exitPart(sig, c.time, price, fraction, "TARGET")
    }
  }

  if (sig.remaining > 1e-9 && stopHit) {
    const reason = reasonFor()
    exitPart(sig, c.time, stopPrice, sig.remaining, reason)
    updateExcursion(sig, atOpen && !stopFirst ? hi : sig.entry!.price, stopPrice)
    out.push(finish(sig, ctx, reason))
    return out
  }

  // Isi di tengah candle: ekstrem menguntungkan bisa terjadi sebelum entry.
  const entryPrice = sig.entry!.price
  const favorable = atOpen
    ? hi
    : d === 1
      ? Math.max(entryPrice, c.close)
      : Math.min(entryPrice, c.close)
  updateExcursion(sig, favorable, lo)

  if (sig.remaining <= 1e-9) {
    out.push(finish(sig, ctx, "TARGET"))
    return out
  }

  if (policy.maxBars !== null && ctx.bar - sig.entry!.bar >= policy.maxBars) {
    exitPart(sig, c.time, c.close, sig.remaining, "TIME")
    out.push(finish(sig, ctx, "TIME"))
    return out
  }

  // Stop baru berlaku mulai candle berikutnya.
  sig.extreme = d === 1 ? Math.max(sig.extreme!, c.high) : Math.min(sig.extreme!, c.low)
  let next = stop
  if (policy.trailAtr !== null && ctx.atr > 0) {
    const trail = sig.extreme - d * policy.trailAtr * ctx.atr
    next = d === 1 ? Math.max(next, trail) : Math.min(next, trail)
  }
  if (policy.breakevenR !== null && sig.mfeR >= policy.breakevenR)
    next = d === 1 ? Math.max(next, sig.entry!.price) : Math.min(next, sig.entry!.price)
  sig.stop = next
  return out
}

/**
 * Proses satu candle close untuk sinyal yang masih terbuka. Sinyal diubah di
 * tempat; perubahan status dikembalikan untuk notifikasi & penanda chart.
 */
export function stepSignal(sig: TrackedSignal, ctx: LifecycleContext): StatusChange[] {
  if (!sig.plan || !sig.exitPolicy) return []
  const c = ctx.candle
  const d = sig.side

  if (sig.status === "CONFIRMED") {
    const age = ctx.bar - sig.bar - sig.plan.delayBars
    if (age <= 0) return []
    if (age > sig.plan.expiresAfterBars)
      return [change(sig, "EXPIRED", c.time, c.open, `Harga tidak masuk zona entry dalam ${sig.plan.expiresAfterBars} candle`)]
    if (d * (c.open - sig.plan.stop) <= 0)
      return [change(sig, "INVALIDATED", c.time, c.open, "Harga dibuka melewati stop sebelum entry")]
    const fill = tryFill(sig, c)
    if (!fill) {
      if (d * (c.close - sig.plan.invalidation) < 0 || d * ((d === 1 ? c.low : c.high) - sig.plan.stop) <= 0)
        return [change(sig, "INVALIDATED", c.time, c.close, "Setup batal sebelum entry: harga melewati level invalidasi")]
      return []
    }
    sig.entry = { time: c.time, price: fill.price, bar: ctx.bar }
    sig.stop = sig.plan.stop
    sig.extreme = fill.price
    const out = [change(sig, "ACTIVE", c.time, fill.price, fill.atOpen ? "Entry di open candle" : "Entry saat harga kembali ke zona")]
    return [...out, ...processActive(sig, ctx, fill.atOpen)]
  }

  if (sig.status === "ACTIVE") return processActive(sig, ctx, true)
  return []
}

/** Tutup paksa (mis. data exchange dikoreksi). */
export function cancelSignal(sig: TrackedSignal, time: number, reason: string): StatusChange {
  return change(sig, "CANCELLED", time, sig.price, reason)
}
