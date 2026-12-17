import { useMemo, useSyncExternalStore } from "react"
import { z } from "zod"
import { DEFAULT_PRESET, PRESETS } from "./engine/presets"
import { ALL_STRATEGIES } from "./engine/strategies"
import type { EngineConfig, StrategyId } from "./engine/types"

/** Batas parameter engine yang boleh diubah user. */
export const CONFIG_LIMITS = {
  minDirectionalScore: [50, 90],
  minBreakoutRvol: [0, 5],
  minTrendEr: [0, 0.9],
  maxExtensionAtr: [1, 10],
  minRoomR: [0, 5],
  maxCostR: [0.05, 1],
} as const satisfies Partial<Record<keyof EngineConfig, readonly [number, number]>>

export type NumericConfigKey = keyof typeof CONFIG_LIMITS

export function clampConfigValue(key: NumericConfigKey, value: number): number {
  const [min, max] = CONFIG_LIMITS[key]
  return Math.min(max, Math.max(min, value))
}

export interface SignalSettings {
  enabled: boolean
  /** Entry long (BUY). */
  showLong: boolean
  /** Entry short (perp) & peringatan bearish (spot/saham). */
  showShort: boolean
  /** Penanda hasil: target, stop, keluar karena waktu. */
  showExits: boolean
  /** false = hanya sinyal terakhir. */
  showHistory: boolean
  /** Sinyal candle berjalan (DEVELOPING). */
  showPreview: boolean
  /** Zona entry, stop, TP1–3, dan invalidasi untuk sinyal yang masih terbuka. */
  showLevels: boolean
  /** Support & resistance terdekat. */
  showZones: boolean
  notify: boolean
  sound: boolean
  /** Nilai posisi untuk menghitung potensi rugi/untung. */
  notional: number
  config: EngineConfig
}

export const DEFAULT_SETTINGS: SignalSettings = {
  enabled: true,
  showLong: true,
  showShort: true,
  showExits: true,
  showHistory: true,
  showPreview: true,
  showLevels: true,
  showZones: false,
  notify: true,
  sound: false,
  notional: 100,
  config: PRESETS[DEFAULT_PRESET],
}

const flag = (key: keyof SignalSettings) =>
  z.boolean().catch(DEFAULT_SETTINGS[key] as boolean)

const settingsSchema = z.object({
  enabled: flag("enabled"),
  showLong: flag("showLong"),
  showShort: flag("showShort"),
  showExits: flag("showExits"),
  showHistory: flag("showHistory"),
  showPreview: flag("showPreview"),
  showLevels: flag("showLevels"),
  showZones: flag("showZones"),
  notify: flag("notify"),
  sound: flag("sound"),
  notional: z.number().min(0).max(1e12).catch(DEFAULT_SETTINGS.notional),
  config: z.unknown().optional().transform(parseConfig),
})

const HTF = new Set(["none", "major", "both"])

/**
 * Config tersimpan → config engine. Field rusak, tidak dikenal, atau dari
 * engine versi lama (v1) diganti nilai preset bawaan per field.
 */
function parseConfig(raw: unknown): EngineConfig {
  const base = PRESETS[DEFAULT_PRESET]
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return base
  const input = raw as Record<string, unknown>
  const out: EngineConfig = { ...base }
  for (const key of Object.keys(CONFIG_LIMITS) as NumericConfigKey[]) {
    const value = input[key]
    if (typeof value === "number" && Number.isFinite(value)) out[key] = clampConfigValue(key, value)
  }
  if (typeof input.htfAlignment === "string" && HTF.has(input.htfAlignment))
    out.htfAlignment = input.htfAlignment as EngineConfig["htfAlignment"]
  for (const key of ["validationGate", "allowUnvalidated", "allowShort"] as const)
    if (typeof input[key] === "boolean") out[key] = input[key]
  if (Array.isArray(input.strategies)) {
    const picked = ALL_STRATEGIES.filter((s) => (input.strategies as unknown[]).includes(s))
    out.strategies = picked.length > 0 ? picked : base.strategies
  }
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

export function toggleStrategy(config: EngineConfig, id: StrategyId, on: boolean): EngineConfig {
  const set = new Set(config.strategies)
  if (on) set.add(id)
  else set.delete(id)
  // Urutan tetap sama dengan ALL_STRATEGIES supaya config sama = referensi sama.
  const strategies = ALL_STRATEGIES.filter((s) => set.has(s))
  return { ...config, strategies: strategies.length ? strategies : config.strategies }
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
