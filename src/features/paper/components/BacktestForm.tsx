import { Controller, useForm } from "react-hook-form"
import { Loader2, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SelectItem } from "@/components/ui/select"
import { Typography } from "@/components/ui/typography"
import { CheckboxInput } from "@/components/inputs/CheckboxInput"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { runPaperBacktest } from "@/server/paper"
import { SHORT_INTERVALS } from "@/features/short/types"
import { EXIT_MODE_LABEL } from "../exit-plan"
import type { ExitMode } from "../exit-plan"

export type BacktestInput = Parameters<typeof runPaperBacktest>[0]["data"]

interface FormValues {
  symbol: string
  interval: MarketInterval
  from: string
  to: string
  initialCapital: string
  leverage: string
  riskPct: string
  takerPct: string
  makerPct: string
  slippagePct: string
  minConfidence: string
  minRiskReward: string
  exitMode: ExitMode
  trailingPct: string
  breakeven: boolean
  maxDailyLossPct: string
  maxConsecutiveLosses: string
  validation: "NONE" | "OOS" | "WALK_FORWARD"
}

/** Sama dengan batas server (6000 candle − 210 pemanasan). */
export const MAX_BACKTEST_RANGE_BARS = 5790

const isoDay = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
const n = (v: string) => Number(String(v).replace(",", "."))
const range = (lo: number, hi: number, int = false) => (v: string) =>
  (Number.isFinite(n(v)) && n(v) >= lo && n(v) <= hi && (!int || Number.isInteger(n(v)))) || `${lo}–${hi}`

const INTERVAL_ITEMS = SHORT_INTERVALS.map((i) => ({ value: i, label: i }))
const EXIT_ITEMS = (Object.keys(EXIT_MODE_LABEL) as ExitMode[]).map((k) => ({ value: k, label: EXIT_MODE_LABEL[k] }))
const VALIDATION_ITEMS = [
  { value: "OOS", label: "Out-of-sample (70% / 30%)" },
  { value: "WALK_FORWARD", label: "Walk-forward (4 fold)" },
  { value: "NONE", label: "Tanpa validasi" },
]

const DEFAULTS: FormValues = {
  symbol: "BTCUSDT",
  interval: "1h",
  from: isoDay(Date.now() - 120 * 86_400_000),
  to: isoDay(Date.now()),
  initialCapital: "1000",
  leverage: "3",
  riskPct: "1",
  takerPct: "0.06",
  makerPct: "0.02",
  slippagePct: "0.05",
  minConfidence: "75",
  minRiskReward: "2",
  exitMode: "SCALE_OUT",
  trailingPct: "1.5",
  breakeven: true,
  maxDailyLossPct: "5",
  maxConsecutiveLosses: "3",
  validation: "OOS",
}

const toRange = (f: Pick<FormValues, "from" | "to">) => ({
  from: new Date(`${f.from}T00:00:00`).getTime(),
  to: new Date(`${f.to}T00:00:00`).getTime() + 86_400_000 - 1,
})

