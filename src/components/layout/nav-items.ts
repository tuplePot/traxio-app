import {
  BarChart2,
  BookOpen,
  Bot,
  FlaskConical,
  LayoutDashboard,
  Settings2,
  Star,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

export interface NavItem {
  to: "/dashboard" | "/trades" | "/watchlist" | "/analysis" | "/short" | "/paper" | "/bot" | "/glossary" | "/settings"
  label: string
  icon: LucideIcon
  /** Ditampilkan langsung di tab bar bawah (mobile); sisanya di menu "Lainnya". */
  primary?: boolean
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, primary: true },
  { to: "/trades", label: "Trades", icon: TrendingUp, primary: true },
  { to: "/watchlist", label: "Watchlist", icon: Star, primary: true },
  { to: "/analysis", label: "Analisis", icon: BarChart2, primary: true },
  { to: "/short", label: "Short Selling", icon: TrendingDown },
  { to: "/paper", label: "Paper Trading", icon: FlaskConical },
  { to: "/bot", label: "Bot", icon: Bot },
  { to: "/glossary", label: "Glosarium", icon: BookOpen },
]

export const BOTTOM_NAV_ITEMS: readonly NavItem[] = [
  { to: "/settings", label: "Settings", icon: Settings2 },
]

/** Tujuan yang tidak muat di tab bar — tab "Lainnya" aktif saat salah satunya terbuka. */
export const SECONDARY_NAV_ITEMS: readonly NavItem[] = [
  ...NAV_ITEMS.filter((i) => !i.primary),
  ...BOTTOM_NAV_ITEMS,
]
