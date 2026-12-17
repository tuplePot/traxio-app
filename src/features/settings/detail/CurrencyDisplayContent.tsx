import { useState } from "react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useSettings } from "@/lib/settings-context"
import { formatNumber } from "@/utils/currency"
import { Check, RefreshCw, DollarSign, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { TextInput } from "@/components/inputs/TextInput"

export default function CurrencyDisplayContent() {
  const { settings, update } = useSettings()
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [customRate, setCustomRate] = useState(
    settings.customUsdToIdr > 0 ? String(settings.customUsdToIdr) : ""
  )
  const [saved, setSaved] = useState(false)

  async function handleSaveCurrency(currency: "USD" | "IDR") {
    setSaving(true)
    try {
      await update({ currency })
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveRate() {
    setSaving(true)
    try {
      const parsed = parseInt(customRate, 10)
      await update({
        customUsdToIdr: isNaN(parsed) || parsed <= 0 ? 0 : parsed,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  async function handleRefreshRate() {
    setRefreshing(true)
    try {
      setCustomRate("")
      await update({ customUsdToIdr: 0 })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Currency setting */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <DollarSign className="size-4 text-primary" />
            Mata Uang Tampilan
          </CardTitle>
          <CardDescription>
            Pilih mata uang yang digunakan untuk menampilkan harga di seluruh
            aplikasi
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {(["USD", "IDR"] as const).map((cur) => (
              <Button
                key={cur}
                variant="outline"
                disabled={saving}
                aria-pressed={settings.currency === cur}
                onClick={() => handleSaveCurrency(cur)}
                className={cn(
                  "relative h-auto flex-col items-start gap-1 rounded-xl p-4 text-start whitespace-normal pointer-coarse:h-auto pointer-coarse:p-4",
                  settings.currency === cur
                    ? "border-primary bg-primary/10 hover:bg-primary/15 dark:border-primary dark:bg-primary/10"
                    : "hover:border-foreground/30 hover:bg-muted/40"
                )}
              >
                {settings.currency === cur && (
                  <span className="absolute top-3 right-3 flex size-5 items-center justify-center rounded-full bg-primary">
                    <Check className="size-3 text-primary-foreground" />
                  </span>
                )}
                <span className="font-mono text-xl font-bold">
                  {cur === "USD" ? "$" : "Rp"}
                </span>
                <span className="text-sm font-semibold">{cur}</span>
                <span className="text-xs text-muted-foreground">
                  {cur === "USD" ? "Dolar Amerika" : "Rupiah Indonesia"}
                </span>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Exchange rate setting — only relevant when IDR */}
      {settings.currency === "IDR" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Kurs USD → IDR</CardTitle>
            <CardDescription>
              Kurs digunakan untuk mengkonversi harga dari USD ke Rupiah. Kurs
              otomatis diperbarui dari internet setiap sesi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Current rate display */}
            <div className="rounded-lg bg-muted/40 px-4 py-3">
              <p className="mb-1 text-[10px] tracking-widest text-muted-foreground uppercase">
                {settings.customUsdToIdr > 0 ? "Kurs Custom" : "Kurs Live"}
              </p>
              <p className="font-mono text-xl font-bold break-words tabular-nums sm:text-2xl">
                Rp {formatNumber(settings.usdToIdr)}
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  / 1 USD
                </span>
              </p>
            </div>

            {/* Custom rate input */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <TextInput
                  id="custom-usd-idr"
                  label="Override kurs manual, Rp per 1 USD (kosongkan untuk kurs otomatis)"
                  type="number"
                  inputMode="numeric"
                  enterKeyHint="done"
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  placeholder={String(settings.usdToIdr)}
                  min={1}
                />
              </div>
              <Button
                onClick={handleSaveRate}
                disabled={saving}
                className={cn(
                  "max-sm:w-full",
                  saved &&
                    "bg-green-500/10 text-green-500 hover:bg-green-500/15"
                )}
              >
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : saved ? (
                  <Check className="size-3.5" />
                ) : null}
                {saved ? "Tersimpan" : "Simpan"}
              </Button>
            </div>

            {/* Refresh live rate */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRefreshRate}
              disabled={refreshing}
              className="-ms-2 text-xs text-muted-foreground"
            >
              {refreshing ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <RefreshCw className="size-3" />
              )}
              Ambil kurs terbaru dari internet
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
