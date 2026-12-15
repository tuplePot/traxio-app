import type { ReactNode } from "react"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"

interface InfoRowProps {
  label: string
  className?: string
  children: ReactNode
}

export function InfoRow({ label, className, children }: InfoRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <Typography variant="caption" className="shrink-0">
        {label}
      </Typography>
      <Typography
        as="span"
        size="xs"
        weight="medium"
        className={cn("text-end font-mono", className)}
      >
        {children}
      </Typography>
    </div>
  )
}
