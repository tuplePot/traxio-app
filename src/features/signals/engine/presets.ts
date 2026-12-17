import { ALL_STRATEGIES } from "./strategies"
import type { EngineConfig, PresetId } from "./types"

export const ENGINE_VERSION = "2.0.0"

const BALANCED: EngineConfig = {
  minDirectionalScore: 60,
  htfAlignment: "major",
  minBreakoutRvol: 1.2,
  minTrendEr: 0.3,
  maxExtensionAtr: 3,
  minRoomR: 1.5,
  maxCostR: 0.35,
  strategies: ALL_STRATEGIES,
  validationGate: true,
  allowUnvalidated: false,
  allowShort: true,
}

export const PRESETS: Record<PresetId, EngineConfig> = {
  conservative: {
    ...BALANCED,
    minDirectionalScore: 70,
    htfAlignment: "both",
    minBreakoutRvol: 1.5,
    minTrendEr: 0.35,
    maxExtensionAtr: 2.5,
    minRoomR: 2,
    maxCostR: 0.25,
  },
  balanced: BALANCED,
  aggressive: {
    ...BALANCED,
    minDirectionalScore: 55,
    htfAlignment: "none",
    minBreakoutRvol: 1,
    minTrendEr: 0.2,
    maxExtensionAtr: 4,
    minRoomR: 1,
    maxCostR: 0.5,
  },
}

export const DEFAULT_PRESET: PresetId = "balanced"

/** Konfigurasi riset: semua strategi dievaluasi, tanpa gerbang validasi. */
export const RESEARCH_CONFIG: EngineConfig = {
  ...BALANCED,
  validationGate: false,
  allowUnvalidated: true,
}

const KEYS = Object.keys(BALANCED) as (keyof EngineConfig)[]

export function matchPreset(config: EngineConfig): PresetId | null {
  for (const id of Object.keys(PRESETS) as PresetId[])
    if (KEYS.every((k) => JSON.stringify(PRESETS[id][k]) === JSON.stringify(config[k])))
      return id
  return null
}

/** Hash stabil config (untuk kunci sinyal di database). */
export function configHash(config: EngineConfig): string {
  const text = JSON.stringify(KEYS.map((k) => [k, config[k]]))
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16).padStart(8, "0")
}
