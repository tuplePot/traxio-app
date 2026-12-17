import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

export interface TVSymbol {
  symbol: string
  fullName: string
  description: string
  exchange: string
  type: string
  currencyCode?: string
  /** Id logo TradingView, mis. "apple" atau "crypto/XTVCBTC" — lihat symbolLogoUrl. */
  logoid: string | null
}

interface TVRawSymbol {
  symbol: string
  description: string
  type: string
  exchange?: string
  source_id?: string
  currency_code?: string
  typespecs?: string[]
  logoid?: string
  "base-currency-logoid"?: string
  logo?: { logoid?: string }
}

interface TVResponse {
  symbols_remaining: number
  symbols?: TVRawSymbol[]
}

function stripHtml(str: string): string {
  return str.replace(/<[^>]*>/g, "")
}

function rawLogoid(item: TVRawSymbol): string | null {
  return (
    item.logo?.logoid || item.logoid || item["base-currency-logoid"] || null
  )
}

async function fetchTVSymbols(
  text: string,
  exchange = ""
): Promise<TVRawSymbol[]> {
  const url = new URL("https://symbol-search.tradingview.com/symbol_search/v3/")
  url.searchParams.set("text", text)
  url.searchParams.set("hl", "1")
  url.searchParams.set("exchange", exchange)
  url.searchParams.set("lang", "en")
  url.searchParams.set("search_type", "undefined")
  url.searchParams.set("domain", "production")

  const res = await fetch(url.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9",
      Referer: "https://www.tradingview.com/",
      Origin: "https://www.tradingview.com",
    },
  })

  if (!res.ok) return []

  const json = (await res.json()) as TVResponse
  return json.symbols ?? []
}

export const searchSymbols = createServerFn()
  .validator(z.object({ query: z.string().min(1).max(50) }))
  .handler(async ({ data }): Promise<TVSymbol[]> => {
    const raw = await fetchTVSymbols(data.query)

    return raw.slice(0, 25).map((item) => {
      const exchange = item.source_id ?? item.exchange ?? ""
      return {
        symbol: stripHtml(item.symbol),
        fullName: `${exchange}:${stripHtml(item.symbol)}`,
        description: stripHtml(item.description),
        exchange,
        type: item.type,
        currencyCode: item.currency_code,
        logoid: rawLogoid(item),
      }
    })
  })

/** Logo jarang berubah: cache di memori server, termasuk hasil "tidak ada". */
const logoCache = new Map<string, string | null>()

/** Id logo TradingView untuk satu simbol (`BINANCE:BTCUSDT`), atau null. */
export const getSymbolLogo = createServerFn()
  .validator(
    z.object({
      exchange: z.string().min(1).max(40),
      symbol: z.string().min(1).max(60),
    })
  )
  .handler(async ({ data }): Promise<string | null> => {
    const exchange = data.exchange.toUpperCase()
    const symbol = data.symbol.toUpperCase()
    const key = `${exchange}:${symbol}`
    const cached = logoCache.get(key)
    if (cached !== undefined) return cached

    try {
      let raw = await fetchTVSymbols(symbol, exchange)
      if (raw.length === 0) raw = await fetchTVSymbols(symbol)
      const sameSymbol = raw.filter(
        (r) => stripHtml(r.symbol).toUpperCase() === symbol
      )
      const match =
        sameSymbol.find(
          (r) => (r.source_id ?? r.exchange ?? "").toUpperCase() === exchange
        ) ??
        sameSymbol.find(rawLogoid) ??
        raw.find(rawLogoid)
      const logoid = match ? rawLogoid(match) : null
      logoCache.set(key, logoid)
      return logoid
    } catch {
      // Gagal jaringan: jangan di-cache, coba lagi lain kali.
      return null
    }
  })
