import { describe, expect, it } from "vitest"
import type { OHLCV } from "@/types/trading"
import { syntheticCandles } from "../baseline/test-data"
import { DEFAULT_INDICATOR_PARAMS, initIndicators, pushIndicators } from "./indicators"
import { ema, pushSmooth, rma } from "./primitives"

/**
 * Indikator inkremental dibandingkan dengan implementasi referensi batch yang
 * ditulis terpisah (definisi klasik / TradingView: EMA & RMA diawali SMA,
 * stdev populasi, Donchian & rata-rata volume dari candle SEBELUMNYA).
 */

const candles = syntheticCandles(1500, 3_600_000, 11).map((c) => ({ ...c, volume: c.volume * 1000 }))
const snaps = (() => {
  const st = initIndicators()
  return candles.map((c) => pushIndicators(st, c))
})()

function refSmooth(xs: number[], period: number, alpha: number): number[] {
  const out: number[] = []
  let v = NaN
  let sum = 0
  xs.forEach((x, i) => {
    if (i < period - 1) sum += x
    else if (i === period - 1) v = (sum + x) / period
    else v = v + alpha * (x - v)
    out.push(i < period - 1 ? NaN : v)
  })
  return out
}
const refEma = (xs: number[], n: number) => refSmooth(xs, n, 2 / (n + 1))
const refRma = (xs: number[], n: number) => refSmooth(xs, n, 1 / n)

function close(a: number, b: number, tol = 1e-9) {
  if (Number.isNaN(b)) return expect(a).toBeNaN()
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)))
}

const closes = candles.map((c) => c.close)
const tr = candles.map((c, i) =>
  i === 0
    ? c.high - c.low
    : Math.max(c.high - c.low, Math.abs(c.high - candles[i - 1].close), Math.abs(c.low - candles[i - 1].close))
)

describe("primitives", () => {
  it("EMA & RMA diawali SMA", () => {
    const e = ema(3)
    const r = rma(3)
    const xs = [1, 2, 3, 4, 5]
    const outE = xs.map((x) => pushSmooth(e, x))
    const outR = xs.map((x) => pushSmooth(r, x))
    expect(outE.slice(0, 2).every(Number.isNaN)).toBe(true)
    expect(outE[2]).toBe(2)
    expect(outE[3]).toBe(3)
    expect(outR[3]).toBeCloseTo(2 + (4 - 2) / 3, 12)
  })

  it("nilai non-finite diabaikan", () => {
    const e = ema(2)
    pushSmooth(e, 1)
    pushSmooth(e, NaN)
    expect(pushSmooth(e, 3)).toBe(2)
  })
})

