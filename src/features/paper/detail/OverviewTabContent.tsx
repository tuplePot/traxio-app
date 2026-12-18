import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { AlertTriangle, LineChart, Plus } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Typography } from "@/components/ui/typography"
import { EmptyState } from "@/components/empty-state"
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart"
import { getPaperEquity } from "@/server/paper"
import { drawdownSeries } from "../analytics"
import { OrderDialog } from "../components/OrderDialog"
import { ResetAccountDialog } from "../components/ResetAccountDialog"
import { StatTile } from "../components/StatTile"
import { dateTime, pct, pnlTone, signed, usdt } from "../format"
import { useLivePositions, usePaperOverview } from "../hooks/usePaperOverview"

const fmtUsdt = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 })
const fmtPct = (v: number) => `${v.toFixed(2)}%`

export default function OverviewTabContent() {
  const overview = usePaperOverview()
  const live = useLivePositions(overview.data)
  const equity = useQuery({ queryKey: ["paper-equity"], queryFn: () => getPaperEquity(), refetchInterval: 60_000 })

  const equityPoints = useMemo(() => (equity.data ?? []).map((p) => ({ time: p.at, value: p.equity })), [equity.data])
  const ddPoints = useMemo(
    () => drawdownSeries((equity.data ?? []).map((p) => ({ time: p.at, equity: p.equity }))).map((p) => ({ time: p.time, value: p.drawdownPct })),
    [equity.data]
  )

  if (overview.error)
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>Akun simulasi tidak bisa dimuat</AlertTitle>
        <AlertDescription>{overview.error instanceof Error ? overview.error.message : "Coba muat ulang."}</AlertDescription>
      </Alert>
    )
  const o = overview.data
  if (!o)
    return (
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-busy>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    )

  const a = o.account
  const initial = Number(a.initialBalance)
  const liveEquity = live.equity
  const netPnl = liveEquity - initial
  const roi = initial > 0 ? (netPnl / initial) * 100 : 0
  const daily = liveEquity - Number(o.dayStartEquity)
  const used = Number(o.snapshot.usedMargin) + Number(o.snapshot.reservedMargin)
  const available = Number(o.snapshot.available)

  return (
    <div className="space-y-4">
      {o.marketError && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Harga Bitget tidak tersedia</AlertTitle>
          <AlertDescription>{o.marketError} — PnL belum terealisasi mungkin tidak akurat.</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              Akun simulasi
              <Badge variant="outline">Sesi #{a.session}</Badge>
              {live.live && <Badge variant="outline">Live</Badge>}
            </CardTitle>
            <CardDescription>
              Modal awal {usdt(a.initialBalance)} · dibuat {dateTime(a.createdAt)} · margin isolated, leverage default {a.settings.leverage}x
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <OrderDialog
              trigger={
                <Button size="sm" variant="destructive">
                  <Plus className="size-3.5" />
                  Short baru
                </Button>
              }
            />
            <ResetAccountDialog defaultBalance={a.initialBalance.replace(/\.?0+$/, "")} />
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <StatTile label="Ekuitas" value={usdt(liveEquity)} hint="saldo + PnL belum terealisasi" />
          <StatTile label="Saldo wallet" value={usdt(o.snapshot.balance)} />
          <StatTile label="Tersedia" value={usdt(available)} />
          <StatTile label="Margin terpakai" value={usdt(used)} hint={Number(o.snapshot.reservedMargin) > 0 ? `${usdt(o.snapshot.reservedMargin)} dicadangkan order` : undefined} />
          <StatTile label="PnL belum terealisasi" value={signed(live.unrealized)} valueClassName={pnlTone(live.unrealized)} hint={`${live.positions.length} posisi terbuka`} />
          <StatTile label="PnL terealisasi (kotor)" value={signed(a.realizedPnl)} valueClassName={pnlTone(a.realizedPnl)} />
          <StatTile label="Net PnL / ROI" value={signed(netPnl)} valueClassName={pnlTone(netPnl)} hint={pct(roi, 2, true)} />
          <StatTile label="PnL hari ini (UTC)" value={signed(daily)} valueClassName={pnlTone(daily)} />
          <StatTile label="Total fee · slippage" value={signed(-Number(a.totalFees))} valueClassName={pnlTone(-Number(a.totalFees))} hint={`slippage ${signed(-Number(a.totalSlippage))}`} />
          <StatTile label="Funding · Max DD" value={signed(a.totalFunding)} valueClassName={pnlTone(a.totalFunding)} hint={`max drawdown ${pct(a.maxDrawdown * 100, 2)}`} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Kurva ekuitas</CardTitle>
            <CardDescription>Hijau di atas modal awal, merah di bawahnya. Snapshot dicatat mesin simulasi.</CardDescription>
          </CardHeader>
          <CardContent>
            {equityPoints.length < 2 ? (
              <EmptyState icon={<LineChart />} title="Belum ada riwayat ekuitas" description="Titik ekuitas muncul setelah mesin simulasi berjalan beberapa saat." />
            ) : (
              <TimeSeriesChart data={equityPoints} kind="baseline" baseline={initial} format={fmtUsdt} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Drawdown</CardTitle>
            <CardDescription>Jarak ekuitas dari puncak tertingginya (%).</CardDescription>
          </CardHeader>
          <CardContent>
            {ddPoints.length < 2 ? (
              <EmptyState icon={<LineChart />} title="Belum ada data drawdown" />
            ) : (
              <TimeSeriesChart data={ddPoints} kind="area" format={fmtPct} />
            )}
          </CardContent>
        </Card>
      </div>
      <Typography variant="caption" className="block">
        Semua angka adalah simulasi. PnL live dihitung di browser dari harga mark Bitget; saldo resmi dihitung server dengan desimal presisi.
      </Typography>
    </div>
  )
}
