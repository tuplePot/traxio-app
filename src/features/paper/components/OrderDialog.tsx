import { useEffect, useMemo, useState } from "react"
import type { ReactElement } from "react"
import { Controller, useForm } from "react-hook-form"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { SelectItem } from "@/components/ui/select"
import { Typography } from "@/components/ui/typography"
import { CheckboxInput } from "@/components/inputs/CheckboxInput"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import type { MarketInterval } from "@/types/market"
import { getPaperSymbolInfo, placePaperOrder } from "@/server/paper"
import { d, str, toStep } from "../core/decimal"
import { fillPrice, liquidationPrice } from "../core/position"
import { sizeShort } from "../core/risk"
import { price as fmtPrice, qty as fmtQty, usdt } from "../format"
import { PAPER_OVERVIEW_KEY, usePaperOverview } from "../hooks/usePaperOverview"
import { PaperBadge } from "./PaperBadge"

export interface OrderDefaults {
  symbol?: string
  interval?: MarketInterval | null
  stopLoss?: number | null
  takeProfits?: number[]
  /** Kunci sinyal dari scanner/chart — snapshot ikut tersimpan di jurnal. */
  signalKey?: string | null
}

interface FormValues {
  symbol: string
  type: "MARKET" | "LIMIT"
  limitPrice: string
  sizing: "RISK" | "QTY"
  riskPct: string
  qty: string
  leverage: string
  stopLoss: string
  tp1: string
  tp2: string
  tp3: string
  exitMode: "SCALE_OUT" | "LAST_ONLY"
  trailingPct: string
  breakeven: boolean
  expiryMinutes: string
}

const SYMBOL_RE = /^[A-Z0-9]{2,30}USDT$/
const isNum = (v: string) => v.trim() !== "" && Number.isFinite(Number(v)) && Number(v) > 0
const clean = (v: string) => v.trim().replace(",", ".")

/** TP diurutkan dari terdekat (harga tertinggi) ke terjauh; TP terakhir menutup sisa. */
function buildTakeProfits(prices: string[], mode: FormValues["exitMode"]) {
  const list = prices.map(clean).filter(isNum).sort((a, b) => Number(b) - Number(a))
  if (list.length === 0) return []
  if (mode === "LAST_ONLY") return [{ price: list[list.length - 1], fraction: "1" }]
  const share = (1 / list.length).toFixed(4)
  return list.map((p, i) => ({ price: p, fraction: i === list.length - 1 ? "1" : share }))
}

function defaultsOf(o: OrderDefaults, riskPct: string, leverage: string): FormValues {
  const tps = o.takeProfits ?? []
  return {
    symbol: o.symbol ?? "BTCUSDT",
    type: "MARKET",
    limitPrice: "",
    sizing: "RISK",
    riskPct,
    qty: "",
    leverage,
    stopLoss: o.stopLoss ? String(o.stopLoss) : "",
    tp1: tps[0] ? String(tps[0]) : "",
    tp2: tps[1] ? String(tps[1]) : "",
    tp3: tps[2] ? String(tps[2]) : "",
    exitMode: "SCALE_OUT",
    trailingPct: "",
    breakeven: tps.length > 1,
    expiryMinutes: "60",
  }
}

/**
 * Form order SHORT simulasi. Pratinjau (qty, margin, likuidasi, fee, rugi di
 * SL) memakai fungsi inti yang sama dengan server, lalu server memvalidasi
 * ulang dengan harga terbaru saat order dikirim.
 */
