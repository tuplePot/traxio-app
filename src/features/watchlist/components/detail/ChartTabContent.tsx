import { TradingViewChart } from "@/components/charts/TradingViewChart"
import { Button } from "@/components/ui/button"
import type { MarketSymbol } from "@/features/watchlist/market"
import { useChartSignals } from "@/features/signals/hooks/useChartSignals"
import { Loader2, RefreshCw } from "lucide-react"
import type { UseQueryResult } from "@tanstack/react-query"
import type { CandleResult } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { useMemo } from "react"
import { CHART_BARS, INTERVALS, INTERVAL_LABELS } from "../../constants"
import type { Interval } from "../../types"

interface ChartTabContentProps {
  activeItem: MarketSymbol
  interval: Interval
  onIntervalChange: (interval: Interval) => void
  candleQuery: UseQueryResult<CandleResult>
}

const NO_CANDLES: OHLCV[] = []
const TIMEFRAMES = INTERVALS.map((iv) => ({ value: iv, label: INTERVAL_LABELS[iv] }))

export function ChartTabContent({
  activeItem,
  interval,
  onIntervalChange,
  candleQuery,
}: ChartTabContentProps) {
  const candles = candleQuery.data?.candles ?? NO_CANDLES
  const visibleCandles = useMemo(() => candles.slice(-CHART_BARS), [candles])
  const signals = useChartSignals({
    item: activeItem,
    interval,
    candles,
    source: candleQuery.data?.source ?? null,
  })

  const overlay = candleQuery.isLoading ? (
    <div className="flex items-center gap-2 text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      <span className="text-xs tracking-widest">
        Loading {activeItem.symbol}...
      </span>
    </div>
  ) : candles.length === 0 ? (
    <div className="flex flex-col items-center gap-3">
      <p className="text-xs text-muted-foreground">
        {candleQuery.data?.source === null
          ? `Tidak ada sumber data ${interval} untuk ${activeItem.exchange}:${activeItem.symbol}. Coba timeframe lain.`
          : `Tidak ada data untuk ${activeItem.symbol} · ${interval}`}
      </p>
      <Button variant="link" size="sm" onClick={() => candleQuery.refetch()}>
        <RefreshCw className="size-3" />
        Coba lagi
      </Button>
    </div>
  ) : null

  return (
    <div className="h-full">
      <TradingViewChart
        data={visibleCandles}
        {...signals}
        timeframes={TIMEFRAMES}
        timeframe={interval}
        onTimeframeChange={(v) => onIntervalChange(v as Interval)}
        // reset drawing + zoom saat simbol / timeframe berganti
        resetKey={`${activeItem.exchange}:${activeItem.symbol}:${interval}`}
        overlay={overlay}
      />
    </div>
  )
}
