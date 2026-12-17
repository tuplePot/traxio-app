import { createFileRoute } from "@tanstack/react-router"
import { useSuspenseQuery } from "@tanstack/react-query"
import { getPortfolio } from "@/server/portfolio"
import { AnalysisClient } from "@/features/analysis/components/AnalysisClient"
import { watchlistDataQueryOptions } from "@/features/analysis/hooks/useQuickWatchlist"

const portfolioQueryOptions = () => ({
  queryKey: ["portfolio"],
  queryFn: () => getPortfolio(),
})

export const Route = createFileRoute("/_app/analysis")({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(portfolioQueryOptions()),
      queryClient.ensureQueryData(watchlistDataQueryOptions()),
    ]),
  component: AnalysisPage,
})

function AnalysisPage() {
  const { data: portfolio } = useSuspenseQuery(portfolioQueryOptions())
  const { data: watchlist } = useSuspenseQuery(watchlistDataQueryOptions())
  return <AnalysisClient initialPortfolio={portfolio} initialWatchlist={watchlist} />
}
