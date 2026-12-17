import { createFileRoute } from "@tanstack/react-router"
import Content from "@/features/settings/Content"
import { PageHeader } from "@/components/layout/PageHeader"

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
})

function SettingsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 md:space-y-6">
      <PageHeader
        title="Pengaturan"
        description="Konfigurasi tampilan dan preferensi aplikasi"
      />
      <Content />
    </div>
  )
}
