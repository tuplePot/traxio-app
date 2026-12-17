/**
 * Kalkulator inkremental berbentuk objek polos + fungsi yang MENGUBAH state.
 * Objek polos supaya state engine bisa disalin dengan structuredClone (untuk
 * preview candle berjalan) tanpa kehilangan prototype.
 */

/** Rata-rata eksponensial yang diawali SMA. alpha 2/(n+1) = EMA, 1/n = RMA (Wilder). */
export interface Smooth {
  period: number
  alpha: number
  count: number
  sum: number
  value: number
}

export const ema = (period: number): Smooth => ({
  period,
  alpha: 2 / (period + 1),
  count: 0,
  sum: 0,
  value: NaN,
})

export const rma = (period: number): Smooth => ({
  period,
  alpha: 1 / period,
  count: 0,
  sum: 0,
  value: NaN,
})

export function pushSmooth(s: Smooth, x: number): number {
  if (!Number.isFinite(x)) return s.value
  s.count++
  if (s.count < s.period) {
    s.sum += x
    return s.value
  }
  if (s.count === s.period) {
    s.value = (s.sum + x) / s.period
    s.sum = 0
    return s.value
  }
  s.value += s.alpha * (x - s.value)
  return s.value
}

/** Jendela nilai terakhir dengan jumlah & jumlah kuadrat berjalan (SMA, stdev). */
export interface Rolling {
  size: number
  values: number[]
  sum: number
  sumSq: number
}

export const rolling = (size: number): Rolling => ({
  size,
  values: [],
  sum: 0,
  sumSq: 0,
})

export function pushRolling(r: Rolling, x: number) {
  r.values.push(x)
  r.sum += x
  r.sumSq += x * x
  if (r.values.length > r.size) {
    const old = r.values.shift()!
    r.sum -= old
    r.sumSq -= old * old
  }
}

export const rollingFull = (r: Rolling) => r.values.length >= r.size
export const rollingMean = (r: Rolling) =>
  rollingFull(r) ? r.sum / r.size : NaN

/** Standar deviasi populasi (sama dengan Bollinger Bands klasik). */
export function rollingStd(r: Rolling): number {
  if (!rollingFull(r)) return NaN
  const mean = r.sum / r.size
  // Dihitung ulang dari nilai untuk menghindari galat pembulatan sumSq.
  let acc = 0
  for (const v of r.values) acc += (v - mean) * (v - mean)
  return Math.sqrt(acc / r.size)
}

/** Peringkat persentil 0–1 dari x terhadap isi jendela (termasuk x sendiri). */
export function percentRank(values: number[], x: number): number {
  if (values.length === 0 || !Number.isFinite(x)) return NaN
  let below = 0
  for (const v of values) if (v <= x) below++
  return below / values.length
}

export const clamp01 = (x: number) =>
  Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0

export const isNum = (x: number | null | undefined): x is number =>
  typeof x === "number" && Number.isFinite(x)
