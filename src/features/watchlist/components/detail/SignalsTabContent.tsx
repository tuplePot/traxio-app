import { useMemo } from "react"
import { ArrowDownUp, Info } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { MarketSymbol } from "@/features/watchlist/market"
import { BiasPanel } from "@/features/signals/components/BiasPanel"
import { MtfTable } from "@/features/signals/components/MtfTable"
import { SavedSignalsTable } from "@/features/signals/components/SavedSignalsTable"
import { SignalHistoryTable, SignalRecap } from "@/features/signals/components/SignalHistoryTable"
import { SignalSettingsMenu } from "@/features/signals/components/SignalSettingsMenu"
import { ValidationTable } from "@/features/signals/components/ValidationTable"
import { matchPreset } from "@/features/signals/engine/presets"
import { resolveAssetProfile } from "@/features/signals/engine/profiles"
import { validationMarket } from "@/features/signals/engine/validation"
import { formatAgo } from "@/features/signals/format"
import { useMultiTimeframeSignals } from "@/features/signals/hooks/useMultiTimeframeSignals"
import { updateSignalSettings, useSignalSettings } from "@/features/signals/settings"

interface SignalsTabContentProps {
  activeItem: MarketSymbol
}

const PRESET_LABEL = { conservative: "Conservative", balanced: "Balanced", aggressive: "Aggressive" } as const

/** Dashboard sinyal 8 timeframe untuk simbol yang dibuka. */
export function SignalsTabContent({ activeItem }: SignalsTabContentProps) {
  const settings = useSignalSettings()
  const { rows, bias, updatedAt } = useMultiTimeframeSignals(activeItem, settings.config, settings.enabled)
  const source = rows.find((r) => r.source)?.source ?? null
  const profile = useMemo(
    () => resolveAssetProfile(activeItem.exchange, activeItem.symbol, source),
    [activeItem.exchange, activeItem.symbol, source]
  )
  const market = validationMarket(profile.venue)
  const preset = matchPreset(settings.config)

  if (!settings.enabled)
    return (
      <EmptyState
        icon={<ArrowDownUp />}
        title="Sinyal dimatikan"
        description="Nyalakan untuk melihat analisis 8 timeframe. Tidak ada order yang dikirim."
        action={<Button onClick={() => updateSignalSettings({ enabled: true })}>Aktifkan sinyal</Button>}
      />
    )

  return (
    <div className="flex flex-col gap-4 p-4">
      <Alert>
        <Info />
        <AlertTitle>Alat bantu analisis, bukan saran investasi</AlertTitle>
        <AlertDescription>
          Sinyal dihitung otomatis dari candle yang sudah close. Skor merangkum bukti teknikal — bukan peluang
          menang. Tidak ada order yang dikirim dari sini.
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Bias multi-timeframe</CardTitle>
            <CardDescription>Bobot per tingkatan, bukan voting</CardDescription>
          </CardHeader>
          <CardContent>
            <BiasPanel bias={bias} />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Per timeframe</CardTitle>
            <CardDescription>
              Preset {preset ? PRESET_LABEL[preset] : "Custom"}
              {settings.config.allowUnvalidated ? " · termasuk sinyal belum tervalidasi (*)" : ""}
              {updatedAt > 0 ? ` · diperbarui ${formatAgo(updatedAt)}` : ""}
            </CardDescription>
            <CardAction>
              <SignalSettingsMenu settings={settings} />
            </CardAction>
          </CardHeader>
          <CardContent>
            <MtfTable rows={rows} market={market} costs={profile.costs} notional={settings.notional} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Riwayat sinyal</CardTitle>
            <CardDescription>30 terbaru dari semua timeframe · * = belum tervalidasi</CardDescription>
          </CardHeader>
          <CardContent>
            <SignalHistoryTable rows={rows} market={market} costs={profile.costs} notional={settings.notional} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Rekap simbol ini</CardTitle>
            <CardDescription>Hasil hipotetis per timeframe</CardDescription>
          </CardHeader>
          <CardContent>
            <SignalRecap rows={rows} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tercatat realtime</CardTitle>
          <CardDescription>Sinyal saat muncul, beserta versi engine & config · tidak dihitung ulang</CardDescription>
        </CardHeader>
        <CardContent>
          <SavedSignalsTable exchange={activeItem.exchange} symbol={activeItem.symbol} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Hasil uji strategi</CardTitle>
          <CardDescription>Backtest out-of-sample: dasar status setiap sinyal</CardDescription>
        </CardHeader>
        <CardContent>
          <ValidationTable market={market} />
        </CardContent>
      </Card>
    </div>
  )
}
