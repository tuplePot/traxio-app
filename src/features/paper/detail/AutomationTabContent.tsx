import { useMemo, useState } from "react"
import type { ReactNode } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Inbox, Loader2, Pause, Play, Square } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SelectItem } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Typography } from "@/components/ui/typography"
import { SelectInput } from "@/components/inputs/SelectInput"
import { EmptyState } from "@/components/empty-state"
import { controlPaperAutomation, getPaperAutomation } from "@/server/paper"
import { cn } from "@/lib/utils"
import { ShortClassBadge } from "@/features/short/components/ShortClassBadge"
import type { ShortClass } from "@/features/short/engine/types"
import { AutomationConfigForm } from "../components/AutomationConfigForm"
import { StatTile } from "../components/StatTile"
import { ago, dateTime, usdt } from "../format"
import { ENGINE_STALE_MS, PAPER_OVERVIEW_KEY } from "../hooks/usePaperOverview"

type Action = "START" | "PAUSE" | "RESUME" | "STOP"

const STATUS_LABEL = { RUNNING: "Berjalan", PAUSED: "Dijeda", STOPPED: "Berhenti" } as const
const DECISION_LABEL: Record<string, string> = {
  OPENED: "Dibuka",
  REJECTED: "Ditolak",
  CLOSED: "Ditutup",
  PAUSED: "Dijeda",
  RESUMED: "Dilanjutkan",
  STARTED: "Dimulai",
  STOPPED: "Dihentikan",
  ERROR: "Error",
  INFO: "Info",
}
const DECISION_TONE: Record<string, string> = {
  OPENED: "border-[#16c784]/50 text-[#16c784]",
  CLOSED: "border-[#3861fb]/50 text-[#3861fb]",
  REJECTED: "text-muted-foreground",
  ERROR: "border-destructive/50 text-destructive",
  PAUSED: "border-amber-500/50 text-amber-500",
}
const ACTION_FILTERS = [
  { value: "all", label: "Semua keputusan" },
  { value: "OPENED", label: "Posisi dibuka" },
  { value: "CLOSED", label: "Posisi ditutup" },
  { value: "REJECTED", label: "Sinyal ditolak" },
  { value: "STATUS", label: "Perubahan status" },
  { value: "ERROR", label: "Error" },
]
const STATUS_ACTIONS = new Set(["STARTED", "STOPPED", "PAUSED", "RESUMED", "INFO"])
const CLASSES = new Set(["STRONG_SHORT", "SHORT", "WAIT", "AVOID_SHORT", "CLOSE_SHORT"])

