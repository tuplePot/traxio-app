import { createFileRoute } from "@tanstack/react-router"
import { db } from "@/db"
import { runAutomationTick } from "@/features/paper/server/automation"
import { bitgetMarket } from "@/features/paper/server/market"
import { acquireLease, heartbeat, processMarket } from "@/features/paper/server/service"
import { secretMatches } from "@/lib/secret"

/**
 * Mesin paper trading untuk serverless (Vercel), sebagai cadangan worker.
 * Panggil tiap 1 menit dengan `Authorization: Bearer <CRON_SECRET>`.
 * Hanya REST: stop/TP dicek terhadap harga mark saat dipanggil, ditambah
 * candle 1m untuk jeda sejak pemeriksaan terakhir. Kalau worker sedang aktif
 * (memegang lease), panggilan ini tidak melakukan apa-apa.
 */
export const Route = createFileRoute("/api/cron/paper")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
        if (!secretMatches(token ?? null, process.env.CRON_SECRET)) return new Response("Unauthorized", { status: 401 })
        const logs: string[] = []
        const log = (m: string) => {
          logs.push(m)
          console.log(`[cron paper] ${m}`)
        }
        if (!(await acquireLease(db, "cron", "CRON", 50_000))) return Response.json({ skipped: "worker aktif" })
        let error: string | null = null
        let market = null
        let automation = null
        try {
          market = await processMarket(db, bitgetMarket, new Map(), Date.now(), log)
          automation = await runAutomationTick(db, bitgetMarket, Date.now(), log)
        } catch (e) {
          error = e instanceof Error ? e.message : String(e)
          log(`gagal: ${error}`)
        }
        await heartbeat(db, "CRON", "rest", error)
        return Response.json({ market, automation, logs, error })
      },
    },
  },
})
