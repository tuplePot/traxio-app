import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { PageHeader } from "@/components/layout/PageHeader"
import { MARKET_INTERVALS } from "@/types/market"
import Content from "@/features/short/Content"
import { PaperBadge } from "@/features/paper/components/PaperBadge"

const searchSchema = z.object({
  tab: z.enum(["scanner", "chart"]).catch("scanner"),
  symbol: z.string().trim().toUpperCase().optional().catch(undefined),
  interval: z.enum(MARKET_INTERVALS).catch("1h"),
})

export const Route = createFileRoute("/_app/short")({
  validateSearch: searchSchema,
  component: ShortPage,
})

function ShortPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 md:space-y-6">
      <PageHeader
        title="Short Selling"
        description="Peluang short USDT-M perpetual dari data publik Bitget. Skor transparan, bukan probabilitas profit."
        actions={<PaperBadge />}
      />
      <Content />
    </div>
  )
}
