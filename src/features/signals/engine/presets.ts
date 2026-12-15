import type { PresetId, SignalConfig } from "../types"

const BASE: SignalConfig = {
  breakoutPeriod: 20,
  channelPeriod: 20,
  emaFast: 20,
  emaMid: 50,
  emaSlow: 200,
  rsiPeriod: 14,
  atrPeriod: 14,
  volumePeriod: 20,
  efficiencyPeriod: 20,
  requireHtf: true,
  minRvol: 1.2,
  minEfficiency: 0.3,
  minScore: 70,
  stopAtr: 3,
  trailAtr: 5,
  cooldownBars: 5,
}

export const PRESETS: Record<PresetId, SignalConfig> = {
  conservative: {
    ...BASE,
    breakoutPeriod: 55,
    minRvol: 1.5,
    minEfficiency: 0.35,
    minScore: 80,
    cooldownBars: 10,
  },
  balanced: BASE,
  aggressive: {
    ...BASE,
    requireHtf: false,
    minRvol: 0,
    minEfficiency: 0,
    minScore: 60,
    trailAtr: 4,
    cooldownBars: 2,
  },
}

export const DEFAULT_PRESET: PresetId = "balanced"

/** Preset yang persis sama dengan config ini; null = sudah diubah user. */
export function matchPreset(config: SignalConfig): PresetId | null {
  const keys = Object.keys(BASE) as (keyof SignalConfig)[]
  const ids = Object.keys(PRESETS) as PresetId[]
  return (
    ids.find((id) => keys.every((k) => PRESETS[id][k] === config[k])) ?? null
  )
}
