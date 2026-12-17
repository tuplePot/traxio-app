/**
 * Mekanik posisi SHORT futures USDT-M isolated (simulasi). Fungsi murni:
 * dipakai identik oleh paper trading live dan backtest.
 *
 *   PnL short          = (entry − exit) × qty
 *   Margin isolated    = notional / leverage
 *   Fee                = notional × fee rate (taker untuk market/stop, maker untuk limit)
 *   Slippage           = harga fill lebih buruk dari referensi: jual lebih rendah, beli lebih tinggi
 *   Funding (short)    = qty × mark × rate; rate positif → short MENERIMA
 *   Likuidasi (short)  = harga saat margin + PnL ≤ maintenance margin + fee tutup:
 *                        P = (margin + entry × qty) / (qty × (1 + mmr + takerFee))
 *                        Ini perkiraan (Bitget juga memperhitungkan tier & biaya lain).
 */
import { ZERO, d, dmax, dmin, str, toStep } from "./decimal"
import type { Dec, DecInput } from "./decimal"
import type {
  ContractSpec,
  CostSettings,
  ExitReason,
  Fill,
  OrderType,
  PositionState,
  TakeProfitLevel,
  TrailingStop,
} from "./types"

export class PaperTradeError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

const feeRateFor = (type: OrderType, costs: CostSettings) => d(type === "LIMIT" ? costs.makerFeeRate : costs.takerFeeRate)

/** Harga fill dengan slippage, dibulatkan ke tick ke arah yang merugikan. */
export function fillPrice(ref: DecInput, action: "SELL" | "BUY", type: OrderType, spec: ContractSpec, costs: CostSettings): Dec {
  if (type === "LIMIT") return toStep(ref, spec.tickSize, "near")
  const slip = d(costs.slippageRate)
  const raw = action === "SELL" ? d(ref).mul(d(1).minus(slip)) : d(ref).mul(d(1).plus(slip))
  return toStep(raw, spec.tickSize, action === "SELL" ? "down" : "up")
}

export function liquidationPrice(entry: DecInput, qty: DecInput, margin: DecInput, mmr: DecInput, takerFee: DecInput): Dec {
  const q = d(qty)
  if (q.lte(0)) return ZERO
  return d(margin).plus(d(entry).mul(q)).div(q.mul(d(1).plus(mmr).plus(takerFee)))
}

export const marginFor = (notional: DecInput, leverage: number) => d(notional).div(leverage)

export function unrealizedPnl(pos: Pick<PositionState, "entryPrice" | "qty">, mark: DecInput): Dec {
  return d(pos.entryPrice).minus(mark).mul(pos.qty)
}

/** ROI posisi terhadap margin (persen). */
export function positionRoi(pos: Pick<PositionState, "entryPrice" | "qty" | "margin">, mark: DecInput): Dec {
  const m = d(pos.margin)
  return m.isZero() ? ZERO : unrealizedPnl(pos, mark).div(m).mul(100)
}

export interface OpenShortInput {
  spec: ContractSpec
  costs: CostSettings
  /** Harga referensi: mark/last untuk market, harga limit untuk limit. */
  price: DecInput
  qty: DecInput
  leverage: number
  orderType: OrderType
  stopLoss?: DecInput | null
  takeProfits?: { price: DecInput; fraction: DecInput }[]
  trailing?: { distanceRate: DecInput; activationPrice?: DecInput | null } | null
  breakevenAfterTp1?: boolean
}

/** Validasi qty/leverage terhadap spesifikasi kontrak. Melempar PaperTradeError. */
export function validateOrder(spec: ContractSpec, qty: Dec, price: Dec, leverage: number) {
  if (!(leverage >= 1) || !Number.isFinite(leverage)) throw new PaperTradeError("LEVERAGE", "Leverage minimal 1x")
  if (leverage > spec.maxLeverage) throw new PaperTradeError("LEVERAGE", `Leverage maksimal ${spec.maxLeverage}x untuk ${spec.symbol}`)
  if (qty.lt(spec.minQty)) throw new PaperTradeError("MIN_QTY", `Qty minimal ${spec.minQty}`)
  if (qty.mul(price).lt(spec.minNotional)) throw new PaperTradeError("MIN_NOTIONAL", `Nilai order minimal ${spec.minNotional} USDT`)
}

