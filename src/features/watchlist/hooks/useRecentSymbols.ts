import { useCallback, useSyncExternalStore } from "react"
import { symbolKey } from "../market"
import type { MarketSymbol } from "../market"

const STORAGE_KEY = "traxio:recent-symbols"
const MAX = 12
const EVENT = "traxio:recent-symbols"
const EMPTY: MarketSymbol[] = []

let cachedRaw: string | null = null
let cachedList: MarketSymbol[] = EMPTY

function read(): MarketSymbol[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return EMPTY
  }
  if (raw === cachedRaw) return cachedList
  cachedRaw = raw
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : []
    cachedList = Array.isArray(parsed)
      ? parsed.filter(
          (s): s is MarketSymbol =>
            typeof s === "object" && s !== null && typeof s.symbol === "string" && typeof s.exchange === "string"
        )
      : EMPTY
  } catch {
    cachedList = EMPTY
  }
  return cachedList
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange)
  window.addEventListener(EVENT, onChange)
  return () => {
    window.removeEventListener("storage", onChange)
    window.removeEventListener(EVENT, onChange)
  }
}

/**
 * Simbol yang terakhir dibuka (tersimpan di browser ini saja, bukan di akun).
 * Juga jadi sumber nama & tipe simbol yang dibuka tanpa disimpan ke watchlist.
 */
export function useRecentSymbols() {
  const recent = useSyncExternalStore(subscribe, read, () => EMPTY)

  const remember = useCallback((sym: MarketSymbol) => {
    const key = symbolKey(sym)
    const entry: MarketSymbol = {
      symbol: sym.symbol,
      exchange: sym.exchange,
      description: sym.description,
      symbolType: sym.symbolType,
    }
    const next = [entry, ...read().filter((s) => symbolKey(s) !== key)].slice(0, MAX)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      return
    }
    window.dispatchEvent(new Event(EVENT))
  }, [])

  const clear = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      return
    }
    window.dispatchEvent(new Event(EVENT))
  }, [])

  return { recent, remember, clear }
}
