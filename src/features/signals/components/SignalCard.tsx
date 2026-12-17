import { ArrowDown, ArrowUp, Check, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"
import { sideCostPct } from "../engine/profiles"
import { TREND_LABEL, VOLATILITY_LABEL } from "../engine/regime"
import { CLASSIFICATION_LABEL } from "../engine/scoring"
import { STRATEGY_LABEL } from "../engine/strategies"
import { CONTEXT_LABEL } from "../engine/timeframes"
import type { CostModel, TrackedSignal, ValidationMarket } from "../engine/types"
import { VALIDATION_LABEL, lookupValidation } from "../engine/validation"
import type { MarketInterval } from "@/types/market"
import {
  BEAR_TEXT,
  BULL_TEXT,
  KIND_LABEL,
  STATUS_LABEL,
  WARN_TEXT,
  classificationClass,
  formatR,
  formatSignalPrice,
  formatSignalTime,
  trendClass,
  validationVariant,
} from "../format"
import { InfoRow } from "./InfoRow"

interface SignalCardProps {
  signal: TrackedSignal
  interval: MarketInterval
  market: ValidationMarket | null
  costs: CostModel
  notional: number
}

const sideTone = (side: 1 | -1) => (side === 1 ? BULL_TEXT : BEAR_TEXT)

/** Detail satu sinyal, tampil saat penanda di chart di-hover atau diklik. */
export function SignalCard({ signal: s, interval, market, costs, notional }: SignalCardProps) {
  const warning = s.kind === "BEARISH_WARNING"
  const Icon = s.side === 1 ? ArrowUp : ArrowDown
  const record = s.strategy ? lookupValidation(market, interval, s.strategy, s.side) : null
  const warnFilters = s.filters.filter((f) => !f.passed && f.severity === "warn")

  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-1.5 pe-7">
        <Badge className={cn("text-white", warning ? "bg-amber-500" : s.side === 1 ? "bg-[#16c784]" : "bg-[#ea3943]")}>
          <Icon />
          {KIND_LABEL[s.kind]}
        </Badge>
        <Badge variant="outline">{STATUS_LABEL[s.status]}</Badge>
        <Badge variant={validationVariant(s.validation)}>{VALIDATION_LABEL[s.validation]}</Badge>
      </div>

      {s.status === "DEVELOPING" && (
        <Typography variant="caption" className={WARN_TEXT}>
          Candle belum close — sinyal ini masih bisa hilang dan tidak disimpan.
        </Typography>
      )}
      {warning && (
        <Typography variant="caption">
          Instrumen ini tidak bisa di-short di sini. Peringatan untuk yang memegang posisi, bukan sinyal jual
          kosong.
        </Typography>
      )}

      <Rows>
        <InfoRow label="Candle">{formatSignalTime(s.time)}</InfoRow>
        <InfoRow label="Diketahui saat">{formatSignalTime(s.confirmedAt)}</InfoRow>
        <InfoRow label="Harga close">{formatSignalPrice(s.price)}</InfoRow>
        {s.strategy && <InfoRow label="Strategi">{STRATEGY_LABEL[s.strategy]}</InfoRow>}
        {s.alsoMatched.length > 0 && (
          <InfoRow label="Juga cocok">{s.alsoMatched.map((x) => STRATEGY_LABEL[x]).join(", ")}</InfoRow>
        )}
      </Rows>

      <Separator />
      <Rows>
        <InfoRow label="Klasifikasi" className={classificationClass(s.score.classification)}>
          {CLASSIFICATION_LABEL[s.score.classification]} · {Math.round(s.score.directional)}/100
        </InfoRow>
        <InfoRow label="Bukti bullish / bearish">
          <span className={BULL_TEXT}>{Math.round(s.score.bull)}</span> /{" "}
          <span className={BEAR_TEXT}>{Math.round(s.score.bear)}</span>
        </InfoRow>
        <Typography variant="caption">
          Skor merangkum bukti teknikal, bukan peluang untung. Di backtest, skor tidak terbukti memprediksi arah.
        </Typography>
        <InfoRow label="Rezim" className={trendClass(s.regime.trend)}>
          {TREND_LABEL[s.regime.trend]} · volatilitas {VOLATILITY_LABEL[s.regime.volatility].toLowerCase()}
        </InfoRow>
        {([
          [s.mtf.confirmationInterval, s.mtf.confirmation],
          [s.mtf.majorInterval, s.mtf.major],
        ] as const).map(([ci, point]) =>
          ci ? (
            <InfoRow key={ci} label={`Tren ${CONTEXT_LABEL[ci]}`} className={trendClass(point?.trend)}>
              {point ? TREND_LABEL[point.trend] : "Data belum cukup"}
            </InfoRow>
          ) : null
        )}
      </Rows>

      <Separator />
      <ValidationRows record={record} />

      {s.evidence.length > 0 && (
        <>
          <Separator />
          <List title="Bukti" items={s.evidence} icon={<Check className={cn("mt-0.5 size-3 shrink-0", sideTone(s.side))} />} />
        </>
      )}
      {(s.risks.length > 0 || warnFilters.length > 0) && (
        <List
          title="Faktor risiko"
          items={[...s.risks, ...warnFilters.map((f) => `${f.label}: ${f.detail}`)]}
          icon={<TriangleAlert className={cn("mt-0.5 size-3 shrink-0", WARN_TEXT)} />}
        />
      )}
      {s.invalidationText && (
        <Typography variant="caption">
          <span className="font-medium text-foreground">Batal jika: </span>
          {s.invalidationText}
        </Typography>
      )}

      {s.plan && !warning && (
        <>
          <Separator />
          <PlanRows signal={s} costs={costs} notional={notional} />
        </>
      )}

      {s.history.length > 1 && (
        <>
          <Separator />
          <Typography size="xs" weight="semibold">
            Riwayat status
          </Typography>
          {s.history.map((h) => (
            <InfoRow key={`${h.status}-${h.time}`} label={formatSignalTime(h.time)}>
              {STATUS_LABEL[h.status]}
            </InfoRow>
          ))}
        </>
      )}
      {s.outcome && (
        <Rows>
          <InfoRow label="Hasil (setelah biaya)" className={s.outcome.netR >= 0 ? BULL_TEXT : BEAR_TEXT}>
            {formatR(s.outcome.netR)} · {s.outcome.bars} candle
          </InfoRow>
          <InfoRow label="MFE / MAE">
            {formatR(s.mfeR, 1)} / {formatR(-s.maeR, 1)}
          </InfoRow>
          <Typography variant="caption">Hasil hipotetis dengan aturan eksekusi backtest, bukan trade nyata.</Typography>
        </Rows>
      )}
    </div>
  )
}