export function openShort(input: OpenShortInput): { position: PositionState; fill: Fill } {
  const { spec, costs, leverage, orderType } = input
  const qty = toStep(input.qty, spec.qtyStep, "down")
  const price = fillPrice(input.price, "SELL", orderType, spec, costs)
  validateOrder(spec, qty, price, leverage)
  const notional = price.mul(qty)
  const fee = notional.mul(feeRateFor(orderType, costs))
  const margin = marginFor(notional, leverage)
  const slippage = d(input.price).minus(price).abs().mul(qty)
  const liq = liquidationPrice(price, qty, margin, spec.mmr, costs.takerFeeRate)
  const stop = input.stopLoss != null ? d(input.stopLoss) : null
  if (stop && stop.lte(price)) throw new PaperTradeError("STOP", "Stop loss short harus di atas harga entry")
  if (stop && stop.gte(liq))
    throw new PaperTradeError("STOP_LIQ", `Stop loss ${str(stop, 8)} di atas perkiraan likuidasi ${str(liq, 8)} — turunkan leverage`)
  const tps = normalizeTakeProfits(input.takeProfits ?? [], price)
  const trailing: TrailingStop | null = input.trailing
    ? {
        distanceRate: str(input.trailing.distanceRate),
        activationPrice: input.trailing.activationPrice != null ? str(input.trailing.activationPrice) : null,
        active: input.trailing.activationPrice == null,
        extreme: input.trailing.activationPrice == null ? str(price) : null,
      }
    : null
  return {
    position: {
      symbol: spec.symbol,
      side: "SHORT",
      leverage,
      entryPrice: str(price),
      qty: str(qty),
      initialQty: str(qty),
      margin: str(margin),
      mmr: spec.mmr,
      liquidationPrice: str(liq),
      stopLoss: stop ? str(stop) : null,
      takeProfits: tps,
      trailing,
      breakevenAfterTp1: input.breakevenAfterTp1 ?? false,
      realizedPnl: "0",
      fees: str(fee),
      funding: "0",
      slippage: str(slippage),
    },
    fill: {
      kind: "OPEN",
      reason: "ENTRY",
      orderType,
      refPrice: str(input.price),
      price: str(price),
      qty: str(qty),
      notional: str(notional),
      fee: str(fee),
      slippage: str(slippage),
      grossPnl: "0",
      balanceDelta: str(fee.neg()),
      marginDelta: str(margin),
    },
  }
}

function normalizeTakeProfits(list: { price: DecInput; fraction: DecInput }[], entry: Dec): TakeProfitLevel[] {
  const out = list
    .map((t) => ({ price: d(t.price), fraction: d(t.fraction) }))
    .filter((t) => t.fraction.gt(0))
    .sort((a, b) => b.price.cmp(a.price)) // short: TP terdekat (tertinggi) dulu
  for (const t of out) if (t.price.gte(entry)) throw new PaperTradeError("TP", "Take profit short harus di bawah harga entry")
  // Level terakhir boleh "1" = tutup sisa posisi; level sebelumnya tidak boleh melebihi 100%.
  const before = out.slice(0, -1).reduce((s, t) => s.plus(t.fraction), ZERO)
  if (before.gt(1) || out.some((t) => t.fraction.gt(1)))
    throw new PaperTradeError("TP", "Total porsi take profit melebihi 100%")
  return out.map((t) => ({ price: str(t.price), fraction: str(t.fraction), hit: false }))
}

export interface CloseInput {
  costs: CostSettings
  spec: ContractSpec
  /** Harga referensi (mark / harga trigger). */
  price: DecInput
  /** Qty yang ditutup; kosong = semua. */
  qty?: DecInput
  orderType?: OrderType
  reason: ExitReason
}

