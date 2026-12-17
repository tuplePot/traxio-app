import { createFileRoute } from "@tanstack/react-router"
import { PageHeader } from "@/components/layout/PageHeader"
import { GlossaryContent } from "@/features/glossary/GlossaryContent"

export const Route = createFileRoute("/_app/glossary")({
  component: GlossaryPage,
})

function GlossaryPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 md:space-y-6">
      <PageHeader
        title="Glosarium"
        description="Penjelasan istilah teknis yang muncul di Traxio: indikator, sinyal, dan istilah trading."
      />
      <GlossaryContent />
    </div>
  )
}
