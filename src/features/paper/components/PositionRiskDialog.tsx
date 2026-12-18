import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2, Pencil } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Typography } from "@/components/ui/typography"
import { TextInput } from "@/components/inputs/TextInput"
import { updatePaperPositionRisk } from "@/server/paper"
import { price } from "../format"
import { PAPER_OVERVIEW_KEY } from "../hooks/usePaperOverview"
import type { LivePosition } from "../hooks/usePaperOverview"

interface TpRow {
  price: string
  /** Persen dari qty awal. */
  pct: string
}

const clean = (v: string) => v.trim().replace(",", ".")
const isNum = (v: string) => clean(v) !== "" && Number.isFinite(Number(clean(v))) && Number(clean(v)) > 0

function initialRows(p: LivePosition): TpRow[] {
  const open = p.state.takeProfits.filter((t) => !t.hit)
  const rows = open.map((t) => ({ price: t.price.replace(/\.?0+$/, ""), pct: String(Math.round(Number(t.fraction) * 10000) / 100) }))
  while (rows.length < 3) rows.push({ price: "", pct: "" })
  return rows.slice(0, 3)
}

/** Ubah stop loss, take profit (yang belum kena), dan trailing stop posisi terbuka. */
export function PositionRiskDialog({ position: p }: { position: LivePosition }) {
  const [open, setOpen] = useState(false)
  const [stop, setStop] = useState("")
  const [rows, setRows] = useState<TpRow[]>([])
  const [trail, setTrail] = useState("")
  const [activation, setActivation] = useState("")
  const queryClient = useQueryClient()

  const onOpenChange = (o: boolean) => {
    setOpen(o)
    if (!o) return
    setStop(p.state.stopLoss?.replace(/\.?0+$/, "") ?? "")
    setRows(initialRows(p))
    setTrail(p.state.trailing ? String(Number(p.state.trailing.distanceRate) * 100) : "")
    setActivation(p.state.trailing?.activationPrice ?? "")
  }

  const tps = rows.filter((r) => isNum(r.price))
  const errors: string[] = []
  const mark = p.liveMark
  if (isNum(stop) && mark != null && Number(clean(stop)) <= mark) errors.push("Stop loss short harus di atas harga mark")
  if (isNum(stop) && Number(clean(stop)) >= Number(p.state.liquidationPrice)) errors.push("Stop loss di atas harga likuidasi")
  for (const r of tps) {
    if (mark != null && Number(clean(r.price)) >= mark) errors.push(`TP ${r.price} harus di bawah harga mark`)
    if (r.pct && !(Number(clean(r.pct)) > 0 && Number(clean(r.pct)) <= 100)) errors.push("Porsi TP 0–100%")
  }
  if (trail && !(Number(clean(trail)) > 0 && Number(clean(trail)) < 50)) errors.push("Trailing 0–50%")

  const save = useMutation({
    mutationFn: () => {
      // Porsi kosong = bagi rata sisa; TP terakhir selalu menutup sisa posisi.
      const sorted = [...tps].sort((a, b) => Number(clean(b.price)) - Number(clean(a.price)))
      const even = (1 / Math.max(1, sorted.length)).toFixed(4)
      return updatePaperPositionRisk({
        data: {
          positionId: p.id,
          stopLoss: isNum(stop) ? clean(stop) : null,
          takeProfits: sorted.map((r, i) => ({
            price: clean(r.price),
            fraction: i === sorted.length - 1 ? "1" : isNum(r.pct) ? String(Number(clean(r.pct)) / 100) : even,
          })),
          trailing: isNum(trail)
            ? { distanceRate: String(Number(clean(trail)) / 100), activationPrice: isNum(activation) ? clean(activation) : null }
            : null,
        },
      })
    },
    onSuccess: () => {
      toast.success("Risiko posisi diperbarui")
      void queryClient.invalidateQueries({ queryKey: PAPER_OVERVIEW_KEY })
      setOpen(false)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal menyimpan"),
  })

  const setRow = (i: number, patch: Partial<TpRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Ubah SL/TP" />}>
        <Pencil className="size-3.5" />
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ubah risiko {p.symbol}</DialogTitle>
          <DialogDescription>
            Entry {price(p.state.entryPrice)} · mark {price(mark)} · likuidasi {price(p.state.liquidationPrice)}. Kosongkan kolom untuk
            menghapus.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <TextInput label="STOP LOSS" inputMode="decimal" value={stop} onChange={(e) => setStop(e.target.value)} />
          </div>
          {rows.map((r, i) => (
            <div key={i} className="contents">
              <TextInput label={`TAKE PROFIT ${i + 1}`} inputMode="decimal" value={r.price} onChange={(e) => setRow(i, { price: e.target.value })} />
              <TextInput
                label={`PORSI TP ${i + 1} (% QTY AWAL)`}
                inputMode="decimal"
                placeholder="rata"
                value={r.pct}
                onChange={(e) => setRow(i, { pct: e.target.value })}
              />
            </div>
          ))}
          <TextInput label="TRAILING STOP (%)" inputMode="decimal" placeholder="kosong = tanpa" value={trail} onChange={(e) => setTrail(e.target.value)} />
          <TextInput
            label="AKTIF SETELAH HARGA ≤"
            inputMode="decimal"
            placeholder="kosong = langsung"
            value={activation}
            onChange={(e) => setActivation(e.target.value)}
          />
        </div>
        <Typography variant="caption">TP terjauh selalu menutup sisa posisi. TP yang sudah tercapai tidak ditampilkan.</Typography>
        {errors.map((e) => (
          <Typography key={e} variant="caption" className="block text-destructive">
            {e}
          </Typography>
        ))}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button onClick={() => save.mutate()} disabled={errors.length > 0 || save.isPending}>
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