/** Tutup sebagian/seluruh posisi short. Mengembalikan posisi baru (qty 0 = tertutup). */
export function closeShort(pos: PositionState, input: CloseInput): { position: PositionState; fill: Fill } {
  const open = d(pos.qty)
  if (open.lte(0)) throw new PaperTradeError("CLOSED", "Posisi sudah tertutup")
  let qty = input.qty != null ? toStep(input.qty, input.spec.qtyStep, "down") : open
  if (qty.gt(open)) qty = open
  // Sisa di bawah qty minimal tidak bisa ditutup sendiri nanti → tutup semuanya.
  if (open.minus(qty).gt(0) && open.minus(qty).lt(input.spec.minQty)) qty = open
  if (qty.lte(0)) throw new PaperTradeError("MIN_QTY", "Qty penutupan terlalu kecil")
  const type = input.orderType ?? "MARKET"
  const price = fillPrice(input.price, "BUY", type, input.spec, input.costs)
  const notional = price.mul(qty)
  const fee = notional.mul(feeRateFor(type, input.costs))
  const gross = d(pos.entryPrice).minus(price).mul(qty)
  const slippage = price.minus(input.price).abs().mul(qty)
  const marginReleased = d(pos.margin).mul(qty).div(open)
  const remaining = open.minus(qty)
  const margin = d(pos.margin).minus(marginReleased)
  return {
    position: {
      ...pos,
      qty: str(remaining),
      margin: str(remaining.isZero() ? 0 : margin),
      liquidationPrice: remaining.isZero()
        ? "0"
        : str(liquidationPrice(pos.entryPrice, remaining, margin, pos.mmr, input.costs.takerFeeRate)),
      realizedPnl: str(d(pos.realizedPnl).plus(gross)),
      fees: str(d(pos.fees).plus(fee)),
      slippage: str(d(pos.slippage).plus(slippage)),
    },
    fill: {
      kind: "CLOSE",
      reason: input.reason,
      orderType: type,
      refPrice: str(input.price),
      price: str(price),
      qty: str(qty),
      notional: str(notional),
      fee: str(fee),
      slippage: str(slippage),
      grossPnl: str(gross),
      balanceDelta: str(gross.minus(fee)),
      marginDelta: str(marginReleased.neg()),
    },
  }
}

/**
 * Likuidasi: seluruh margin isolated posisi hilang (sisa maintenance margin
 * masuk dana asuransi, seperti di exchange). Kerugian = margin, tidak lebih.
 */
export function liquidate(pos: PositionState, costs: CostSettings): { position: PositionState; fill: Fill } {
  const qty = d(pos.qty)
  const price = d(pos.liquidationPrice)
  const gross = d(pos.entryPrice).minus(price).mul(qty)
  const fee = price.mul(qty).mul(costs.takerFeeRate)
  const margin = d(pos.margin)
  // Total kerugian dipaksa = margin: gross − fee − penalti = −margin.
  const penalty = dmax(0, margin.plus(gross).minus(fee))
  return {
    position: {
      ...pos,
      qty: "0",
      margin: "0",
      liquidationPrice: "0",
      realizedPnl: str(d(pos.realizedPnl).plus(gross)),
      fees: str(d(pos.fees).plus(fee).plus(penalty)),
    },
    fill: {
      kind: "CLOSE",
      reason: "LIQUIDATION",
      orderType: "MARKET",
      refPrice: str(price),
      price: str(price),
      qty: str(qty),
      notional: str(price.mul(qty)),
      fee: str(fee.plus(penalty)),
      slippage: "0",
      grossPnl: str(gross),
      balanceDelta: str(gross.minus(fee).minus(penalty)),
      marginDelta: str(margin.neg()),
    },
  }
}

/** Pembayaran funding untuk posisi short (+ = diterima). */
export function fundingPayment(pos: Pick<PositionState, "qty">, mark: DecInput, rate: DecInput): Dec {
  return d(pos.qty).mul(mark).mul(rate)
}

export function applyFunding(pos: PositionState, amount: DecInput): PositionState {
  return { ...pos, funding: str(d(pos.funding).plus(amount)) }
}

/** Stop efektif = yang paling rendah di antara stop loss & trailing stop. */
export function effectiveStop(pos: PositionState): { price: Dec; reason: "STOP_LOSS" | "TRAILING_STOP" } | null {
  const sl = pos.stopLoss ? d(pos.stopLoss) : null
  const tr = pos.trailing?.active && pos.trailing.extreme ? d(pos.trailing.extreme).mul(d(1).plus(pos.trailing.distanceRate)) : null
  if (sl && tr) return tr.lt(sl) ? { price: tr, reason: "TRAILING_STOP" } : { price: sl, reason: "STOP_LOSS" }
  if (sl) return { price: sl, reason: "STOP_LOSS" }
  if (tr) return { price: tr, reason: "TRAILING_STOP" }
  return null
}

