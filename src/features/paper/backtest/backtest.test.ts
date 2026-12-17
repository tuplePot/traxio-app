import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import { synth } from "@/features/short/engine/synth"
import { computeMetrics, dailyPnl, groupMetrics, pnlHistogram, sampleQuality } from "../analytics"
import type { TradeRecord } from "../analytics"
import type { ContractSpec } from "../core/types"
import { DEFAULT_BACKTEST_SETTINGS, runBacktest, runOutOfSample, runWalkForward } from "./engine"
import type { BacktestData, BacktestSettings } from "./engine"

const SPEC: ContractSpec = {
  symbol: "TESTUSDT",
  tickSize: "0.001",
  qtyStep: "0.01",
  minQty: "0.01",
  minNotional: "5",
  maxLeverage: 50,
  makerFeeRate: "0.0002",
  takerFeeRate: "0.0006",
  mmr: "0.01",
  fundingIntervalHours: 8,
}

const candles = synth(
  [
    { bars: 260, drift: 0.001 },
    { bars: 200, drift: -0.003, vol: 0.012 },
    { bars: 60, drift: 0.002 },
    { bars: 220, drift: -0.003, vol: 0.014 },
    { bars: 160, drift: 0.0015 },
    { bars: 200, drift: -0.0025, vol: 0.013 },
  ],
  21
)
const htf = synth([{ bars: 100, drift: 0.004 }, { bars: 160, drift: -0.006 }], 9, 100, INTERVAL_MS["4h"])
const funding = candles.filter((_, i) => i % 8 === 0).map((c) => ({ time: c.time, rate: 0.0001 }))

const data: BacktestData = { symbol: "TESTUSDT", interval: "1h", candles, htfInterval: "4h", htfCandles: htf, funding, spec: SPEC }
// Ambang lebih longgar supaya data sintetis menghasilkan cukup trade untuk diuji.
const settings: BacktestSettings = { ...DEFAULT_BACKTEST_SETTINGS, minConfidence: 60, minRiskReward: 1.5 }

describe("backtest", () => {
  const r = runBacktest(data, settings, { from: 210, to: candles.length })

  it("menghasilkan trade dari sinyal short", () => {
    expect(r.signals).toBeGreaterThan(0)
    expect(r.trades.length).toBeGreaterThan(0)
  })

  it("ekuitas akhir = modal + jumlah net PnL (akuntansi konsisten)", () => {
    const sum = r.trades.reduce((s, t) => s + t.netPnl, 0)
    expect(r.equity.at(-1)!.equity).toBeCloseTo(settings.initialCapital + sum, 6)
  })

  it("entry selalu SETELAH sinyal dan exit setelah entry", () => {
    for (const t of r.trades) {
      const signalBar = Number(t.signalKey.split("|")[3])
      expect(t.entryTime).toBeGreaterThan(signalBar)
      expect(t.exitTime).toBeGreaterThan(t.entryTime)
    }
  })

  it("tanpa look-ahead: memotong data di masa depan tidak mengubah trade sebelumnya", () => {
    const cut = 900
    const short = runBacktest({ ...data, candles: candles.slice(0, cut) }, settings, { from: 210, to: cut })
    const before = r.trades.filter((t) => t.exitTime <= candles[cut - 2].time)
    for (const t of before) {
      const same = short.trades.find((x) => x.signalKey === t.signalKey)
      expect(same).toBeDefined()
      expect(same!.entryPrice).toBe(t.entryPrice)
      expect(same!.netPnl).toBeCloseTo(t.netPnl, 10)
    }
  })

  it("biaya membuat hasil lebih buruk daripada tanpa biaya", () => {
    const free = runBacktest(
      data,
      { ...settings, costs: { takerFeeRate: "0", makerFeeRate: "0", slippageRate: "0" } },
      { from: 210, to: candles.length }
    )
    expect(r.metrics.totalFees).toBeGreaterThan(0)
    expect(free.metrics.totalFees).toBe(0)
    expect(r.metrics.netProfit).toBeLessThan(free.metrics.netProfit + 1e-9)
  })

  it("funding dicatat (short menerima saat rate positif)", () => {
    const withFunding = r.trades.filter((t) => t.funding !== 0)
    expect(withFunding.length).toBeGreaterThan(0)
    for (const t of withFunding) expect(t.funding).toBeGreaterThan(0)
  })

  it("out-of-sample memisahkan periode tanpa tumpang tindih", () => {
    const s = runOutOfSample(data, settings, 0.7)
    for (const t of s.inSample.trades) expect(t.entryTime).toBeLessThan(s.splitTime)
    for (const t of s.outOfSample.trades) expect(t.entryTime).toBeGreaterThanOrEqual(s.splitTime)
  })

  it("walk-forward hanya menggabungkan trade periode test", () => {
    const wf = runWalkForward(data, settings, { folds: 3 })
    expect(wf.folds.length).toBe(3)
    for (const f of wf.folds) {
      expect(f.testFrom).toBeGreaterThan(f.trainFrom)
      for (const t of f.test.trades) expect(t.entryTime).toBeGreaterThanOrEqual(f.testFrom)
    }
    expect(wf.combined.trades).toBe(wf.trades.length)
  })
})

