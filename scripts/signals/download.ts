/**
 * Unduh data riset ke .cache/signals:
 *   bun scripts/signals/download.ts            → crypto harian (sejak 2017) + saham
 *   bun scripts/signals/download.ts --intraday → juga perbarui crypto 15m/5m/1m
 */
import { CRYPTO, IDX_STOCKS, US_STOCKS, downloadCrypto, loadStock } from "./data"

const intraday = process.argv.includes("--intraday")

for (const s of CRYPTO) {
  const daily = await downloadCrypto(s, "1d", Date.UTC(2017, 7, 1))
  console.log(`${s} 1d: ${daily.length} candle sejak ${new Date(daily[0].time).toISOString().slice(0, 10)}`)
  if (intraday) {
    await downloadCrypto(s, "15m", Date.UTC(2020, 0, 1))
    console.log(`${s} 15m diperbarui`)
  }
}
if (intraday)
  for (const s of ["BTC", "ETH", "SOL"]) {
    await downloadCrypto(s, "5m", Date.UTC(2024, 0, 1))
    await downloadCrypto(s, "1m", Date.UTC(2026, 8, 1))
  }

for (const [exchange, list] of [["IDX", IDX_STOCKS], ["US", US_STOCKS]] as const)
  for (const s of list)
    for (const iv of ["1d", "60m"] as const) {
      try {
        const c = await loadStock(s, exchange, iv)
        console.log(`${exchange}:${s} ${iv}: ${c.length} candle sejak ${c[0] ? new Date(c[0].time).toISOString().slice(0, 10) : "-"}`)
      } catch (e) {
        console.log(`${exchange}:${s} ${iv}: GAGAL ${e instanceof Error ? e.message : e}`)
      }
    }
