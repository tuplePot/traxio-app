import { useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { INTERVAL_LABELS } from "@/features/watchlist/constants"
import { MARKET_INTERVALS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import { cn } from "@/lib/utils"
import { STRATEGY_LABEL } from "../engine/strategies"
import type { StrategyId, ValidationMarket, ValidationRecord } from "../engine/types"
import { VALIDATION_LABEL, VALIDATION_META, isTradable, validationRank } from "../engine/validation"
import { VALIDATION_TABLE } from "../engine/validation-data"
import { BEAR_TEXT, BULL_TEXT, formatR, formatSignalTime, validationVariant } from "../format"

const MARKET_LABEL: Record<ValidationMarket, string> = { CRYPTO: "crypto", IDX: "saham IDX", US: "saham US" }

interface Row extends ValidationRecord {
  interval: MarketInterval
  strategy: StrategyId
  side: "long" | "short"
}

function rowsFor(market: ValidationMarket): Row[] {
  const order = new Map(MARKET_INTERVALS.map((iv, i) => [iv, i]))
  return Object.entries(VALIDATION_TABLE.records)
    .filter(([key]) => key.startsWith(`${market}:`))
    .map(([key, rec]) => {
      const [, interval, strategy, side] = key.split(":")
      return { ...rec, interval: interval as MarketInterval, strategy: strategy as StrategyId, side: side as Row["side"] }
    })
    .sort(
      (a, b) =>
        order.get(a.interval)! - order.get(b.interval)! ||
        validationRank(b.status) - validationRank(a.status) ||
        b.expectancyR - a.expectancyR
    )
}

/** Hasil uji out-of-sample per strategi & timeframe untuk pasar simbol ini. */
export function ValidationTable({ market }: { market: ValidationMarket | null }) {
  const [showAll, setShowAll] = useState(false)
  const rows = useMemo(() => (market ? rowsFor(market) : []), [market])
  const tradable = rows.filter((r) => isTradable(r.status))
  const validated = rows.filter((r) => r.status === "VALIDATED").length
  const shown = showAll ? rows : tradable

  if (!market)
    return (
      <Typography variant="caption">
        Saham bursa ini belum pernah diuji. Semua sinyalnya berstatus NOT VALIDATED dan hanya tampil kalau
        &ldquo;Tampilkan sinyal yang belum tervalidasi&rdquo; dinyalakan.
      </Typography>
    )

  return (
    <div className="flex flex-col gap-3">
      <Typography variant="caption">
        Uji {MARKET_LABEL[market]}, engine v{VALIDATION_META.engineVersion ?? "–"}, periode uji{" "}
        {VALIDATION_META.testPeriod ?? "–"}
        {VALIDATION_META.generatedAt ? `, dihitung ${formatSignalTime(Date.parse(VALIDATION_META.generatedAt))}` : ""}.
        Setelah fee, slippage & spread. {tradable.length} dari {rows.length} kombinasi memberi sinyal secara
        bawaan; {validated === 0 ? "belum ada" : validated} yang lolos syarat &ldquo;Tervalidasi&rdquo; (≥ 30
        trade uji, PF ≥ 1,2, batas bawah CI 95% di atas nol). Sisanya &ldquo;menjanjikan&rdquo;: positif, tapi
        belum signifikan secara statistik.
      </Typography>
      {shown.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>TF</TableHead>
              <TableHead>Strategi</TableHead>
              <TableHead>Arah</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-end">Trade uji</TableHead>
              <TableHead className="text-end">Rata-rata (CI 95%)</TableHead>
              <TableHead className="text-end">Win</TableHead>
              <TableHead className="text-end">PF</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((r) => (
              <TableRow
                key={`${r.interval}:${r.strategy}:${r.side}`}
                className={cn(!isTradable(r.status) && "text-muted-foreground")}
              >
                <TableCell>{INTERVAL_LABELS[r.interval]}</TableCell>
                <TableCell className="whitespace-nowrap">{STRATEGY_LABEL[r.strategy]}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {r.side === "long" ? "Naik" : market === "CRYPTO" ? "Turun (perpetual)" : "Turun (peringatan)"}
                </TableCell>
                <TableCell>
                  <Badge variant={validationVariant(r.status)}>{VALIDATION_LABEL[r.status]}</Badge>
                </TableCell>
                <TableCell className="text-end font-mono">{r.trades}</TableCell>
                <TableCell className="text-end font-mono whitespace-nowrap">
                  <span className={r.expectancyR >= 0 ? BULL_TEXT : BEAR_TEXT}>{formatR(r.expectancyR)}</span>{" "}
                  <span className="text-muted-foreground">
                    ({formatR(r.ciLowR, 1)} … {formatR(r.ciHighR, 1)})
                  </span>
                </TableCell>
                <TableCell className="text-end font-mono">{Math.round(r.winRate * 100)}%</TableCell>
                <TableCell className="text-end font-mono">{r.profitFactor.toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Hanya yang memberi sinyal" : `Tampilkan semua (${rows.length})`}
        </Button>
        <Typography variant="caption">
          INSUFFICIENT DATA = kurang dari 20 trade uji. Hasil masa lalu tidak menjamin hasil berikutnya.
        </Typography>
      </div>
    </div>
  )
}
