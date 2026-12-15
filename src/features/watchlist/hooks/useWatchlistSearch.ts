import {
  useLocation,
  useNavigate,
  useRouter,
  useSearch,
} from "@tanstack/react-router"
import { watchlistSearchSchema } from "../search"
import type { WatchlistSearch } from "../search"

const PATH = "/watchlist"

/** Baca & ubah state watchlist (grup, item, tab, timeframe) di URL. */
export function useWatchlistSearch() {
  const router = useRouter()
  const navigate = useNavigate()

  // useSearch baru berubah setelah beforeLoad `_app` (cek session ke server)
  // selesai. Location sudah berubah sejak navigasi dimulai, jadi klik simbol
  // terasa instan. Saat pindah ke halaman lain, pakai nilai terakhir.
  const committed = useSearch({ from: "/_app/watchlist" })
  const pending = useLocation({
    select: (l) => (l.pathname === PATH ? l.search : null),
  })
  const search = pending ? watchlistSearchSchema.parse(pending) : committed

  function updateSearch(updater: (prev: WatchlistSearch) => WatchlistSearch) {
    // Aksi async (tambah/hapus simbol) bisa selesai setelah user pindah
    // halaman — jangan tarik dia balik ke watchlist.
    if (router.state.location.pathname !== PATH) return
    void navigate({
      from: PATH,
      to: PATH,
      search: updater,
      replace: true,
      resetScroll: false,
    })
  }

  return { search, updateSearch }
}
