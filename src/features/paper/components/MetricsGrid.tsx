import { AlertTriangle, Info } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { PerformanceMetrics } from "../analytics"
import { duration, pct, pnlTone, signed } from "../format"
import { StatTile } from "./StatTile"

const ratio = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`)
const num = (v: number | null, dp = 2) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(dp))

/** Peringatan kualitas sampel — tampil di setiap tempat yang menampilkan statistik. */
export function SampleWarning({ metrics }: { metrics: Pick<PerformanceMetrics, "sample" | "sampleNote"> }) {
  if (metrics.sample === "ADEQUATE") return null
  return (
    <Alert variant={metrics.sample === "NONE" ? "default" : "destructive"}>
      {metrics.sample === "NONE" ? <Info /> : <AlertTriangle />}
      <AlertTitle>{metrics.sample === "LIMITED" ? "Sampel terbatas" : metrics.sample === "NONE" ? "Belum ada data" : "Sampel belum cukup"}</AlertTitle>
      <AlertDescription>{metrics.sampleNote}</AlertDescription>
    </Alert>
  )
}

/** Grid statistik performa standar (jurnal paper & backtest memakai yang sama). */
export function MetricsGrid({ metrics: m }: { metrics: PerformanceMetrics }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      <StatTile label="Net profit" value={signed(m.netProfit, 2)} valueClassName={pnlTone(m.netProfit)} hint={pct(m.netReturnPct, 2, true)} />
      <StatTile label="Trade" value={m.trades} hint={`${m.wins} W · ${m.losses} L · ${m.breakeven} BE`} />
      <StatTile label="Win rate" value={ratio(m.winRate)} />
      <StatTile label="Profit factor" value={num(m.profitFactor)} />
      <StatTile
        label="Expectancy"
        value={signed(m.expectancy, 3)}
        valueClassName={pnlTone(m.expectancy)}
        hint={m.expectancyCi ? `CI95 ${signed(m.expectancyCi[0], 2)} … ${signed(m.expectancyCi[1], 2)}` : undefined}
      />
      <StatTile label="Rata-rata R" value={m.avgR == null ? "—" : `${signed(m.avgR, 2)}R`} hint={m.avgPlannedRiskReward ? `RR rencana 1:${m.avgPlannedRiskReward.toFixed(2)}` : undefined} />
      <StatTile label="Max drawdown" value={pct(m.maxDrawdownPct, 2)} valueClassName={pnlTone(m.maxDrawdownPct)} />
      <StatTile label="Sharpe (tahunan)" value={num(m.sharpe)} hint={m.sharpeNote ?? undefined} />
      <StatTile label="Rata-rata menang" value={signed(m.avgWin, 2)} valueClassName={pnlTone(m.avgWin)} hint={m.largestWin != null ? `terbesar ${signed(m.largestWin, 2)}` : undefined} />
      <StatTile label="Rata-rata kalah" value={signed(m.avgLoss, 2)} valueClassName={pnlTone(m.avgLoss)} hint={m.largestLoss != null ? `terbesar ${signed(m.largestLoss, 2)}` : undefined} />
      <StatTile label="Beruntun" value={`${m.maxConsecutiveWins} W / ${m.maxConsecutiveLosses} L`} />
      <StatTile label="Durasi rata-rata" value={duration(m.avgDurationMs)} />
      <StatTile label="Fee" value={signed(-m.totalFees, 2)} valueClassName={pnlTone(-m.totalFees)} />
      <StatTile label="Funding" value={signed(m.totalFunding, 2)} valueClassName={pnlTone(m.totalFunding)} />
      <StatTile label="Slippage" value={signed(-m.totalSlippage, 2)} valueClassName={pnlTone(-m.totalSlippage)} />
      <StatTile label="Gross PnL" value={signed(m.grossProfit, 2)} valueClassName={pnlTone(m.grossProfit)} />
    </div>
  )
}
