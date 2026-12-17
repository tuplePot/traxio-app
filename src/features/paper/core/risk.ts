/**
 * Manajemen risiko: ukuran posisi dari risiko per trade, dan aturan otomasi.
 * Fungsi murni — penolakan dikembalikan sebagai daftar alasan (dicatat di log
 * keputusan), bukan dilempar.
 */
import { ZERO, d, dmin, str, toStep } from "./decimal"
import type { DecInput } from "./decimal"
import type { ContractSpec, CostSettings } from "./types"

export interface SizingInput {
  equity: DecInput
  available: DecInput
  /** Pecahan ekuitas yang boleh hilang bila stop kena (0.01 = 1%). */
  riskRate: DecInput
  entry: DecInput
  stop: DecInput
  leverage: number
  spec: ContractSpec
  costs: CostSettings
}

export interface SizingResult {
  ok: boolean
  qty: string
  notional: string
  margin: string
  /** Perkiraan kerugian bila stop kena, termasuk fee & slippage dua sisi. */
  riskAmount: string
  /** true bila dibatasi margin tersedia (bukan risiko). */
  marginCapped: boolean
  reasons: string[]
}

/**
 * qty = (ekuitas × risiko) / kerugian per unit, di mana kerugian per unit =
 * (stop − entry) + biaya masuk & keluar (fee taker + slippage di dua sisi).
 * Lalu dibatasi margin tersedia × leverage, dibulatkan ke bawah ke langkah qty.
 */
export function sizeShort(input: SizingInput): SizingResult {
  const { spec, costs, leverage } = input
  const entry = d(input.entry)
  const stop = d(input.stop)
  const reasons: string[] = []
  const fail = (r: string): SizingResult => ({
    ok: false,
    qty: "0",
    notional: "0",
    margin: "0",
    riskAmount: "0",
    marginCapped: false,
    reasons: [...reasons, r],
  })
  if (!stop.gt(entry)) return fail("Stop loss harus di atas entry untuk short")
  if (leverage > spec.maxLeverage) return fail(`Leverage ${leverage}x melebihi maksimal ${spec.maxLeverage}x`)
  const sideCost = d(costs.takerFeeRate).plus(costs.slippageRate)
  const lossPerUnit = stop.minus(entry).plus(entry.mul(sideCost)).plus(stop.mul(sideCost))
  const riskBudget = d(input.equity).mul(input.riskRate)
  if (riskBudget.lte(0)) return fail("Ekuitas atau risiko per trade nol")
  const qtyRisk = riskBudget.div(lossPerUnit)
  // Margin + fee pembukaan harus muat di saldo tersedia.
  const perUnitCapital = entry.div(leverage).plus(entry.mul(costs.takerFeeRate))
  const available = d(input.available)
  const qtyMargin = available.gt(0) ? available.div(perUnitCapital) : ZERO
  const marginCapped = qtyMargin.lt(qtyRisk)
  const qty = toStep(dmin(qtyRisk, qtyMargin), spec.qtyStep, "down")
  const notional = qty.mul(entry)
  if (qty.lt(spec.minQty)) return fail(`Qty ${str(qty, 8)} di bawah minimal ${spec.minQty} (saldo/risiko terlalu kecil)`)
  if (notional.lt(spec.minNotional)) return fail(`Nilai posisi ${str(notional, 2)} USDT di bawah minimal ${spec.minNotional} USDT`)
  return {
    ok: true,
    qty: str(qty),
    notional: str(notional),
    margin: str(notional.div(leverage)),
    riskAmount: str(lossPerUnit.mul(qty)),
    marginCapped,
    reasons,
  }
}

// ── Aturan otomasi ───────────────────────────────────────────────────────────

export interface AutomationRules {
  minConfidence: number
  minRiskReward: number
  /** Pecahan ekuitas per trade. */
  riskPerTrade: number
  maxConcurrentPositions: number
  /** Pecahan; 0.05 = berhenti setelah rugi 5% hari ini. */
  maxDailyLoss: number
  maxConsecutiveLosses: number
  maxLeverage: number
  leverage: number
  allowedSymbols: string[]
  allowedIntervals: string[]
  /** Menit tanpa entry baru di simbol yang sama setelah trade ditutup. */
  cooldownMinutes: number
  /** Batas umur data pasar (detik). */
  maxDataAgeSeconds: number
}

