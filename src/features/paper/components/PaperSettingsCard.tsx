import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { TextInput } from "@/components/inputs/TextInput"
import { updatePaperSettings } from "@/server/paper"
import { PAPER_OVERVIEW_KEY } from "../hooks/usePaperOverview"
import type { PaperOverview } from "../hooks/usePaperOverview"

interface FormValues {
  leverage: string
  riskPct: string
  takerPct: string
  makerPct: string
  slippagePct: string
}

const toPct = (v: string | null | undefined) => (v == null ? "" : String(Math.round(Number(v) * 1e6) / 1e4))
const pctOk = (v: string) => v.trim() === "" || (Number(v) >= 0 && Number(v) <= 1) || "0–1%"

function valuesOf(s: PaperOverview["account"]["settings"]): FormValues {
  return {
    leverage: String(s.leverage),
    riskPct: String(Math.round(s.riskPerTrade * 10000) / 100),
    takerPct: toPct(s.takerFeeRate),
    makerPct: toPct(s.makerFeeRate),
    slippagePct: toPct(s.slippageRate),
  }
}

/** Biaya simulasi + default ukuran posisi. Fee kosong = pakai fee kontrak Bitget. */
export function PaperSettingsCard({ settings }: { settings: PaperOverview["account"]["settings"] }) {
  const queryClient = useQueryClient()
  const { register, handleSubmit, reset, formState } = useForm<FormValues>({ defaultValues: valuesOf(settings) })
  useEffect(() => reset(valuesOf(settings)), [settings, reset])

  const save = useMutation({
    mutationFn: (f: FormValues) => {
      const rate = (v: string) => (v.trim() === "" ? null : String(Number(v) / 100))
      return updatePaperSettings({
        data: {
          leverage: Math.floor(Number(f.leverage)),
          riskPerTrade: Number(f.riskPct) / 100,
          takerFeeRate: rate(f.takerPct),
          makerFeeRate: rate(f.makerPct),
          slippageRate: rate(f.slippagePct) ?? "0",
        },
      })
    },
    onSuccess: () => {
      toast.success("Pengaturan simulasi disimpan")
      void queryClient.invalidateQueries({ queryKey: PAPER_OVERVIEW_KEY })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal menyimpan"),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Biaya & default order</CardTitle>
        <CardDescription>
          Berlaku untuk order berikutnya. Fee dibiarkan kosong = fee kontrak Bitget (taker untuk market/stop, maker untuk limit).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form id="paper-settings" onSubmit={handleSubmit((f) => save.mutate(f))} className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <TextInput
            label="LEVERAGE DEFAULT"
            inputMode="numeric"
            {...register("leverage", { validate: (v) => (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 125) || "1–125" })}
            error={formState.errors.leverage?.message}
          />
          <TextInput
            label="RISIKO / TRADE (%)"
            inputMode="decimal"
            {...register("riskPct", { validate: (v) => (Number(v) >= 0.01 && Number(v) <= 10) || "0,01–10%" })}
            error={formState.errors.riskPct?.message}
          />
          <TextInput label="FEE TAKER (%)" inputMode="decimal" placeholder="Bitget" {...register("takerPct", { validate: pctOk })} error={formState.errors.takerPct?.message} />
          <TextInput label="FEE MAKER (%)" inputMode="decimal" placeholder="Bitget" {...register("makerPct", { validate: pctOk })} error={formState.errors.makerPct?.message} />
          <TextInput label="SLIPPAGE / SISI (%)" inputMode="decimal" {...register("slippagePct", { validate: pctOk })} error={formState.errors.slippagePct?.message} />
        </form>
      </CardContent>
      <CardFooter className="justify-end">
        <Button type="submit" form="paper-settings" size="sm" disabled={save.isPending || !formState.isDirty}>
          {save.isPending && <Loader2 className="size-4 animate-spin" />}
          Simpan
        </Button>
      </CardFooter>
    </Card>
  )
}
