import { createFileRoute } from "@tanstack/react-router"
import Content from "@/features/bot/Content"
import { PageHeader } from "@/components/layout/PageHeader"

export const Route = createFileRoute("/_app/bot")({
  component: BotPage,
})

function BotPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 md:space-y-6">
      <PageHeader
        title="Bot Paper Trading"
        description="Strategi tren 4H + pullback, LONG saja, 1x, dicek otomatis tiap 4 jam (simulasi)"
      />
      <Content />
    </div>
  )
}
