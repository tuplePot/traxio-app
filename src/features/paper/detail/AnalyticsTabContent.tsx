import { useMemo, useState } from "react"
import { AlertTriangle, BarChart3 } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SelectItem } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import { EmptyState } from "@/components/empty-state"
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart"
import { cn } from "@/lib/utils"
import { DIMENSION_LABEL, computeMetrics, dailyPnl, groupMetrics, pnlHistogram } from "../analytics"
import type { GroupDimension } from "../analytics"
import { MetricsGrid, SampleWarning } from "../components/MetricsGrid"
import { PnlHistogram } from "../components/PnlHistogram"
import { pct, pnlTone, signed } from "../format"
import { usePaperJournal } from "../hooks/usePaperJournal"
import type { JournalScope } from "../hooks/usePaperJournal"

const SCOPES = [
  { value: "current", label: "Sesi aktif" },
  { value: "all", label: "Semua sesi" },
]
const DIMENSIONS = (Object.keys(DIMENSION_LABEL) as GroupDimension[]).map((k) => ({ value: k, label: DIMENSION_LABEL[k] }))
const fmtUsdt = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 })

/** "YYYY-MM-DD" → ms awal hari (lokal); kosong = tanpa batas. */
const dayStart = (s: string) => (s ? new Date(`${s}T00:00:00`).getTime() : null)

export default function AnalyticsTabContent() {
  const [scope, setScope] = useState<JournalScope>("current")
  const [dim, setDim] = useState<GroupDimension>("symbol")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const journal = usePaperJournal(scope)

  const data = useMemo(() => {
    const j = journal.data
    if (!j) return null
    const lo = dayStart(from) ?? -Infinity
    const end = dayStart(to)
    const hi = end === null ? Infinity : end + 86_400_000
    const records = j.records.filter((r) => r.exitTime >= lo && r.exitTime < hi)
    const equity = j.equity.filter((e) => e.time >= lo && e.time < hi)
    const base = equity[0]?.equity ?? j.initialBalance
    return {
      records,
      metrics: computeMetrics(records, base, equity),
      groups: groupMetrics(records, dim, base),
      histogram: pnlHistogram(records, 14),
      daily: dailyPnl(records).map((d) => ({ time: d.time, value: d.pnl })),
    }
  }, [journal.data, from, to, dim])

  if (journal.error)
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>Analitik tidak bisa dimuat</AlertTitle>
        <AlertDescription>{journal.error instanceof Error ? journal.error.message : "Coba lagi."}</AlertDescription>
      </Alert>
    )

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="gap-3">
          <div>
            <CardTitle>Analitik performa</CardTitle>
            <CardDescription>
              Dihitung setelah fee, funding, dan slippage. Rumus sama dengan backtest, jadi hasil paper dan backtest bisa dibandingkan langsung.
            </CardDescription>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <SelectInput label="CAKUPAN" value={scope} onValueChange={(v) => v && setScope(v as JournalScope)} items={SCOPES}>
              {SCOPES.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
            <TextInput label="DARI TANGGAL" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
            <TextInput label="SAMPAI TANGGAL" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            <SelectInput label="KELOMPOKKAN MENURUT" value={dim} onValueChange={(v) => v && setDim(v as GroupDimension)} items={DIMENSIONS}>
              {DIMENSIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {!data ? (
            <div className="h-48 animate-pulse rounded-md bg-muted" aria-busy />
          ) : (
            <>
              <SampleWarning metrics={data.metrics} />
              {data.metrics.trades > 0 && <MetricsGrid metrics={data.metrics} />}
              {scope === "all" && (
                <Typography variant="caption" className="block">
                  Cakupan semua sesi: drawdown & return dihitung dari PnL kumulatif terhadap total modal awal semua sesi.
                </Typography>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {data && data.records.length > 0 && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Distribusi PnL per trade</CardTitle>
                <CardDescription>Ekor kiri panjang = beberapa rugi besar menghapus banyak untung kecil.</CardDescription>
              </CardHeader>
              <CardContent>
                <PnlHistogram bins={data.histogram} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>PnL harian</CardTitle>
                <CardDescription>Net PnL per hari UTC menurut tanggal trade ditutup.</CardDescription>
              </CardHeader>
              <CardContent>
                <TimeSeriesChart data={data.daily} kind="histogram" format={fmtUsdt} height={180} daily />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Per {DIMENSION_LABEL[dim].toLowerCase()}</CardTitle>
              <CardDescription>Kelompok dengan sedikit trade tidak bisa disimpulkan — perhatikan kolom jumlah.</CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{DIMENSION_LABEL[dim]}</TableHead>
                      <TableHead className="text-end">Trade</TableHead>
                      <TableHead className="text-end">Win rate</TableHead>
                      <TableHead className="text-end">Profit factor</TableHead>
                      <TableHead className="text-end">Expectancy</TableHead>
                      <TableHead className="text-end">Rata-rata R</TableHead>
                      <TableHead className="text-end">Net PnL</TableHead>
                      <TableHead className="text-end">Max DD</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.groups.map(({ key, metrics: m }) => (
                      <TableRow key={key}>
                        <TableCell className="font-medium">{key}</TableCell>
                        <TableCell className={cn("text-end tabular-nums", m.trades < 30 && "text-amber-500")}>{m.trades}</TableCell>
                        <TableCell className="text-end tabular-nums">{m.winRate == null ? "—" : pct(m.winRate * 100, 1)}</TableCell>
                        <TableCell className="text-end tabular-nums">{m.profitFactor == null ? "—" : m.profitFactor.toFixed(2)}</TableCell>
                        <TableCell className={cn("text-end tabular-nums", pnlTone(m.expectancy))}>{signed(m.expectancy, 3)}</TableCell>
                        <TableCell className={cn("text-end tabular-nums", pnlTone(m.avgR))}>{m.avgR == null ? "—" : `${signed(m.avgR, 2)}R`}</TableCell>
                        <TableCell className={cn("text-end tabular-nums", pnlTone(m.netProfit))}>{signed(m.netProfit, 2)}</TableCell>
                        <TableCell className="text-end tabular-nums">{pct(m.maxDrawdownPct, 2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
      {data && data.records.length === 0 && (
        <Card>
          <CardContent>
            <EmptyState icon={<BarChart3 />} title="Tidak ada trade di rentang ini" description="Ubah rentang tanggal atau cakupan sesi." />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
