import { useEffect, useState } from "react"
import { ArrowDownUp } from "lucide-react"
import { toolbarItemClass } from "@/components/charts/ChartToolbarGroup"
import { CheckboxInput } from "@/components/inputs/CheckboxInput"
import { SelectInput } from "@/components/inputs/SelectInput"
import { TextInput } from "@/components/inputs/TextInput"
import { Button } from "@/components/ui/button"
import { ResponsivePopover } from "@/components/overlays/ResponsivePopover"
import { SelectItem } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"
import { PRESETS, matchPreset } from "../engine/presets"
import { ALL_STRATEGIES, STRATEGY_LABEL } from "../engine/strategies"
import type { EngineConfig, PresetId } from "../engine/types"
import {
  CONFIG_LIMITS,
  DEFAULT_SETTINGS,
  clampConfigValue,
  toggleStrategy,
  updateSignalSettings,
} from "../settings"
import type { NumericConfigKey, SignalSettings } from "../settings"

const PRESET_ITEMS: { value: PresetId; label: string }[] = [
  { value: "conservative", label: "Conservative" },
  { value: "balanced", label: "Balanced" },
  { value: "aggressive", label: "Aggressive" },
]
const CUSTOM_ITEM = { value: "custom", label: "Custom" }

const PRESET_NOTE: Record<PresetId, string> = {
  conservative: "Filter paling ketat: timeframe konfirmasi & utama wajib searah, ruang ke level lawan ≥ 2R.",
  balanced: "Bawaan. Hasil uji per strategi & timeframe ada di tab Signals.",
  aggressive: "Filter longgar, sinyal lebih sering dengan kualitas lebih rendah.",
}

const HTF_ITEMS: { value: EngineConfig["htfAlignment"]; label: string }[] = [
  { value: "major", label: "Tren utama tidak berlawanan" },
  { value: "both", label: "Konfirmasi & utama searah" },
  { value: "none", label: "Abaikan (tidak disarankan)" },
]

const CONFIG_FIELDS: { key: NumericConfigKey; label: string; step: number }[] = [
  { key: "minDirectionalScore", label: "Skor arah minimal", step: 1 },
  { key: "minRoomR", label: "Ruang ke level (R)", step: 0.25 },
  { key: "maxCostR", label: "Biaya maks. (R)", step: 0.05 },
  { key: "minBreakoutRvol", label: "Volume breakout (×)", step: 0.1 },
  { key: "minTrendEr", label: "Efisiensi tren min.", step: 0.05 },
  { key: "maxExtensionAtr", label: "Jarak maks. ke EMA20 (ATR)", step: 0.5 },
]

type ToggleKey = {
  [K in keyof SignalSettings]: SignalSettings[K] extends boolean ? K : never
}[keyof SignalSettings]

const DISPLAY_TOGGLES: { key: ToggleKey; label: string }[] = [
  { key: "showLong", label: "Sinyal BUY" },
  { key: "showShort", label: "SELL / peringatan bearish" },
  { key: "showExits", label: "Hasil (TP / SL / keluar)" },
  { key: "showHistory", label: "Sinyal lama" },
  { key: "showPreview", label: "Sinyal developing (candle berjalan)" },
  { key: "showLevels", label: "Zona entry, stop loss & target" },
  { key: "showZones", label: "Support & resistance terdekat" },
]

