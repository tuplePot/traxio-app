import { Loader2, TriangleAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ResponsivePopover } from "@/components/overlays/ResponsivePopover"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { INTERVAL_LABELS } from "@/features/watchlist/constants"
import { cn } from "@/lib/utils"
import { TREND_LABEL } from "../engine/regime"
import { CLASSIFICATION_LABEL } from "../engine/scoring"
import type { CostModel, ValidationMarket } from "../engine/types"
import { VALIDATION_LABEL } from "../engine/validation"
import type { TimeframeRow } from "../hooks/useMultiTimeframeSignals"
import {
  KIND_LABEL,
  STATUS_SHORT,
  WARN_TEXT,
  classificationClass,
  formatAgo,
  trendClass,
} from "../format"
import { CandidateList } from "./CandidateList"
import { SignalCard } from "./SignalCard"

interface MtfTableProps {
  rows: TimeframeRow[]
  market: ValidationMarket | null
  costs: CostModel
  notional: number
}

const KIND_CLASS = {
  LONG_ENTRY: "bg-[#16c784] text-white",
  SHORT_ENTRY: "bg-[#ea3943] text-white",
  BEARISH_WARNING: "bg-amber-500 text-white",
} as const

/** Satu baris per timeframe: tren, sinyal, skor, status, dan kesegaran data. */
export function MtfTable({ rows, market, costs, notional }: MtfTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>TF</TableHead>
          <TableHead>Tren</TableHead>
          <TableHead>Sinyal</TableHead>
          <TableHead>Skor</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Data</TableHead>
          <TableHead className="w-0">
            <span className="sr-only">Detail</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.interval}>
            <TableCell className="font-medium">{INTERVAL_LABELS[r.interval]}</TableCell>
            {r.state === "loading" ? (
              <TableCell colSpan={6}>
                <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="Memuat" />
              </TableCell>
            ) : r.state === "no-data" ? (
              <TableCell colSpan={6}>
                <Typography variant="caption">Sumber data tidak menyediakan timeframe ini</Typography>
              </TableCell>
            ) : (
              <RowCells row={r} market={market} costs={costs} notional={notional} />
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function RowCells({ row: r, market, costs, notional }: { row: TimeframeRow } & Omit<MtfTableProps, "rows">) {
  const e = r.evaluation
  const s = r.current
  const blockReason = r.quality?.issues.find((i) => i.severity === "block")?.message
  return (
    <>
      <TableCell className={trendClass(e?.regime.trend)}>{e ? TREND_LABEL[e.regime.trend] : "–"}</TableCell>
      <TableCell>
        {s ? (
          <Badge className={KIND_CLASS[s.kind]}>
            {KIND_LABEL[s.kind]}
            {s.validation === "VALIDATED" || s.validation === "PROMISING" ? "" : "*"}
          </Badge>
        ) : (
          <Badge variant="secondary">{r.state === "blocked" ? "NO TRADE" : e?.ready ? "WAIT" : "Data kurang"}</Badge>
        )}
      </TableCell>
      <TableCell className={cn("whitespace-nowrap", e && classificationClass(e.score.classification))}>
        {e?.ready ? `${Math.round(e.score.directional)} · ${CLASSIFICATION_LABEL[e.score.classification]}` : "–"}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {s ? STATUS_SHORT[s.status] : r.state === "blocked" ? "Data tidak layak" : "–"}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {r.quality?.stale ? (
          <span className={cn("inline-flex items-center gap-1", WARN_TEXT)}>
            <TriangleAlert className="size-3" aria-hidden />
            Terlambat
          </span>
        ) : r.quality?.lastClosedAt ? (
          <Typography as="span" variant="caption">
            {formatAgo(r.quality.lastClosedAt)}
          </Typography>
        ) : (
          "–"
        )}
      </TableCell>
      <TableCell>
        <ResponsivePopover
          title={`${INTERVAL_LABELS[r.interval]} — ${s ? KIND_LABEL[s.kind] : r.state === "blocked" ? "NO TRADE" : "WAIT"}`}
          align="end"
          popoverClassName="w-80 p-0"
          trigger={<Button variant="ghost" size="xs" />}
          triggerContent="Detail"
        >
          {s ? (
            <SignalCard signal={s} interval={r.interval} market={market} costs={costs} notional={notional} />
          ) : r.state === "blocked" ? (
            <Typography variant="caption" className="p-3">
              {blockReason ?? "Data tidak layak untuk sinyal."}
            </Typography>
          ) : e ? (
            <div className="flex flex-col gap-2 p-3">
              <CandidateList evaluation={e} />
              {r.signals.at(-1) && (
                <Typography variant="caption">
                  Sinyal terakhir: {KIND_LABEL[r.signals.at(-1)!.kind]}, {formatAgo(r.signals.at(-1)!.confirmedAt)} ·{" "}
                  {VALIDATION_LABEL[r.signals.at(-1)!.validation]}
                </Typography>
              )}
            </div>
          ) : null}
        </ResponsivePopover>
      </TableCell>
    </>
  )
}
