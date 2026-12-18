import { useQuery } from "@tanstack/react-query"
import { getPaperJournal } from "@/server/paper"

export type JournalScope = "current" | "all"
export type PaperJournal = Awaited<ReturnType<typeof getPaperJournal>>
export type JournalTrade = PaperJournal["trades"][number]

/** Jurnal trade tertutup (dipakai tab Riwayat dan Analitik — cache bersama). */
export function usePaperJournal(scope: JournalScope) {
  return useQuery({
    queryKey: ["paper-journal", scope],
    queryFn: () => getPaperJournal({ data: { scope } }),
    refetchInterval: 30_000,
  })
}
