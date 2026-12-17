import Decimal from "decimal.js"

/**
 * Semua perhitungan uang memakai Decimal (bukan float). Nilai disimpan &
 * dikirim sebagai string desimal; `toNum` hanya untuk tampilan/grafik.
 */
export const Dec = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP, toExpNeg: -30, toExpPos: 40 })
export type Dec = InstanceType<typeof Dec>
export type DecInput = Dec | string | number

export const d = (v: DecInput): Dec => (v instanceof Dec ? v : new Dec(typeof v === "number" ? String(v) : v))
export const ZERO = new Dec(0)

/** String kanonik (tanpa notasi eksponen) untuk DB / JSON. */
export const str = (v: DecInput, dp = 12): string => {
  const x = d(v).toDecimalPlaces(dp)
  return x.isZero() ? "0" : x.toFixed()
}

export const toNum = (v: DecInput): number => d(v).toNumber()

/** Bulatkan ke kelipatan `step` (langkah tick / qty) dengan arah tertentu. */
export function toStep(v: DecInput, step: DecInput, mode: "down" | "up" | "near" = "near"): Dec {
  const s = d(step)
  if (s.lte(0)) return d(v)
  const rm = mode === "down" ? Dec.ROUND_DOWN : mode === "up" ? Dec.ROUND_UP : Dec.ROUND_HALF_UP
  return d(v).toNearest(s, rm)
}

export const dmax = (...v: DecInput[]) => Dec.max(...v.map(d))
export const dmin = (...v: DecInput[]) => Dec.min(...v.map(d))
