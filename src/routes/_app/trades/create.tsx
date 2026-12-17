import { createFileRoute, useNavigate, Link } from "@tanstack/react-router"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { createTrade } from "@/server/trades"
import { TradeForm } from "@/features/trades/components/TradeForm"
import { ChevronLeft } from "lucide-react"
import { PageHeader, backLinkClass } from "@/components/layout/PageHeader"
import type { TradeInput } from "@/server/trades"

export const Route = createFileRoute("/_app/trades/create")({
  component: CreateTradePage,
})

function CreateTradePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(data: TradeInput) {
    setIsSubmitting(true)
    try {
      await createTrade({ data })
      await queryClient.invalidateQueries({ queryKey: ["trades"] })
      navigate({ to: "/trades" })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 md:gap-6">
      <PageHeader
        leading={
          <Link
            to="/trades"
            aria-label="Kembali ke daftar trade"
            className={backLinkClass}
          >
            <ChevronLeft />
          </Link>
        }
        title="Catat Trade Baru"
        description="Isi detail entry trade kamu"
      />

      <TradeForm
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Catat Trade"
      />
    </div>
  )
}
