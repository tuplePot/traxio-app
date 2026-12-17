import { Link } from "@tanstack/react-router"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { BOTTOM_NAV_ITEMS, NAV_ITEMS } from "./nav-items"
import type { NavItem } from "./nav-items"

/**
 * `null` = otomatis: ringkas (ikon saja) di tablet, lebar penuh mulai `lg`.
 * Tombol panah mengunci pilihan user (true/false) di semua ukuran.
 */
export type SidebarCollapsed = boolean | null

interface SidebarProps {
  collapsed: SidebarCollapsed
  onToggle: () => void
  isMobileOpen?: boolean
  onMobileClose?: () => void
}

export function Sidebar({
  collapsed,
  onToggle,
  isMobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  return (
    <>
      {/* Desktop / tablet */}
      <aside
        data-slot="app-sidebar"
        data-collapsed={collapsed === null ? "auto" : collapsed}
        className={cn(
          "group/sidebar hidden h-dvh shrink-0 flex-col pt-safe ring-1 ring-foreground/5 transition-[width] duration-300 md:flex",
          collapsed === null && "w-14 xl:w-56",
          collapsed === true && "w-14",
          collapsed === false && "w-56"
        )}
      >
        <DesktopSidebarContent collapsed={collapsed} onToggle={onToggle} />
      </aside>

      {/* Mobile: drawer untuk tujuan sekunder (dibuka dari tab "Lainnya") */}
      <Sheet open={isMobileOpen} onOpenChange={(open) => !open && onMobileClose?.()}>
        <SheetContent side="left" className="w-72 max-w-[85vw] gap-0 p-0 md:hidden">
          <SheetTitle className="flex h-14 items-center px-4">
            <Brand />
          </SheetTitle>
          <SheetDescription className="sr-only">Menu navigasi Traxio</SheetDescription>
          <Separator />
          <nav aria-label="Navigasi utama" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} item={item} onClick={onMobileClose} mobile />
            ))}
          </nav>
          <div className="p-3">
            <Separator className="mb-3" />
            {BOTTOM_NAV_ITEMS.map((item) => (
              <NavLink key={item.to} item={item} onClick={onMobileClose} mobile />
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

function Brand() {
  return (
    <span className="bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text font-sans text-xs font-bold tracking-widest text-transparent dark:from-emerald-400 dark:to-teal-400">
      TRAXIO
    </span>
  )
}

/** Teks yang hanya tampil saat sidebar lebar (mengikuti mode otomatis/manual). */
function labelClass(collapsed: SidebarCollapsed) {
  return collapsed === null ? "hidden xl:inline" : collapsed ? "hidden" : "inline"
}

function DesktopSidebarContent({
  collapsed,
  onToggle,
}: {
  collapsed: SidebarCollapsed
  onToggle: () => void
}) {
  const label = labelClass(collapsed)
  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex h-14 items-center px-4",
          collapsed === null
            ? "justify-center xl:justify-between"
            : collapsed
              ? "justify-center"
              : "justify-between"
        )}
      >
        <span className={label}>
          <Brand />
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onToggle}
          aria-label="Ciutkan / lebarkan sidebar"
          className="shrink-0 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
        >
          {collapsed === null ? (
            <>
              <ChevronRight className="size-4 xl:hidden" />
              <ChevronLeft className="hidden size-4 xl:block" />
            </>
          ) : collapsed ? (
            <ChevronRight className="size-4" />
          ) : (
            <ChevronLeft className="size-4" />
          )}
        </Button>
      </div>

      <Separator />

      <nav
        aria-label="Navigasi utama"
        className={cn("flex flex-1 flex-col gap-1 overflow-y-auto", railPadding(collapsed))}
      >
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} item={item} collapsed={collapsed} />
        ))}
      </nav>

      <div className={railPadding(collapsed)}>
        <Separator className="mb-3" />
        {BOTTOM_NAV_ITEMS.map((item) => (
          <NavLink key={item.to} item={item} collapsed={collapsed} />
        ))}
      </div>
    </div>
  )
}

function NavLink({
  item: { to, label, icon: Icon },
  collapsed = false,
  mobile = false,
  onClick,
}: {
  item: NavItem
  collapsed?: SidebarCollapsed
  mobile?: boolean
  onClick?: () => void
}) {
  const compact = !mobile && collapsed !== false
  return (
    <Link
      to={to}
      onClick={onClick}
      // Tooltip native saat ikon saja (mode ringkas).
      title={compact ? label : undefined}
      activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:bg-muted/60 hover:text-foreground active:bg-muted/80",
        mobile ? "min-h-11" : "min-h-10 pointer-coarse:min-h-11",
        !mobile && collapsed === true && "justify-center px-2",
        !mobile && collapsed === null && "justify-center px-2 xl:justify-start xl:px-3"
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className={mobile ? undefined : labelClass(collapsed)}>{label}</span>
    </Link>
  )
}

/** Rel ikon (56px) pakai padding 8px supaya target ikon 40px, bukan 32px. */
function railPadding(collapsed: SidebarCollapsed) {
  if (collapsed === true) return "p-2"
  if (collapsed === null) return "p-2 xl:p-3"
  return "p-3"
}
