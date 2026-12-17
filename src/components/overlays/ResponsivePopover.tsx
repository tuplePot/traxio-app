import type { ReactElement, ReactNode } from "react"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/use-media-query"
import { cn } from "@/lib/utils"

interface ResponsivePopoverProps {
  /** Elemen pemicu (mis. `<Button />`), diteruskan ke `render`. */
  trigger: ReactElement
  /** Isi tombol pemicu. */
  triggerContent: ReactNode
  title: ReactNode
  /** Untuk pembaca layar di mode sheet. */
  description?: ReactNode
  children: ReactNode
  align?: "start" | "center" | "end"
  /** Kelas tambahan untuk popover desktop (mis. lebar). */
  popoverClassName?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/**
 * Popover di layar lebar, bottom sheet di ponsel — isi panjang (form,
 * daftar) tetap nyaman dijangkau jempol dan bisa di-scroll di dalamnya.
 */
export function ResponsivePopover({
  trigger,
  triggerContent,
  title,
  description,
  children,
  align = "end",
  popoverClassName,
  open,
  onOpenChange,
}: ResponsivePopoverProps) {
  const mobile = useMediaQuery(MOBILE_QUERY)

  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger render={trigger}>{triggerContent}</SheetTrigger>
        <SheetContent side="bottom" className="gap-0">
          <SheetHeader className="pe-12">
            <SheetTitle>{title}</SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
          <div className="flex flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4">
            {children}
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={trigger}>{triggerContent}</PopoverTrigger>
      <PopoverContent
        align={align}
        className={cn("gap-3 p-3", popoverClassName)}
      >
        <PopoverTitle>{title}</PopoverTitle>
        {children}
      </PopoverContent>
    </Popover>
  )
}
