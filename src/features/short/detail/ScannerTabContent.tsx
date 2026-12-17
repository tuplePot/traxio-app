import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { AlertTriangle, ArrowDown, ArrowUp, Minus, RefreshCw, Search, Wifi, WifiOff } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SelectItem } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Typography } from "@/components/ui/typography"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import { EmptyState } from "@/components/empty-state"
import { cn } from "@/lib/utils"
import type { MarketInterval } from "@/types/market"
import { getShortScanner } from "@/server/short"
import { ago, compact, dateTime, pct, pnlTone, price } from "@/features/paper/format"
import type { ScannerRow } from "../server/scan"
import { ShortClassBadge } from "../components/ShortClassBadge"
import { useBitgetStatus, useLivePrices } from "../hooks/useBitgetLive"
import { SHORT_INTERVALS } from "../types"
import type { Direction } from "../engine/types"

type SortKey = "confidence" | "rr" | "volume" | "change" | "volatility" | "funding" | "pair" | "momentum"
type ClassFilter = "all" | "entry" | "strong" | "avoid" | "close"

const SORTS: { value: SortKey; label: string }[] = [
  { value: "confidence", label: "Confidence" },
  { value: "rr", label: "Risk-reward" },
  { value: "momentum", label: "Momentum bearish" },
  { value: "volume", label: "Volume 24j" },
  { value: "change", label: "Perubahan 24j" },
  { value: "volatility", label: "Volatilitas (ATR%)" },
  { value: "funding", label: "Funding" },
  { value: "pair", label: "Pair (A–Z)" },
]
const CLASS_FILTERS: { value: ClassFilter; label: string }[] = [
  { value: "all", label: "Semua status" },
  { value: "entry", label: "SHORT & STRONG SHORT" },
  { value: "strong", label: "STRONG SHORT saja" },
  { value: "avoid", label: "AVOID SHORT" },
  { value: "close", label: "CLOSE SHORT" },
]
const MIN_CONF = ["0", "50", "60", "70", "75", "80", "90"]
const MIN_RR = ["0", "1", "1.5", "2", "2.5", "3"]
const UNIVERSE = ["20", "30", "45", "60"]

function DirIcon({ dir }: { dir: Direction | null }) {
  if (dir === "BEARISH") return <ArrowDown className="size-3.5 text-[#ea3943]" aria-label="Bearish" />
  if (dir === "BULLISH") return <ArrowUp className="size-3.5 text-[#16c784]" aria-label="Bullish" />
  return <Minus className="size-3.5 text-muted-foreground" aria-label="Netral" />
}

function sortValue(r: ScannerRow, k: SortKey): number | string {
  switch (k) {
    case "confidence":
      return r.confidence
    case "rr":
      return r.plan?.riskReward ?? -1
    case "momentum":
      return r.bearishMomentum
    case "volume":
      return r.turnover24h
    case "change":
      return r.change24hPct
    case "volatility":
      return r.atrPct
    case "funding":
      return r.fundingRate
    case "pair":
      return r.symbol
  }
}

