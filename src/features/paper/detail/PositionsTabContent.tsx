import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Inbox, Loader2, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Typography } from "@/components/ui/typography"
import { EmptyState } from "@/components/empty-state"
import { cancelPaperOrder, closePaperPosition, getPaperOrderHistory } from "@/server/paper"
import { cn } from "@/lib/utils"
import type { MarketInterval } from "@/types/market"
import { OrderDialog } from "../components/OrderDialog"
import { PaperSettingsCard } from "../components/PaperSettingsCard"
import { PositionRiskDialog } from "../components/PositionRiskDialog"
import { EXIT_REASON_LABEL, dateTime, pct, pnlTone, price, qty, signed, usdt } from "../format"
import { PAPER_OVERVIEW_KEY, useLivePositions, usePaperOverview } from "../hooks/usePaperOverview"
import type { LivePosition } from "../hooks/usePaperOverview"

const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING: "Menunggu",
  FILLED: "Terisi",
  CANCELLED: "Dibatalkan",
  EXPIRED: "Kedaluwarsa",
  REJECTED: "Ditolak",
}
const LEDGER_LABEL: Record<string, string> = { OPEN: "Buka", CLOSE: "Tutup", FUNDING: "Funding", DEPOSIT: "Setoran" }
const STOP_REASON: Record<string, string> = { STOP_LOSS: "SL", TRAILING_STOP: "trailing", BREAKEVEN: "BE" }

