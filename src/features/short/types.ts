import type { MarketInterval } from "@/types/market"

export type ActiveTab = "scanner" | "chart"

export interface ShortSearch {
  tab: ActiveTab
  symbol?: string
  interval: MarketInterval
}

export const SHORT_INTERVALS: readonly MarketInterval[] = ["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"]
