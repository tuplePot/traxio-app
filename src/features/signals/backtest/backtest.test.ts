import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { aggregateCandles } from "@/utils/candles"
import { syntheticCandles } from "../baseline/test-data"
import { runHistory } from "../engine/engine"
import { RESEARCH_CONFIG } from "../engine/presets"
import { blockBootstrapCi, computeMetrics, seededRandom, spearman } from "./metrics"
import { backtestEngine, intrabarFromLower, simulateEntries } from "./simulate"
import type { TradeRecord } from "./simulate"

const DAY = 86_400_000
const trade = (netR: number, day: number): TradeRecord =>
  ({ netR, grossR: netR, exitTime: Date.UTC(2026, 0, 1) + day * DAY, holdingBars: 5, mfeR: Math.max(0, netR), maeR: 0.5, kind: "LONG_ENTRY", status: "TARGET_REACHED" }) as TradeRecord

describe("metrik", () => {
  const rs = [2, -1, -1, 3, -1, -1, -1, 2].map((r, i) => trade(r, i * 10))
  const m = computeMetrics(rs, { assets: 1, months: 3 })

  it("win rate, profit factor, expectancy, rugi beruntun", () => {
    expect(m.trades).toBe(8)
    expect(m.winRate).toBe(3 / 8)
    expect(m.profitFactor).toBeCloseTo(7 / 5, 10)
    expect(m.expectancyR).toBeCloseTo(2 / 8, 10)
    expect(m.maxConsecutiveLosses).toBe(3)
  })

  it("drawdown dari equity risiko 1% per trade", () => {
    // Puncak setelah trade ke-4, lalu tiga kali −1%.
    const peak = 1.02 * 0.99 * 0.99 * 1.03
    const trough = peak * 0.99 * 0.99 * 0.99
    expect(m.maxDrawdownPct).toBeCloseTo((1 - trough / peak) * 100, 8)
  })

  it("bootstrap deterministik & mengapit rata-rata", () => {
    const many = Array.from({ length: 200 }, (_, i) => trade(i % 3 === 0 ? 2 : -0.8, i * 3))
    const a = blockBootstrapCi(many.map((t) => ({ netR: t.netR!, exitTime: t.exitTime! })))
    const b = blockBootstrapCi(many.map((t) => ({ netR: t.netR!, exitTime: t.exitTime! })))
    expect(a).toEqual(b)
    const mean = many.reduce((s, t) => s + t.netR!, 0) / many.length
    expect(a[0]).toBeLessThan(mean)
    expect(a[1]).toBeGreaterThan(mean)
  })

  it("spearman: monoton sempurna = 1, acak ≈ 0", () => {
    const x = Array.from({ length: 50 }, (_, i) => i)
    expect(spearman(x, x.map((v) => v ** 3))).toBeCloseTo(1, 10)
    const rnd = seededRandom(1)
    expect(Math.abs(spearman(x, x.map(() => rnd())))).toBeLessThan(0.35)
  })

  it("tanpa trade → angka tidak dikarang (NaN)", () => {
    const empty = computeMetrics([], { assets: 1, months: 1 })
    expect(empty.trades).toBe(0)
    expect(empty.winRate).toBeNaN()
    expect(empty.expectancyR).toBeNaN()
  })
})

describe("simulasi", () => {
  const H4 = INTERVAL_MS["4h"]
  const candles: OHLCV[] = syntheticCandles(2500, H4, 4).map((c) => ({ ...c, time: c.time + Date.UTC(2024, 0, 1), volume: c.volume * 1e4 }))

  it("backtest memakai engine yang sama dengan live: hasil identik dengan runHistory", () => {
    const input = {
      candles,
      interval: "4h" as const,
      source: "binance" as const,
      exchange: "BINANCE",
      symbol: "BTCUSDT",
      context: { "1d": aggregateCandles(candles, DAY), "1w": aggregateCandles(candles, 7 * DAY) },
      config: RESEARCH_CONFIG,
    }
    const records = backtestEngine(input, "BTC")
    const signals = runHistory(input).signals
    expect(records.map((r) => r.id)).toEqual(signals.map((s) => s.id))
    expect(records.map((r) => r.netR)).toEqual(signals.map((s) => s.outcome?.netR ?? null))
  })

  it("entry eksternal: masuk di candle berikutnya, satu posisi per aset", () => {
    const entries = [300, 301, 302].map((index) => ({
      index,
      side: 1 as const,
      stop: candles[index].close * 0.95,
      invalidation: 0,
      exit: { trailAtr: 3, targetsR: [1, 2, 3], scaleOut: [0, 0, 0], maxBars: null, breakevenR: null },
    }))
    const out = simulateEntries({ candles, interval: "4h", exchange: "BINANCE", symbol: "BTCUSDT", asset: "BTC", entries })
    expect(out).toHaveLength(1)
    expect(out[0].entryTime === null || out[0].entryTime > candles[300].time).toBe(true)
  })

  it("urutan stop/target dari candle kecil; candle kecil ambigu tetap 'unknown'", () => {
    const lower: OHLCV[] = [
      { time: 0, open: 100, high: 103, low: 99, close: 102, volume: 1 },
      { time: 1, open: 102, high: 102, low: 95, close: 96, volume: 1 },
    ]
    const resolve = intrabarFromLower(lower, 2)
    const big = { time: 0, open: 100, high: 103, low: 95, close: 96, volume: 2 }
    expect(resolve(big, 1, 96, 103)).toBe("target")
    expect(resolve(big, 1, 99.5, 102.5)).toBe("unknown")
    expect(resolve({ ...big, time: 99 }, 1, 96, 103)).toBe("unknown")
  })
})
