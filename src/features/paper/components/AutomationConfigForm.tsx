import { useEffect } from "react"
import { Controller, useForm } from "react-hook-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { SelectItem } from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Typography } from "@/components/ui/typography"
import { CheckboxInput } from "@/components/inputs/CheckboxInput"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import type { MarketInterval } from "@/types/market"
import { updatePaperAutomation } from "@/server/paper"
import { SHORT_INTERVALS } from "@/features/short/types"
import { EXIT_MODE_LABEL } from "../exit-plan"
import type { ExitMode } from "../exit-plan"
import type { AutomationConfig } from "../server/automation"

interface FormValues {
  minConfidence: string
  minRiskReward: string
  riskPct: string
  maxConcurrentPositions: string
  maxDailyLossPct: string
  maxConsecutiveLosses: string
  maxLeverage: string
  leverage: string
  symbols: string
  intervals: MarketInterval[]
  cooldownMinutes: string
  maxDataAgeSeconds: string
  exitMode: ExitMode
  trailingPct: string
  breakevenAfterTp1: boolean
  stopMode: "STRUCTURE" | "ATR"
  stopAtr: string
  exitOnCloseSignal: boolean
  maxHoldingHours: string
}

const pct = (v: number) => String(Math.round(v * 10000) / 100)

function valuesOf(c: AutomationConfig): FormValues {
  return {
    minConfidence: String(c.minConfidence),
    minRiskReward: String(c.minRiskReward),
    riskPct: pct(c.riskPerTrade),
    maxConcurrentPositions: String(c.maxConcurrentPositions),
    maxDailyLossPct: pct(c.maxDailyLoss),
    maxConsecutiveLosses: String(c.maxConsecutiveLosses),
    maxLeverage: String(c.maxLeverage),
    leverage: String(c.leverage),
    symbols: c.allowedSymbols.join(", "),
    intervals: c.allowedIntervals as MarketInterval[],
    cooldownMinutes: String(c.cooldownMinutes),
    maxDataAgeSeconds: String(c.maxDataAgeSeconds),
    exitMode: c.exit.mode,
    trailingPct: pct(c.exit.trailingRate),
    breakevenAfterTp1: c.exit.breakevenAfterTp1,
    stopMode: c.stopMode,
    stopAtr: String(c.stopAtr),
    exitOnCloseSignal: c.exitOnCloseSignal,
    maxHoldingHours: String(c.maxHoldingHours),
  }
}

const range = (lo: number, hi: number, int = false) => (v: string) => {
  const n = Number(String(v).replace(",", "."))
  return (Number.isFinite(n) && n >= lo && n <= hi && (!int || Number.isInteger(n))) || `${lo}–${hi}`
}
const n = (v: string) => Number(String(v).replace(",", "."))
const SYMBOL_RE = /^[A-Z0-9]{2,30}USDT$/
const parseSymbols = (v: string) => [...new Set(v.toUpperCase().split(/[\s,;]+/).filter(Boolean))]

const EXIT_ITEMS = (Object.keys(EXIT_MODE_LABEL) as ExitMode[]).map((k) => ({ value: k, label: EXIT_MODE_LABEL[k] }))
const STOP_ITEMS = [
  { value: "STRUCTURE", label: "Struktur (swing high dari engine)" },
  { value: "ATR", label: "Entry + N × ATR" },
]

