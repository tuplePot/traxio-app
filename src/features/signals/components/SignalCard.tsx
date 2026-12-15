import { ArrowDown, ArrowUp, TriangleAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"
import { buildRiskPlan } from "../engine/risk"
import type { RiskPlan, TradingCosts } from "../engine/risk"
import {
  BEAR_TEXT,
  BULL_TEXT,
  STRENGTH_LABEL,
  formatSignalPrice,
  formatSignalTime,
  trendClass,
  trendLabel,
} from "../format"
import type { Signal } from "../types"
import { InfoRow } from "./InfoRow"

interface SignalCardProps {
  signal: Signal
  htfLabel: string | null
  costs: TradingCosts
  notional: number
}

const tone = (bullish: boolean) => (bullish ? BULL_TEXT : BEAR_TEXT)

/** Detail satu sinyal, tampil saat panah di-hover atau diklik. */
export function SignalCard({
  signal,
  htfLabel,
  costs,
  notional,
}: SignalCardProps) {
  const { snapshot: s, type } = signal
  const buy = type === "BUY"
  const Icon = buy ? ArrowUp : ArrowDown
  const emaUp = s.emaFast > s.emaMid
  const macdUp = s.macdHist > 0
  const plan =
    buy && signal.stopLoss !== null
      ? buildRiskPlan({
          price: signal.price,
          stopLoss: signal.stopLoss,
          snapshot: s,
          costs,
          notional,
        })
      : null

  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex items-center gap-2 pe-7">
        <Badge
          className={cn("text-white", buy ? "bg-[#16c784]" : "bg-[#ea3943]")}
        >
          <Icon />
          {type}
        </Badge>
        <Badge variant="outline">
          {signal.status === "PREVIEW" ? "Preview" : "Terkonfirmasi"}
        </Badge>
      </div>

      {signal.status === "PREVIEW" && (
        <Typography variant="caption">
          Candle belum close, sinyal ini masih bisa batal.
        </Typography>
      )}

      <div className="flex flex-col gap-1">
        <InfoRow label="Waktu candle">{formatSignalTime(signal.time)}</InfoRow>
        <InfoRow label="Harga sinyal">
          {formatSignalPrice(signal.price)}
        </InfoRow>
        <InfoRow label={buy ? "Skor bullish" : "Skor bearish"}>
          {Math.round(signal.score)}/100 · {STRENGTH_LABEL[signal.strength]}
        </InfoRow>
        <Typography variant="caption">
          Skor = kecocokan indikator, bukan peluang untung.
        </Typography>
        {signal.exit && (
          <InfoRow
            label="Hasil dari BUY"
            className={tone(signal.exit.resultR >= 0)}
          >
            {signal.exit.resultR >= 0 ? "+" : ""}
            {signal.exit.resultR.toFixed(2)}R sebelum biaya
          </InfoRow>
        )}
      </div>

      <Separator />
      <div className="flex flex-col gap-1">
        {htfLabel && (
          <InfoRow
            label={`Tren ${htfLabel}`}
            className={trendClass(signal.htfTrend)}
          >
            {trendLabel(signal.htfTrend)}
          </InfoRow>
        )}
        <InfoRow label="EMA" className={tone(emaUp)}>
          {emaUp ? "Bullish" : "Bearish"}
        </InfoRow>
        <InfoRow label="MACD" className={tone(macdUp)}>
          {macdUp ? "Bullish" : "Bearish"}
        </InfoRow>
        <InfoRow label="RSI">{s.rsi.toFixed(1)}</InfoRow>
        <InfoRow label="Volume">{s.rvol.toFixed(2)}× rata-rata</InfoRow>
      </div>

      {buy && signal.htfConflict && htfLabel && (
        <Typography
          variant="caption"
          className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400"
        >
          <TriangleAlert className="size-3 shrink-0" />
          Berlawanan dengan tren {htfLabel}
        </Typography>
      )}

      <Separator />
      <div className="flex flex-col gap-1">
        <Typography size="xs" weight="semibold">
          Alasan
        </Typography>
        {signal.reasons.map((reason) => (
          <Typography key={reason} variant="caption">
            {reason}
          </Typography>
        ))}
      </div>

      {plan && (
        <>
          <Separator />
          <RiskRows plan={plan} notional={notional} />
        </>
      )}
    </div>
  )
}

function RiskRows({ plan, notional }: { plan: RiskPlan; notional: number }) {
  const target = (t: RiskPlan["takeProfit1"]) =>
    `${formatSignalPrice(t.price)} · R:R 1:${Math.max(0, t.netRiskReward).toFixed(1)}`
  return (
    <div className="flex flex-col gap-1">
      <InfoRow label="Zona entry">
        {formatSignalPrice(plan.entryLow)} – {formatSignalPrice(plan.entryHigh)}
      </InfoRow>
      <InfoRow label="Stop loss" className={BEAR_TEXT}>
        {formatSignalPrice(plan.stopLoss)}
      </InfoRow>
      {plan.invalidation !== null && (
        <InfoRow label="Invalidasi teknikal">
          {formatSignalPrice(plan.invalidation)}
        </InfoRow>
      )}
      <InfoRow label="TP1" className={BULL_TEXT}>
        {target(plan.takeProfit1)}
      </InfoRow>
      <InfoRow label="TP2" className={BULL_TEXT}>
        {target(plan.takeProfit2)}
      </InfoRow>
      <InfoRow label="Potensi rugi" className={BEAR_TEXT}>
        −{plan.potentialLoss.toFixed(2)}
      </InfoRow>
      <InfoRow label="Potensi untung" className={BULL_TEXT}>
        {plan.takeProfit1.potentialProfit.toFixed(2)} /{" "}
        {plan.takeProfit2.potentialProfit.toFixed(2)}
      </InfoRow>
      <Typography variant="caption">
        Untuk posisi {formatSignalPrice(notional)}, sudah termasuk fee dan
        slippage. TP hanya referensi: strategi ini diuji keluar lewat trailing
        stop.
      </Typography>
      {plan.highCost && (
        <Typography
          variant="caption"
          className="text-amber-600 dark:text-amber-400"
        >
          Biaya memakan {Math.round(plan.costR * 100)}% dari risiko per trade.
        </Typography>
      )}
    </div>
  )
}