export function OrderDialog({ trigger, defaults = {} }: { trigger: ReactElement; defaults?: OrderDefaults }) {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const overview = usePaperOverview()
  const settings = overview.data?.account.settings
  const form = useForm<FormValues>({
    defaultValues: defaultsOf(defaults, String((settings?.riskPerTrade ?? 0.01) * 100), String(settings?.leverage ?? 1)),
  })
  const { register, control, watch, handleSubmit, reset, formState } = form

  useEffect(() => {
    if (open) reset(defaultsOf(defaults, String((settings?.riskPerTrade ?? 0.01) * 100), String(settings?.leverage ?? 1)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const v = watch()
  const symbol = v.symbol.trim().toUpperCase()
  const info = useQuery({
    queryKey: ["paper-symbol-info", symbol],
    queryFn: () => getPaperSymbolInfo({ data: { symbol } }),
    enabled: open && SYMBOL_RE.test(symbol),
    refetchInterval: open ? 5_000 : false,
    retry: false,
  })

  const preview = useMemo(() => {
    const spec = info.data?.spec
    const ticker = info.data?.ticker
    const snap = overview.data?.snapshot
    if (!spec || !ticker || !snap || !settings) return null
    const costs = {
      takerFeeRate: settings.takerFeeRate ?? spec.takerFeeRate,
      makerFeeRate: settings.makerFeeRate ?? spec.makerFeeRate,
      slippageRate: settings.slippageRate,
    }
    const leverage = Math.max(1, Math.floor(Number(v.leverage) || 1))
    const isLimit = v.type === "LIMIT" && isNum(clean(v.limitPrice))
    const ref = isLimit ? clean(v.limitPrice) : String(ticker.bid1Price || ticker.lastPrice)
    const entry = isLimit ? toStep(ref, spec.tickSize, "near") : fillPrice(ref, "SELL", "MARKET", spec, costs)
    const stop = isNum(clean(v.stopLoss)) ? clean(v.stopLoss) : null
    let q: string | null = null
    const errors: string[] = []
    if (v.sizing === "RISK") {
      if (!stop) errors.push("Isi stop loss untuk ukuran berbasis risiko")
      else {
        const s = sizeShort({
          equity: snap.equity,
          available: snap.available,
          riskRate: (Number(v.riskPct) || 0) / 100,
          entry,
          stop,
          leverage,
          spec,
          costs,
        })
        if (s.ok) q = s.qty
        else errors.push(...s.reasons)
      }
    } else if (isNum(clean(v.qty))) q = str(toStep(clean(v.qty), spec.qtyStep, "down"))
    if (!q || !d(q).gt(0)) return { spec, entry: str(entry), errors, ok: false as const }
    const notional = entry.mul(q)
    const margin = notional.div(leverage)
    const feeRate = isLimit ? costs.makerFeeRate : costs.takerFeeRate
    const openFee = notional.mul(feeRate)
    const liq = liquidationPrice(entry, q, margin, spec.mmr, costs.takerFeeRate)
    const lossAtStop = stop ? d(stop).minus(entry).mul(q).plus(openFee).plus(d(stop).mul(q).mul(costs.takerFeeRate)) : null
    if (leverage > spec.maxLeverage) errors.push(`Leverage maksimal ${spec.maxLeverage}x`)
    if (stop && d(stop).lte(entry)) errors.push("Stop loss short harus di atas entry")
    if (stop && d(stop).gte(liq)) errors.push("Stop loss berada di atas harga likuidasi — turunkan stop atau leverage")
    if (margin.plus(openFee).gt(snap.available)) errors.push("Saldo tersedia tidak cukup")
    return {
      ok: errors.length === 0,
      spec,
      entry: str(entry),
      qty: q,
      notional: str(notional),
      margin: str(margin),
      fee: str(openFee),
      liq: str(liq),
      lossAtStop: lossAtStop ? str(lossAtStop) : null,
      errors,
    }
  }, [info.data, overview.data, settings, v.type, v.limitPrice, v.sizing, v.riskPct, v.qty, v.leverage, v.stopLoss])

  const submit = useMutation({
    mutationFn: (f: FormValues) => {
      const trailing = isNum(clean(f.trailingPct)) ? { distanceRate: String(Number(clean(f.trailingPct)) / 100), activationPrice: null } : null
      return placePaperOrder({
        data: {
          symbol: f.symbol.trim().toUpperCase(),
          interval: defaults.interval ?? null,
          type: f.type,
          limitPrice: f.type === "LIMIT" ? clean(f.limitPrice) : null,
          qty: f.sizing === "QTY" ? clean(f.qty) : null,
          riskRate: f.sizing === "RISK" ? Number(f.riskPct) / 100 : null,
          leverage: Math.floor(Number(f.leverage)),
          stopLoss: isNum(clean(f.stopLoss)) ? clean(f.stopLoss) : null,
          takeProfits: buildTakeProfits([f.tp1, f.tp2, f.tp3], f.exitMode),
          trailing,
          breakevenAfterTp1: f.breakeven,
          expiresInMinutes: f.type === "LIMIT" && isNum(f.expiryMinutes) ? Math.floor(Number(f.expiryMinutes)) : null,
          signalKey: defaults.signalKey ?? null,
        },
      })
    },
    onSuccess: (r) => {
      toast.success(r.status === "FILLED" ? `Short terbuka @ ${fmtPrice(r.fill?.price)}` : "Order limit dipasang (menunggu harga)")
      void queryClient.invalidateQueries({ queryKey: PAPER_OVERVIEW_KEY })
      setOpen(false)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Order ditolak"),
  })

  const stale = info.data?.ticker ? info.data.serverTime - info.data.ticker.ts > 30_000 : false

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>Buka short (simulasi)</DialogTitle>
            <PaperBadge />
          </div>
          <DialogDescription>
            Dieksekusi di dalam Traxio dengan harga publik Bitget (market = bid terbaik − slippage). Tidak ada order nyata.
          </DialogDescription>
        </DialogHeader>

        <form id="paper-order" onSubmit={handleSubmit((f) => submit.mutate(f))} className="grid gap-3 sm:grid-cols-2">
          <TextInput
            label="PAIR (USDT-M)"
            {...register("symbol", { validate: (s) => SYMBOL_RE.test(s.trim().toUpperCase()) || "Contoh: BTCUSDT" })}
            error={formState.errors.symbol?.message ?? (info.error instanceof Error ? info.error.message : undefined)}
            description={
              info.data?.ticker
                ? `Bid ${fmtPrice(info.data.ticker.bid1Price)} · mark ${fmtPrice(info.data.ticker.markPrice)}${stale ? " · DATA BASI" : ""}`
                : undefined
            }
            autoComplete="off"
          />
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <SelectInput
                label="TIPE ORDER"
                value={field.value}
                onValueChange={(x) => x && field.onChange(x)}
                items={[
                  { value: "MARKET", label: "Market" },
                  { value: "LIMIT", label: "Limit" },
                ]}
              >
                <SelectItem value="MARKET">Market</SelectItem>
                <SelectItem value="LIMIT">Limit</SelectItem>
              </SelectInput>
            )}
          />
          {v.type === "LIMIT" && (
            <>
              <TextInput
                label="HARGA LIMIT (JUAL)"
                inputMode="decimal"
                {...register("limitPrice", { validate: (x) => v.type !== "LIMIT" || isNum(clean(x)) || "Wajib diisi" })}
                error={formState.errors.limitPrice?.message}
                description="Di bawah bid = langsung terisi seperti market"
              />
              <TextInput label="KEDALUWARSA (MENIT)" inputMode="numeric" {...register("expiryMinutes")} />
            </>
          )}
          <Controller
            control={control}
            name="sizing"
            render={({ field }) => (
              <SelectInput
                label="UKURAN POSISI"
                value={field.value}
                onValueChange={(x) => x && field.onChange(x)}
                items={[
                  { value: "RISK", label: "Berdasarkan risiko (% ekuitas)" },
                  { value: "QTY", label: "Qty kontrak" },
                ]}
              >
                <SelectItem value="RISK">Berdasarkan risiko (% ekuitas)</SelectItem>
                <SelectItem value="QTY">Qty kontrak</SelectItem>
              </SelectInput>
            )}
          />
          {v.sizing === "RISK" ? (
            <TextInput label="RISIKO PER TRADE (%)" inputMode="decimal" {...register("riskPct")} description="Rugi di stop loss ≈ persentase ini dari ekuitas" />
          ) : (
            <TextInput
              label="QTY"
              inputMode="decimal"
              {...register("qty")}
              description={preview?.spec ? `Langkah ${preview.spec.qtyStep}, minimal ${preview.spec.minQty}` : undefined}
            />
          )}
          <TextInput
            label="LEVERAGE (ISOLATED)"
            inputMode="numeric"
            {...register("leverage", { validate: (x) => (Number(x) >= 1 && Number.isInteger(Number(x))) || "Bilangan bulat ≥ 1" })}
            error={formState.errors.leverage?.message}
            description={preview?.spec ? `Maksimal ${preview.spec.maxLeverage}x di Bitget` : undefined}
          />
          <TextInput label="STOP LOSS" inputMode="decimal" {...register("stopLoss")} description="Harus di atas entry" />
          <TextInput label="TAKE PROFIT 1" inputMode="decimal" {...register("tp1")} />
          <TextInput label="TAKE PROFIT 2" inputMode="decimal" {...register("tp2")} />
          <TextInput label="TAKE PROFIT 3" inputMode="decimal" {...register("tp3")} />
          <Controller
            control={control}
            name="exitMode"
            render={({ field }) => (
              <SelectInput
                label="PEMBAGIAN TP"
                value={field.value}
                onValueChange={(x) => x && field.onChange(x)}
                items={[
                  { value: "SCALE_OUT", label: "Bertahap (dibagi rata, TP terakhir tutup sisa)" },
                  { value: "LAST_ONLY", label: "Satu target (TP terjauh)" },
                ]}
              >
                <SelectItem value="SCALE_OUT">Bertahap (dibagi rata, TP terakhir tutup sisa)</SelectItem>
                <SelectItem value="LAST_ONLY">Satu target (TP terjauh)</SelectItem>
              </SelectInput>
            )}
          />
          <TextInput label="TRAILING STOP (%)" inputMode="decimal" placeholder="kosong = tanpa trailing" {...register("trailingPct")} />
          <Controller
            control={control}
            name="breakeven"
            render={({ field }) => (
              <CheckboxInput checkboxLabel="Geser stop ke entry setelah TP1" checked={field.value} onCheckedChange={field.onChange} />
            )}
          />
        </form>

        <div className="rounded-lg border p-3 text-sm">
          {info.isLoading ? (
            <Typography variant="muted">Memuat spesifikasi kontrak…</Typography>
          ) : !preview ? (
            <Typography variant="muted">Isi pair yang valid untuk melihat pratinjau.</Typography>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
              <Typography variant="caption">Perkiraan entry</Typography>
              <Typography variant="small" className="tabular-nums sm:col-span-2">
                {fmtPrice(preview.entry)}
              </Typography>
              {"qty" in preview && preview.qty && (
                <>
                  <Typography variant="caption">Qty / nilai</Typography>
                  <Typography variant="small" className="tabular-nums sm:col-span-2">
                    {fmtQty(preview.qty)} · {usdt(preview.notional)}
                  </Typography>
                  <Typography variant="caption">Margin / fee buka</Typography>
                  <Typography variant="small" className="tabular-nums sm:col-span-2">
                    {usdt(preview.margin, 4)} · {usdt(preview.fee, 4)}
                  </Typography>
                  <Typography variant="caption">Perkiraan likuidasi</Typography>
                  <Typography variant="small" className="tabular-nums sm:col-span-2">
                    {fmtPrice(preview.liq)}
                  </Typography>
                  {preview.lossAtStop && (
                    <>
                      <Typography variant="caption">Rugi bila kena SL</Typography>
                      <Typography variant="small" className="tabular-nums text-[#ea3943] sm:col-span-2">
                        −{usdt(preview.lossAtStop, 4)} (termasuk fee)
                      </Typography>
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {preview?.errors.map((e) => (
            <Typography key={e} variant="caption" className="mt-1 block text-destructive">
              {e}
            </Typography>
          ))}
          {stale && (
            <Typography variant="caption" className="mt-1 block text-amber-500">
              Harga basi — server akan menolak order sampai data segar.
            </Typography>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button type="submit" form="paper-order" variant="destructive" disabled={submit.isPending || !preview?.ok}>
            {submit.isPending && <Loader2 className="size-4 animate-spin" />}
            Short {v.type === "LIMIT" ? "limit" : "market"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
