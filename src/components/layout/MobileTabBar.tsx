import { Link, useRouterState } from "@tanstack/react-router"
import { Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { NAV_ITEMS, SECONDARY_NAV_ITEMS } from "./nav-items"

interface MobileTabBarProps {
  onMoreClick: () => void
}

const tabClass =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium text-muted-foreground transition-colors select-none active:bg-muted/60"

/**
 * Tab bar bawah ala aplikasi native (hanya < md). Bagian dari kolom flex
 * layout — bukan `fixed` — jadi tidak pernah menutupi isi halaman.
 */
export function MobileTabBar({ onMoreClick }: MobileTabBarProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const moreActive = SECONDARY_NAV_ITEMS.some((i) => pathname.startsWith(i.to))

  return (
    <nav
      aria-label="Navigasi utama"
      className="flex shrink-0 border-t bg-card/90 pb-safe backdrop-blur-xl md:hidden"
    >
      {NAV_ITEMS.filter((i) => i.primary).map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          className={tabClass}
          activeProps={{ className: "text-primary", "aria-current": "page" }}
        >
          {({ isActive }) => (
            <>
              <span
                className={cn(
                  "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                  isActive && "bg-primary/15"
                )}
              >
                <Icon className="size-5" strokeWidth={isActive ? 2.25 : 1.75} />
              </span>
              <span className={cn(isActive && "font-semibold")}>{label}</span>
            </>
          )}
        </Link>
      ))}
      <Button
        variant="ghost"
        onClick={onMoreClick}
        aria-haspopup="dialog"
        className={cn(
          tabClass,
          "h-auto rounded-none border-0 hover:bg-transparent pointer-coarse:h-auto pointer-coarse:px-1",
          moreActive && "text-primary"
        )}
      >
        <span
          className={cn(
            "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
            moreActive && "bg-primary/15"
          )}
        >
          <Menu className="size-5" strokeWidth={moreActive ? 2.25 : 1.75} />
        </span>
        <span className={cn(moreActive && "font-semibold")}>Lainnya</span>
      </Button>
    </nav>
  )
}
