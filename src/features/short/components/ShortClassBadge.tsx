import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { SHORT_CLASS_LABEL } from "../engine/types"
import type { ShortClass } from "../engine/types"

const TONE: Record<ShortClass, string> = {
  STRONG_SHORT: "border-transparent bg-[#ea3943] text-white",
  SHORT: "border-[#ea3943]/60 bg-[#ea3943]/10 text-[#ea3943]",
  WAIT: "border-border bg-muted text-muted-foreground",
  AVOID_SHORT: "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  CLOSE_SHORT: "border-[#16c784]/60 bg-[#16c784]/10 text-[#16c784]",
}

export function ShortClassBadge({ value, className }: { value: ShortClass; className?: string }) {
  return (
    <Badge variant="outline" className={cn("font-semibold whitespace-nowrap", TONE[value], className)}>
      {SHORT_CLASS_LABEL[value]}
    </Badge>
  )
}
