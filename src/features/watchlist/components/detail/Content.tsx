import type { UseQueryResult } from "@tanstack/react-query"
import { TabsContent } from "@/components/ui/tabs"
import type { MarketSymbol } from "@/features/watchlist/market"
import type { NewsSourceId } from "@/features/news/constants"
import { NewsPanel } from "@/features/news/NewsPanel"
import type { CandleResult } from "@/types/market"
import type { Interval } from "../../types"
import { AnalysisTabContent } from "./AnalysisTabContent"
import { ChartTabContent } from "./ChartTabContent"
import { SignalsTabContent } from "./SignalsTabContent"

interface ContentProps {
  activeItem: MarketSymbol
  interval: Interval
  onIntervalChange: (interval: Interval) => void
  candleQuery: UseQueryResult<CandleResult>
  newsSource: NewsSourceId
}

/**
 * Body per-tab dari WatchlistDetailPanel. Nambah tab baru = tambah satu
 * <TabsContent> di sini + satu <TabsTrigger> di WatchlistDetailPanel —
 * tidak perlu sentuh shell/header.
 */
export function Content({
  activeItem,
  interval,
  onIntervalChange,
  candleQuery,
  newsSource,
}: ContentProps) {
  return (
    <>
      {/* keepMounted: chart tidak di-unmount saat pindah tab, jadi zoom,
          gambar, dan indikator tetap seperti sebelumnya. */}
      <TabsContent value="chart" keepMounted className="h-full">
        <ChartTabContent
          activeItem={activeItem}
          interval={interval}
          onIntervalChange={onIntervalChange}
          candleQuery={candleQuery}
        />
      </TabsContent>
      <TabsContent value="news" className="h-full overflow-y-auto">
        <NewsPanel symbol={activeItem.symbol} source={newsSource} />
      </TabsContent>
      <TabsContent value="analysis" className="h-full overflow-y-auto">
        <AnalysisTabContent activeItem={activeItem} />
      </TabsContent>
      <TabsContent value="signals" className="h-full overflow-y-auto">
        <SignalsTabContent activeItem={activeItem} />
      </TabsContent>
    </>
  )
}
