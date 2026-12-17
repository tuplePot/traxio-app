import { Activity, AlertTriangle, Bot } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ago } from "../format"
import { ENGINE_STALE_MS, usePaperOverview } from "../hooks/usePaperOverview"

const AUTO_LABEL = { RUNNING: "Otomasi jalan", PAUSED: "Otomasi dijeda", STOPPED: "Otomasi mati" } as const

/** Status mesin simulasi (worker/cron) + otomasi — selalu terlihat. */
export function EngineStatus() {
  const { data } = usePaperOverview()
  if (!data) return null
  const engine = data.engine
  const alive = !!engine && data.serverTime - engine.lastTickAt < ENGINE_STALE_MS
  const auto = data.automation
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tooltip>
        <TooltipTrigger
          render={
            <Badge variant="outline" className={alive ? "gap-1" : "gap-1 border-amber-500/60 text-amber-600 dark:text-amber-400"} />
          }
        >
          {alive ? <Activity className="size-3 text-[#16c784]" /> : <AlertTriangle className="size-3" />}
          {alive ? `Mesin aktif (${engine!.source === "WORKER" ? "worker" : "cron"})` : "Mesin tidak aktif"}
        </TooltipTrigger>
        <TooltipContent className="max-w-72">
          {alive
            ? `Tick terakhir ${ago(engine!.lastTickAt, data.serverTime)} · feed ${engine!.marketFeed}${engine!.lastError ? ` · error: ${engine!.lastError}` : ""}`
            : "Stop loss, take profit, likuidasi, funding, dan otomasi diproses oleh worker (`bun run bot` / `bun run paper`) atau cron /api/cron/paper. Saat mesin mati, posisi dikejar dari candle 1 menit begitu mesin hidup lagi."}
        </TooltipContent>
      </Tooltip>
      <Badge variant="outline" className="gap-1">
        <Bot className="size-3" />
        {AUTO_LABEL[auto.status]}
      </Badge>
    </div>
  )
}
