import { useMemo, useState } from "react"
import { AlertTriangle, Download, Inbox } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SelectItem } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import { EmptyState } from "@/components/empty-state"
import { cn } from "@/lib/utils"
import { SignalSnapshotDialog } from "../components/SignalSnapshotDialog"
import { downloadText, toCsv } from "../csv"
import { EXIT_REASON_LABEL, dateTime, duration, pnlTone, price, qty, signed } from "../format"
import { usePaperJournal } from "../hooks/usePaperJournal"
import type { JournalScope, JournalTrade } from "../hooks/usePaperJournal"

type SortKey = "exit" | "entry" | "pnl" | "r" | "duration" | "confidence"
type ResultFilter = "all" | "WIN" | "LOSS" | "BREAKEVEN"
type ModeFilter = "all" | "MANUAL" | "AUTO"

const SCOPES = [
  { value: "current", label: "Sesi aktif" },
  { value: "all", label: "Semua sesi" },
]
const RESULTS = [
  { value: "all", label: "Semua hasil" },
  { value: "WIN", label: "Menang" },
  { value: "LOSS", label: "Kalah" },
  { value: "BREAKEVEN", label: "Impas" },
]
const MODES = [
  { value: "all", label: "Manual & otomatis" },
  { value: "MANUAL", label: "Manual" },
  { value: "AUTO", label: "Otomatis" },
]
const SORTS = [
  { value: "exit", label: "Waktu tutup (terbaru)" },
  { value: "entry", label: "Waktu buka (terbaru)" },
  { value: "pnl", label: "Net PnL (terbesar)" },
  { value: "r", label: "R-multiple (terbesar)" },
  { value: "duration", label: "Durasi (terlama)" },
  { value: "confidence", label: "Confidence (tertinggi)" },
]
const RESULT_LABEL = { WIN: "Menang", LOSS: "Kalah", BREAKEVEN: "Impas" } as const

const rMultiple = (t: JournalTrade) => (t.initialRisk && Number(t.initialRisk) > 0 ? Number(t.netPnl) / Number(t.initialRisk) : null)

function sortValue(t: JournalTrade, k: SortKey): number {
  switch (k) {
    case "exit":
      return t.exitTime
    case "entry":
      return t.entryTime
    case "pnl":
      return Number(t.netPnl)
    case "r":
      return rMultiple(t) ?? -Infinity
    case "duration":
      return t.durationMs
    case "confidence":
      return t.confidence ?? -1
  }
}

