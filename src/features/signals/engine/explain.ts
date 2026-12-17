import { isNum } from "./primitives"
import { TREND_LABEL } from "./regime"
import { recentEvent } from "./structure"
import { CONTEXT_LABEL } from "./timeframes"
import { PATTERN_LABEL } from "./patterns"
import type {
  FilterResult,
  IndicatorSnapshot,
  MtfContext,
  Pattern,
  Regime,
  ScoreResult,
  Side,
  StructureSnapshot,
  TradePlan,
} from "./types"

/**
 * Penjelasan yang bisa dibaca manusia, dibangun HANYA dari angka hasil
 * perhitungan. Tidak ada teks bebas / LLM di sini.
 */
export interface Explanation {
  /** Bukti searah (✓). */
  evidence: string[]
  /** Faktor risiko & bukti berlawanan (⚠). */
  risks: string[]
  invalidation: string | null
}

export interface ExplainInput {
  side: Side
  s: IndicatorSnapshot
  structure: StructureSnapshot
  patterns: Pattern[]
  regime: Regime
  mtf: MtfContext
  score: ScoreResult
  plan?: TradePlan | null
  filters?: FilterResult[]
}

const fmt = (n: number) => (n >= 100 ? n.toFixed(2) : n.toPrecision(5))
const word = (d: Side, up: string, down: string) => (d === 1 ? up : down)

export function explain(input: ExplainInput): Explanation {
  const { side: d, s, structure: st, patterns, regime, mtf, score, plan, filters } = input
  const evidence: string[] = []
  const risks: string[] = []
  const mine = d === 1 ? score.bullParts : score.bearParts

  for (const [ci, point] of [
    [mtf.confirmationInterval, mtf.confirmation],
    [mtf.majorInterval, mtf.major],
  ] as const) {
    if (!ci) continue
    if (!point) {
      risks.push(`Data ${CONTEXT_LABEL[ci]} belum cukup untuk menilai tren`)
      continue
    }
    const label = `Tren ${CONTEXT_LABEL[ci]} ${TREND_LABEL[point.trend].toLowerCase()}`
    if (point.direction === d) evidence.push(label)
    else if (point.direction === -d) risks.push(`${label} (berlawanan)`)
    else risks.push(`${label} (belum searah)`)
  }

  if (st.swingBias === d)
    evidence.push(`Struktur ${word(d, "higher high & higher low", "lower high & lower low")} terkonfirmasi`)
  else if (st.swingBias === -d)
    risks.push(`Struktur swing masih ${word(d, "lower high & lower low", "higher high & higher low")}`)
  const bos = recentEvent(st, "BOS", d, 10) ?? recentEvent(st, "CHOCH", d, 10)
  if (bos) evidence.push(`${bos.type === "CHOCH" ? "Change of character" : "Break of structure"} ${word(d, "naik", "turun")} di ${fmt(bos.level)}`)
  const failed = recentEvent(st, "FAILED_BREAKOUT", (-d) as Side, 5)
  if (failed) risks.push(`Breakout gagal di ${fmt(failed.level)} baru saja terjadi`)

  if (isNum(s.rsi)) {
    if (d * (s.rsi - 50) > 5) evidence.push(`RSI ${s.rsi.toFixed(0)} — momentum ${word(d, "naik", "turun")}`)
    else if (d * (s.rsi - 50) < -5) risks.push(`RSI ${s.rsi.toFixed(0)} — momentum belum mendukung`)
    if (d === 1 ? s.rsi >= 75 : s.rsi <= 25) risks.push(`RSI ${s.rsi.toFixed(0)} sudah ${word(d, "jenuh beli", "jenuh jual")}`)
  }
  if (isNum(s.macdHist) && d * s.macdHist > 0 && isNum(s.macdHistPrev) && d * (s.macdHist - s.macdHistPrev) > 0)
    evidence.push("Histogram MACD menguat searah")
  if (st.divergence === d) evidence.push(`Divergensi RSI ${word(d, "bullish", "bearish")}`)
  if (st.divergence === -d) risks.push(`Divergensi RSI ${word(d, "bearish", "bullish")} (berlawanan)`)

  if (s.rvol > 0) {
    if (s.rvol >= 1.2) evidence.push(`Volume ${s.rvol.toFixed(2)}× rata-rata`)
    else if (s.rvol < 0.8) risks.push(`Volume rendah (${s.rvol.toFixed(2)}× rata-rata)`)
    if (isNum(s.obvEma) && d * (s.obv - s.obvEma) > 0) evidence.push(`OBV ${word(d, "di atas", "di bawah")} rata-ratanya (${word(d, "akumulasi", "distribusi")})`)
  } else risks.push("Sumber data tanpa volume")

  const backing = d === 1 ? st.support : st.resistance
  const opposing = d === 1 ? st.resistance : st.support
  if (backing && s.atr > 0) {
    const dist = (d * (s.close - (d === 1 ? backing.high : backing.low))) / s.atr
    if (dist >= 0 && dist <= 1.5)
      evidence.push(`Harga bertahan ${word(d, "di atas support", "di bawah resistance")} ${fmt(backing.low)}–${fmt(backing.high)}`)
  }
  if (opposing && s.atr > 0) {
    const edge = d === 1 ? opposing.low : opposing.high
    const room = (d * (edge - s.close)) / s.atr
    if (room > 0 && room < 1.5)
      risks.push(`${word(d, "Resistance", "Support")} kuat dekat di ${fmt(edge)} (${room.toFixed(1)} ATR)`)
  }
  for (const p of patterns)
    if (p.side === d && mine.priceAction >= 5) evidence.push(`Pola ${PATTERN_LABEL[p.id]} dalam konteks yang mendukung`)

  if (regime.volatility === "HIGH") risks.push("Volatilitas tinggi — stop lebih mudah tersentuh")
  if (regime.volatility === "EXTREME") risks.push("Volatilitas ekstrem")
  if (isNum(s.atr) && s.atr > s.atrPrev * 1.1) risks.push("Volatilitas jangka pendek meningkat")
  if (regime.trend === "SIDEWAYS") risks.push("Pasar sideways — sinyal tren lebih sering gagal")
  for (const a of regime.abnormal) risks.push(`Abnormal: ${a}`)

  if (plan?.targetCapped.some(Boolean)) risks.push("Sebagian target dipotong oleh zona lawan")
  if (plan && plan.costR > 0.2) risks.push(`Biaya ${plan.costR.toFixed(2)}R dari risiko per trade`)
  for (const f of filters ?? [])
    if (!f.passed && f.severity === "warn") risks.push(`${f.label}: ${f.detail}`)

  const invalidation = plan
    ? `Setup batal jika candle close ${word(d, "di bawah", "di atas")} ${fmt(plan.invalidation)} sebelum entry; stop loss ${fmt(plan.stop)}.`
    : null
  return { evidence: dedupe(evidence), risks: dedupe(risks), invalidation }
}

const dedupe = (xs: string[]) => [...new Set(xs)]
