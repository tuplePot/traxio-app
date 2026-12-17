import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import { useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { auth } from "@/lib/auth"
import { Sidebar } from "@/components/layout/Sidebar"
import type { SidebarCollapsed } from "@/components/layout/Sidebar"
import { MobileTabBar } from "@/components/layout/MobileTabBar"
import { Header } from "@/components/layout/Header"
import { NavigationProgress } from "@/components/layout/NavigationProgress"
import { SettingsProvider } from "@/lib/settings-context"
import { getSettings } from "@/server/settings"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"
import { NotificationWatcher } from "@/features/notifications/NotificationWatcher"

// Hanya id user — objek sesi lengkap (berisi token) jangan sampai ikut
// ter-dehydrate ke HTML lewat cache react-query.
const getSession = createServerFn().handler(async () => {
  const request = getRequest()
  const session = await auth.api.getSession({ headers: request.headers })
  return session ? { userId: session.user.id } : null
})

export const SESSION_QUERY_KEY = ["session"] as const

export const settingsQueryOptions = () => ({
  queryKey: ["settings"],
  queryFn: () => getSettings(),
  staleTime: 60 * 60 * 1000,
})

export const Route = createFileRoute("/_app")({
  // beforeLoad jalan di SETIAP navigasi. Tanpa cache, tiap klik menu menunggu
  // round-trip server + DB dulu sebelum halaman berpindah.
  beforeLoad: async ({ location, context: { queryClient } }) => {
    const session = await queryClient.fetchQuery({
      queryKey: SESSION_QUERY_KEY,
      queryFn: () => getSession(),
      staleTime: 5 * 60 * 1000,
    })
    if (!session) {
      // Jangan cache "belum login", supaya setelah login langsung lolos.
      queryClient.removeQueries({ queryKey: SESSION_QUERY_KEY })
      throw redirect({ to: "/login", search: { redirect: location.href } })
    }
  },
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(settingsQueryOptions()),
  component: AppLayout,
})

function AppLayout() {
  const { data: settings } = useSuspenseQuery(settingsQueryOptions())
  // null = otomatis (ringkas di tablet, lebar di desktop) sampai user memilih.
  const [collapsed, setCollapsed] = useState<SidebarCollapsed>(null)
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  return (
    <SettingsProvider settings={settings}>
      <TooltipProvider>
        {/* ps/pe-safe: landscape notch. Kolom kanan: header, isi (satu-satunya
            yang scroll), lalu tab bar mobile — tidak ada yang menutupi isi. */}
        <NavigationProgress />
        <div className="flex h-dvh overflow-hidden ps-safe pe-safe">
          <Sidebar
            collapsed={collapsed}
            onToggle={() =>
              setCollapsed((c) =>
                // Dari mode otomatis: balik dari tampilan yang sedang terlihat.
                c === null ? window.matchMedia("(min-width: 80rem)").matches : !c
              )
            }
            isMobileOpen={isMobileOpen}
            onMobileClose={() => setIsMobileOpen(false)}
          />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <Header />
            <main className="flex-1 overflow-y-auto overscroll-y-contain p-3 sm:p-4 md:p-6 md:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <Outlet />
            </main>
            <MobileTabBar onMoreClick={() => setIsMobileOpen(true)} />
          </div>
        </div>
        <NotificationWatcher />
        <Toaster
          position="top-right"
          closeButton
          mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 4rem)" }}
        />
      </TooltipProvider>
    </SettingsProvider>
  )
}
