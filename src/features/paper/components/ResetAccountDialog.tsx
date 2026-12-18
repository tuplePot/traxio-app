import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { TextInput } from "@/components/inputs/TextInput"
import { resetPaperAccount } from "@/server/paper"

const isAmount = (v: string) => /^\d+(\.\d+)?$/.test(v.trim()) && Number(v) >= 10

/**
 * Reset akun simulasi: semua posisi ditutup, otomasi dihentikan, sesi lama
 * diarsipkan (jurnal tetap ada), saldo baru dimulai. Harus mengetik "RESET".
 */
export function ResetAccountDialog({ defaultBalance }: { defaultBalance: string }) {
  const [open, setOpen] = useState(false)
  const [balance, setBalance] = useState(defaultBalance)
  const [confirm, setConfirm] = useState("")
  const queryClient = useQueryClient()
  const reset = useMutation({
    mutationFn: () => resetPaperAccount({ data: { initialBalance: balance.trim(), confirm: "RESET" } }),
    onSuccess: (r) => {
      toast.success(`Sesi #${r.session} dimulai dengan saldo ${Number(r.balance).toLocaleString("en-US")} USDT`)
      void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("paper") })
      setOpen(false)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Reset gagal"),
  })

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) {
          setConfirm("")
          setBalance(defaultBalance)
        }
      }}
    >
      <AlertDialogTrigger render={<Button variant="outline" size="sm" />}>
        <RotateCcw className="size-3.5" />
        Reset akun
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reset akun paper trading?</AlertDialogTitle>
          <AlertDialogDescription>
            Semua posisi terbuka ditutup di harga sekarang, order limit dibatalkan, dan otomasi dihentikan. Sesi lama diarsipkan —
            riwayat trading-nya tetap bisa dilihat di jurnal (cakupan "semua sesi").
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-3">
          <TextInput
            label="SALDO AWAL BARU (USDT)"
            inputMode="decimal"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
            error={isAmount(balance) ? undefined : "Minimal 10 USDT"}
          />
          <TextInput
            label='KETIK "RESET" UNTUK KONFIRMASI'
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={confirm !== "RESET" || !isAmount(balance) || reset.isPending}
            onClick={() => reset.mutate()}
          >
            {reset.isPending && <Loader2 className="size-4 animate-spin" />}
            Reset
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
