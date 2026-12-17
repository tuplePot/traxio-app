import { createFileRoute } from "@tanstack/react-router"
import { useSuspenseQuery } from "@tanstack/react-query"
import { getWatchlistData } from "@/server/watchlist-groups"
import { WatchlistClient } from "@/features/watchlist/components/WatchlistClient"
import { watchlistSearchSchema } from "@/features/watchlist/search"
import { Typography } from "@/components/ui/typography"

const watchlistQueryOptions = () => ({
  queryKey: ["watchlist"],
  queryFn: () => getWatchlistData(),
})

export const Route = createFileRoute("/_app/watchlist")({
  validateSearch: watchlistSearchSchema,
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(watchlistQueryOptions()),
  component: WatchlistPage,
})

function WatchlistPage() {
  const { data } = useSuspenseQuery(watchlistQueryOptions())

  return (
    <div className="flex h-full flex-col">
      {/* Ruang vertikal dipakai untuk chart; judul tetap ada untuk screen reader. */}
      <Typography variant="h1" className="sr-only">
        Market & Watchlist
      </Typography>
      <WatchlistClient initialItems={data.items} initialGroups={data.groups} />
    </div>
  )
}
