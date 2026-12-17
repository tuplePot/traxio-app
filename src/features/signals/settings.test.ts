import { describe, expect, it } from "vitest"
import { PRESETS } from "./engine/presets"
import { DEFAULT_SETTINGS, clampConfigValue, parseSettings, toggleStrategy } from "./settings"

describe("parseSettings", () => {
  it("returns defaults for missing or corrupt data", () => {
    for (const raw of [null, "", "{oops", "null", "[]", "5"]) expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS)
  })

  it("round-trips saved settings", () => {
    const saved = { ...DEFAULT_SETTINGS, showShort: false, config: PRESETS.aggressive }
    expect(parseSettings(JSON.stringify(saved))).toEqual(saved)
  })

  it("keeps the other choices when config is missing", () => {
    expect(parseSettings(JSON.stringify({ showLong: false }))).toEqual({ ...DEFAULT_SETTINGS, showLong: false })
  })

  it("falls back to the default preset for a stored v1 config", () => {
    const v1 = { showBuy: false, feePct: 0.1, config: { breakoutPeriod: 20, minScore: 60, stopAtr: 3, requireHtf: true } }
    const parsed = parseSettings(JSON.stringify(v1))
    expect(parsed.config).toEqual(PRESETS.balanced)
    expect(parsed).not.toHaveProperty("showBuy")
  })

  it("repairs only the broken fields", () => {
    const parsed = parseSettings(
      JSON.stringify({
        showLong: false,
        showShort: "yes",
        notional: -3,
        config: { ...PRESETS.balanced, minRoomR: 99, maxCostR: "x", htfAlignment: "sideways", strategies: ["NOPE"] },
      })
    )
    expect(parsed.showLong).toBe(false)
    expect(parsed.showShort).toBe(true)
    expect(parsed.notional).toBe(DEFAULT_SETTINGS.notional)
    expect(parsed.config.minRoomR).toBe(5)
    expect(parsed.config.maxCostR).toBe(PRESETS.balanced.maxCostR)
    expect(parsed.config.htfAlignment).toBe(PRESETS.balanced.htfAlignment)
    expect(parsed.config.strategies).toEqual(PRESETS.balanced.strategies)
  })

  it("never silently disables the validation gate", () => {
    expect(DEFAULT_SETTINGS.config.validationGate).toBe(true)
    expect(DEFAULT_SETTINGS.config.allowUnvalidated).toBe(false)
  })
})

describe("config helpers", () => {
  it("clamps to the allowed range", () => {
    expect(clampConfigValue("minDirectionalScore", 10)).toBe(50)
    expect(clampConfigValue("maxCostR", 0.2)).toBe(0.2)
  })

  it("leaves every preset unchanged", () => {
    for (const config of Object.values(PRESETS)) expect(parseSettings(JSON.stringify({ config })).config).toEqual(config)
  })

  it("toggles strategies in canonical order and never to an empty list", () => {
    const off = toggleStrategy(PRESETS.balanced, "REVERSAL", false)
    expect(off.strategies).not.toContain("REVERSAL")
    expect(toggleStrategy(off, "REVERSAL", true).strategies).toEqual(PRESETS.balanced.strategies)
    const one = { ...PRESETS.balanced, strategies: ["MOMENTUM" as const] }
    expect(toggleStrategy(one, "MOMENTUM", false).strategies).toEqual(["MOMENTUM"])
  })
})