function CloseMenu({ position }: { position: LivePosition }) {
  const queryClient = useQueryClient()
  const close = useMutation({
    mutationFn: (fraction: number) => closePaperPosition({ data: { positionId: position.id, fraction } }),
    onSuccess: (r) => {
      toast.success(`${r.closed ? "Posisi ditutup" : "Sebagian ditutup"}: ${qty(r.qty)} @ ${price(r.price)}`)
      void queryClient.invalidateQueries({ queryKey: PAPER_OVERVIEW_KEY })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal menutup"),
  })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={close.isPending} />}>
        {close.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
        Tutup
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {[0.25, 0.5, 1].map((f) => (
          <DropdownMenuItem key={f} onClick={() => close.mutate(f)}>
            {f === 1 ? "Tutup semua (market)" : `Tutup ${f * 100}%`}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function PositionsCard() {
  const overview = usePaperOverview()
  const live = useLivePositions(overview.data)
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>Posisi terbuka</CardTitle>
          <CardDescription>PnL live dari harga mark Bitget. Stop, TP, dan likuidasi dieksekusi mesin simulasi.</CardDescription>
        </div>
        <OrderDialog
          trigger={
            <Button size="sm" variant="destructive">
              <Plus className="size-3.5" />
              Short baru
            </Button>
          }
        />
      </CardHeader>
      <CardContent className="px-0">
        {live.positions.length === 0 ? (
          <EmptyState
            icon={<Inbox />}
            title="Tidak ada posisi terbuka"
            description="Buka short dari tombol di atas, dari chart di halaman Short Selling, atau jalankan otomasi."
            action={
              <Button variant="link" size="sm" render={<Link to="/short" search={{ tab: "scanner", interval: "1h" }} />}>
                Ke scanner short
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pair</TableHead>
                  <TableHead className="text-end">Qty</TableHead>
                  <TableHead className="text-end">Entry</TableHead>
                  <TableHead className="text-end">Mark</TableHead>
                  <TableHead className="text-end">PnL / ROI</TableHead>
                  <TableHead className="text-end">Margin</TableHead>
                  <TableHead className="text-end">Stop</TableHead>
                  <TableHead className="text-end">Take profit</TableHead>
                  <TableHead className="text-end">Likuidasi</TableHead>
                  <TableHead>Dibuka</TableHead>
                  <TableHead className="text-end">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {live.positions.map((p) => {
                  const s = p.state
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium whitespace-nowrap">
                        <Link to="/short" search={{ tab: "chart", symbol: p.symbol, interval: (p.interval ?? "1h") as MarketInterval }} className="hover:underline">
                          {p.symbol}
                        </Link>
                        <div className="flex gap-1 pt-0.5">
                          <Badge variant="outline">{s.leverage}x</Badge>
                          <Badge variant="outline">{p.mode === "AUTO" ? "Otomatis" : "Manual"}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {qty(s.qty)}
                        {s.qty !== s.initialQty && <Typography variant="caption" className="block">dari {qty(s.initialQty)}</Typography>}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{price(s.entryPrice)}</TableCell>
                      <TableCell className="text-end tabular-nums">{price(p.liveMark)}</TableCell>
                      <TableCell className={cn("text-end tabular-nums", pnlTone(p.liveUnrealized))}>
                        {signed(p.liveUnrealized, 2)}
                        <Typography variant="caption" className={cn("block", pnlTone(p.liveRoiPct))}>
                          {pct(p.liveRoiPct, 2, true)}
                        </Typography>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{usdt(s.margin)}</TableCell>
                      <TableCell className="text-end tabular-nums whitespace-nowrap">
                        {p.effectiveStop ? price(p.effectiveStop) : "—"}
                        {p.effectiveStopReason && (
                          <Typography variant="caption" className="block">
                            {STOP_REASON[p.effectiveStopReason] ?? p.effectiveStopReason}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell className="text-end tabular-nums whitespace-nowrap">
                        {s.takeProfits.length === 0
                          ? "—"
                          : s.takeProfits.map((t, i) => (
                              <span key={i} className={cn(t.hit && "text-muted-foreground line-through")}>
                                {i > 0 && " / "}
                                {price(t.price)}
                              </span>
                            ))}
                        {s.trailing && (
                          <Typography variant="caption" className="block">
                            trailing {pct(Number(s.trailing.distanceRate) * 100, 2)} {s.trailing.active ? "aktif" : "menunggu"}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell className="text-end tabular-nums text-amber-500">{price(s.liquidationPrice)}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(p.openedAt)}</TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <PositionRiskDialog position={p} />
                          <CloseMenu position={p} />
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function PendingOrdersCard() {
  const overview = usePaperOverview()
  const queryClient = useQueryClient()
  const cancel = useMutation({
    mutationFn: (orderId: string) => cancelPaperOrder({ data: { orderId } }),
    onSuccess: () => {
      toast.success("Order dibatalkan")
      void queryClient.invalidateQueries({ queryKey: PAPER_OVERVIEW_KEY })
      void queryClient.invalidateQueries({ queryKey: ["paper-order-history"] })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal membatalkan"),
  })
  const orders = overview.data?.orders ?? []
  if (orders.length === 0) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Order limit menunggu</CardTitle>
        <CardDescription>Terisi saat bid Bitget mencapai harga limit. Margin + fee sudah dicadangkan.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pair</TableHead>
                <TableHead className="text-end">Harga limit</TableHead>
                <TableHead className="text-end">Qty</TableHead>
                <TableHead className="text-end">Leverage</TableHead>
                <TableHead className="text-end">Stop</TableHead>
                <TableHead className="text-end">Dicadangkan</TableHead>
                <TableHead>Kedaluwarsa</TableHead>
                <TableHead className="text-end">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-medium">
                    {o.symbol} <Badge variant="outline">{o.mode === "AUTO" ? "Otomatis" : "Manual"}</Badge>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">{price(o.price)}</TableCell>
                  <TableCell className="text-end tabular-nums">{qty(o.qty)}</TableCell>
                  <TableCell className="text-end tabular-nums">{o.leverage}x</TableCell>
                  <TableCell className="text-end tabular-nums">{price(o.stopLoss)}</TableCell>
                  <TableCell className="text-end tabular-nums">{usdt(o.reservedMargin, 4)}</TableCell>
                  <TableCell className="whitespace-nowrap">{o.expiresAt ? dateTime(o.expiresAt) : "—"}</TableCell>
                  <TableCell className="text-end">
                    <Button variant="ghost" size="sm" onClick={() => cancel.mutate(o.id)} disabled={cancel.isPending && cancel.variables === o.id}>
                      <X className="size-3.5" />
                      Batalkan
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

function HistoryCard() {
  const [view, setView] = useState<"orders" | "ledger">("orders")
  const history = useQuery({ queryKey: ["paper-order-history"], queryFn: () => getPaperOrderHistory(), refetchInterval: 30_000 })
  const orders = history.data?.orders ?? []
  const ledger = history.data?.ledger ?? []
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle>Riwayat order & buku besar</CardTitle>
          <CardDescription>Setiap perubahan saldo tercatat: fill, fee, slippage, funding, reset.</CardDescription>
        </div>
        <ToggleGroup value={[view]} onValueChange={(v) => v[0] && setView(v[0] as typeof view)} variant="outline" size="sm">
          <ToggleGroupItem value="orders">Order</ToggleGroupItem>
          <ToggleGroupItem value="ledger">Buku besar</ToggleGroupItem>
        </ToggleGroup>
      </CardHeader>
      <CardContent className="px-0">
        {history.isLoading ? (
          <div className="mx-4 h-32 animate-pulse rounded-md bg-muted" aria-busy />
        ) : view === "orders" ? (
          orders.length === 0 ? (
            <EmptyState icon={<Inbox />} title="Belum ada order" />
          ) : (
            <div className="max-h-[480px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Pair</TableHead>
                    <TableHead>Tipe</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-end">Harga</TableHead>
                    <TableHead className="text-end">Qty</TableHead>
                    <TableHead>Catatan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(o.createdAt)}</TableCell>
                      <TableCell className="font-medium">{o.symbol}</TableCell>
                      <TableCell>
                        {o.type === "MARKET" ? "Market" : "Limit"} · {o.mode === "AUTO" ? "otomatis" : "manual"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={o.status === "REJECTED" ? "destructive" : "outline"}>{ORDER_STATUS_LABEL[o.status] ?? o.status}</Badge>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{price(o.price)}</TableCell>
                      <TableCell className="text-end tabular-nums">{qty(o.qty)}</TableCell>
                      <TableCell className="max-w-64 truncate text-muted-foreground" title={o.reason ?? undefined}>
                        {o.reason ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        ) : ledger.length === 0 ? (
          <EmptyState icon={<Inbox />} title="Buku besar kosong" />
        ) : (
          <div className="max-h-[480px] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead className="text-end">Harga</TableHead>
                  <TableHead className="text-end">Qty</TableHead>
                  <TableHead className="text-end">PnL kotor</TableHead>
                  <TableHead className="text-end">Fee</TableHead>
                  <TableHead className="text-end">Slippage</TableHead>
                  <TableHead className="text-end">Δ saldo</TableHead>
                  <TableHead className="text-end">Saldo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(l.at)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {LEDGER_LABEL[l.kind] ?? l.kind}
                      {l.reason !== "ENTRY" && l.kind !== "DEPOSIT" && (
                        <Typography variant="caption" className="block">
                          {EXIT_REASON_LABEL[l.reason] ?? l.reason}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">{price(l.price)}</TableCell>
                    <TableCell className="text-end tabular-nums">{l.qty ? qty(l.qty) : "—"}</TableCell>
                    <TableCell className={cn("text-end tabular-nums", pnlTone(l.grossPnl))}>{signed(l.grossPnl, 4)}</TableCell>
                    <TableCell className="text-end tabular-nums">{signed(-Number(l.fee), 4)}</TableCell>
                    <TableCell className="text-end tabular-nums">{signed(-Number(l.slippage), 4)}</TableCell>
                    <TableCell className={cn("text-end tabular-nums", pnlTone(l.balanceDelta))}>{signed(l.balanceDelta, 4)}</TableCell>
                    <TableCell className="text-end tabular-nums">{usdt(l.balanceAfter)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function PositionsTabContent() {
  const overview = usePaperOverview()
  return (
    <div className="space-y-4">
      <PositionsCard />
      <PendingOrdersCard />
      <HistoryCard />
      {overview.data && <PaperSettingsCard settings={overview.data.account.settings} />}
    </div>
  )
}
