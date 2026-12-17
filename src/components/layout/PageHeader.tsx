import type { ReactNode } from "react"
import { buttonVariants } from "@/components/ui/button"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"

/** Kelas untuk `<Link>` tombol kembali di slot `leading` — target sentuh 44px di layar sentuh. */
export const backLinkClass = cn(
  buttonVariants({ variant: "ghost", size: "icon" }),
  "-ms-2 shrink-0 text-muted-foreground hover:text-foreground"
)

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  /** Mis. tombol kembali (`<Link className={backLinkClass}>`). */
  leading?: ReactNode
  /** Tombol aksi di kanan; turun ke baris sendiri di layar sempit. */
  actions?: ReactNode
  className?: string
}

/** Judul halaman yang konsisten di semua ukuran layar. */
export function PageHeader({ title, description, leading, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-3", className)}>
      <div className="flex min-w-0 items-center gap-2">
        {leading}
        <div className="min-w-0">
          <Typography as="h1" size="lg" weight="semibold" className="leading-tight text-balance sm:text-xl">
            {title}
          </Typography>
          {description && (
            <Typography variant="muted" className="mt-0.5 text-pretty">
              {description}
            </Typography>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
