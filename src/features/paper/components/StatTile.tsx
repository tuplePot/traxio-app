import type { ReactNode } from "react"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"

/** Satu angka berlabel (label kecil di atas, nilai di bawah). */
export function StatTile({ label, value, hint, className, valueClassName }: {
  label: string
  value: ReactNode
  hint?: ReactNode
  className?: string
  valueClassName?: string
}) {
  return (
    <div className={cn("min-w-0 rounded-lg border p-3", className)}>
      <Typography variant="caption" className="block truncate tracking-wide uppercase">
        {label}
      </Typography>
      <Typography variant="large" className={cn("mt-1 block truncate tabular-nums", valueClassName)}>
        {value}
      </Typography>
      {hint != null && (
        <Typography variant="caption" className="mt-0.5 block truncate">
          {hint}
        </Typography>
      )}
    </div>
  )
}