export default function ScannerTabContent() {
  const { interval } = useSearch({ from: "/_app/short" })
  const navigate = useNavigate({ from: "/short" })
  const [universe, setUniverse] = useState("30")
  const [classFilter, setClassFilter] = useState<ClassFilter>("all")
  const [minConf, setMinConf] = useState("0")
  const [minRr, setMinRr] = useState("0")
  const [sort, setSort] = useState<SortKey>("confidence")
  const [query, setQuery] = useState("")
  const wsStatus = useBitgetStatus()

  const scan = useQuery({
    queryKey: ["short-scanner", interval, universe],
    queryFn: () => getShortScanner({ data: { interval, universe: Number(universe) } }),
    refetchInterval: 15_000,
    staleTime: 10_000,
  })

  const rows = useMemo(() => {
    const q = query.trim().toUpperCase()
    const list = (scan.data?.rows ?? []).filter((r) => {
      if (q && !r.symbol.includes(q)) return false
      if (r.confidence < Number(minConf)) return false
      if (Number(minRr) > 0 && (r.plan?.riskReward ?? 0) < Number(minRr)) return false
      if (classFilter === "entry" && r.classification !== "SHORT" && r.classification !== "STRONG_SHORT") return false
      if (classFilter === "strong" && r.classification !== "STRONG_SHORT") return false
      if (classFilter === "avoid" && r.classification !== "AVOID_SHORT") return false
      if (classFilter === "close" && r.classification !== "CLOSE_SHORT") return false
      return true
    })
    return list.sort((a, b) => {
      const va = sortValue(a, sort)
      const vb = sortValue(b, sort)
      if (typeof va === "string" || typeof vb === "string") return String(va).localeCompare(String(vb))
      return vb - va
    })
  }, [scan.data, query, minConf, minRr, classFilter, sort])

  const live = useLivePrices(rows.slice(0, 40).map((r) => r.symbol))
  const counts = useMemo(() => {
    const c = { STRONG_SHORT: 0, SHORT: 0, AVOID_SHORT: 0, CLOSE_SHORT: 0, WAIT: 0 }
    for (const r of scan.data?.rows ?? []) c[r.classification]++
    return c
  }, [scan.data])

  const open = (symbol: string) => navigate({ search: (s) => ({ ...s, tab: "chart" as const, symbol }) })
  const now = Date.now()

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Scanner short</CardTitle>
              <CardDescription>
                Pair USDT-M paling likuid di Bitget. Status dihitung dari candle yang sudah close, jadi tidak berubah di
                tengah candle.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="gap-1">
                {wsStatus === "open" ? <Wifi className="size-3 text-[#16c784]" /> : <WifiOff className="size-3 text-amber-500" />}
                {wsStatus === "open" ? "Live" : wsStatus === "idle" ? "REST" : "Menyambung…"}
              </Badge>
              <Button variant="outline" size="sm" onClick={() => scan.refetch()} disabled={scan.isFetching}>
                <RefreshCw className={cn("size-3.5", scan.isFetching && "animate-spin")} />
                Refresh
              </Button>
            </div>
          </div>
          <ToggleGroup
            aria-label="Timeframe"
            value={[interval]}
            onValueChange={(v) => v[0] && navigate({ search: (s) => ({ ...s, interval: v[0] as MarketInterval }) })}
            variant="outline"
            size="sm"
            className="flex-wrap"
          >
            {SHORT_INTERVALS.map((i) => (
              <ToggleGroupItem key={i} value={i} aria-label={`Timeframe ${i}`}>
                {i}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <TextInput
              label="CARI PAIR"
              placeholder="BTC, SOL…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
            />
            <SelectInput label="STATUS" value={classFilter} onValueChange={(v) => v && setClassFilter(v as ClassFilter)} items={CLASS_FILTERS}>
              {CLASS_FILTERS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
            <SelectInput
              label="CONFIDENCE MIN."
              value={minConf}
              onValueChange={(v) => v && setMinConf(v)}
              items={MIN_CONF.map((v) => ({ value: v, label: v === "0" ? "Semua" : `≥ ${v}` }))}
            >
              {MIN_CONF.map((v) => (
                <SelectItem key={v} value={v}>
                  {v === "0" ? "Semua" : `≥ ${v}`}
                </SelectItem>
              ))}
            </SelectInput>
            <SelectInput
              label="RR MIN."
              value={minRr}
              onValueChange={(v) => v && setMinRr(v)}
              items={MIN_RR.map((v) => ({ value: v, label: v === "0" ? "Semua" : `≥ 1:${v}` }))}
            >
              {MIN_RR.map((v) => (
                <SelectItem key={v} value={v}>
                  {v === "0" ? "Semua" : `≥ 1:${v}`}
                </SelectItem>
              ))}
            </SelectInput>
            <SelectInput label="URUTKAN" value={sort} onValueChange={(v) => v && setSort(v as SortKey)} items={SORTS}>
              {SORTS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectInput>
            <SelectInput
              label="JUMLAH PAIR"
              value={universe}
              onValueChange={(v) => v && setUniverse(v)}
              items={UNIVERSE.map((v) => ({ value: v, label: `Top ${v}` }))}
            >
              {UNIVERSE.map((v) => (
                <SelectItem key={v} value={v}>
                  Top {v}
                </SelectItem>
              ))}
            </SelectInput>
          </div>
          {scan.data && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{counts.STRONG_SHORT} STRONG SHORT</Badge>
              <Badge variant="outline">{counts.SHORT} SHORT</Badge>
              <Badge variant="outline">{counts.CLOSE_SHORT} CLOSE SHORT</Badge>
              <Badge variant="outline">{counts.AVOID_SHORT} AVOID</Badge>
              <Badge variant="outline">{counts.WAIT} WAIT</Badge>
              <Typography variant="caption">
                Dipindai {ago(scan.data.scannedAt, now)} · candle {interval} berikutnya close {dateTime(scan.data.nextCloseAt)}
              </Typography>
            </div>
          )}
        </CardHeader>
        <CardContent className="px-0">
          {scan.error ? (
            <div className="px-4">
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>Data Bitget tidak bisa dimuat</AlertTitle>
                <AlertDescription>{scan.error instanceof Error ? scan.error.message : "Koneksi gagal"} — coba lagi sebentar.</AlertDescription>
              </Alert>
            </div>
          ) : scan.isLoading ? (
            <div className="space-y-2 px-4" aria-busy>
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-9 animate-pulse rounded-md bg-muted" />
              ))}
              <Typography variant="caption">Menghitung sinyal untuk setiap pair… (±10 detik pada muatan pertama)</Typography>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState icon={<Search />} title="Tidak ada pair yang cocok" description="Longgarkan filter confidence, RR, atau status." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky start-0 z-10 bg-card">Pair</TableHead>
                    <TableHead className="text-end">Harga</TableHead>
                    <TableHead className="text-end">24j</TableHead>
                    <TableHead>Tren / HTF</TableHead>
                    <TableHead className="text-end">Momentum ↓</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-end">Confidence</TableHead>
                    <TableHead className="text-end">Entry</TableHead>
                    <TableHead className="text-end">Stop loss</TableHead>
                    <TableHead className="text-end">TP1 / TP2 / TP3</TableHead>
                    <TableHead className="text-end">RR</TableHead>
                    <TableHead className="text-end">Volume 24j</TableHead>
                    <TableHead className="text-end">Funding</TableHead>
                    <TableHead className="text-end">ATR%</TableHead>
                    <TableHead>TF</TableHead>
                    <TableHead>Update</TableHead>
                    <TableHead>Kedaluwarsa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const lp = live.get(r.symbol)
                    const px = lp?.last ?? r.price
                    const expired = r.expiresAt > 0 && now > r.expiresAt
                    return (
                      <TableRow
                        key={r.symbol}
                        className="cursor-pointer"
                        onClick={() => open(r.symbol)}
                        tabIndex={0}
                        onKeyDown={(e) => e.key === "Enter" && open(r.symbol)}
                      >
                        <TableCell className="sticky start-0 z-10 bg-card font-medium">
                          <div className="flex items-center gap-1.5">
                            {r.baseCoin}
                            <span className="text-muted-foreground">/USDT</span>
                            {r.stale && (
                              <Badge variant="outline" className="text-amber-500">
                                basi
                              </Badge>
                            )}
                          </div>
                          {r.error && <Typography variant="caption" className="text-destructive">{r.error}</Typography>}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{price(px)}</TableCell>
                        <TableCell className={cn("text-end tabular-nums", pnlTone(r.change24hPct))}>{pct(r.change24hPct, 2, true)}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <DirIcon dir={r.trend} />
                            <span className="text-muted-foreground">/</span>
                            <DirIcon dir={r.htfDirection} />
                          </div>
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{r.bearishMomentum}</TableCell>
                        <TableCell>
                          <ShortClassBadge value={r.classification} />
                        </TableCell>
                        <TableCell className="text-end font-medium tabular-nums">{r.confidence}</TableCell>
                        <TableCell className="text-end tabular-nums">
                          {r.plan ? `${price(r.plan.entryLow)}–${price(r.plan.entryHigh)}` : "—"}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{r.plan ? price(r.plan.stopLoss) : "—"}</TableCell>
                        <TableCell className="text-end tabular-nums whitespace-nowrap">
                          {r.plan ? r.plan.takeProfits.map((t) => price(t)).join(" / ") : "—"}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{r.plan ? `1:${r.plan.riskReward.toFixed(2)}` : "—"}</TableCell>
                        <TableCell className="text-end tabular-nums">{compact(r.turnover24h)}</TableCell>
                        <TableCell className={cn("text-end tabular-nums", r.fundingRate < 0 && "text-amber-500")}>
                          {pct(r.fundingRate * 100, 4)}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">{pct(r.atrPct, 2)}</TableCell>
                        <TableCell>{interval}</TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{dateTime(r.generatedAt)}</TableCell>
                        <TableCell className={cn("whitespace-nowrap", expired ? "text-muted-foreground line-through" : "")}>
                          {r.plan ? dateTime(r.expiresAt) : "—"}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {scan.data && scan.data.errors > 0 && (
            <Typography variant="caption" className="block px-4 pt-2">
              {scan.data.errors} pair gagal dimuat (ditandai merah) — data hilang tidak diisi tebakan.
            </Typography>
          )}
        </CardContent>
      </Card>
      <Typography variant="caption" className="block">
        Confidence adalah jumlah poin bukti dari 7 kelompok independen (maks 100), bukan peluang menang. Entry hanya berlaku
        sampai waktu kedaluwarsa; sesudahnya sinyal tidak dipakai untuk membuka posisi.
      </Typography>
    </div>
  )
}
