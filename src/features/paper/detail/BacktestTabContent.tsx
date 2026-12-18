import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, FlaskConical, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/empty-state"
import { getPaperBacktest, listPaperBacktests, runPaperBacktest } from "@/server/paper"
import { cn } from "@/lib/utils"
import type { PerformanceMetrics } from "../analytics"
import { BacktestForm } from "../components/BacktestForm"
import type { BacktestInput } from "../components/BacktestForm"
import { BacktestResultView } from "../components/BacktestResultView"
import type { BacktestPayload } from "../components/BacktestResultView"
import { dateTime, pnlTone, signed } from "../format"

interface Loaded {
  id: string
  title: string
  result: BacktestPayload
}

const titleOf = (symbol: string, interval: string) => `Hasil backtest ${symbol} · ${interval}`

export default function BacktestTabContent() {
  const queryClient = useQueryClient()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const saved = useQuery({ queryKey: ["paper-backtests"], queryFn: () => listPaperBacktests() })

  const run = useMutation({
    mutationFn: (input: BacktestInput) => runPaperBacktest({ data: input }),
    onSuccess: (r, input) => {
      setLoaded({ id: r.id, title: titleOf(input.symbol, input.interval), result: JSON.parse(r.json) as BacktestPayload })
      void queryClient.invalidateQueries({ queryKey: ["paper-backtests"] })
      toast.success("Backtest selesai dan disimpan")
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Backtest gagal"),
  })

  const open = useMutation({
    mutationFn: (id: string) => getPaperBacktest({ data: { id } }),
    onSuccess: (r) => {
      const cfg = JSON.parse(r.config) as { symbol: string; interval: string }
      setLoaded({ id: r.id, title: titleOf(cfg.symbol, cfg.interval), result: JSON.parse(r.json) as BacktestPayload })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal memuat"),
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Backtest strategi short</CardTitle>
          <CardDescription>
            Candle historis Bitget dengan engine dan aturan keluar yang sama seperti paper trading. Sinyal hanya dari candle yang sudah close;
            order book dan open interest tidak tersedia secara historis sehingga kelompok skor itu dianggap kosong.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BacktestForm onRun={(i) => run.mutate(i)} running={run.isPending} />
        </CardContent>
      </Card>

      {run.isPending && (
        <Alert>
          <Loader2 className="animate-spin" />
          <AlertTitle>Mengunduh candle & menjalankan simulasi…</AlertTitle>
          <AlertDescription>Rentang panjang bisa butuh 10–30 detik (Bitget membatasi 100 candle per permintaan).</AlertDescription>
        </Alert>
      )}
      {run.error && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Backtest gagal</AlertTitle>
          <AlertDescription>{run.error instanceof Error ? run.error.message : "Coba lagi."}</AlertDescription>
        </Alert>
      )}

      {loaded && <BacktestResultView key={loaded.id} result={loaded.result} title={loaded.title} />}

      <Card>
        <CardHeader>
          <CardTitle>Backtest tersimpan</CardTitle>
          <CardDescription>50 terakhir. Klik untuk membuka hasil lengkapnya.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {saved.isLoading ? (
            <div className="mx-4 h-24 animate-pulse rounded-md bg-muted" aria-busy />
          ) : (saved.data ?? []).length === 0 ? (
            <EmptyState icon={<FlaskConical />} title="Belum ada backtest" />
          ) : (
            <div className="max-h-[420px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dibuat</TableHead>
                    <TableHead>Pair</TableHead>
                    <TableHead>Rentang</TableHead>
                    <TableHead>Versi</TableHead>
                    <TableHead className="text-end">Trade</TableHead>
                    <TableHead className="text-end">Win rate</TableHead>
                    <TableHead className="text-end">PF</TableHead>
                    <TableHead className="text-end">Net</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {saved.data!.map((b) => {
                    const m = JSON.parse(b.summary) as PerformanceMetrics
                    const active = loaded?.id === b.id
                    return (
                      <TableRow key={b.id} className={cn(active && "bg-muted/50")}>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(b.createdAt)}</TableCell>
                        <TableCell className="font-medium whitespace-nowrap">
                          {b.symbol} · {b.interval}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {dateTime(b.fromTime)} – {dateTime(b.toTime)}
                        </TableCell>
                        <TableCell>{b.strategyVersion}</TableCell>
                        <TableCell className="text-end tabular-nums">{m.trades}</TableCell>
                        <TableCell className="text-end tabular-nums">{m.winRate == null ? "—" : `${(m.winRate * 100).toFixed(1)}%`}</TableCell>
                        <TableCell className="text-end tabular-nums">{m.profitFactor == null ? "—" : m.profitFactor.toFixed(2)}</TableCell>
                        <TableCell className={cn("text-end tabular-nums", pnlTone(m.netProfit))}>{signed(m.netProfit, 2)}</TableCell>
                        <TableCell className="text-end">
                          <Button variant="ghost" size="sm" onClick={() => open.mutate(b.id)} disabled={open.isPending}>
                            {open.isPending && open.variables === b.id && <Loader2 className="size-3.5 animate-spin" />}
                            Buka
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