export function SignalSettingsMenu({ settings }: { settings: SignalSettings }) {
  const { config } = settings
  const preset = matchPreset(config)
  const setConfig = (patch: Partial<EngineConfig>) => updateSignalSettings({ config: { ...config, ...patch } })
  const toggle = (key: ToggleKey, label: string) => (
    <CheckboxInput
      key={key}
      checkboxLabel={label}
      checked={settings[key]}
      onCheckedChange={(checked) => updateSignalSettings({ [key]: checked })}
    />
  )

  return (
    <ResponsivePopover
      title="Sinyal"
      description="Strategi, tampilan, notifikasi, dan parameter. Analisis saja — tidak ada order yang dikirim."
      popoverClassName="w-80"
      trigger={
        <Button variant="ghost" size="sm" aria-label="Pengaturan sinyal" className={cn(toolbarItemClass, "px-2.5")} />
      }
      triggerContent={
        <>
          <ArrowDownUp />
          <span className="@max-4xl:sr-only">Signals</span>
          <span
            aria-hidden
            className={cn("size-1.5 rounded-full", settings.enabled ? "bg-primary" : "bg-muted-foreground/40")}
          />
        </>
      }
    >
      {toggle("enabled", "Aktifkan sinyal")}

      <SelectInput
        label="Preset"
        value={preset ?? CUSTOM_ITEM.value}
        items={preset ? PRESET_ITEMS : [...PRESET_ITEMS, CUSTOM_ITEM]}
        onValueChange={(value) => {
          const next = PRESET_ITEMS.find((p) => p.value === value)
          // Pilihan "analisis saja" & short dipertahankan saat ganti preset.
          if (next)
            setConfig({
              ...PRESETS[next.value],
              allowUnvalidated: config.allowUnvalidated,
              allowShort: config.allowShort,
            })
        }}
        description={preset ? PRESET_NOTE[preset] : "Parameter sudah diubah; hasil uji bawaan tidak berlaku untuk config ini."}
      >
        {PRESET_ITEMS.map((p) => (
          <SelectItem key={p.value} value={p.value}>
            {p.label}
          </SelectItem>
        ))}
      </SelectInput>

      <CheckboxInput
        checkboxLabel="Tampilkan sinyal yang belum tervalidasi"
        checked={config.allowUnvalidated}
        onCheckedChange={(allowUnvalidated) => setConfig({ allowUnvalidated })}
      />
      <Typography variant="caption">
        Ditandai * dan digambar redup. Strategi ini belum terbukti di data uji — hanya untuk analisis.
      </Typography>
      <CheckboxInput
        checkboxLabel="Sinyal short di perpetual futures"
        checked={config.allowShort}
        onCheckedChange={(allowShort) => setConfig({ allowShort })}
      />

      <Separator />
      <Typography size="xs" weight="semibold">
        Tampilan
      </Typography>
      {DISPLAY_TOGGLES.map((t) => toggle(t.key, t.label))}

      <Separator />
      <Typography size="xs" weight="semibold">
        Notifikasi
      </Typography>
      {toggle("notify", "Beri tahu saat sinyal terkonfirmasi atau selesai")}
      {toggle("sound", "Bunyikan suara")}
      <Typography variant="caption">Hanya untuk simbol dan timeframe yang sedang dibuka di tab Chart.</Typography>

      <Separator />
      <Typography size="xs" weight="semibold">
        Perhitungan risiko
      </Typography>
      <NumberField
        label="Nilai posisi"
        value={settings.notional}
        min={1}
        max={1e12}
        onCommit={(notional) => updateSignalSettings({ notional })}
      />
      <Typography variant="caption">
        Fee, slippage & spread mengikuti pasar: crypto spot/perp, IDX (fee beli/jual berbeda), atau saham US.
      </Typography>

      <Separator />
      <Typography size="xs" weight="semibold">
        Parameter
      </Typography>
      <SelectInput
        label="Timeframe besar"
        value={config.htfAlignment}
        items={HTF_ITEMS}
        onValueChange={(value) => setConfig({ htfAlignment: value as EngineConfig["htfAlignment"] })}
      >
        {HTF_ITEMS.map((h) => (
          <SelectItem key={h.value} value={h.value}>
            {h.label}
          </SelectItem>
        ))}
      </SelectInput>
      <div className="grid grid-cols-2 gap-2">
        {CONFIG_FIELDS.map(({ key, label, step }) => (
          <NumberField
            key={key}
            label={label}
            value={config[key]}
            min={CONFIG_LIMITS[key][0]}
            max={CONFIG_LIMITS[key][1]}
            step={step}
            onCommit={(value) => setConfig({ [key]: clampConfigValue(key, value) })}
          />
        ))}
      </div>
      <Typography size="xs" weight="semibold">
        Strategi
      </Typography>
      {ALL_STRATEGIES.map((id) => (
        <CheckboxInput
          key={id}
          checkboxLabel={STRATEGY_LABEL[id]}
          checked={config.strategies.includes(id)}
          onCheckedChange={(on) => updateSignalSettings({ config: toggleStrategy(config, id, on) })}
        />
      ))}
      <Button variant="outline" size="sm" onClick={() => updateSignalSettings(DEFAULT_SETTINGS)}>
        Kembalikan ke bawaan
      </Button>
    </ResponsivePopover>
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
function NumberField({ label, value, min, max, step = 1, onCommit }: NumberFieldProps) {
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
      inputMode="decimal"
      enterKeyHint="done"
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
