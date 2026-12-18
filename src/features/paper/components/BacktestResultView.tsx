import { useMemo } from "react"
import { Info } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart"
import { cn } from "@/lib/utils"
import { drawdownSeries } from "../analytics"
import type { PerformanceMetrics } from "../analytics"
import type { BacktestResult, WalkForwardResult } from "../backtest/engine"
import { EXIT_REASON_LABEL, dateTime, pct, pnlTone, price, signed } from "../format"
import { MetricsGrid, SampleWarning } from "./MetricsGrid"

export interface BacktestPayload {
  main: BacktestResult
  oos: { splitTime: number; inSample: PerformanceMetrics; outOfSample: PerformanceMetrics } | null
  walkForward: WalkForwardResult | null
  dataInfo: {
    bars: number
    firstBar: number | null
    lastBar: number | null
    htfBars: number
    fundingPoints: number
    requestedFrom: number
    truncated: boolean
  }
}

const fmtUsdt = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 })
const fmtPct = (v: number) => `${v.toFixed(2)}%`
const MAX_TRADE_ROWS = 300

function CompareRow({ label, a, b, format }: { label: string; a: number | null; b: number | null; format: (v: number | null) => string }) {
  return (
    <TableRow>
      <TableCell>{label}</TableCell>
      <TableCell className="text-end tabular-nums">{format(a)}</TableCell>
      <TableCell className="text-end tabular-nums">{format(b)}</TableCell>
    </TableRow>
  )
}

const ratioPct = (v: number | null) => (v == null ? "—" : `${(v * 100).toFixed(1)}%`)
const fixed = (v: number | null) => (v == null ? "—" : v.toFixed(2))