function exportCsv(trades: JournalTrade[]) {
  const header = [
    "session", "symbol", "interval", "mode", "strategy_version", "signal_key", "confidence", "entry_time", "exit_time", "duration_min",
    "entry_price", "exit_price", "qty", "leverage", "stop_loss", "take_profits", "gross_pnl", "fees", "funding", "slippage", "net_pnl",
    "initial_risk", "r_multiple", "planned_rr", "result", "exit_reason", "entry_reason",
  ]
  const rows = trades.map((t) => [
    t.session, t.symbol, t.interval, t.mode, t.strategyVersion, t.signalKey, t.confidence,
    new Date(t.entryTime).toISOString(), new Date(t.exitTime).toISOString(), Math.round(t.durationMs / 60_000),
    t.entryPrice, t.exitPrice, t.qty, t.leverage, t.stopLoss, t.takeProfits.join(" / "), t.grossPnl, t.fees, t.funding, t.slippage,
    t.netPnl, t.initialRisk, rMultiple(t)?.toFixed(3), t.plannedRiskReward?.toFixed(3), t.result, t.exitReason, t.entryReason,
  ])
  downloadText(`traxio-paper-journal-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(header, rows))
}

export default function JournalTabContent() {
  const [scope, setScope] = useState<JournalScope>("current")
  const [result, setResult] = useState<ResultFilter>("all")
  const [mode, setMode] = useState<ModeFilter>("all")
  const [sort, setSort] = useState<SortKey>("exit")
  const [query, setQuery] = useState("")
  const journal = usePaperJournal(scope)

  const trades = useMemo(() => {
    const q = query.trim().toUpperCase()
    return (journal.data?.trades ?? [])
      .filter(
        (t) =>
          (!q || t.symbol.includes(q) || t.exitReason.includes(q)) &&
          (result === "all" || t.result === result) &&
          (mode === "all" || t.mode === mode)
      )
      .sort((a, b) => sortValue(b, sort) - sortValue(a, sort))
  }, [journal.data, query, result, mode, sort])

  const totals = useMemo(() => {
    const net = trades.reduce((s, t) => s + Number(t.netPnl), 0)
    const wins = trades.filter((t) => t.result === "WIN").length
    return { net, wins }
  }, [trades])

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>Riwayat trading</CardTitle>
            <CardDescription>Setiap trade tertutup beserta snapshot sinyal saat entry. Jurnal tidak pernah diubah setelah ditulis.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => exportCsv(trades)} disabled={trades.length === 0}>
            <Download className="size-3.5" />
            Ekspor CSV
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <TextInput label="CARI PAIR" placeholder="BTC, SOL…" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          <SelectInput label="CAKUPAN" value={scope} onValueChange={(v) => v && setScope(v as JournalScope)} items={SCOPES}>
            {SCOPES.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectInput>
          <SelectInput label="HASIL" value={result} onValueChange={(v) => v && setResult(v as ResultFilter)} items={RESULTS}>
            {RESULTS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectInput>
          <SelectInput label="MODE" value={mode} onValueChange={(v) => v && setMode(v as ModeFilter)} items={MODES}>
            {MODES.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectInput>
          <SelectInput label="URUTKAN" value={sort} onValueChange={(v) => v && setSort(v as SortKey)} items={SORTS}>
            {SORTS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectInput>
        </div>
        {journal.data && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{trades.length} trade</Badge>
            <Badge variant="outline">{totals.wins} menang</Badge>
            <Badge variant="outline" className={pnlTone(totals.net)}>
              Net {signed(totals.net)} USDT
            </Badge>
          </div>
        )}
      </CardHeader>
      <CardContent className="px-0">
        {journal.error ? (
          <div className="px-4">
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertTitle>Jurnal tidak bisa dimuat</AlertTitle>
              <AlertDescription>{journal.error instanceof Error ? journal.error.message : "Coba lagi."}</AlertDescription>
            </Alert>
          </div>
        ) : journal.isLoading ? (
          <div className="mx-4 h-48 animate-pulse rounded-md bg-muted" aria-busy />
        ) : trades.length === 0 ? (
          <EmptyState icon={<Inbox />} title="Belum ada trade" description="Trade yang sudah ditutup akan tercatat di sini." />
        ) : (
          <div className="max-h-[640px] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ditutup</TableHead>
                  <TableHead>Pair</TableHead>
                  <TableHead className="text-end">Entry → exit</TableHead>
                  <TableHead className="text-end">Qty</TableHead>
                  <TableHead className="text-end">Net PnL</TableHead>
                  <TableHead className="text-end">R</TableHead>
                  <TableHead>Hasil</TableHead>
                  <TableHead>Keluar karena</TableHead>
                  <TableHead className="text-end">Durasi</TableHead>
                  <TableHead className="text-end">Conf.</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {trades.map((t) => {
                  const r = rMultiple(t)
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {dateTime(t.exitTime)}
                        {scope === "all" && <Typography variant="caption" className="block">sesi #{t.session}</Typography>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-medium">
                        {t.symbol}
                        <Typography variant="caption" className="block">
                          {t.interval ?? "—"} · {t.mode === "AUTO" ? "otomatis" : "manual"} · {t.leverage}x
                        </Typography>
                      </TableCell>
                      <TableCell className="text-end tabular-nums whitespace-nowrap">
                        {price(t.entryPrice)} → {price(t.exitPrice)}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{qty(t.qty)}</TableCell>
                      <TableCell className={cn("text-end tabular-nums", pnlTone(t.netPnl))}>
                        {signed(t.netPnl, 4)}
                        <Typography variant="caption" className="block">
                          fee {signed(-Number(t.fees), 4)} · fund {signed(t.funding, 4)}
                        </Typography>
                      </TableCell>
                      <TableCell className={cn("text-end tabular-nums", pnlTone(r))}>{r == null ? "—" : `${signed(r, 2)}R`}</TableCell>
                      <TableCell>
                        <Badge variant={t.result === "LOSS" ? "destructive" : "outline"} className={t.result === "WIN" ? "border-[#16c784]/60 text-[#16c784]" : undefined}>
                          {RESULT_LABEL[t.result]}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{EXIT_REASON_LABEL[t.exitReason] ?? t.exitReason}</TableCell>
                      <TableCell className="text-end whitespace-nowrap">{duration(t.durationMs)}</TableCell>
                      <TableCell className="text-end tabular-nums">{t.confidence ?? "—"}</TableCell>
                      <TableCell>
                        <SignalSnapshotDialog
                          title={`${t.symbol} · ${dateTime(t.entryTime)}`}
                          signalSnapshot={t.signalSnapshot}
                          marketConditions={t.marketConditions}
                          indicators={t.indicators}
                          entryReason={t.entryReason}
                        />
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
  )
}