function ValidationRows({ record }: { record: ReturnType<typeof lookupValidation> }) {
  if (!record)
    return (
      <Typography variant="caption">
        Belum ada hasil uji untuk strategi, timeframe & pasar ini: NOT VALIDATED.
      </Typography>
    )
  return (
    <Rows>
      <InfoRow label={`Uji out-of-sample ${record.period}`}>{record.trades} trade</InfoRow>
      <InfoRow label="Rata-rata per trade" className={record.expectancyR >= 0 ? BULL_TEXT : BEAR_TEXT}>
        {formatR(record.expectancyR)} (CI {formatR(record.ciLowR, 1)} … {formatR(record.ciHighR, 1)})
      </InfoRow>
      <InfoRow label="Win rate · PF">
        {Math.round(record.winRate * 100)}% · {record.profitFactor.toFixed(2)}
      </InfoRow>
      <Typography variant="caption">Hasil masa lalu, setelah biaya. Tidak menjamin hasil berikutnya.</Typography>
    </Rows>
  )
}

function PlanRows({ signal: s, costs, notional }: { signal: TrackedSignal; costs: CostModel; notional: number }) {
  const plan = s.plan!
  const entry = s.entry?.price ?? (plan.entryLow + plan.entryHigh) / 2
  const rOf = (price: number) => (s.side * (price - entry)) / plan.risk
  // Potensi rugi/untung untuk nilai posisi `notional`, termasuk biaya dua sisi.
  const entryCost = sideCostPct(costs, s.side === 1 ? "buy" : "sell", entry, plan.tickSize) / 100
  const pnl = (exit: number) => {
    const exitCost = sideCostPct(costs, s.side === 1 ? "sell" : "buy", exit, plan.tickSize) / 100
    return notional * ((s.side * (exit - entry)) / entry - entryCost - (exitCost * exit) / entry)
  }
  return (
    <Rows>
      <Typography size="xs" weight="semibold">
        Rencana trade (hipotetis)
      </Typography>
      <InfoRow label="Zona entry">
        {formatSignalPrice(plan.entryLow)} – {formatSignalPrice(plan.entryHigh)}
      </InfoRow>
      <InfoRow label="Stop loss" className={BEAR_TEXT}>
        {formatSignalPrice(s.stop ?? plan.stop)}
      </InfoRow>
      {plan.targets.map((t, i) => (
        <InfoRow key={i} label={`TP${i + 1}${plan.targetCapped[i] ? " (dibatasi level)" : ""}`} className={BULL_TEXT}>
          {formatSignalPrice(t)} · {formatR(rOf(t), 1)}
        </InfoRow>
      ))}
      <InfoRow label="Invalidasi">{formatSignalPrice(plan.invalidation)}</InfoRow>
      <InfoRow label="R:R bersih ke TP2">1:{Math.max(0, plan.netRewardRisk).toFixed(2)}</InfoRow>
      <InfoRow label="Biaya bolak-balik">{plan.costR.toFixed(2)}R</InfoRow>
      <InfoRow label="Berlaku">{plan.expiresAfterBars} candle setelah konfirmasi</InfoRow>
      <InfoRow label="Perkiraan lama posisi">{plan.horizon}</InfoRow>
      <InfoRow label={`Untuk posisi ${formatSignalPrice(notional)}`}>
        <span className={BEAR_TEXT}>{pnl(plan.stop).toFixed(2)}</span> /{" "}
        <span className={BULL_TEXT}>+{pnl(plan.targets[1]).toFixed(2)}</span>
      </InfoRow>
      <Typography variant="caption">
        Rugi di SL / untung di TP2, termasuk fee, slippage & spread. Tick {plan.tickSize} (
        {plan.tickSource === "rule" ? "aturan bursa" : plan.tickSource === "exchange" ? "exchange" : "dari data"}).
        {s.exitPolicy?.trailAtr ? " Strategi ini diuji keluar lewat trailing stop; TP sebagai referensi." : ""}
      </Typography>
    </Rows>
  )
}

function Rows({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1">{children}</div>
}

function List({ title, items, icon }: { title: string; items: string[]; icon: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Typography size="xs" weight="semibold">
        {title}
      </Typography>
      <ul className="flex flex-col gap-1">
        {items.map((text) => (
          <li key={text} className="flex items-start gap-1.5">
            {icon}
            <Typography variant="caption">{text}</Typography>
          </li>
        ))}
      </ul>
    </div>
  )
}