export function BacktestResultView({ result, title }: { result: BacktestPayload; title: string }) {
  const { main, oos, walkForward: wf, dataInfo } = result
  const initial = main.equity[0]?.equity ?? 0
  const equity = useMemo(() => main.equity.map((p) => ({ time: p.time, value: p.equity })), [main.equity])
  const dd = useMemo(() => drawdownSeries(main.equity).map((p) => ({ time: p.time, value: p.drawdownPct })), [main.equity])
  const trades = useMemo(() => [...main.trades].sort((a, b) => b.exitTime - a.exitTime), [main.trades])

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>
            {dateTime(main.from)} – {dateTime(main.to)} · {main.bars.toLocaleString("en-US")} candle · {main.signals} sinyal · funding{" "}
            {dataInfo.fundingPoints} titik · HTF {dataInfo.htfBars} candle
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {dataInfo.truncated && (
            <Alert>
              <Info />
              <AlertTitle>Data lebih pendek dari rentang</AlertTitle>
              <AlertDescription>Bitget hanya punya histori mulai {dateTime(dataInfo.firstBar)} untuk timeframe ini.</AlertDescription>
            </Alert>
          )}
          <SampleWarning metrics={main.metrics} />
          <MetricsGrid metrics={main.metrics} />
          {main.skipped.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Typography variant="caption">Sinyal dilewati:</Typography>
              {main.skipped.map((s) => (
                <Badge key={s.reason} variant="outline">
                  {s.reason} · {s.count}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {equity.length > 1 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Ekuitas</CardTitle>
            </CardHeader>
            <CardContent>
              <TimeSeriesChart data={equity} kind="baseline" baseline={initial} format={fmtUsdt} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Drawdown</CardTitle>
            </CardHeader>
            <CardContent>
              <TimeSeriesChart data={dd} kind="area" format={fmtPct} />
            </CardContent>
          </Card>
        </div>
      )}

      {oos && (
        <Card>
          <CardHeader>
            <CardTitle>Out-of-sample</CardTitle>
            <CardDescription>
              Setting sama, dibagi di {dateTime(oos.splitTime)}. Bila performa out-of-sample jauh lebih buruk, hasil in-sample kemungkinan kebetulan.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead />
                  <TableHead className="text-end">In-sample</TableHead>
                  <TableHead className="text-end">Out-of-sample</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <CompareRow label="Trade" a={oos.inSample.trades} b={oos.outOfSample.trades} format={(v) => String(v ?? 0)} />
                <CompareRow label="Win rate" a={oos.inSample.winRate} b={oos.outOfSample.winRate} format={ratioPct} />
                <CompareRow label="Profit factor" a={oos.inSample.profitFactor} b={oos.outOfSample.profitFactor} format={fixed} />
                <CompareRow label="Expectancy (USDT)" a={oos.inSample.expectancy} b={oos.outOfSample.expectancy} format={(v) => signed(v, 3)} />
                <CompareRow label="Rata-rata R" a={oos.inSample.avgR} b={oos.outOfSample.avgR} format={(v) => (v == null ? "—" : `${signed(v, 2)}R`)} />
                <CompareRow label="Net return" a={oos.inSample.netReturnPct} b={oos.outOfSample.netReturnPct} format={(v) => pct(v, 2, true)} />
                <CompareRow label="Max drawdown" a={oos.inSample.maxDrawdownPct} b={oos.outOfSample.maxDrawdownPct} format={(v) => pct(v, 2)} />
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {wf && (
        <Card>
          <CardHeader>
            <CardTitle>Walk-forward</CardTitle>
            <CardDescription>
              Tiap fold memilih confidence minimum terbaik di periode train, lalu diuji di periode berikutnya. Hanya hasil test yang digabung.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 px-0">
            <div className="px-4">
              <SampleWarning metrics={wf.combined} />
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fold</TableHead>
                    <TableHead>Train</TableHead>
                    <TableHead>Test</TableHead>
                    <TableHead className="text-end">Conf. dipilih</TableHead>
                    <TableHead className="text-end">Trade train</TableHead>
                    <TableHead className="text-end">Trade test</TableHead>
                    <TableHead className="text-end">Expectancy test</TableHead>
                    <TableHead className="text-end">Net test</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {wf.folds.map((f, i) => (
                    <TableRow key={i}>
                      <TableCell>#{i + 1}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {dateTime(f.trainFrom)} – {dateTime(f.trainTo)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {dateTime(f.testFrom)} – {dateTime(f.testTo)}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{f.chosenMinConfidence}</TableCell>
                      <TableCell className="text-end tabular-nums">{f.trainTrades}</TableCell>
                      <TableCell className="text-end tabular-nums">{f.test.metrics.trades}</TableCell>
                      <TableCell className={cn("text-end tabular-nums", pnlTone(f.test.metrics.expectancy))}>{signed(f.test.metrics.expectancy, 3)}</TableCell>
                      <TableCell className={cn("text-end tabular-nums", pnlTone(f.test.metrics.netProfit))}>{signed(f.test.metrics.netProfit, 2)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell colSpan={5} className="font-medium">
                      Gabungan test
                    </TableCell>
                    <TableCell className="text-end font-medium tabular-nums">{wf.combined.trades}</TableCell>
                    <TableCell className={cn("text-end font-medium tabular-nums", pnlTone(wf.combined.expectancy))}>{signed(wf.combined.expectancy, 3)}</TableCell>
                    <TableCell className={cn("text-end font-medium tabular-nums", pnlTone(wf.combined.netProfit))}>{signed(wf.combined.netProfit, 2)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Trade backtest</CardTitle>
          <CardDescription>
            {trades.length > MAX_TRADE_ROWS ? `${MAX_TRADE_ROWS} terbaru dari ${trades.length}` : `${trades.length} trade`} · SL dan TP di candle
            yang sama dihitung SL lebih dulu (konservatif).
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <div className="max-h-[480px] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entry</TableHead>
                  <TableHead>Exit</TableHead>
                  <TableHead className="text-end">Harga</TableHead>
                  <TableHead className="text-end">Stop</TableHead>
                  <TableHead className="text-end">Conf.</TableHead>
                  <TableHead className="text-end">Net PnL</TableHead>
                  <TableHead className="text-end">R</TableHead>
                  <TableHead>Keluar karena</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trades.slice(0, MAX_TRADE_ROWS).map((t) => {
                  const r = t.initialRisk ? t.netPnl / t.initialRisk : null
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(t.entryTime)}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(t.exitTime)}</TableCell>
                      <TableCell className="text-end tabular-nums whitespace-nowrap">
                        {price(t.entryPrice)} → {price(t.exitPrice)}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{price(t.stopLoss)}</TableCell>
                      <TableCell className="text-end tabular-nums">{t.confidence ?? "—"}</TableCell>
                      <TableCell className={cn("text-end tabular-nums", pnlTone(t.netPnl))}>{signed(t.netPnl, 3)}</TableCell>
                      <TableCell className={cn("text-end tabular-nums", pnlTone(r))}>{r == null ? "—" : `${signed(r, 2)}R`}</TableCell>
                      <TableCell className="whitespace-nowrap">{EXIT_REASON_LABEL[t.exitReason] ?? t.exitReason}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