/** Perbarui trailing stop dengan harga terendah yang terlihat. */
export function updateTrailing(pos: PositionState, low: DecInput): PositionState {
  const t = pos.trailing
  if (!t) return pos
  const lo = d(low)
  if (!t.active) {
    if (t.activationPrice && lo.lte(t.activationPrice)) return { ...pos, trailing: { ...t, active: true, extreme: str(lo) } }
    return pos
  }
  if (!t.extreme || lo.lt(t.extreme)) return { ...pos, trailing: { ...t, extreme: str(lo) } }
  return pos
}

export interface PriceWindow {
  /** Harga tertinggi & terendah sejak pemeriksaan sebelumnya (candle atau kumpulan tick). */
  high: DecInput
  low: DecInput
  /** Harga pertama jendela (open candle) — dipakai bila harga melompati stop (gap). */
  open: DecInput
  /** Harga terakhir (mark). */
  last: DecInput
}

export interface TriggerResult {
  position: PositionState
  fills: Fill[]
  closed: boolean
}

/**
 * Proses trigger dalam satu jendela harga. Urutan KONSERVATIF bila beberapa
 * level tersentuh di jendela yang sama (urutan di dalam candle tidak diketahui):
 *   1. likuidasi, 2. stop loss / trailing stop, 3. take profit.
 * Artinya kalau stop dan TP sama-sama tersentuh di satu candle, dianggap stop
 * duluan (hasil terburuk). Trailing hanya diperbarui dengan low SETELAH stop
 * dicek, supaya low candle yang sama tidak mengencangkan stop secara retroaktif.
 */
export function processTriggers(pos: PositionState, w: PriceWindow, spec: ContractSpec, costs: CostSettings): TriggerResult {
  let p = pos
  const fills: Fill[] = []
  const high = d(w.high)
  const low = d(w.low)
  if (d(p.qty).lte(0)) return { position: p, fills, closed: true }

  if (high.gte(p.liquidationPrice)) {
    // Stop di bawah harga likuidasi biasanya sudah memicu duluan.
    const stop = effectiveStop(p)
    if (!stop || stop.price.gte(p.liquidationPrice)) {
      const r = liquidate(p, costs)
      return { position: r.position, fills: [r.fill], closed: true }
    }
  }

  const stop = effectiveStop(p)
  if (stop && high.gte(stop.price)) {
    // Gap di atas stop → terisi di harga pembukaan (lebih buruk).
    const ref = dmax(stop.price, d(w.open).gt(stop.price) ? w.open : stop.price)
    const r = closeShort(p, { spec, costs, price: ref, reason: stop.reason })
    return { position: r.position, fills: [r.fill], closed: true }
  }

  for (let k = 0; k < p.takeProfits.length; k++) {
    const tp = p.takeProfits[k]
    if (tp.hit || low.gt(tp.price)) continue
    const isLast = p.takeProfits.slice(k + 1).every((x) => x.hit)
    // Porsi dibulatkan ke langkah qty TERDEKAT (1/3 × 0,003 = 0,000999… → 0,001), minimal satu langkah.
    const share = dmax(toStep(d(p.initialQty).mul(tp.fraction), spec.qtyStep, "near"), spec.qtyStep)
    const target = isLast && d(tp.fraction).gte(1) ? d(p.qty) : dmin(share, p.qty)
    const r = closeShort(p, { spec, costs, price: tp.price, qty: target, reason: "TAKE_PROFIT" })
    p = r.position
    fills.push(r.fill)
    p = { ...p, takeProfits: p.takeProfits.map((x, j) => (j === k ? { ...x, hit: true } : x)) }
    if (k === 0 && p.breakevenAfterTp1 && d(p.qty).gt(0)) p = { ...p, stopLoss: p.entryPrice }
    if (d(p.qty).lte(0)) return { position: p, fills, closed: true }
  }

  p = updateTrailing(p, low)
  return { position: p, fills, closed: d(p.qty).lte(0) }
}
