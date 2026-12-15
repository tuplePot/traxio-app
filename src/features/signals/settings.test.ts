import { describe, expect, it } from "vitest"
import { PRESETS } from "./engine/presets"
import { DEFAULT_SETTINGS, clampConfigValue, parseSettings } from "./settings"

describe("parseSettings", () => {
  it("returns defaults for missing or corrupt data", () => {
    for (const raw of [null, "", "{oops", "null", "[]", "5"])
      expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS)
  })

  it("round-trips saved settings", () => {
    const saved = {
      ...DEFAULT_SETTINGS,
      showSell: false,
      config: PRESETS.aggressive,
    }
    expect(parseSettings(JSON.stringify(saved))).toEqual(saved)
  })

  it("keeps the other choices when config is missing", () => {
    const parsed = parseSettings(JSON.stringify({ showBuy: false }))
    expect(parsed).toEqual({ ...DEFAULT_SETTINGS, showBuy: false })
  })

  it("repairs only the broken fields", () => {
    const parsed = parseSettings(
      JSON.stringify({
        showBuy: false,
        showSell: "yes",
        feePct: -3,
        config: { ...PRESETS.balanced, emaSlow: 99999, minScore: "x" },
      })
    )
    expect(parsed.showBuy).toBe(false)
    expect(parsed.showSell).toBe(true)
    expect(parsed.feePct).toBe(DEFAULT_SETTINGS.feePct)
    expect(parsed.config.emaSlow).toBe(300)
    expect(parsed.config.minScore).toBe(PRESETS.balanced.minScore)
  })
})

describe("clampConfigValue", () => {
  it("rounds periods but keeps fractions for multipliers", () => {
    expect(clampConfigValue("rsiPeriod", 14.4)).toBe(14)
    expect(clampConfigValue("stopAtr", 2.5)).toBe(2.5)
    expect(clampConfigValue("stopAtr", 0)).toBe(0.5)
  })

  it("leaves every preset unchanged", () => {
    for (const config of Object.values(PRESETS))
      expect(parseSettings(JSON.stringify({ config })).config).toEqual(config)
  })
})
