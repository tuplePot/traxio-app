import { useNavigate, useSearch } from "@tanstack/react-router"
import { BarChart3, Bot, BookOpen, FlaskConical, LayoutDashboard, ListOrdered } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ActiveTab } from "./types"
import AnalyticsTabContent from "./detail/AnalyticsTabContent"
import AutomationTabContent from "./detail/AutomationTabContent"
import BacktestTabContent from "./detail/BacktestTabContent"
import JournalTabContent from "./detail/JournalTabContent"
import OverviewTabContent from "./detail/OverviewTabContent"
import PositionsTabContent from "./detail/PositionsTabContent"

/** Dispatcher tab Paper Trading. Tab aktif disimpan di URL. */
export default function Content() {
  const { tab } = useSearch({ from: "/_app/paper" })
  const navigate = useNavigate({ from: "/paper" })

  return (
    <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v as ActiveTab } })}>
      <TabsList
        variant="line"
        className="max-w-full scrollbar-none justify-start overflow-x-auto overflow-y-hidden pb-2 group-data-horizontal/tabs:h-10"
      >
        <TabsTrigger value="overview">
          <LayoutDashboard className="size-3" />
          Ringkasan
        </TabsTrigger>
        <TabsTrigger value="positions">
          <ListOrdered className="size-3" />
          Posisi & Order
        </TabsTrigger>
        <TabsTrigger value="automation">
          <Bot className="size-3" />
          Otomasi
        </TabsTrigger>
        <TabsTrigger value="journal">
          <BookOpen className="size-3" />
          Riwayat Trading
        </TabsTrigger>
        <TabsTrigger value="analytics">
          <BarChart3 className="size-3" />
          Analitik
        </TabsTrigger>
        <TabsTrigger value="backtest">
          <FlaskConical className="size-3" />
          Backtest
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview">
        <OverviewTabContent />
      </TabsContent>
      <TabsContent value="positions">
        <PositionsTabContent />
      </TabsContent>
      <TabsContent value="automation">
        <AutomationTabContent />
      </TabsContent>
      <TabsContent value="journal">
        <JournalTabContent />
      </TabsContent>
      <TabsContent value="analytics">
        <AnalyticsTabContent />
      </TabsContent>
      <TabsContent value="backtest">
        <BacktestTabContent />
      </TabsContent>
    </Tabs>
  )
}
