import { useEffect, useState } from "react"
import { ArrowDownUp } from "lucide-react"
import { toolbarItemClass } from "@/components/charts/ChartToolbarGroup"
import { CheckboxInput } from "@/components/inputs/CheckboxInput"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { SelectItem } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"
import { PRESETS, matchPreset } from "../engine/presets"
import {
  CONFIG_LIMITS,
  DEFAULT_SETTINGS,
  clampConfigValue,
  updateSignalSettings,
} from "../settings"
import type { NumericConfigKey, SignalSettings } from "../settings"
import type { PresetId } from "../types"

const PRESET_ITEMS: { value: PresetId; label: string }[] = [
  { value: "conservative", label: "Conservative" },
  { value: "balanced", label: "Balanced" },
  { value: "aggressive", label: "Aggressive" },
]
const CUSTOM_ITEM = { value: "custom", label: "Custom" }

/** Angka OOS 2024–2026 di 4H, docs/trading-signal-design.md bagian 3.5. */
const PRESET_NOTE: Record<PresetId, string> = {
  conservative:
    "Paling sedikit sinyal, filter paling ketat. Uji 4H 2024–2026: rata-rata +0,53R per trade setelah biaya, belum signifikan secara statistik.",
  balanced:
    "Uji 4H 2024–2026: rata-rata +0,52R per trade setelah biaya, belum signifikan secara statistik.",
  aggressive:
    "Sinyal lebih dari 2× lebih sering, tapi kualitasnya lebih rendah. Uji 4H 2024–2026: rata-rata +0,17R per trade setelah biaya.",
}

const CONFIG_FIELDS: { key: NumericConfigKey; label: string; step?: number }[] =
  [
    { key: "breakoutPeriod", label: "Breakout (candle)" },
    { key: "minScore", label: "Skor minimal" },
    { key: "minRvol", label: "Volume minimal (×)", step: 0.1 },
    { key: "minEfficiency", label: "Efisiensi minimal", step: 0.05 },
    { key: "cooldownBars", label: "Jeda setelah SELL" },
    { key: "stopAtr", label: "Stop loss (ATR)", step: 0.5 },
    { key: "trailAtr", label: "Trailing stop (ATR)", step: 0.5 },
    { key: "emaFast", label: "EMA cepat" },
    { key: "emaMid", label: "EMA menengah" },
    { key: "emaSlow", label: "EMA lambat" },
    { key: "rsiPeriod", label: "Periode RSI" },
    { key: "atrPeriod", label: "Periode ATR" },
    { key: "volumePeriod", label: "Periode volume" },
    { key: "efficiencyPeriod", label: "Periode efisiensi" },
    { key: "channelPeriod", label: "Periode kanal skor" },
  ]

type ToggleKey = {
  [K in keyof SignalSettings]: SignalSettings[K] extends boolean ? K : never
}[keyof SignalSettings]

const DISPLAY_TOGGLES: { key: ToggleKey; label: string }[] = [
  { key: "showBuy", label: "Panah BUY" },
  { key: "showSell", label: "Panah SELL" },
  { key: "showHistory", label: "Sinyal lama" },
  { key: "showPreview", label: "Preview candle berjalan" },
  { key: "showLevels", label: "Garis stop loss & target" },
  { key: "showOnShortTimeframes", label: "Panah di timeframe 30M ke bawah" },
]

