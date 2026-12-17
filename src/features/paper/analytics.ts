/**
 * Statistik performa strategi. Dipakai jurnal paper trading DAN backtest,
 * jadi angka keduanya bisa dibandingkan langsung. Semua angka uang setelah
 * fee, funding, dan slippage (net) kecuali disebut "gross".
 */

export interface TradeRecord {
  id: string
  symbol: string
  interval: string | null
  strategyVersion: string | null
  mode: "MANUAL" | "AUTO" | "BACKTEST"
  confidence: number | null
  /** Kondisi pasar saat entry (mis. arah HTF). */
  marketCondition: string | null
  entryTime: number
  exitTime: number
  grossPnl: number
  netPnl: number
  fees: number
  funding: number
  slippage: number
  /** Risiko awal (USDT) bila stop kena — untuk R-multiple. */
  initialRisk: number | null
  plannedRiskReward: number | null
}

export type SampleQuality = "NONE" | "INSUFFICIENT" | "LIMITED" | "ADEQUATE"

export interface PerformanceMetrics {
  trades: number
  wins: number
  losses: number
  breakeven: number
  winRate: number | null
  lossRate: number | null
  /** Gross profit / gross loss (dari net PnL per trade); null bila tidak ada rugi. */
  profitFactor: number | null
  avgWin: number | null
  avgLoss: number | null
  largestWin: number | null
  largestLoss: number | null
  /** Rata-rata net PnL per trade (USDT). */
  expectancy: number | null
  /** Interval kepercayaan 95% expectancy (pendekatan normal) — lebar = belum pasti. */
  expectancyCi: [number, number] | null
  /** Rata-rata R-multiple realisasi. */
  avgR: number | null
  avgPlannedRiskReward: number | null
  maxConsecutiveWins: number
  maxConsecutiveLosses: number
  avgDurationMs: number | null
  netProfit: number
  grossProfit: number
  totalFees: number
  totalFunding: number
  totalSlippage: number
  /** Persen terhadap modal awal. */
  netReturnPct: number | null
  maxDrawdownPct: number | null
  /** Sharpe tahunan dari return harian; null bila < 30 hari data. */
  sharpe: number | null
  sharpeNote: string | null
  sample: SampleQuality
  sampleNote: string
}

/** |net PnL| di bawah ini dianggap impas (setelah biaya). */
export const BREAKEVEN_EPS = 0.01

export function sampleQuality(n: number): { sample: SampleQuality; note: string } {
  if (n === 0) return { sample: "NONE", note: "Belum ada trade." }
  if (n < 30)
    return {
      sample: "INSUFFICIENT",
      note: `Hanya ${n} trade — terlalu sedikit untuk menyimpulkan edge. Butuh minimal 30, idealnya 100+.`,
    }
  if (n < 100)
    return { sample: "LIMITED", note: `${n} trade — indikasi awal saja; interval kepercayaan masih lebar.` }
  return { sample: "ADEQUATE", note: `${n} trade — ukuran sampel memadai untuk evaluasi awal.` }
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

function stdev(xs: number[]): number | null {
  if (xs.length < 2) return null
  const m = mean(xs)!
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1))
}

export interface EquityPoint {
  time: number
  equity: number
}

export function drawdownSeries(equity: EquityPoint[]): { time: number; drawdownPct: number }[] {
  let peak = -Infinity
  return equity.map((p) => {
    peak = Math.max(peak, p.equity)
    return { time: p.time, drawdownPct: peak > 0 ? ((p.equity - peak) / peak) * 100 : 0 }
  })
}

/** Equity terakhir per hari UTC. */
export function dailyEquity(equity: EquityPoint[]): EquityPoint[] {
  const byDay = new Map<number, EquityPoint>()
  for (const p of equity) byDay.set(Math.floor(p.time / 86_400_000), p)
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, p]) => ({ time: day * 86_400_000, equity: p.equity }))
}