export default function AutomationTabContent() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState("all")
  const auto = useQuery({ queryKey: ["paper-automation"], queryFn: () => getPaperAutomation(), refetchInterval: 10_000 })
  const control = useMutation({
    mutationFn: (action: Action) => controlPaperAutomation({ data: { action } }),
    onSuccess: (_r, action) => {
      toast.success(
        { START: "Otomasi dimulai", PAUSE: "Otomasi dijeda", RESUME: "Otomasi dilanjutkan", STOP: "Otomasi dihentikan" }[action]
      )
      void queryClient.invalidateQueries({ queryKey: ["paper-automation"] })
      void queryClient.invalidateQueries({ queryKey: PAPER_OVERVIEW_KEY })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal"),
  })

  const decisions = useMemo(() => {
    const list = auto.data?.decisions ?? []
    if (filter === "all") return list
    if (filter === "STATUS") return list.filter((d) => STATUS_ACTIONS.has(d.action))
    return list.filter((d) => d.action === filter)
  }, [auto.data, filter])

  if (auto.error)
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>Otomasi tidak bisa dimuat</AlertTitle>
        <AlertDescription>{auto.error instanceof Error ? auto.error.message : "Coba lagi."}</AlertDescription>
      </Alert>
    )
  const a = auto.data
  if (!a) return <div className="h-64 animate-pulse rounded-lg bg-muted" aria-busy />

  const engineAlive = !!a.engine && a.serverTime - a.engine.lastTickAt < ENGINE_STALE_MS
  const busy = control.isPending
  const btn = (action: Action, label: string, icon: ReactNode, variant: "default" | "outline" | "destructive" = "outline") => (
    <Button size="sm" variant={variant} onClick={() => control.mutate(action)} disabled={busy}>
      {busy && control.variables === action ? <Loader2 className="size-3.5 animate-spin" /> : icon}
      {label}
    </Button>
  )

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              Paper trading otomatis
              <Badge
                variant="outline"
                className={cn(a.status === "RUNNING" && "border-[#16c784]/60 text-[#16c784]", a.status === "PAUSED" && "border-amber-500/60 text-amber-500")}
              >
                {STATUS_LABEL[a.status]}
              </Badge>
            </CardTitle>
            <CardDescription>
              Mesin memindai setiap candle yang baru close, memeriksa aturan risiko, lalu membuka/menutup posisi simulasi. Tidak butuh browser terbuka.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            {a.status === "STOPPED" && btn("START", "Mulai", <Play className="size-3.5" />, "default")}
            {a.status === "RUNNING" && btn("PAUSE", "Jeda", <Pause className="size-3.5" />)}
            {a.status === "PAUSED" && btn("RESUME", "Lanjutkan", <Play className="size-3.5" />, "default")}
            {a.status !== "STOPPED" && btn("STOP", "Hentikan", <Square className="size-3.5" />, "destructive")}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {a.status === "PAUSED" && a.pauseReason && (
            <Alert>
              <Pause />
              <AlertTitle>Dijeda otomatis</AlertTitle>
              <AlertDescription>{a.pauseReason}</AlertDescription>
            </Alert>
          )}
          {a.status !== "STOPPED" && !engineAlive && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertTitle>Mesin simulasi tidak aktif</AlertTitle>
              <AlertDescription>
                Otomasi hanya berjalan saat worker (`bun run bot` / `bun run paper`) atau cron `/api/cron/paper` hidup.
              </AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <StatTile label="Dimulai" value={a.startedAt ? dateTime(a.startedAt) : "—"} />
            <StatTile label="Putaran terakhir" value={ago(a.lastTickAt, a.serverTime)} />
            <StatTile label="Pindai terakhir" value={ago(a.lastScanAt, a.serverTime)} />
            <StatTile label="Kalah beruntun" value={`${a.state.consecutiveLosses} / ${a.config.maxConsecutiveLosses}`} />
            <StatTile label="Ekuitas awal hari" value={usdt(a.state.dayStartEquity)} hint={`batas rugi ${(a.config.maxDailyLoss * 100).toFixed(1)}%`} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Aturan</CardTitle>
          <CardDescription>
            Sinyal hanya dieksekusi bila lolos semua aturan. Satu sinyal tidak pernah dieksekusi dua kali. Otomasi dijeda sendiri bila
            rugi harian atau kalah beruntun melewati batas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AutomationConfigForm config={a.config} defaults={a.defaults} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>Log keputusan</CardTitle>
            <CardDescription>150 keputusan terakhir, termasuk sinyal yang ditolak beserta alasannya.</CardDescription>
          </div>
          <div className="w-56">
            <SelectInput value={filter} onValueChange={(v) => v && setFilter(v)} items={ACTION_FILTERS}>
              {ACTION_FILTERS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
          </div>
        </CardHeader>
        <CardContent className="px-0">
          {decisions.length === 0 ? (
            <EmptyState icon={<Inbox />} title="Belum ada keputusan" description="Mulai otomasi; setiap keputusan akan tercatat di sini." />
          ) : (
            <div className="max-h-[560px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Keputusan</TableHead>
                    <TableHead>Pair</TableHead>
                    <TableHead>Sinyal</TableHead>
                    <TableHead>Alasan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {decisions.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="align-top whitespace-nowrap text-muted-foreground">{dateTime(d.at)}</TableCell>
                      <TableCell className="align-top">
                        <Badge variant="outline" className={DECISION_TONE[d.action]}>
                          {DECISION_LABEL[d.action] ?? d.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top whitespace-nowrap">
                        {d.symbol ?? "—"}
                        {d.interval && <Typography variant="caption" className="block">{d.interval}</Typography>}
                      </TableCell>
                      <TableCell className="align-top whitespace-nowrap">
                        {d.classification && CLASSES.has(d.classification) ? <ShortClassBadge value={d.classification as ShortClass} /> : d.classification ?? "—"}
                        {d.confidence != null && <Typography variant="caption" className="block">conf. {d.confidence}</Typography>}
                      </TableCell>
                      <TableCell className="align-top">
                        <Typography variant="list" className="my-0 space-y-0.5 text-sm [&>li]:mt-0">
                          {d.reasons.slice(0, 6).map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