export function SignalSettingsMenu({ settings }: { settings: SignalSettings }) {
  const { config } = settings
  const preset = matchPreset(config)
  const toggle = (key: ToggleKey, label: string) => (
    <CheckboxInput
      key={key}
      checkboxLabel={label}
      checked={settings[key]}
      onCheckedChange={(checked) => updateSignalSettings({ [key]: checked })}
    />
  )

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn(toolbarItemClass, "px-2.5")}
          />
        }
      >
        <ArrowDownUp />
        Signals
        <span
          className={cn(
            "size-1.5 rounded-full",
            settings.enabled ? "bg-primary" : "bg-muted-foreground/40"
          )}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-(--available-height) w-80 gap-3 overflow-y-auto p-3"
      >
        <PopoverTitle>Sinyal BUY / SELL</PopoverTitle>
        {toggle("enabled", "Aktifkan sinyal")}

        <SelectInput
          label="Strategi"
          value={preset ?? CUSTOM_ITEM.value}
          items={preset ? PRESET_ITEMS : [...PRESET_ITEMS, CUSTOM_ITEM]}
          onValueChange={(value) => {
            const next = PRESET_ITEMS.find((p) => p.value === value)
            if (next) updateSignalSettings({ config: PRESETS[next.value] })
          }}
          description={
            preset
              ? PRESET_NOTE[preset]
              : "Parameter sudah Anda ubah, jadi hasil uji bawaan tidak berlaku."
          }
        >
          {PRESET_ITEMS.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectInput>

        <Separator />
        <Typography size="xs" weight="semibold">
          Tampilan
        </Typography>
        {DISPLAY_TOGGLES.map((t) => toggle(t.key, t.label))}

        <Separator />
        <Typography size="xs" weight="semibold">
          Notifikasi
        </Typography>
        {toggle("notify", "Beri tahu saat sinyal terkonfirmasi")}
        {toggle("sound", "Bunyikan suara")}
        <Typography variant="caption">
          Hanya untuk simbol dan timeframe yang sedang dibuka di tab Chart.
        </Typography>

        <Separator />
        <Typography size="xs" weight="semibold">
          Perhitungan risiko
        </Typography>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Nilai posisi"
            value={settings.notional}
            min={1}
            max={1e12}
            onCommit={(notional) => updateSignalSettings({ notional })}
          />
          <NumberField
            label="Fee per sisi (%)"
            value={settings.feePct}
            min={0}
            max={5}
            step={0.01}
            onCommit={(feePct) => updateSignalSettings({ feePct })}
          />
          <NumberField
            label="Slippage per sisi (%)"
            value={settings.slippagePct}
            min={0}
            max={5}
            step={0.01}
            onCommit={(slippagePct) => updateSignalSettings({ slippagePct })}
          />
        </div>

        <Separator />
        <Typography size="xs" weight="semibold">
          Parameter strategi
        </Typography>
        <CheckboxInput
          checkboxLabel="Timeframe besar wajib searah"
          checked={config.requireHtf}
          onCheckedChange={(requireHtf) =>
            updateSignalSettings({ config: { ...config, requireHtf } })
          }
        />
        <div className="grid grid-cols-2 gap-2">
          {CONFIG_FIELDS.map(({ key, label, step }) => (
            <NumberField
              key={key}
              label={label}
              value={config[key]}
              min={CONFIG_LIMITS[key][0]}
              max={CONFIG_LIMITS[key][1]}
              step={step}
              onCommit={(value) =>
                updateSignalSettings({
                  config: { ...config, [key]: clampConfigValue(key, value) },
                })
              }
            />
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => updateSignalSettings(DEFAULT_SETTINGS)}
        >
          Kembalikan ke bawaan
        </Button>
      </PopoverContent>
    </Popover>
  )
}

interface NumberFieldProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onCommit: (value: number) => void
}

/** Disimpan saat selesai mengetik, supaya angka setengah jadi tidak dihitung. */
function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onCommit,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])

  const commit = () => {
    const next = Number(draft)
    if (draft.trim() === "" || !Number.isFinite(next)) {
      setDraft(String(value))
      return
    }
    const clamped = Math.min(max, Math.max(min, next))
    setDraft(String(clamped))
    if (clamped !== value) onCommit(clamped)
  }

  return (
    <TextInput
      type="number"
      label={label}
      value={draft}
      min={min}
      max={max}
      step={step}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit()
      }}
    />
  )
}
