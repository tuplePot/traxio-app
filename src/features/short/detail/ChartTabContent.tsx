import { useCallback, useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { AlertTriangle, Loader2, RefreshCw, Search, TrendingDown, Wifi, WifiOff } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Typography } from "@/components/ui/typography"
import { TextInput } from "@/components/inputs/TextInput"
import { TradingViewChart } from "@/components/charts/TradingViewChart"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { getShortDetail } from "@/server/short"
import { cn } from "@/lib/utils"
import { OrderDialog } from "@/features/paper/components/OrderDialog"
import { EXIT_REASON_LABEL, dateTime, duration, pnlTone, price, signed } from "@/features/paper/format"
import { OVERLAY_LABEL, buildShortLevels, buildShortMarkers, markerId, mergeLive, upsertLive } from "../chart-view"
import type { Overlay } from "../chart-view"
import { ShortClassBadge } from "../components/ShortClassBadge"
import { ShortSignalPanel } from "../components/ShortSignalPanel"
import { useBitgetStatus, useLiveKline } from "../hooks/useBitgetLive"
import { SHORT_INTERVALS } from "../types"

const DEFAULT_SYMBOL = "BTCUSDT"
const OVERLAYS = Object.keys(OVERLAY_LABEL) as Overlay[]
const TIMEFRAMES = SHORT_INTERVALS.map((i) => ({ value: i, label: i }))
const NO_CANDLES: OHLCV[] = []

/** "btc" / "BTC/USDT" / "btcusdt" → "BTCUSDT". */
function normalizeSymbol(v: string): string {
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, "")
  return s.endsWith("USDT") ? s : `${s}USDT`
}