/** Form aturan otomasi. Disimpan ke server; berlaku pada putaran mesin berikutnya. */
export function AutomationConfigForm({ config, defaults }: { config: AutomationConfig; defaults: AutomationConfig }) {
  const queryClient = useQueryClient()
  const { register, control, handleSubmit, reset, watch, formState } = useForm<FormValues>({ defaultValues: valuesOf(config) })
  useEffect(() => reset(valuesOf(config)), [config, reset])
  const errors = formState.errors

  const save = useMutation({
    mutationFn: (f: FormValues) =>
      updatePaperAutomation({
        data: {
          minConfidence: n(f.minConfidence),
          minRiskReward: n(f.minRiskReward),
          riskPerTrade: n(f.riskPct) / 100,
          maxConcurrentPositions: n(f.maxConcurrentPositions),
          maxDailyLoss: n(f.maxDailyLossPct) / 100,
          maxConsecutiveLosses: n(f.maxConsecutiveLosses),
          maxLeverage: n(f.maxLeverage),
          leverage: n(f.leverage),
          allowedSymbols: parseSymbols(f.symbols),
          allowedIntervals: f.intervals,
          cooldownMinutes: n(f.cooldownMinutes),
          maxDataAgeSeconds: n(f.maxDataAgeSeconds),
          exit: { mode: f.exitMode, trailingRate: n(f.trailingPct) / 100, breakevenAfterTp1: f.breakevenAfterTp1 },
          stopMode: f.stopMode,
          stopAtr: n(f.stopAtr),
          exitOnCloseSignal: f.exitOnCloseSignal,
          maxHoldingHours: n(f.maxHoldingHours),
        },
      }),
    onSuccess: () => {
      toast.success("Aturan otomasi disimpan")
      void queryClient.invalidateQueries({ queryKey: ["paper-automation"] })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal menyimpan"),
  })

  return (
    <form onSubmit={handleSubmit((f) => save.mutate(f))} className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <TextInput label="CONFIDENCE MIN." inputMode="numeric" {...register("minConfidence", { validate: range(0, 100) })} error={errors.minConfidence?.message} />
        <TextInput label="RR MIN. (1:X)" inputMode="decimal" {...register("minRiskReward", { validate: range(0, 20) })} error={errors.minRiskReward?.message} />
        <TextInput label="RISIKO / TRADE (%)" inputMode="decimal" {...register("riskPct", { validate: range(0.05, 5) })} error={errors.riskPct?.message} />
        <TextInput label="POSISI BERSAMAAN MAKS." inputMode="numeric" {...register("maxConcurrentPositions", { validate: range(1, 20, true) })} error={errors.maxConcurrentPositions?.message} />
        <TextInput label="RUGI HARIAN MAKS. (%)" inputMode="decimal" {...register("maxDailyLossPct", { validate: range(0.5, 50) })} error={errors.maxDailyLossPct?.message} />
        <TextInput label="KALAH BERUNTUN MAKS." inputMode="numeric" {...register("maxConsecutiveLosses", { validate: range(1, 50, true) })} error={errors.maxConsecutiveLosses?.message} />
        <TextInput label="LEVERAGE" inputMode="numeric" {...register("leverage", { validate: range(1, 125, true) })} error={errors.leverage?.message} />
        <TextInput label="LEVERAGE MAKS." inputMode="numeric" {...register("maxLeverage", { validate: range(1, 125, true) })} error={errors.maxLeverage?.message} />
        <TextInput label="COOLDOWN / PAIR (MENIT)" inputMode="numeric" {...register("cooldownMinutes", { validate: range(0, 10080, true) })} error={errors.cooldownMinutes?.message} />
        <TextInput label="UMUR DATA MAKS. (DETIK)" inputMode="numeric" {...register("maxDataAgeSeconds", { validate: range(5, 300, true) })} error={errors.maxDataAgeSeconds?.message} />
        <TextInput label="TAHAN MAKS. (JAM, 0 = BEBAS)" inputMode="decimal" {...register("maxHoldingHours", { validate: range(0, 720) })} error={errors.maxHoldingHours?.message} />
        <TextInput
          label="ATR UNTUK STOP"
          inputMode="decimal"
          disabled={watch("stopMode") !== "ATR"}
          {...register("stopAtr", { validate: range(0.5, 6) })}
          error={errors.stopAtr?.message}
        />
      </div>
      <TextInput
        label="PAIR YANG DIIZINKAN"
        description="Pisahkan dengan koma, mis. BTCUSDT, ETHUSDT, SOLUSDT (maks. 30)"
        {...register("symbols", {
          validate: (v) => {
            const list = parseSymbols(v)
            if (list.length === 0) return "Minimal satu pair"
            if (list.length > 30) return "Maksimal 30 pair"
            const bad = list.find((s) => !SYMBOL_RE.test(s))
            return bad ? `${bad} bukan pair USDT-M` : true
          },
        })}
        error={errors.symbols?.message}
      />
      <div className="flex flex-col gap-1.5">
        <Label className="text-[10px] tracking-widest text-muted-foreground">TIMEFRAME YANG DIPINDAI</Label>
        <Controller
          control={control}
          name="intervals"
          rules={{ validate: (v) => v.length > 0 || "Pilih minimal satu timeframe" }}
          render={({ field }) => (
            <ToggleGroup multiple value={field.value} onValueChange={(v) => field.onChange(v)} variant="outline" size="sm" className="flex-wrap">
              {SHORT_INTERVALS.map((i) => (
                <ToggleGroupItem key={i} value={i}>
                  {i}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        />
        {errors.intervals?.message && <Typography variant="caption" className="text-destructive">{errors.intervals.message}</Typography>}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Controller
          control={control}
          name="exitMode"
          render={({ field }) => (
            <SelectInput label="STRATEGI KELUAR" value={field.value} onValueChange={(v) => v && field.onChange(v)} items={EXIT_ITEMS}>
              {EXIT_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
          )}
        />
        <Controller
          control={control}
          name="stopMode"
          render={({ field }) => (
            <SelectInput label="STOP LOSS" value={field.value} onValueChange={(v) => v && field.onChange(v)} items={STOP_ITEMS}>
              {STOP_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
          )}
        />
        <TextInput label="JARAK TRAILING (%)" inputMode="decimal" {...register("trailingPct", { validate: range(0.1, 20) })} error={errors.trailingPct?.message} />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Controller
          control={control}
          name="breakevenAfterTp1"
          render={({ field }) => <CheckboxInput checkboxLabel="Geser stop ke entry setelah TP1" checked={field.value} onCheckedChange={field.onChange} />}
        />
        <Controller
          control={control}
          name="exitOnCloseSignal"
          render={({ field }) => <CheckboxInput checkboxLabel="Tutup posisi saat engine memberi CLOSE SHORT" checked={field.value} onCheckedChange={field.onChange} />}
        />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => reset(valuesOf(defaults), { keepDefaultValues: true })}>
          Kembalikan bawaan
        </Button>
        <Button type="submit" size="sm" disabled={save.isPending || !formState.isDirty}>
          {save.isPending && <Loader2 className="size-4 animate-spin" />}
          Simpan aturan
        </Button>
      </div>
    </form>
  )
}