describe("analitik", () => {
  const mk = (netPnl: number, i: number, extra: Partial<TradeRecord> = {}): TradeRecord => ({
    id: String(i),
    symbol: i % 2 ? "BTCUSDT" : "ETHUSDT",
    interval: "1h",
    strategyVersion: "short-v1",
    mode: "AUTO",
    confidence: 70 + i,
    marketCondition: null,
    entryTime: i * 3_600_000,
    exitTime: i * 3_600_000 + 1_800_000,
    grossPnl: netPnl + 0.1,
    netPnl,
    fees: 0.1,
    funding: 0,
    slippage: 0,
    initialRisk: 1,
    plannedRiskReward: 2,
    ...extra,
  })

  it("metrik dasar", () => {
    const trades = [2, -1, -1, 3, 0, -1].map((x, i) => mk(x, i))
    const m = computeMetrics(trades, 100)
    expect(m.trades).toBe(6)
    expect(m.wins).toBe(2)
    expect(m.losses).toBe(3)
    expect(m.breakeven).toBe(1)
    expect(m.winRate).toBeCloseTo(2 / 6)
    expect(m.profitFactor).toBeCloseTo(5 / 3)
    expect(m.expectancy).toBeCloseTo(2 / 6)
    expect(m.maxConsecutiveLosses).toBe(2)
    expect(m.largestLoss).toBe(-1)
    expect(m.netReturnPct).toBeCloseTo(2)
    expect(m.avgR).toBeCloseTo(2 / 6)
    expect(m.sample).toBe("INSUFFICIENT")
    expect(m.sharpe).toBeNull()
    expect(m.sharpeNote).toMatch(/30 hari/)
  })

  it("drawdown maksimal dari kurva kumulatif", () => {
    const m = computeMetrics([10, -20, 5].map((x, i) => mk(x, i)), 100)
    // 100 → 110 → 90 → 95: dd = 20/110
    expect(m.maxDrawdownPct).toBeCloseTo((-20 / 110) * 100)
  })

  it("label ukuran sampel", () => {
    expect(sampleQuality(0).sample).toBe("NONE")
    expect(sampleQuality(29).sample).toBe("INSUFFICIENT")
    expect(sampleQuality(50).sample).toBe("LIMITED")
    expect(sampleQuality(150).sample).toBe("ADEQUATE")
  })

  it("pengelompokan, histogram, PnL harian", () => {
    const trades = [2, -1, 3, -2].map((x, i) => mk(x, i))
    const g = groupMetrics(trades, "symbol", 100)
    expect(g.map((x) => x.key).sort()).toEqual(["BTCUSDT", "ETHUSDT"])
    expect(pnlHistogram(trades, 4).reduce((s, b) => s + b.count, 0)).toBe(4)
    expect(dailyPnl(trades)[0].pnl).toBeCloseTo(2)
  })
})
