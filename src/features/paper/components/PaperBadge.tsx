import { FlaskConical } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/**
 * Penanda permanen bahwa semua yang tampil adalah SIMULASI. Saldo virtual,
 * tidak ada order nyata ke Bitget, tidak ada API key exchange.
 */
export function PaperBadge({ className }: { className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Badge
            variant="outline"
            className={cn("gap-1 border-amber-500/60 bg-amber-500/10 font-semibold tracking-wide text-amber-600 dark:text-amber-400", className)}
          />
        }
      >
        <FlaskConical className="size-3" />
        PAPER TRADING
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        Simulasi saja: saldo virtual, eksekusi di dalam Traxio memakai harga publik Bitget. Tidak ada order nyata dan tidak
        ada API key exchange yang dipakai.
      </TooltipContent>
    </Tooltip>
  )
}
