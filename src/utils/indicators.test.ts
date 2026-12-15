import { describe, expect, it } from "vitest"
import { calculateRSI } from "./indicators"

/** Definisi RSI Wilder ditulis ulang secara terpisah sebagai pembanding. */
function referenceRsi(data: number[], period: number): number {
  const diffs = data.slice(1).map((v, i) => v - data[i])
  const wilder = (xs: number[]) =>
    xs
      .slice(period)
      .reduce(
        (avg, x) => (avg * (period - 1) + x) / period,
        xs.slice(0, period).reduce((a, b) => a + b, 0) / period
      )
  const up = wilder(diffs.map((d) => Math.max(d, 0)))
  const down = wilder(diffs.map((d) => Math.max(-d, 0)))
  return 100 - 100 / (1 + up / down)
}

describe("calculateRSI", () => {
  const wave = Array.from(
    { length: 400 },
    (_, i) => 100 + 10 * Math.sin(i / 9) + 3 * Math.sin(i / 2.3)
  )

  it("sama dengan RSI Wilder di seluruh deret", () => {
    const rsi = calculateRSI(wave, 14)
    for (const i of [14, 15, 30, 100, 399])
      expect(rsi[i]).toBeCloseTo(referenceRsi(wave.slice(0, i + 1), 14), 8)
  })

  it("tidak menyempit ke tengah di deret panjang", () => {
    const tail = calculateRSI(wave, 14).slice(-120)
    expect(Math.min(...tail)).toBeLessThan(30)
    expect(Math.max(...tail)).toBeGreaterThan(70)
  })

  it("NaN selama pemanasan, 50 saat harga datar, 100 saat selalu naik", () => {
    expect(calculateRSI([1, 2, 3], 14).every(Number.isNaN)).toBe(true)
    expect(calculateRSI(Array(30).fill(5), 14).at(-1)).toBe(50)
    expect(
      calculateRSI(
        Array.from({ length: 30 }, (_, i) => i),
        14
      ).at(-1)
    ).toBe(100)
  })
})
