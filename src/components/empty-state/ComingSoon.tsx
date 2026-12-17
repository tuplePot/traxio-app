import { Construction } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { EmptyState } from "./index"

/** Placeholder untuk tab yang belum selesai dibangun. */
export function ComingSoon({ title, description }: { title: string; description?: string }) {
  return (
    <Card>
      <CardContent>
        <EmptyState icon={<Construction />} title={`${title} — segera hadir`} description={description ?? "Fitur ini sedang dikerjakan."} />
      </CardContent>
    </Card>
  )
}
