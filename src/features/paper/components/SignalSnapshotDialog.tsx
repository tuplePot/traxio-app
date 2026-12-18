import { useMemo } from "react"
import { FileSearch } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { Typography } from "@/components/ui/typography"

interface Props {
  title: string
  /** JSON (string) snapshot sinyal, kondisi pasar, dan indikator yang disimpan saat entry. */
  signalSnapshot: string | null
  marketConditions?: string | null
  indicators?: string | null
  entryReason?: string | null
}

const parse = (s: string | null | undefined): Record<string, unknown> | null => {
  if (!s) return null
  try {
    const v = JSON.parse(s) as unknown
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <Typography variant="small">{title}</Typography>
      <Typography variant="list" className="my-1 text-sm [&>li]:mt-0.5">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </Typography>
    </div>
  )
}

/** Snapshot sinyal yang tersimpan di jurnal (tidak pernah diubah setelah trade dibuka). */
export function SignalSnapshotDialog({ title, signalSnapshot, marketConditions, indicators, entryReason }: Props) {
  const snap = useMemo(() => parse(signalSnapshot), [signalSnapshot])
  const market = useMemo(() => parse(marketConditions), [marketConditions])
  const ind = useMemo(() => parse(indicators), [indicators])
  const disabled = !snap && !market && !ind
  const numbers = ind ? Object.entries(ind).filter(([, v]) => typeof v === "number") : []

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Lihat snapshot sinyal" disabled={disabled} />}>
        <FileSearch className="size-3.5" />
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{entryReason ?? "Snapshot saat posisi dibuka."}</DialogDescription>
        </DialogHeader>
        {snap && (
          <div className="flex flex-wrap gap-2">
            {typeof snap.classification === "string" && <Badge variant="outline">{snap.classification.replace("_", " ")}</Badge>}
            {typeof snap.confidence === "number" && <Badge variant="outline">Confidence {snap.confidence}</Badge>}
            {typeof snap.confirmations === "number" && <Badge variant="outline">{snap.confirmations} konfirmasi</Badge>}
            {typeof snap.strategyVersion === "string" && <Badge variant="outline">{snap.strategyVersion}</Badge>}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <List title="Alasan" items={strings(snap?.reasons)} />
          <List title="Risiko" items={strings(snap?.risks)} />
          <List title="Invalidasi" items={strings(snap?.invalidation)} />
          <List title="Veto" items={strings(snap?.vetoes)} />
        </div>
        {numbers.length > 0 && (
          <>
            <Separator />
            <div className="grid grid-cols-3 gap-x-4 gap-y-1 sm:grid-cols-4">
              {numbers.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <Typography variant="caption" className="block truncate">
                    {k}
                  </Typography>
                  <Typography variant="small" className="tabular-nums">
                    {Number(v).toPrecision(6).replace(/\.?0+$/, "")}
                  </Typography>
                </div>
              ))}
            </div>
          </>
        )}
        <Separator />
        <Typography variant="caption">Data mentah</Typography>
        <Typography as="pre" variant="code" className="block max-h-72 overflow-auto text-[11px] font-normal whitespace-pre-wrap">
          {JSON.stringify({ signal: snap, market, indicators: ind }, null, 2)}
        </Typography>
      </DialogContent>
    </Dialog>
  )
}
