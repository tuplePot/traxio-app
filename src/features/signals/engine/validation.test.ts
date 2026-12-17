import { describe, expect, it } from "vitest"
import { isTradable, lookupValidation, validationKey, validationMarket, validationStatus } from "./validation"
import { VALIDATION_TABLE } from "./validation-data"

describe("validation per market", () => {
  it("maps venues to the market they were tested on", () => {
    expect(validationMarket("CRYPTO_SPOT")).toBe("CRYPTO")
    expect(validationMarket("CRYPTO_PERP")).toBe("CRYPTO")
    expect(validationMarket("IDX")).toBe("IDX")
    expect(validationMarket("US")).toBe("US")
    expect(validationMarket("OTHER_STOCK")).toBeNull()
  })

  it("an untested market is never tradable", () => {
    expect(lookupValidation(null, "1d", "TREND_BREAKOUT", 1)).toBeNull()
    expect(validationStatus(null, "1d", "TREND_BREAKOUT", 1)).toBe("NOT_VALIDATED")
  })

  it("uses market-scoped keys only", () => {
    expect(validationKey("IDX", "1d", "REVERSAL", 1)).toBe("IDX:1d:REVERSAL:long")
    for (const key of Object.keys(VALIDATION_TABLE.records)) expect(key).toMatch(/^(CRYPTO|IDX|US):/)
  })

  it("tradable statuses need positive test expectancy", () => {
    for (const rec of Object.values(VALIDATION_TABLE.records))
      if (isTradable(rec.status)) {
        expect(rec.trades).toBeGreaterThanOrEqual(20)
        expect(rec.expectancyR).toBeGreaterThan(0)
        expect(rec.profitFactor).toBeGreaterThanOrEqual(1.1)
      }
  })
})
