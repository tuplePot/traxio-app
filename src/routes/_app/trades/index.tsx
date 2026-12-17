import { createFileRoute, Link } from "@tanstack/react-router"
import { useSuspenseQuery } from "@tanstack/react-query"
import { getTrades } from "@/server/trades"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { Plus, TrendingUp, TrendingDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { PageHeader } from "@/components/layout/PageHeader"
import type { Trade } from "@/db/schema/trades"

const tradesQueryOptions = () => ({
  queryKey: ["trades"],
  queryFn: () => getTrades(),
})

export const Route = createFileRoute("/_app/trades/")({
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(tradesQueryOptions()),
  component: TradesPage,
})

function OutcomeBadge({ outcome }: { outcome: Trade["outcome"] }) {
  if (!outcome)
    return <span className="text-xs text-muted-foreground">OPEN</span>
  return (
    <span
      className={cn(
        "text-xs font-bold",
        outcome === "WIN" && "text-green-500",
        outcome === "LOSS" && "text-red-500",
        outcome === "BREAKEVEN" && "text-yellow-600 dark:text-yellow-500"
      )}
    >
      {outcome}
    </span>
  )
}

function TradeRow({ trade }: { trade: Trade }) {
  const date = new Date(trade.createdAt).toLocaleDateString("id-ID")
  const entry = trade.entryPrice.toFixed(2)
  const exit = trade.exitPrice?.toFixed(2) ?? "—"
  const rr = trade.riskReward != null ? `${trade.riskReward}R` : "—"
  return (
    <Link
      to="/trades/$tradeId"
      params={{ tradeId: String(trade.id) }}
      className="block transition-colors hover:bg-muted/40 active:bg-muted/60"
    >
      {/* Mobile: dua baris, semua angka penting tetap terlihat */}
      <div className="flex items-center gap-3 px-4 py-3 sm:hidden">
        <div className="w-5 shrink-0">
          {trade.direction === "LONG" ? (
            <TrendingUp className="size-4 text-green-500" aria-label="Long" />
          ) : (
            <TrendingDown className="size-4 text-red-500" aria-label="Short" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate font-mono text-sm font-semibold">
              {trade.symbol}
            </p>
            <OutcomeBadge outcome={trade.outcome} />
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
            <p className="min-w-0 truncate font-mono">
              {entry} → {exit} · {rr}
            </p>
            <p className="shrink-0">{date}</p>
          </div>
          {trade.setupType && (
            <p className="mt-0.5 truncate text-[10px] tracking-widest text-muted-foreground">
              {trade.setupType}
            </p>
          )}
        </div>
      </div>

      <div className="hidden items-center gap-4 px-4 py-3 sm:flex">
        {/* Direction icon */}
        <div className="w-5 shrink-0">
          {trade.direction === "LONG" ? (
            <TrendingUp className="size-4 text-green-500" />
          ) : (
            <TrendingDown className="size-4 text-red-500" />
          )}
        </div>

        {/* Symbol + setup */}
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-sm font-semibold">
            {trade.symbol}
          </p>
          <p className="truncate text-[10px] tracking-widest text-muted-foreground">
            {trade.setupType ?? "—"}
          </p>
        </div>

        {/* Entry / exit */}
        <div className="text-right">
          <p className="font-mono text-xs">{entry}</p>
          <p className="font-mono text-[10px] text-muted-foreground">{exit}</p>
        </div>

        {/* R:R */}
        <div className="w-12 text-right">
          <p className="font-mono text-xs">{rr}</p>
        </div>

        {/* Outcome */}
        <div className="w-16 text-right">
          <OutcomeBadge outcome={trade.outcome} />
        </div>

        {/* Date */}
        <div className="hidden w-24 text-right md:block">
          <p className="text-[10px] text-muted-foreground">{date}</p>
        </div>
      </div>
    </Link>
  )
}

function TradeStats({ trades }: { trades: Trade[] }) {
  const closed = trades.filter((t) => t.outcome != null)
  const wins = closed.filter((t) => t.outcome === "WIN").length
  const losses = closed.filter((t) => t.outcome === "LOSS").length
  const winRate =
    closed.length > 0 ? Math.round((wins / closed.length) * 100) : 0
  const avgRR =
    closed.length > 0
      ? (
          closed.reduce((sum, t) => sum + (t.riskReward ?? 0), 0) /
          closed.length
        ).toFixed(2)
      : "—"

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[
        { label: "TOTAL", value: trades.length },
        { label: "WIN RATE", value: `${winRate}%` },
        { label: "WINS / LOSSES", value: `${wins} / ${losses}` },
        { label: "AVG R:R", value: avgRR !== "—" ? `${avgRR}R` : "—" },
      ].map(({ label, value }) => (
        <Card key={label}>
          <CardContent className="py-3">
            <p className="text-[10px] tracking-widest text-muted-foreground">
              {label}
            </p>
            <p className="mt-0.5 truncate font-mono text-base font-bold sm:text-lg">
              {value}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function TradesPage() {
  const { data: trades } = useSuspenseQuery(tradesQueryOptions())

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 md:gap-6">
      <PageHeader
        title="Trading Journal"
        description="Riwayat dan analisis trade kamu"
        actions={
          <Link to="/trades/create" className={buttonVariants({ size: "sm" })}>
            <Plus className="size-3.5" />
            New Trade
          </Link>
        }
      />

      {/* Stats */}
      {trades.length > 0 && <TradeStats trades={trades} />}

      {/* List */}
      <Card>
        <CardHeader className="border-b py-3">
          <span className="text-xs tracking-widest text-muted-foreground">
            ALL TRADES ({trades.length})
          </span>
        </CardHeader>

        {trades.length === 0 ? (
          <CardContent className="flex flex-col items-center gap-3 py-12">
            <p className="text-sm text-muted-foreground">
              Belum ada trade tercatat.
            </p>
            <Link
              to="/trades/create"
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              Catat trade pertamamu
            </Link>
          </CardContent>
        ) : (
          <div className="divide-y">
            {trades.map((trade) => (
              <TradeRow key={trade.id} trade={trade} />
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
