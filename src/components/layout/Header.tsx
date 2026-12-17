import { authClient } from "@/lib/auth-client"
import { useNavigate } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LogOut, Moon, Sun } from "lucide-react"
import { NotificationBell } from "@/features/notifications/NotificationBell"
import { useTheme } from "@/lib/theme-context"
import { detachPushFromAccount } from "@/features/notifications/push-client"

export function Header() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: session } = authClient.useSession()
  const { resolvedMode, setMode } = useTheme()

  const initials = session?.user.name
    ? session.user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "?"

  async function handleLogout() {
    // Selagi sesi masih valid: lepas perangkat ini dari akun supaya alert
    // akun ini tidak lagi masuk ke browser yang sudah logout.
    await detachPushFromAccount()
    await authClient.signOut()
    // Buang cache sesi & data akun ini (sesi di-cache di _app beforeLoad).
    queryClient.clear()
    navigate({ to: "/login" })
  }

  return (
    // pt-safe: di app terpasang (iOS) header digambar di bawah status bar.
    <header className="shrink-0 bg-card pt-safe ring-1 ring-foreground/10">
      <div className="flex h-14 items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2">
          {/* Mobile: brand menggantikan sidebar yang tersembunyi */}
          <span className="bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text font-sans text-sm font-bold tracking-widest text-transparent md:hidden dark:from-emerald-400 dark:to-teal-400">
            TRAXIO
          </span>
          <p className="hidden text-sm font-medium text-muted-foreground md:block">
            {new Date().toLocaleDateString("id-ID", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={
              resolvedMode === "dark"
                ? "Ganti ke mode terang"
                : "Ganti ke mode gelap"
            }
            onClick={() => setMode(resolvedMode === "dark" ? "light" : "dark")}
            className="text-muted-foreground hover:text-foreground"
          >
            {resolvedMode === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </Button>
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Akun"
              className="flex items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:size-11"
            >
              <Avatar className="size-8 cursor-pointer">
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel className="flex flex-col gap-0.5">
                <span className="truncate text-sm font-medium">
                  {session?.user.name}
                </span>
                <span className="truncate text-xs font-normal text-muted-foreground">
                  {session?.user.email}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="gap-2 text-destructive focus:text-destructive"
                onClick={handleLogout}
              >
                <LogOut className="size-4" />
                Keluar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
