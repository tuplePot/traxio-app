import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Typography } from "@/components/ui/typography"
import { signed } from "../format"

/** Histogram distribusi net PnL per trade. Batang merah = bin rugi, hijau = bin untung. */
export function PnlHistogram({ bins, height = 180 }: { bins: { from: number; to: number; count: number }[]; height?: number }) {
  const max = Math.max(1, ...bins.map((b) => b.count))
  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }} role="img" aria-label="Distribusi net PnL per trade">
        {bins.map((b, i) => {
          const mid = (b.from + b.to) / 2
          const tone = mid > 0 ? "bg-[#16c784]/80" : mid < 0 ? "bg-[#ea3943]/80" : "bg-muted-foreground/60"
          return (
            <Tooltip key={i}>
              <TooltipTrigger
                render={<div className="flex h-full min-w-0 flex-1 cursor-default items-end" />}
                aria-label={`${signed(b.from)} sampai ${signed(b.to)}: ${b.count} trade`}
              >
                <div className={`w-full rounded-t-sm ${tone}`} style={{ height: `${Math.max(b.count > 0 ? 3 : 0, (b.count / max) * 100)}%` }} />
              </TooltipTrigger>
              <TooltipContent>
                {signed(b.from)} … {signed(b.to)} USDT · {b.count} trade
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between">
        <Typography variant="caption">{signed(bins[0]?.from)}</Typography>
        <Typography variant="caption">{signed(bins.at(-1)?.to)}</Typography>
      </div>
    </div>
  )
}
