import { useMemo } from "react"
import { Button } from "@/components/ui/button"
import { ResponsivePopover } from "@/components/overlays/ResponsivePopover"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { INTERVAL_LABELS } from "@/features/watchlist/constants"
import { MARKET_INTERVALS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import { cn } from "@/lib/utils"
import { STRATEGY_LABEL } from "../engine/strategies"
import type { CostModel, TrackedSignal, ValidationMarket } from "../engine/types"
import { isTradable } from "../engine/validation"
import type { TimeframeRow } from "../hooks/useMultiTimeframeSignals"
import { BEAR_TEXT, BULL_TEXT, KIND_LABEL, STATUS_SHORT, formatR, formatSignalTime } from "../format"
import { SignalCard } from "./SignalCard"

interface HistoryProps {
  rows: TimeframeRow[]
  market: ValidationMarket | null
  costs: CostModel
  notional: number
}

const LIMIT = 30
/** Di bawah ini rata-rata per trade terlalu berisik untuk dibaca. */
const SMALL_SAMPLE = 30

/** Sinyal terbaru dari semua timeframe, terbaru di atas. */
export function SignalHistoryTable({ rows, market, costs, notional }: HistoryProps) {
  const items = useMemo(
    () =>
      rows
        .flatMap((r) => r.signals.map((signal) => ({ interval: r.interval, signal })))
        .sort((a, b) => b.signal.confirmedAt - a.signal.confirmedAt)
        .slice(0, LIMIT),
    [rows]
  )
  if (items.length === 0)
    return <Typography variant="caption">Belum ada sinyal di histori yang dimuat. Engine sengaja jarang bersinyal.</Typography>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Waktu</TableHead>
          <TableHead>TF</TableHead>
          <TableHead>Sinyal</TableHead>
          <TableHead>Strategi</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-end">Hasil</TableHead>
          <TableHead className="w-0">
            <span className="sr-only">Detail</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map(({ interval, signal: s }) => (
          <TableRow key={`${interval}:${s.id}`} className={cn(!isTradable(s.validation) && "text-muted-foreground")}>
            <TableCell className="whitespace-nowrap">{formatSignalTime(s.confirmedAt)}</TableCell>
            <TableCell>{INTERVAL_LABELS[interval]}</TableCell>
            <TableCell className="whitespace-nowrap">
              {KIND_LABEL[s.kind]}
              {isTradable(s.validation) ? "" : "*"}
            </TableCell>
            <TableCell className="whitespace-nowrap">{s.strategy ? STRATEGY_LABEL[s.strategy] : "–"}</TableCell>
            <TableCell className="whitespace-nowrap">{STATUS_SHORT[s.status]}</TableCell>
            <TableCell
              className={cn(
                "text-end font-mono",
                s.outcome && (s.outcome.netR >= 0 ? BULL_TEXT : BEAR_TEXT)
              )}
            >
              {s.outcome ? formatR(s.outcome.netR) : "–"}
            </TableCell>
            <TableCell>
              <ResponsivePopover
                title={`${INTERVAL_LABELS[interval]} — ${KIND_LABEL[s.kind]}`}
                align="end"
                popoverClassName="w-80 p-0"
                trigger={<Button variant="ghost" size="xs" />}
                triggerContent="Detail"
              >
                <SignalCard signal={s} interval={interval} market={market} costs={costs} notional={notional} />
              </ResponsivePopover>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

interface Recap {
  interval: MarketInterval
  trades: number
  winRate: number
  avgR: number
}

function recapOf(interval: MarketInterval, signals: TrackedSignal[]): Recap {
  const closed = signals.filter((s) => s.kind !== "BEARISH_WARNING" && s.outcome)
  const r = closed.map((s) => s.outcome!.netR)
  return {
    interval,
    trades: r.length,
    winRate: r.length ? r.filter((x) => x > 0).length / r.length : NaN,
    avgR: r.length ? r.reduce((a, b) => a + b, 0) / r.length : NaN,
  }
}

/** Rekap hasil hipotetis simbol ini di histori yang dimuat, per timeframe. */
export function SignalRecap({ rows }: { rows: TimeframeRow[] }) {
  const recaps = useMemo(() => {
    const byInterval = new Map(rows.map((r) => [r.interval, r.signals]))
    return MARKET_INTERVALS.map((iv) => recapOf(iv, byInterval.get(iv) ?? [])).filter((x) => x.trades > 0)
  }, [rows])
  return (
    <div className="flex flex-col gap-2">
      {recaps.length === 0 ? (
        <Typography variant="caption">Belum ada sinyal yang selesai di histori yang dimuat.</Typography>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>TF</TableHead>
              <TableHead className="text-end">Trade</TableHead>
              <TableHead className="text-end">Win</TableHead>
              <TableHead className="text-end">Rata-rata</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recaps.map((x) => (
              <TableRow key={x.interval}>
                <TableCell>{INTERVAL_LABELS[x.interval]}</TableCell>
                <TableCell className="text-end font-mono">
                  {x.trades}
                  {x.trades < SMALL_SAMPLE ? "†" : ""}
                </TableCell>
                <TableCell className="text-end font-mono">{Math.round(x.winRate * 100)}%</TableCell>
                <TableCell className={cn("text-end font-mono", x.avgR >= 0 ? BULL_TEXT : BEAR_TEXT)}>
                  {formatR(x.avgR)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Typography variant="caption">
        Hasil hipotetis setelah biaya, dari candle yang dimuat (sekitar 2.000 per timeframe). † kurang dari{" "}
        {SMALL_SAMPLE} trade: terlalu sedikit untuk menyimpulkan apa pun. Ini bukan uji out-of-sample — hasil
        uji ada di tabel validasi.
      </Typography>
    </div>
  )
}
