import { useMemo, useSyncExternalStore } from "react"
import { z } from "zod"
import { DEFAULT_PRESET, PRESETS } from "./engine/presets"
import { DEFAULT_COSTS } from "./engine/risk"
import type { SignalConfig } from "./types"

/** Batas tiap parameter. Periode dibatasi supaya cukup dengan 1000 candle. */
export const CONFIG_LIMITS = {
  breakoutPeriod: [5, 100],
  channelPeriod: [5, 100],
  emaFast: [2, 100],
  emaMid: [3, 200],
  emaSlow: [10, 300],
  rsiPeriod: [2, 50],
  atrPeriod: [2, 50],
  volumePeriod: [2, 100],
  efficiencyPeriod: [2, 100],
  minRvol: [0, 5],
  minEfficiency: [0, 0.9],
  minScore: [0, 100],
  stopAtr: [0.5, 10],
  trailAtr: [0.5, 15],
  cooldownBars: [0, 100],
} as const satisfies Record<
  Exclude<keyof SignalConfig, "requireHtf">,
  readonly [number, number]
>

export type NumericConfigKey = keyof typeof CONFIG_LIMITS

const PERIOD_KEYS = new Set<NumericConfigKey>([
  "breakoutPeriod",
  "channelPeriod",
  "emaFast",
  "emaMid",
  "emaSlow",
  "rsiPeriod",
  "atrPeriod",
  "volumePeriod",
  "efficiencyPeriod",
  "cooldownBars",
])

/** Paksa nilai ke rentang yang aman; periode dibulatkan. */
export function clampConfigValue(key: NumericConfigKey, value: number): number {
  const [min, max] = CONFIG_LIMITS[key]
  const x = PERIOD_KEYS.has(key) ? Math.round(value) : value
  return Math.min(max, Math.max(min, x))
}

export interface SignalSettings {
  enabled: boolean
  showBuy: boolean
  showSell: boolean
  /** false = hanya sinyal terakhir. */
  showHistory: boolean
  showPreview: boolean
  /** Garis stop loss & target untuk BUY yang aktif. */
  showLevels: boolean
  /** Tampilkan panah di timeframe ≤ 30M, yang rugi setelah biaya saat diuji. */
  showOnShortTimeframes: boolean
  notify: boolean
  sound: boolean
  notional: number
  feePct: number
  slippagePct: number
  config: SignalConfig
}

export const DEFAULT_SETTINGS: SignalSettings = {
  enabled: true,
  showBuy: true,
  showSell: true,
  showHistory: true,
  showPreview: true,
  showLevels: true,
  showOnShortTimeframes: false,
  notify: true,
  sound: false,
  notional: 100,
  ...DEFAULT_COSTS,
  config: PRESETS[DEFAULT_PRESET],
}

const flag = (key: keyof SignalSettings) =>
  z.boolean().catch(DEFAULT_SETTINGS[key] as boolean)
const amount = (key: "notional" | "feePct" | "slippagePct", max: number) =>
  z.number().min(0).max(max).catch(DEFAULT_SETTINGS[key])

const settingsSchema = z.object({
  enabled: flag("enabled"),
  showBuy: flag("showBuy"),
  showSell: flag("showSell"),
  showHistory: flag("showHistory"),
  showPreview: flag("showPreview"),
  showLevels: flag("showLevels"),
  showOnShortTimeframes: flag("showOnShortTimeframes"),
  notify: flag("notify"),
  sound: flag("sound"),
  notional: amount("notional", 1e12),
  feePct: amount("feePct", 5),
  slippagePct: amount("slippagePct", 5),
  config: z.unknown().optional().transform(parseConfig),
})

function parseConfig(raw: unknown): SignalConfig {
  const base = PRESETS[DEFAULT_PRESET]
  if (typeof raw !== "object" || raw === null) return base
  const input = raw as Record<string, unknown>
  const out = { ...base }
  for (const key of Object.keys(CONFIG_LIMITS) as NumericConfigKey[]) {
    const value = input[key]
    if (typeof value === "number" && Number.isFinite(value))
      out[key] = clampConfigValue(key, value)
  }
  if (typeof input.requireHtf === "boolean") out.requireHtf = input.requireHtf
  return out
}

/** Data rusak atau versi lama jatuh ke nilai bawaan per field, bukan error. */
export function parseSettings(raw: string | null): SignalSettings {
  if (!raw) return DEFAULT_SETTINGS
  try {
    const parsed = settingsSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

// ── Penyimpanan per perangkat (pola sama dengan notifications/preferences) ───

const STORAGE_KEY = "traxio-signals"
const CHANGE_EVENT = "traxio-signals-change"

let cachedRaw: string | null | undefined
let cached: SignalSettings = DEFAULT_SETTINGS

function read(): SignalSettings {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    // Storage diblokir: pakai nilai di memori.
    return cached
  }
  // Snapshot harus stabil antar-render untuk useSyncExternalStore.
  if (raw === cachedRaw) return cached
  cachedRaw = raw
  cached = parseSettings(raw)
  return cached
}

export function updateSignalSettings(patch: Partial<SignalSettings>) {
  const next = { ...read(), ...patch }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    cached = next
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

function subscribe(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback)
  window.addEventListener("storage", callback)
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback)
    window.removeEventListener("storage", callback)
  }
}

export function useSignalSettings(): SignalSettings {
  const settings = useSyncExternalStore(subscribe, read, () => DEFAULT_SETTINGS)
  // Config dengan isi sama tetap satu referensi, supaya mengubah tampilan saja
  // tidak membuat engine menghitung ulang histori.
  const configKey = JSON.stringify(settings.config)
  const config = useMemo(() => settings.config, [configKey])
  return useMemo(() => ({ ...settings, config }), [settings, config])
}
