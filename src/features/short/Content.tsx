import { useNavigate, useSearch } from "@tanstack/react-router"
import { CandlestickChart, ListFilter } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ActiveTab } from "./types"
import ChartTabContent from "./detail/ChartTabContent"
import ScannerTabContent from "./detail/ScannerTabContent"

/** Dispatcher tab halaman Short Selling. Tab aktif disimpan di URL. */
export default function Content() {
  const { tab } = useSearch({ from: "/_app/short" })
  const navigate = useNavigate({ from: "/short" })

  return (
    <Tabs value={tab} onValueChange={(v) => navigate({ search: (s) => ({ ...s, tab: v as ActiveTab }) })}>
      <TabsList
        variant="line"
        className="max-w-full scrollbar-none justify-start overflow-x-auto overflow-y-hidden pb-2 group-data-horizontal/tabs:h-10"
      >
        <TabsTrigger value="scanner">
          <ListFilter className="size-3" />
          Scanner
        </TabsTrigger>
        <TabsTrigger value="chart">
          <CandlestickChart className="size-3" />
          Chart & Sinyal
        </TabsTrigger>
      </TabsList>
      <TabsContent value="scanner">
        <ScannerTabContent />
      </TabsContent>
      <TabsContent value="chart">
        <ChartTabContent />
      </TabsContent>
    </Tabs>
  )
}