export function BacktestForm({ onRun, running }: { onRun: (input: BacktestInput) => void; running: boolean }) {
  const { register, control, handleSubmit, watch, formState } = useForm<FormValues>({ defaultValues: DEFAULTS })
  const errors = formState.errors
  const v = watch()
  const r = toRange(v)
  const bars = Number.isFinite(r.from) && Number.isFinite(r.to) && r.to > r.from ? Math.ceil((Math.min(r.to, Date.now()) - r.from) / INTERVAL_MS[v.interval]) : 0
  const tooLong = bars > MAX_BACKTEST_RANGE_BARS

  const submit = (f: FormValues) => {
    const { from, to } = toRange(f)
    onRun({
      symbol: f.symbol.trim().toUpperCase(),
      interval: f.interval,
      from,
      to,
      initialCapital: n(f.initialCapital),
      leverage: n(f.leverage),
      riskPerTrade: n(f.riskPct) / 100,
      takerFeeRate: n(f.takerPct) / 100,
      makerFeeRate: n(f.makerPct) / 100,
      slippageRate: n(f.slippagePct) / 100,
      minConfidence: n(f.minConfidence),
      minRiskReward: n(f.minRiskReward),
      exit: { mode: f.exitMode, trailingRate: n(f.trailingPct) / 100, breakevenAfterTp1: f.breakeven },
      maxDailyLoss: n(f.maxDailyLossPct) / 100,
      maxConsecutiveLosses: n(f.maxConsecutiveLosses),
      validation: f.validation,
    })
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <TextInput
          label="PAIR (USDT-M)"
          autoComplete="off"
          {...register("symbol", { validate: (s) => /^[A-Z0-9]{2,30}USDT$/.test(s.trim().toUpperCase()) || "Contoh: BTCUSDT" })}
          error={errors.symbol?.message}
        />
        <Controller
          control={control}
          name="interval"
          render={({ field }) => (
            <SelectInput label="TIMEFRAME" value={field.value} onValueChange={(x) => x && field.onChange(x)} items={INTERVAL_ITEMS}>
              {INTERVAL_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
          )}
        />
        <TextInput label="DARI" type="date" {...register("from", { required: "Wajib" })} error={errors.from?.message} />
        <TextInput
          label="SAMPAI"
          type="date"
          {...register("to", { validate: (x) => x > v.from || "Harus setelah tanggal mulai" })}
          error={errors.to?.message}
        />
        <TextInput label="MODAL AWAL (USDT)" inputMode="decimal" {...register("initialCapital", { validate: range(10, 10_000_000) })} error={errors.initialCapital?.message} />
        <TextInput label="LEVERAGE" inputMode="numeric" {...register("leverage", { validate: range(1, 125, true) })} error={errors.leverage?.message} />
        <TextInput label="RISIKO / TRADE (%)" inputMode="decimal" {...register("riskPct", { validate: range(0.05, 5) })} error={errors.riskPct?.message} />
        <TextInput label="CONFIDENCE MIN." inputMode="numeric" {...register("minConfidence", { validate: range(0, 100) })} error={errors.minConfidence?.message} />
        <TextInput label="RR MIN. (1:X)" inputMode="decimal" {...register("minRiskReward", { validate: range(0, 20) })} error={errors.minRiskReward?.message} />
        <TextInput label="FEE TAKER (%)" inputMode="decimal" {...register("takerPct", { validate: range(0, 1) })} error={errors.takerPct?.message} />
        <TextInput label="FEE MAKER (%)" inputMode="decimal" {...register("makerPct", { validate: range(0, 1) })} error={errors.makerPct?.message} />
        <TextInput label="SLIPPAGE / SISI (%)" inputMode="decimal" {...register("slippagePct", { validate: range(0, 1) })} error={errors.slippagePct?.message} />
        <Controller
          control={control}
          name="exitMode"
          render={({ field }) => (
            <SelectInput label="STRATEGI KELUAR" value={field.value} onValueChange={(x) => x && field.onChange(x)} items={EXIT_ITEMS}>
              {EXIT_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
          )}
        />
        <TextInput label="JARAK TRAILING (%)" inputMode="decimal" {...register("trailingPct", { validate: range(0.1, 20) })} error={errors.trailingPct?.message} />
        <TextInput label="RUGI HARIAN MAKS. (%, 0 = BEBAS)" inputMode="decimal" {...register("maxDailyLossPct", { validate: range(0, 50) })} error={errors.maxDailyLossPct?.message} />
        <TextInput label="KALAH BERUNTUN MAKS. (0 = BEBAS)" inputMode="numeric" {...register("maxConsecutiveLosses", { validate: range(0, 50, true) })} error={errors.maxConsecutiveLosses?.message} />
        <Controller
          control={control}
          name="validation"
          render={({ field }) => (
            <SelectInput label="VALIDASI" value={field.value} onValueChange={(x) => x && field.onChange(x)} items={VALIDATION_ITEMS}>
              {VALIDATION_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
          )}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Controller
          control={control}
          name="breakeven"
          render={({ field }) => <CheckboxInput checkboxLabel="Geser stop ke entry setelah TP1" checked={field.value} onCheckedChange={field.onChange} />}
        />
        <div className="flex items-center gap-3">
          <Typography variant="caption" className={tooLong ? "text-destructive" : undefined}>
            ≈ {bars.toLocaleString("en-US")} candle {tooLong && `(maks. ${MAX_BACKTEST_RANGE_BARS.toLocaleString("en-US")} — persempit rentang)`}
          </Typography>
          <Button type="submit" size="sm" disabled={running || tooLong}>
            {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-3.5" />}
            Jalankan backtest
          </Button>
        </div>
      </div>
    </form>
  )
}
