import { useRouterState } from "@tanstack/react-router"
import { cn } from "@/lib/utils"

/**
 * Garis tipis di atas konten selama router memuat halaman berikutnya, supaya
 * klik menu langsung terasa merespons meski data masih diambil.
 */
export function NavigationProgress() {
  const pending = useRouterState({ select: (s) => s.status === "pending" })

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden transition-opacity duration-200",
        pending ? "opacity-100 delay-100" : "opacity-0"
      )}
    >
      <div className="h-full w-1/3 animate-[nav-progress_1s_ease-in-out_infinite] bg-primary motion-reduce:animate-none motion-reduce:w-full" />
    </div>
  )
}
