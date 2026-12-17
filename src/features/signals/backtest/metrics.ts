import type { TradeRecord } from "./simulate"

/**
 * Metrik performa dari daftar trade. Semua dalam R setelah biaya kecuali
 * disebut lain. Equity memakai risiko tetap 1% per trade, diurutkan menurut
 * waktu keluar (posisi bersamaan antar aset tidak dibatasi).
 */
export interface Metrics {
  signals: number
  trades: number
  stillOpen: number
  expired: number
  invalidated: number
  /** Sinyal per aset per bulan. */
  signalsPerAssetMonth: number
  winRate: number
  lossRate: number
  avgWinR: number
  avgLossR: number
  profitFactor: number
  expectancyR: number
  expectancyGrossR: number
  /** CI 95% expectancy, bootstrap blok per bulan (memperhitungkan korelasi antar aset). */
  ciLowR: number
  ciHighR: number
  tStat: number
  netReturnPct: number
  maxDrawdownPct: number
  sharpe: number
  sortino: number
  avgHoldingBars: number
  maxConsecutiveLosses: number
  avgMfeR: number
  avgMaeR: number
}

/** Sharpe/Sortino tahunan dari kurang dari 6 bulan tidak dilaporkan. */
export const MIN_MONTHS_FOR_RATIO = 6

export const RISK_PER_TRADE = 0.01

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)

function std(xs: number[]): number {
  if (xs.length < 2) return NaN
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}

/** RNG deterministik (mulberry32) supaya hasil bootstrap bisa diulang. */
export function seededRandom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const monthKey = (ms: number) => {
  const d = new Date(ms)
  return d.getUTCFullYear() * 12 + d.getUTCMonth()
}

export function blockBootstrapCi(
  trades: { netR: number; exitTime: number }[],
  iterations = 2000,
  seed = 7
): [number, number] {
  if (trades.length < 2) return [NaN, NaN]
  const blocks = new Map<number, number[]>()
  for (const t of trades) {
    const k = monthKey(t.exitTime)
    const b = blocks.get(k) ?? []
    b.push(t.netR)
    blocks.set(k, b)
  }
  const list = [...blocks.values()]
  const rnd = seededRandom(seed)
  const means: number[] = []
  for (let i = 0; i < iterations; i++) {
    let sum = 0
    let n = 0
    for (const _ of list) {
      const b = list[Math.floor(rnd() * list.length)]
      for (const x of b) sum += x
      n += b.length
    }
    if (n > 0) means.push(sum / n)
  }
  means.sort((a, b) => a - b)
  return [means[Math.floor(0.025 * means.length)], means[Math.floor(0.975 * means.length)]]
}

export function computeMetrics(
  records: TradeRecord[],
  opts: { assets: number; months: number }
): Metrics {
  const trades = records.filter((r) => r.netR !== null).sort((a, b) => a.exitTime! - b.exitTime!) as (TradeRecord & {
    netR: number
    grossR: number
    exitTime: number
  })[]
  const r = trades.map((t) => t.netR)
  const wins = r.filter((x) => x > 0)
  const losses = r.filter((x) => x <= 0)
  const grossWin = wins.reduce((a, b) => a + b, 0)
  const grossLoss = -losses.reduce((a, b) => a + b, 0)

  let equity = 1
  let peak = 1
  let maxDd = 0
  let streak = 0
  let maxStreak = 0
  const monthly = new Map<number, number>()
  for (const t of trades) {
    const before = equity
    // Equity tidak bisa di bawah nol (bangkrut); setelah itu tidak ada trade lagi.
    equity = Math.max(0, equity * (1 + RISK_PER_TRADE * t.netR))
    if (equity === 0) {
      maxDd = 1
      break
    }
    peak = Math.max(peak, equity)
    maxDd = Math.max(maxDd, 1 - equity / peak)
    streak = t.netR <= 0 ? streak + 1 : 0
    maxStreak = Math.max(maxStreak, streak)
    const k = monthKey(t.exitTime)
    monthly.set(k, (monthly.get(k) ?? 0) + Math.log(equity / before))
  }
  // Bulan tanpa trade dihitung 0 supaya Sharpe tidak bias ke atas.
  const keys = [...monthly.keys()]
  const monthReturns: number[] = []
  if (keys.length) {
    for (let k = Math.min(...keys); k <= Math.max(...keys); k++)
      monthReturns.push(Math.exp(monthly.get(k) ?? 0) - 1)
  }
  // Praktis bangkrut, atau terlalu sedikit bulan untuk rasio tahunan yang berarti.
  const ruined = equity < 1e-6
  const mr = ruined || monthReturns.length < MIN_MONTHS_FOR_RATIO ? NaN : mean(monthReturns)
  const sd = std(monthReturns)
  const downside = Math.sqrt(mean(monthReturns.map((x) => Math.min(0, x) ** 2)))
  const [ciLow, ciHigh] = blockBootstrapCi(trades)
  const sdR = std(r)

  return {
    signals: records.filter((x) => x.kind !== "BEARISH_WARNING").length,
    trades: trades.length,
    stillOpen: records.filter((x) => x.status === "ACTIVE").length,
    expired: records.filter((x) => x.status === "EXPIRED").length,
    invalidated: records.filter((x) => x.status === "INVALIDATED").length,
    signalsPerAssetMonth: records.length / Math.max(1, opts.assets * opts.months),
    winRate: trades.length ? wins.length / trades.length : NaN,
    lossRate: trades.length ? losses.length / trades.length : NaN,
    avgWinR: mean(wins),
    avgLossR: mean(losses),
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : NaN,
    expectancyR: mean(r),
    expectancyGrossR: mean(trades.map((t) => t.grossR)),
    ciLowR: ciLow,
    ciHighR: ciHigh,
    tStat: sdR > 0 ? (mean(r) / sdR) * Math.sqrt(r.length) : NaN,
    netReturnPct: (equity - 1) * 100,
    maxDrawdownPct: maxDd * 100,
    sharpe: sd > 0 ? (mr / sd) * Math.sqrt(12) : NaN,
    sortino: downside > 0 ? (mr / downside) * Math.sqrt(12) : NaN,
    avgHoldingBars: mean(trades.map((t) => t.holdingBars ?? 0)),
    maxConsecutiveLosses: maxStreak,
    avgMfeR: mean(trades.map((t) => t.mfeR)),
    avgMaeR: mean(trades.map((t) => t.maeR)),
  }
}

/** Korelasi peringkat Spearman. */
export function spearman(x: number[], y: number[]): number {
  const pairs = x.map((v, i) => [v, y[i]]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))
  if (pairs.length < 10) return NaN
  const rank = (vals: number[]) => {
    const idx = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])
    const out = new Array<number>(vals.length)
    for (let i = 0; i < idx.length; ) {
      let j = i
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
      const r = (i + j) / 2
      for (let k = i; k <= j; k++) out[idx[k][1]] = r
      i = j + 1
    }
    return out
  }
  const rx = rank(pairs.map((p) => p[0]))
  const ry = rank(pairs.map((p) => p[1]))
  const mx = mean(rx)
  const my = mean(ry)
  let num = 0
  let dx = 0
  let dy = 0
  for (let i = 0; i < rx.length; i++) {
    num += (rx[i] - mx) * (ry[i] - my)
    dx += (rx[i] - mx) ** 2
    dy += (ry[i] - my) ** 2
  }
  return num / Math.sqrt(dx * dy)
}