export interface RuleContext {
  now: number
  signal: {
    key: string
    symbol: string
    interval: string
    confidence: number
    riskReward: number
    expiresAt: number
    classification: string
  }
  openPositions: { symbol: string }[]
  /** Ekuitas awal hari (UTC) & sekarang. */
  dayStartEquity: DecInput
  equity: DecInput
  consecutiveLosses: number
  /** Waktu trade terakhir di simbol ini ditutup (ms) atau null. */
  lastExitAt: number | null
  /** Kunci sinyal yang sudah pernah dieksekusi/ditolak permanen. */
  usedSignalKeys: Set<string>
  /** Umur data harga (ms). */
  dataAgeMs: number
}

export interface RuleCheck {
  ok: boolean
  /** Alasan penolakan. */
  reasons: string[]
  /** Risiko yang mengharuskan otomasi DIJEDA (bukan cuma menolak satu trade). */
  pause: string | null
}

/** Batas yang menjeda otomasi (rugi harian, rugi beruntun). null = aman. */
export function lossLimitBreach(
  rules: Pick<AutomationRules, "maxDailyLoss" | "maxConsecutiveLosses">,
  ctx: Pick<RuleContext, "dayStartEquity" | "equity" | "consecutiveLosses">
): string | null {
  const dayLoss = d(ctx.dayStartEquity).gt(0)
    ? d(ctx.dayStartEquity).minus(ctx.equity).div(ctx.dayStartEquity)
    : ZERO
  if (dayLoss.gte(rules.maxDailyLoss))
    return `Rugi harian ${dayLoss.mul(100).toFixed(2)}% ≥ batas ${(rules.maxDailyLoss * 100).toFixed(2)}%`
  if (ctx.consecutiveLosses >= rules.maxConsecutiveLosses)
    return `${ctx.consecutiveLosses} kali rugi beruntun ≥ batas ${rules.maxConsecutiveLosses}`
  return null
}

export function checkAutomationRules(rules: AutomationRules, ctx: RuleContext): RuleCheck {
  const reasons: string[] = []
  const s = ctx.signal
  const pause = lossLimitBreach(rules, ctx)
  if (pause) reasons.push(pause)
  if (ctx.usedSignalKeys.has(s.key)) reasons.push("Sinyal ini sudah pernah diproses (anti-duplikat)")
  if (s.classification !== "SHORT" && s.classification !== "STRONG_SHORT") reasons.push(`Status ${s.classification} bukan sinyal entry`)
  if (ctx.now > s.expiresAt) reasons.push("Sinyal sudah kedaluwarsa")
  if (ctx.dataAgeMs > rules.maxDataAgeSeconds * 1000) reasons.push(`Data pasar basi (${Math.round(ctx.dataAgeMs / 1000)} dtk)`)
  if (s.confidence < rules.minConfidence) reasons.push(`Confidence ${s.confidence} < minimal ${rules.minConfidence}`)
  if (s.riskReward < rules.minRiskReward) reasons.push(`Risk-reward ${s.riskReward.toFixed(2)} < minimal ${rules.minRiskReward}`)
  if (rules.allowedSymbols.length > 0 && !rules.allowedSymbols.includes(s.symbol)) reasons.push(`${s.symbol} tidak ada di daftar pair`)
  if (rules.allowedIntervals.length > 0 && !rules.allowedIntervals.includes(s.interval)) reasons.push(`Timeframe ${s.interval} tidak diizinkan`)
  if (ctx.openPositions.length >= rules.maxConcurrentPositions)
    reasons.push(`Sudah ${ctx.openPositions.length} posisi terbuka (maks ${rules.maxConcurrentPositions})`)
  if (ctx.openPositions.some((p) => p.symbol === s.symbol)) reasons.push(`Sudah ada posisi ${s.symbol}`)
  if (ctx.lastExitAt !== null && ctx.now - ctx.lastExitAt < rules.cooldownMinutes * 60_000)
    reasons.push(`Cooldown ${rules.cooldownMinutes} menit setelah trade terakhir ${s.symbol}`)
  if (rules.leverage > rules.maxLeverage) reasons.push(`Leverage ${rules.leverage}x > maksimal ${rules.maxLeverage}x`)
  return { ok: reasons.length === 0, reasons, pause }
}

export const DEFAULT_AUTOMATION_RULES: AutomationRules = {
  minConfidence: 75,
  minRiskReward: 2,
  riskPerTrade: 0.01,
  maxConcurrentPositions: 3,
  maxDailyLoss: 0.05,
  maxConsecutiveLosses: 3,
  maxLeverage: 3,
  leverage: 1,
  allowedSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT"],
  allowedIntervals: ["15m", "1h", "4h"],
  cooldownMinutes: 60,
  maxDataAgeSeconds: 30,
}
