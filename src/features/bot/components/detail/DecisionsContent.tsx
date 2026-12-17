import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronDown, ListChecks } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { EmptyState } from "@/components/empty-state"
import { LoadingScreen } from "@/components/loading-screen"
import { formatDate } from "@/utils/date"
import type { BotDecision } from "@/db/schema/bot"
import { botDecisionsQueryOptions, formatPrice } from "../../queries"
import { TIER_PRIORITY } from "../../constants"
import {
  ComplianceList,
  DecisionBadge,
  TierBadge,
  TrendBadge,
} from "../BotBadges"

/** Order dulu, lalu urut tier dan simbol supaya log mudah dibaca. */
function sortDecisions(decisions: BotDecision[]): BotDecision[] {
  return [...decisions].sort(
    (a, b) =>
      Number(b.decision === "BUY") - Number(a.decision === "BUY") ||
      TIER_PRIORITY[a.tier] - TIER_PRIORITY[b.tier] ||
      a.symbol.localeCompare(b.symbol)
  )
}

export default function DecisionsContent() {
  const { data, isLoading } = useQuery(botDecisionsQueryOptions())

  if (isLoading) return <LoadingScreen isLoading fullScreen={false} />
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={<ListChecks className="size-5" />}
        title="Belum ada log keputusan"
        description="Jalankan bot dari tab Ringkasan atau tunggu jadwal 4 jam berikutnya."
      />
    )
  }

  return (
    <div className="space-y-6">
      {data.map(({ run, decisions }) => (
        <Card key={run.id}>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2 text-sm leading-snug">
              {formatDate(run.startedAt, { withTime: true })}
              <Badge variant="secondary">
                {run.trigger === "SCHEDULE" ? "Terjadwal" : "Manual"}
              </Badge>
              <Badge
                variant={run.status === "ERROR" ? "destructive" : "outline"}
              >
                {run.status}
              </Badge>
              {run.aiModel && (
                <Badge variant="outline">AI: {run.aiModel}</Badge>
              )}
            </CardTitle>
            <CardDescription className="break-words">{run.error ?? run.summary}</CardDescription>
          </CardHeader>
          {decisions.length > 0 && (
            <CardContent>
              {/* Mobile: kartu per simbol; detail kepatuhan bisa dibuka */}
              <ul className="flex flex-col gap-3 md:hidden">
                {sortDecisions(decisions).map((d) => (
                  <DecisionCard key={d.id} decision={d} />
                ))}
              </ul>
              <Table className="hidden md:table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Tier</TableHead>
                    <TableHead>Simbol</TableHead>
                    <TableHead className="text-end">Harga</TableHead>
                    <TableHead className="text-end">EMA20 / 50 / 200</TableHead>
                    <TableHead className="text-end">RSI</TableHead>
                    <TableHead>Tren 4H</TableHead>
                    <TableHead>Keputusan</TableHead>
                    <TableHead className="min-w-72">Alasan</TableHead>
                    <TableHead>Cek kepatuhan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortDecisions(decisions).map((d) => (
                    <TableRow key={d.id} className="align-top">
                      <TableCell>
                        <TierBadge tier={d.tier} />
                      </TableCell>
                      <TableCell className="font-mono font-semibold">
                        {d.symbol}
                      </TableCell>
                      <TableCell className="text-end font-mono">
                        {formatPrice(d.price)}
                      </TableCell>
                      <TableCell className="text-end font-mono text-xs">
                        {formatPrice(d.ema20)} / {formatPrice(d.ema50)} /{" "}
                        {formatPrice(d.ema200)}
                      </TableCell>
                      <TableCell className="text-end font-mono">
                        {d.rsi?.toFixed(1) ?? "—"}
                      </TableCell>
                      <TableCell>
                        <TrendBadge trend={d.trend} />
                      </TableCell>
                      <TableCell>
                        <DecisionBadge decision={d.decision} />
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Typography
                          variant="small"
                          className="leading-snug font-normal"
                        >
                          {d.reason}
                        </Typography>
                        {d.aiReason && (
                          <Typography variant="caption" className="mt-1">
                            AI ({d.aiVerdict}, {d.aiConfidence}%): {d.aiReason}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <ComplianceList json={d.compliance} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  )
}

function DecisionCard({ decision: d }: { decision: BotDecision }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="rounded-lg border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TierBadge tier={d.tier} />
          <Typography as="span" className="truncate font-mono text-sm font-semibold">
            {d.symbol}
          </Typography>
        </div>
        <DecisionBadge decision={d.decision} />
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2 text-xs">
        <Stat label="Harga" value={formatPrice(d.price)} />
        <Stat label="RSI" value={d.rsi?.toFixed(1) ?? "—"} />
        <div className="min-w-0">
          <dt className="text-[10px] tracking-widest text-muted-foreground uppercase">Tren 4H</dt>
          <dd>
            <TrendBadge trend={d.trend} />
          </dd>
        </div>
        <Stat
          className="col-span-3"
          label="EMA20 / 50 / 200"
          value={`${formatPrice(d.ema20)} / ${formatPrice(d.ema50)} / ${formatPrice(d.ema200)}`}
        />
      </dl>

      <Typography variant="small" className="mt-3 leading-snug font-normal break-words">
        {d.reason}
      </Typography>
      {d.aiReason && (
        <Typography variant="caption" className="mt-1 break-words">
          AI ({d.aiVerdict}, {d.aiConfidence}%): {d.aiReason}
        </Typography>
      )}

      {d.compliance && (
        <>
          <Button
            variant="ghost"
            size="xs"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="-ms-2 mt-2 text-muted-foreground"
          >
            Cek kepatuhan
            <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
          </Button>
          {open && (
            <div className="mt-1">
              <ComplianceList json={d.compliance} />
            </div>
          )}
        </>
      )}
    </li>
  )
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[10px] tracking-widest text-muted-foreground uppercase">{label}</dt>
      <dd className="font-mono font-medium tabular-nums break-all">{value}</dd>
    </div>
  )
}