describe("indikator vs referensi", () => {
  it("EMA 20/50/200", () => {
    const [f, m, s] = [refEma(closes, 20), refEma(closes, 50), refEma(closes, 200)]
    snaps.forEach((x, i) => {
      close(x.emaFast, f[i])
      close(x.emaMid, m[i])
      close(x.emaSlow, s[i])
    })
  })

  it("RSI Wilder 14", () => {
    const gains = closes.slice(1).map((c, i) => Math.max(c - closes[i], 0))
    const losses = closes.slice(1).map((c, i) => Math.max(closes[i] - c, 0))
    const g = refRma(gains, 14)
    const l = refRma(losses, 14)
    snaps.slice(1).forEach((x, i) => {
      const expected = Number.isNaN(g[i]) ? NaN : l[i] === 0 ? 100 : 100 - 100 / (1 + g[i] / l[i])
      close(x.rsi, expected)
    })
  })

  // Contoh klasik StockCharts. Tabel mereka menulis 70,53 karena rata-rata
  // dibulatkan; perhitungan presisi penuh (= TA-Lib) memberi 70,4641.
  it("RSI cocok dengan contoh klasik (presisi penuh seperti TA-Lib)", () => {
    const data = [
      44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0,
    ]
    const st = initIndicators()
    const out = data.map((c, i) => pushIndicators(st, { time: i, open: c, high: c, low: c, close: c, volume: 1 }).rsi)
    expect(out[14]).toBeCloseTo(70.4641, 4)
    expect(out[15]).toBeCloseTo(66.2496, 3)
  })

  it("ATR Wilder 14 (TR candle pertama = high − low)", () => {
    const a = refRma(tr, 14)
    snaps.forEach((x, i) => close(x.atr, a[i]))
  })

  it("ADX / +DI / −DI 14 (definisi Wilder, seperti ta.dmi)", () => {
    const pdm: number[] = []
    const mdm: number[] = []
    for (let i = 1; i < candles.length; i++) {
      const up = candles[i].high - candles[i - 1].high
      const down = candles[i - 1].low - candles[i].low
      pdm.push(up > down && up > 0 ? up : 0)
      mdm.push(down > up && down > 0 ? down : 0)
    }
    const trs = refRma(tr.slice(1), 14)
    const p = refRma(pdm, 14)
    const m = refRma(mdm, 14)
    const plus = p.map((v, i) => (100 * v) / trs[i])
    const minus = m.map((v, i) => (100 * v) / trs[i])
    const dx = plus
      .map((v, i) => (Number.isNaN(v) ? NaN : (100 * Math.abs(v - minus[i])) / (v + minus[i])))
      .filter((v) => !Number.isNaN(v))
    const adx = refRma(dx, 14)
    const offset = plus.findIndex((v) => !Number.isNaN(v))
    snaps.slice(1).forEach((x, i) => {
      close(x.plusDi, plus[i])
      close(x.minusDi, minus[i])
      if (i >= offset) close(x.adx, adx[i - offset])
    })
  })

  it("Bollinger 20×2 dengan stdev populasi", () => {
    snaps.forEach((x, i) => {
      if (i < 19) return expect(x.bbBasis).toBeNaN()
      const w = closes.slice(i - 19, i + 1)
      const mean = w.reduce((a, b) => a + b, 0) / 20
      const sd = Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / 20)
      close(x.bbBasis, mean)
      close(x.bbUpper, mean + 2 * sd, 1e-8)
    })
  })

  it("Donchian & volume relatif hanya dari candle sebelumnya", () => {
    snaps.forEach((x, i) => {
      if (i < 20) return
      const prev = candles.slice(i - 20, i)
      close(x.donHigh, Math.max(...prev.map((c) => c.high)))
      close(x.donLow, Math.min(...prev.map((c) => c.low)))
      const avg = prev.reduce((a, c) => a + c.volume, 0) / 20
      close(x.rvol, candles[i].volume / avg)
    })
  })

  it("OBV & efficiency ratio", () => {
    let obv = 0
    snaps.forEach((x, i) => {
      if (i > 0) obv += Math.sign(closes[i] - closes[i - 1]) * candles[i].volume
      close(x.obv, obv, 1e-7)
      if (i >= 20) {
        let path = 0
        for (let k = i - 19; k <= i; k++) path += Math.abs(closes[k] - closes[k - 1])
        close(x.er, Math.abs(closes[i] - closes[i - 20]) / path)
      }
    })
  })

  it("tidak melihat masa depan: snapshot candle ke-i sama walau data dipotong", () => {
    const st = initIndicators(DEFAULT_INDICATOR_PARAMS)
    const cut = candles.slice(0, 700).map((c: OHLCV) => pushIndicators(st, c))
    expect(cut).toEqual(snaps.slice(0, 700))
  })

  it("stdev tetap akurat di harga besar & deret panjang", () => {
    const big = syntheticCandles(20_000, 60_000, 3).map((c) => ({
      ...c,
      open: c.open * 1000,
      high: c.high * 1000,
      low: c.low * 1000,
      close: c.close * 1000,
    }))
    const st = initIndicators()
    let last = pushIndicators(st, big[0])
    for (const c of big.slice(1)) last = pushIndicators(st, c)
    const w = big.slice(-20).map((c) => c.close)
    const mean = w.reduce((a, b) => a + b, 0) / 20
    const sd = Math.sqrt(w.reduce((a, b) => a + (b - mean) ** 2, 0) / 20)
    expect(Math.abs(last.bbUpper - (mean + 2 * sd)) / sd).toBeLessThan(1e-6)
  })
})
