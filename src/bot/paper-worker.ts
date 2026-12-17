/**
 * Mesin PAPER TRADING saja (tanpa bot AI/Telegram):
 *   bun run paper
 * Memproses SL/TP/trailing/likuidasi/funding posisi simulasi dan otomasi
 * short. Tidak pernah mengirim order ke Bitget — hanya membaca data publik.
 */
import { startPaperEngine } from "@/features/paper/server/runner"

startPaperEngine((m) => console.log(`[paper ${new Date().toISOString()}] ${m}`)).catch((e) => {
  console.error(e)
  process.exit(1)
})
