import { useCallback, useSyncExternalStore } from "react"

/**
 * Status media query yang reaktif. Hanya untuk memilih *komponen* yang
 * berbeda (mis. bottom sheet vs popover) — untuk tata letak, pakai kelas
 * responsif Tailwind. Saat SSR mengembalikan `false`.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    [query]
  )
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}

/** Layar di bawah breakpoint `sm` Tailwind (640px). */
export const MOBILE_QUERY = "(max-width: 39.99rem)"
