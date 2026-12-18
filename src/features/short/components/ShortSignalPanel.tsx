import type { ReactNode } from "react"
import { Check, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"
import { ago, compact, dateTime, pct, price } from "@/features/paper/format"
import { GROUP_LABEL, GROUP_MAX } from "../engine/types"
import type { ScoreGroup, ShortEvaluation, TradePlan } from "../engine/types"
import { ShortClassBadge } from "./ShortClassBadge"

interface MarketInfo {
  fundingRate: number | null
  nextFundingTime: number | null
  openInterest: number | null
  oiChangePct: number | null
  bookImbalance: number | null
}

function Section({ title, items, tone }: { title: string; items: string[]; tone?: string }) {
  if (items.length === 0) return null
  return (
    <div>
      <Typography variant="small" className={tone}>
        {title}
      </Typography>
      <Typography variant="list" className="my-1 ms-4 text-sm [&>li]:mt-0.5">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </Typography>
    </div>
  )
}

/** Batang risiko (entry→SL, merah) vs imbalan (entry→TP3, hijau) dengan penanda TP. */
function RiskRewardBar({ plan }: { plan: TradePlan }) {
  const risk = plan.stopLoss - plan.entry
  const reward = plan.entry - plan.takeProfits[2]
  const total = risk + reward
  if (!(risk > 0) || !(reward > 0)) return null
  const riskPct = (risk / total) * 100
  return (
    <div className="space-y-1">
      <div className="relative flex h-2.5 overflow-hidden rounded-full" role="img" aria-label={`Risiko ${risk} banding imbalan ${reward}`}>
        <div className="bg-[#ea3943]/80" style={{ width: `${riskPct}%` }} />
        <div className="bg-[#16c784]/80" style={{ width: `${100 - riskPct}%` }} />
        {plan.takeProfits.slice(0, 2).map((tp, i) => (
          <div
            key={i}
            className="absolute inset-y-0 w-px bg-background"
            style={{ insetInlineStart: `${((plan.stopLoss - tp) / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between">
        <Typography variant="caption">SL {price(plan.stopLoss)}</Typography>
        <Typography variant="caption">entry {price(plan.entry)}</Typography>
        <Typography variant="caption">TP3 {price(plan.takeProfits[2])}</Typography>
      </div>
      <Typography variant="caption" className="block">
        RR kotor TP1/TP2/TP3: {plan.rrTargets.map((r) => r.toFixed(2)).join(" / ")} · RR net (setelah biaya) 1:{plan.riskReward.toFixed(2)}
      </Typography>
    </div>
  )
}

/** Panel evaluasi candle close terakhir: skor per kelompok, syarat, alasan, risiko, invalidasi, pasar. */
export function ShortSignalPanel({ evaluation: e, market, now, action }: { evaluation: ShortEvaluation | null; market: MarketInfo; now: number; action?: ReactNode }) {
  if (!e)
    return (
      <Card>
        <CardHeader>
          <CardTitle>Evaluasi</CardTitle>
          <CardDescription>Data candle belum cukup untuk dievaluasi (butuh ±210 candle close).</CardDescription>
        </CardHeader>
      </Card>
    )
  const expired = e.plan ? now > e.expiresAt : false
  return (
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ShortClassBadge value={e.classification} />
          <Badge variant="outline">Confidence {e.confidence}/100</Badge>
          <Badge variant="outline">{e.confirmations}/7 konfirmasi</Badge>
        </div>
        <CardDescription>
          Candle close {dateTime(e.generatedAt)} ({ago(e.generatedAt, now)}) · {e.strategyVersion}
          {e.plan && (
            <span className={cn("block", expired && "text-amber-500")}>
              Entry berlaku sampai {dateTime(e.expiresAt)}
              {expired && " — sudah kedaluwarsa"}
            </span>
          )}
        </CardDescription>
        {action}
      </CardHeader>
      <CardContent className="space-y-4">
        {e.plan && <RiskRewardBar plan={e.plan} />}

        <div className="space-y-2">
          <Typography variant="small">Skor per kelompok</Typography>
          {(Object.keys(GROUP_MAX) as ScoreGroup[]).map((g) => {
            const s = e.groups[g]
            return (
              <div key={g} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Typography variant="caption" className={cn(s.confirms && "text-foreground")}>
                    {GROUP_LABEL[g]}
                  </Typography>
                  <Typography variant="caption" className="tabular-nums">
                    {s.available ? `${s.points}/${s.max}` : "n/a"}
                  </Typography>
                </div>
                <Progress value={s.available ? (s.points / s.max) * 100 : 0} aria-label={GROUP_LABEL[g]} />
              </div>
            )
          })}
        </div>

        <Separator />
        <div className="space-y-1.5">
          <Typography variant="small">Syarat wajib</Typography>
          {e.gates.map((g) => (
            <div key={g.id} className="flex items-start gap-2">
              {g.passed ? <Check className="mt-0.5 size-3.5 shrink-0 text-[#16c784]" /> : <X className="mt-0.5 size-3.5 shrink-0 text-[#ea3943]" />}
              <div className="min-w-0">
                <Typography variant="small" className="font-normal">
                  {g.label}
                </Typography>
                <Typography variant="caption" className="block">
                  {g.detail}
                </Typography>
              </div>
            </div>
          ))}
        </div>

        <Section title="Veto (AVOID)" items={e.vetoes} tone="text-amber-500" />
        <Section title="Alasan" items={e.reasons} />
        <Section title="Risiko" items={e.risks} tone="text-[#ea3943]" />
        <Section title="Invalidasi" items={e.invalidation} />

        <Separator />
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          <div>
            <Typography variant="caption">Funding</Typography>
            <Typography variant="small" className={cn("block tabular-nums", (market.fundingRate ?? 0) < 0 && "text-amber-500")}>
              {market.fundingRate == null ? "—" : pct(market.fundingRate * 100, 4)}
            </Typography>
            {market.nextFundingTime && <Typography variant="caption">berikutnya {dateTime(market.nextFundingTime)}</Typography>}
          </div>
          <div>
            <Typography variant="caption">Open interest</Typography>
            <Typography variant="small" className="block tabular-nums">
              {compact(market.openInterest)}
            </Typography>
            <Typography variant="caption">{market.oiChangePct == null ? "perubahan belum ada" : `${pct(market.oiChangePct, 2, true)} sejak pengamatan`}</Typography>
          </div>
          <div>
            <Typography variant="caption">Order book (±0,5%)</Typography>
            <Typography variant="small" className="block tabular-nums">
              {market.bookImbalance == null ? "—" : market.bookImbalance.toFixed(2)}
            </Typography>
            <Typography variant="caption">negatif = ask lebih tebal</Typography>
          </div>
          <div>
            <Typography variant="caption">ATR / RSI</Typography>
            <Typography variant="small" className="block tabular-nums">
              {pct(e.indicators.atrPct, 2)} · {Number.isFinite(e.indicators.rsi) ? e.indicators.rsi.toFixed(1) : "—"}
            </Typography>
            <Typography variant="caption">
              HTF {e.htf.interval ?? "—"}: {e.htf.direction ?? "—"}
            </Typography>
          </div>
        </div>
        <Typography variant="caption" className="block">
          Confidence = jumlah poin bukti, bukan peluang menang. Funding/OI/order book hanya dipakai untuk candle terakhir (tidak ada di backtest).
        </Typography>
      </CardContent>
    </Card>
  )
}