export function computeMetrics(trades: TradeRecord[], initialBalance: number, equity: EquityPoint[] = []): PerformanceMetrics {
  const sorted = [...trades].sort((a, b) => a.exitTime - b.exitTime)
  const pnl = sorted.map((t) => t.netPnl)
  const wins = pnl.filter((x) => x > BREAKEVEN_EPS)
  const losses = pnl.filter((x) => x < -BREAKEVEN_EPS)
  const n = sorted.length
  const grossWin = wins.reduce((s, x) => s + x, 0)
  const grossLoss = -losses.reduce((s, x) => s + x, 0)

  let streakW = 0
  let streakL = 0
  let maxW = 0
  let maxL = 0
  for (const x of pnl) {
    if (x > BREAKEVEN_EPS) {
      streakW++
      streakL = 0
    } else if (x < -BREAKEVEN_EPS) {
      streakL++
      streakW = 0
    } else {
      streakW = 0
      streakL = 0
    }
    maxW = Math.max(maxW, streakW)
    maxL = Math.max(maxL, streakL)
  }

  const exp = mean(pnl)
  const sd = stdev(pnl)
  const rs = sorted.filter((t) => t.initialRisk && t.initialRisk > 0).map((t) => t.netPnl / t.initialRisk!)
  const planned = sorted.map((t) => t.plannedRiskReward).filter((x): x is number => x !== null && Number.isFinite(x))

  // Equity: pakai kurva yang diberikan; kalau tidak ada, rakit dari PnL kumulatif per trade.
  const curve: EquityPoint[] =
    equity.length > 0
      ? equity
      : [{ time: sorted[0]?.entryTime ?? 0, equity: initialBalance }].concat(
          sorted.reduce<EquityPoint[]>((acc, t) => {
            const prev = acc.at(-1)?.equity ?? initialBalance
            acc.push({ time: t.exitTime, equity: prev + t.netPnl })
            return acc
          }, [])
        )
  const dd = drawdownSeries(curve)
  const maxDd = dd.length ? Math.min(...dd.map((x) => x.drawdownPct)) : null

  const days = dailyEquity(curve)
  let sharpe: number | null = null
  let sharpeNote: string | null = null
  if (days.length < 30) sharpeNote = `Butuh ≥ 30 hari data (baru ${days.length}) — Sharpe tidak ditampilkan.`
  else {
    const rets = days.slice(1).map((p, i) => (days[i].equity > 0 ? p.equity / days[i].equity - 1 : 0))
    const m = mean(rets)!
    const s = stdev(rets)
    if (!s) sharpeNote = "Return harian tidak bervariasi."
    else sharpe = (m / s) * Math.sqrt(365)
  }

  const net = pnl.reduce((s, x) => s + x, 0)
  const q = sampleQuality(n)
  return {
    trades: n,
    wins: wins.length,
    losses: losses.length,
    breakeven: n - wins.length - losses.length,
    winRate: n ? wins.length / n : null,
    lossRate: n ? losses.length / n : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    avgWin: mean(wins),
    avgLoss: mean(losses),
    largestWin: wins.length ? Math.max(...wins) : null,
    largestLoss: losses.length ? Math.min(...losses) : null,
    expectancy: exp,
    expectancyCi: exp !== null && sd !== null ? [exp - (1.96 * sd) / Math.sqrt(n), exp + (1.96 * sd) / Math.sqrt(n)] : null,
    avgR: mean(rs),
    avgPlannedRiskReward: mean(planned),
    maxConsecutiveWins: maxW,
    maxConsecutiveLosses: maxL,
    avgDurationMs: mean(sorted.map((t) => t.exitTime - t.entryTime)),
    netProfit: net,
    grossProfit: sorted.reduce((s, t) => s + t.grossPnl, 0),
    totalFees: sorted.reduce((s, t) => s + t.fees, 0),
    totalFunding: sorted.reduce((s, t) => s + t.funding, 0),
    totalSlippage: sorted.reduce((s, t) => s + t.slippage, 0),
    netReturnPct: initialBalance > 0 ? (net / initialBalance) * 100 : null,
    maxDrawdownPct: maxDd,
    sharpe,
    sharpeNote,
    sample: q.sample,
    sampleNote: q.note,
  }
}

export type GroupDimension = "symbol" | "interval" | "strategyVersion" | "confidence" | "mode" | "marketCondition" | "month"

export const DIMENSION_LABEL: Record<GroupDimension, string> = {
  symbol: "Pair",
  interval: "Timeframe",
  strategyVersion: "Versi strategi",
  confidence: "Rentang confidence",
  mode: "Manual vs otomatis",
  marketCondition: "Kondisi pasar",
  month: "Bulan",
}

export function confidenceBucket(c: number | null): string {
  if (c === null) return "–"
  if (c >= 85) return "85–100"
  if (c >= 75) return "75–84"
  if (c >= 60) return "60–74"
  return "< 60"
}

function keyOf(t: TradeRecord, dim: GroupDimension): string {
  switch (dim) {
    case "symbol":
      return t.symbol
    case "interval":
      return t.interval ?? "–"
    case "strategyVersion":
      return t.strategyVersion ?? "–"
    case "confidence":
      return confidenceBucket(t.confidence)
    case "mode":
      return t.mode === "AUTO" ? "Otomatis" : t.mode === "MANUAL" ? "Manual" : "Backtest"
    case "marketCondition":
      return t.marketCondition ?? "–"
    case "month":
      return new Date(t.exitTime).toISOString().slice(0, 7)
  }
}

export function groupMetrics(trades: TradeRecord[], dim: GroupDimension, initialBalance: number) {
  const groups = new Map<string, TradeRecord[]>()
  for (const t of trades) {
    const k = keyOf(t, dim)
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  return [...groups.entries()]
    .map(([key, list]) => ({ key, metrics: computeMetrics(list, initialBalance) }))
    .sort((a, b) => b.metrics.trades - a.metrics.trades)
}

/** Distribusi net PnL per trade ke dalam bin (histogram). */
export function pnlHistogram(trades: TradeRecord[], bins = 12): { from: number; to: number; count: number }[] {
  if (trades.length === 0) return []
  const xs = trades.map((t) => t.netPnl)
  const lo = Math.min(...xs)
  const hi = Math.max(...xs)
  if (lo === hi) return [{ from: lo, to: hi, count: xs.length }]
  const w = (hi - lo) / bins
  const out = Array.from({ length: bins }, (_, i) => ({ from: lo + i * w, to: lo + (i + 1) * w, count: 0 }))
  for (const x of xs) out[Math.min(bins - 1, Math.floor((x - lo) / w))].count++
  return out
}

/** PnL net per hari UTC (tanggal tutup trade). */
export function dailyPnl(trades: TradeRecord[]): { time: number; pnl: number }[] {
  const byDay = new Map<number, number>()
  for (const t of trades) {
    const day = Math.floor(t.exitTime / 86_400_000) * 86_400_000
    byDay.set(day, (byDay.get(day) ?? 0) + t.netPnl)
  }
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([time, pnl]) => ({ time, pnl }))
}
