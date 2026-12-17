import { useQuery } from "@tanstack/react-query"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { INTERVAL_LABELS } from "@/features/watchlist/constants"
import type { MarketInterval } from "@/types/market"
import { cn } from "@/lib/utils"
import { listSignalRecords } from "@/server/signals"
import { STRATEGY_LABEL } from "../engine/strategies"
import type { SignalStatus, StrategyId } from "../engine/types"
import { BEAR_TEXT, BULL_TEXT, KIND_LABEL, STATUS_SHORT, formatR, formatSignalTime } from "../format"

/** Sinyal yang tercatat saat muncul realtime (jejak audit, tidak dihitung ulang). */
export function SavedSignalsTable({ exchange, symbol }: { exchange: string; symbol: string }) {
  const query = useQuery({
    queryKey: ["signal-records", exchange, symbol],
    queryFn: () => listSignalRecords({ data: { exchange, symbol, limit: 50 } }),
    retry: false,
  })
  if (query.isPending) return <Typography variant="caption">Memuat…</Typography>
  if (query.isError)
    return <Typography variant="caption">Riwayat tersimpan belum bisa dimuat (perlu login & tabel database).</Typography>
  if (query.data.length === 0)
    return (
      <Typography variant="caption">
        Belum ada. Sinyal dicatat di sini saat muncul selagi chart simbol ini terbuka.
      </Typography>
    )
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Diketahui</TableHead>
          <TableHead>TF</TableHead>
          <TableHead>Sinyal</TableHead>
          <TableHead>Strategi</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-end">Hasil</TableHead>
          <TableHead>Engine</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {query.data.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="whitespace-nowrap">{formatSignalTime(r.confirmedAt)}</TableCell>
            <TableCell>{INTERVAL_LABELS[r.interval as MarketInterval]}</TableCell>
            <TableCell>{KIND_LABEL[r.kind]}</TableCell>
            <TableCell className="whitespace-nowrap">{r.strategy ? STRATEGY_LABEL[r.strategy as StrategyId] : "–"}</TableCell>
            <TableCell className="whitespace-nowrap">{STATUS_SHORT[r.status as SignalStatus]}</TableCell>
            <TableCell className={cn("text-end font-mono", r.netR !== null && (r.netR >= 0 ? BULL_TEXT : BEAR_TEXT))}>
              {r.netR !== null ? formatR(r.netR) : "–"}
            </TableCell>
            <TableCell className="font-mono text-muted-foreground">
              v{r.engineVersion} · {r.configHash}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
