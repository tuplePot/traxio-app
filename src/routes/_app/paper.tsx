import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"
import { PageHeader } from "@/components/layout/PageHeader"
import Content from "@/features/paper/Content"
import { EngineStatus } from "@/features/paper/components/EngineStatus"
import { PaperBadge } from "@/features/paper/components/PaperBadge"

const searchSchema = z.object({
  tab: z.enum(["overview", "positions", "automation", "journal", "analytics", "backtest"]).catch("overview"),
})

export const Route = createFileRoute("/_app/paper")({
  validateSearch: searchSchema,
  component: PaperPage,
})

function PaperPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 md:space-y-6">
      <PageHeader
        title="Paper Trading"
        description="Simulasi short futures dengan saldo virtual dan harga Bitget. Tidak ada order nyata."
        actions={
          <>
            <EngineStatus />
            <PaperBadge />
          </>
        }
      />
      <Content />
    </div>
  )
}
