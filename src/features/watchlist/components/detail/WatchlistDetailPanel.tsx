import { useState } from "react"
import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { MarketSymbol } from "@/features/watchlist/market"
import { useSettings } from "@/lib/settings-context"
import { formatCandlePrice } from "@/utils/currency"
import { Activity, ArrowDownUp, BarChart2, ChevronDown, Clock, Newspaper, RefreshCw } from "lucide-react"
import type { NewsSourceId } from "@/features/news/constants"
import NewsSourceChoose from "@/features/news/NewsSource.ComboBox"
import { SOURCE_LABELS } from "../../constants"
import { useCandleStream } from "../../hooks/useCandleStream"
import type { ActiveTab, Interval } from "../../types"
import { SymbolLogo } from "../SymbolLogo"
import { TypeBadge } from "../TypeBadge"
import { Content } from "./Content"

interface WatchlistDetailPanelProps {
  activeItem: MarketSymbol
  activeTab: ActiveTab
  onTabChange: (tab: ActiveTab) => void
  interval: Interval
  onIntervalChange: (interval: Interval) => void
  /** Layar < xl: nama simbol jadi tombol untuk membuka daftar market. */
  onOpenMarkets?: () => void
  /** Bintang simpan + menu aksi di samping nama simbol. */
  headerActions?: ReactNode
}

export function WatchlistDetailPanel({
  activeItem,
  activeTab,
  onTabChange,
  interval,
  onIntervalChange,
  onOpenMarkets,
  headerActions,
}: WatchlistDetailPanelProps) {
  const { settings } = useSettings()
  const [newsSource, setNewsSource] = useState<NewsSourceId>("google")

  const { candleQuery, candles, source, sourceSymbol, isRealtime, isIDR } =
    useCandleStream(activeItem, interval)

  const lastCandle = candles.at(-1)
  const showsProxy =
    source !== null &&
    sourceSymbol !== null &&
    source !== "yahoo" &&
    sourceSymbol !== activeItem.symbol

  return (
    <Card className="flex min-h-0 flex-1 flex-col gap-0 py-0">
      <Tabs
        value={activeTab}
        onValueChange={(v) => onTabChange(v as ActiveTab)}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-4 [.border-b]:pb-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <div className="flex shrink-0 items-center gap-1.5">
              <SymbolLogo item={activeItem} />
              {onOpenMarkets && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onOpenMarkets}
                  aria-label={`${activeItem.symbol}, ganti simbol`}
                  aria-haspopup="dialog"
                  className="-ms-2 gap-1 px-2 font-mono text-sm font-semibold xl:hidden"
                >
                  {activeItem.symbol}
                  <ChevronDown className="text-muted-foreground" />
                </Button>
              )}
              <span
                className={
                  onOpenMarkets
                    ? "hidden font-mono text-sm font-semibold xl:inline"
                    : "font-mono text-sm font-semibold"
                }
              >
                {activeItem.symbol}
              </span>
              {activeItem.symbolType && (
                <TypeBadge type={activeItem.symbolType} />
              )}
              {headerActions}
            </div>
            <span className="text-xs text-muted-foreground">·</span>
            <span className="shrink-0 text-xs tracking-widest text-muted-foreground">
              {activeItem.exchange}
            </span>
            {lastCandle && (
              <>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="shrink-0 font-mono text-sm font-semibold">
                  {formatCandlePrice(
                    lastCandle.close,
                    isIDR,
                    settings.currency,
                    settings.usdToIdr
                  )}
                </span>
              </>
            )}
            {source && (
              <Badge
                variant="outline"
                className="hidden shrink-0 text-[10px] sm:inline-flex"
                title={
                  showsProxy
                    ? `Data ${activeItem.exchange}:${activeItem.symbol} diambil dari ${sourceSymbol}`
                    : undefined
                }
              >
                {SOURCE_LABELS[source]}
                {showsProxy && ` · ${sourceSymbol}`}
              </Badge>
            )}
            {activeItem.description && (
              <span className="hidden max-w-40 truncate text-xs text-muted-foreground xl:inline">
                {activeItem.description}
              </span>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
            {isRealtime && activeTab === "chart" && (
              <div className="flex items-center gap-1.5">
                <Clock className="size-3 text-muted-foreground" />
                <span className="text-[10px] tracking-widest text-muted-foreground">
                  REALTIME
                </span>
              </div>
            )}

            {!isRealtime && activeTab === "chart" && candles.length > 0 && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => candleQuery.refetch()}
              >
                <RefreshCw className="size-3" />
                Refresh
              </Button>
            )}

            {activeTab === "news" && (
              <NewsSourceChoose
                value={newsSource}
                onValueChange={setNewsSource}
              />
            )}

            <TabsList variant="line" className="max-sm:order-first max-sm:w-full">
              <TabsTrigger value="chart">
                <BarChart2 className="size-3" />
                Chart
              </TabsTrigger>
              <TabsTrigger value="news">
                <Newspaper className="size-3" />
                News
              </TabsTrigger>
              <TabsTrigger value="analysis">
                <Activity className="size-3" />
                Analysis
              </TabsTrigger>
              <TabsTrigger value="signals">
                <ArrowDownUp className="size-3" />
                Signals
              </TabsTrigger>
            </TabsList>
          </div>
        </CardHeader>

        <CardContent className="min-h-0 flex-1 overflow-hidden p-0">
          <Content
            activeItem={activeItem}
            interval={interval}
            onIntervalChange={onIntervalChange}
            candleQuery={candleQuery}
            newsSource={newsSource}
          />
        </CardContent>
      </Tabs>
    </Card>
  )
}