export default function ChartTabContent() {
  const { symbol: urlSymbol, interval } = useSearch({ from: "/_app/short" })
  const navigate = useNavigate({ from: "/short" })
  const symbol = urlSymbol || DEFAULT_SYMBOL
  const [input, setInput] = useState(symbol)
  const [overlays, setOverlays] = useState<Overlay[]>(OVERLAYS)
  const [live, setLive] = useState<OHLCV[]>([])
  const wsStatus = useBitgetStatus()

  useEffect(() => {
    setInput(symbol)
    setLive([])
  }, [symbol, interval])

  const onCandle = useCallback((c: OHLCV) => setLive((l) => upsertLive(l, c)), [])
  const wsKline = useLiveKline(symbol, interval, onCandle)

  const detail = useQuery({
    queryKey: ["short-detail", symbol, interval],
    queryFn: () => getShortDetail({ data: { symbol, interval } }),
    // Evaluasi hanya berubah saat candle close → muat ulang tepat setelahnya.
    // 1d/1w tidak ada di WS kline: candle berjalan di-poll lewat REST.
    refetchInterval: (q) => {
      if (!wsKline) return 60_000
      const d = q.state.data
      if (!d) return false
      return Math.min(5 * 60_000, Math.max(10_000, d.nextCloseAt - d.serverTime + 3_000))
    },
    staleTime: 5_000,
    retry: 1,
  })
  const d = detail.data

  const candles = useMemo(() => (d ? mergeLive(d.candles, live) : NO_CANDLES), [d, live])
  const show = useMemo(() => new Set(overlays), [overlays])
  const markers = useMemo(
    () => (d ? buildShortMarkers({ signals: d.signals, closes: d.closes, trades: d.trades, positions: d.positions }, interval, show) : []),
    [d, interval, show]
  )
  const levels = useMemo(() => (d ? buildShortLevels(d.active?.plan ?? null, d.positions, show) : []), [d, show])

  const renderMarkerCard = useCallback(
    (id: string) => {
      if (!d) return null
      const sig = d.signals.find((s) => markerId.signal(s.key) === id)
      if (sig)
        return (
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <ShortClassBadge value={sig.classification} />
              <Badge variant="outline">Conf. {sig.confidence}</Badge>
            </div>
            <Typography variant="caption" className="block">
              Candle {dateTime(sig.barTime)}
            </Typography>
            {sig.plan && (
              <Typography variant="small" className="block font-normal tabular-nums">
                Entry {price(sig.plan.entry)} · SL {price(sig.plan.stopLoss)} · TP {sig.plan.takeProfits.map((t) => price(t)).join(" / ")} · RR 1:
                {sig.plan.riskReward.toFixed(2)}
              </Typography>
            )}
            <Typography variant="list" className="my-0 ms-4 [&>li]:mt-0.5">
              {sig.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </Typography>
          </div>
        )
      const close = d.closes.find((c) => markerId.close(c.signalKey, c.barTime) === id)
      if (close)
        return (
          <div className="space-y-1 text-sm">
            <ShortClassBadge value="CLOSE_SHORT" />
            <Typography variant="small" className="block font-normal">
              {close.reason}
            </Typography>
            <Typography variant="caption">
              {dateTime(close.barTime)} · {price(close.price)}
            </Typography>
          </div>
        )
      const trade = d.trades.find((t) => markerId.entry(t.id) === id || markerId.exit(t.id) === id)
      if (trade)
        return (
          <div className="space-y-1 text-sm">
            <Typography variant="small" className="block">
              Trade paper ({trade.mode === "AUTO" ? "otomatis" : "manual"})
            </Typography>
            <Typography variant="caption" className="block tabular-nums">
              {price(trade.entryPrice)} → {price(trade.exitPrice)} · {duration(trade.exitTime - trade.entryTime)}
            </Typography>
            <Typography variant="small" className={cn("block tabular-nums", pnlTone(trade.netPnl))}>
              Net {signed(trade.netPnl, 4)} USDT · {EXIT_REASON_LABEL[trade.exitReason] ?? trade.exitReason}
            </Typography>
          </div>
        )
      return null
    },
    [d]
  )

  const open = (s: string) => {
    const sym = normalizeSymbol(s)
    if (/^[A-Z0-9]{2,30}USDT$/.test(sym)) void navigate({ search: (p) => ({ ...p, symbol: sym }) })
  }
  const setInterval_ = (v: string) => void navigate({ search: (p) => ({ ...p, interval: v as MarketInterval }) })

  const e = d?.evaluation ?? null
  const canPlan = !!e?.plan && (e.classification === "SHORT" || e.classification === "STRONG_SHORT") && (d?.serverTime ?? 0) <= e.expiresAt
  const orderButton = (
    <OrderDialog
      trigger={
        <Button size="sm" variant="destructive" className="w-full sm:w-auto">
          <TrendingDown className="size-3.5" />
          {canPlan ? "Paper short sesuai rencana" : "Paper short manual"}
        </Button>
      }
      defaults={
        canPlan && e.plan
          ? { symbol, interval, stopLoss: e.plan.stopLoss, takeProfits: [...e.plan.takeProfits], signalKey: d?.evaluationKey ?? null }
          : { symbol, interval }
      }
    />
  )

  const overlay = detail.isLoading ? (
    <div className="flex items-center gap-2 text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      <Typography variant="caption" className="tracking-widest">
        Memuat {symbol} · {interval}…
      </Typography>
    </div>
  ) : detail.error ? (
    <div className="flex flex-col items-center gap-2 px-4 text-center">
      <Typography variant="caption" className="text-destructive">
        {detail.error instanceof Error ? detail.error.message : "Gagal memuat"}
      </Typography>
      <Button variant="link" size="sm" onClick={() => detail.refetch()}>
        <RefreshCw className="size-3" />
        Coba lagi
      </Button>
    </div>
  ) : candles.length === 0 ? (
    <Typography variant="caption">Tidak ada candle untuk {symbol}.</Typography>
  ) : null

  const nextClose = d ? d.nextCloseAt - Date.now() : null

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-wrap items-end justify-between gap-3">
          <form
            className="flex items-end gap-2"
            onSubmit={(ev) => {
              ev.preventDefault()
              open(input)
            }}
          >
            <div className="w-40">
              <TextInput label="PAIR (USDT-M)" value={input} onChange={(ev) => setInput(ev.target.value)} autoComplete="off" />
            </div>
            <Button type="submit" variant="outline" size="default" aria-label="Buka pair">
              <Search className="size-3.5" />
              Buka
            </Button>
          </form>
          <ToggleGroup
            aria-label="Lapisan chart"
            multiple
            value={overlays}
            onValueChange={(v) => setOverlays(v as Overlay[])}
            variant="outline"
            size="sm"
            className="flex-wrap"
          >
            {OVERLAYS.map((o) => (
              <ToggleGroupItem key={o} value={o}>
                {OVERLAY_LABEL[o]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardHeader>
      </Card>

      {detail.error && !d && (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Data {symbol} tidak bisa dimuat</AlertTitle>
          <AlertDescription>{detail.error instanceof Error ? detail.error.message : "Koneksi Bitget gagal"}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0 overflow-hidden py-0">
          <CardContent className="p-0">
            <TradingViewChart
              data={candles}
              timeframes={TIMEFRAMES}
              timeframe={interval}
              onTimeframeChange={setInterval_}
              resetKey={`${symbol}:${interval}`}
              overlay={overlay}
              markers={markers}
              levels={levels}
              renderMarkerCard={renderMarkerCard}
              infoBar={
                d ? (
                  <div className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                    <Badge variant="outline" className="gap-1">
                      {wsKline && wsStatus === "open" ? <Wifi className="size-3 text-[#16c784]" /> : <WifiOff className="size-3 text-amber-500" />}
                      {wsKline ? (wsStatus === "open" ? "Live" : "Menyambung…") : "REST tiap 60 dtk"}
                    </Badge>
                    {e && <ShortClassBadge value={e.classification} />}
                    <Typography variant="caption">
                      {d.signals.length} sinyal · {d.closes.length} close · candle berikutnya close {nextClose != null && nextClose > 0 ? `dalam ${duration(nextClose)}` : "sebentar lagi"}
                    </Typography>
                    {detail.isFetching && <Loader2 className="size-3 animate-spin text-muted-foreground" />}
                  </div>
                ) : null
              }
            />
          </CardContent>
        </Card>
        <ShortSignalPanel
          evaluation={e}
          now={d?.serverTime ?? Date.now()}
          market={{
            fundingRate: d?.funding?.fundingRate ?? d?.ticker?.fundingRate ?? null,
            nextFundingTime: d?.funding?.nextFundingTime ?? null,
            openInterest: d?.openInterest ?? null,
            oiChangePct: e?.market.oiChangePct ?? null,
            bookImbalance: d?.bookImbalance ?? null,
          }}
          action={d ? orderButton : undefined}
        />
      </div>
      <Typography variant="caption" className="block">
        Penanda sinyal dihitung ulang dengan urutan yang sama seperti backtest, hanya dari candle yang sudah close — tidak repaint. Semua posisi
        di sini simulasi.
      </Typography>
    </div>
  )
}
