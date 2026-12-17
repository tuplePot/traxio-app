import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import { buildShortPlan, evaluateShortAt, roundToTick } from "./evaluate"
import { computeShortSeries } from "./series"
import { runShortSequence } from "./sequence"
import { synth } from "./synth"
import { DEFAULT_SHORT_CONFIG, GROUP_MAX } from "./types"

const cfg = { ...DEFAULT_SHORT_CONFIG, tickSize: 0.01 }
const opts = { symbol: "TESTUSDT", config: cfg }

const down = synth([
  { bars: 250, drift: 0.001 },
  { bars: 150, drift: -0.003, vol: 0.012 },
  { bars: 40, drift: 0.002 },
  { bars: 160, drift: -0.004, vol: 0.015 },
])
const downHtf = synth([{ bars: 120, drift: 0.004 }, { bars: 60, drift: -0.012 }], 3, 100, INTERVAL_MS["4h"])

describe("short engine — tanpa look-ahead", () => {
  it("evaluasi di candle i sama persis dengan menghitung ulang memakai data sampai i", () => {
    const full = computeShortSeries(down, "1h", downHtf, "4h")
    for (const i of [80, 210, 333, 401, 599]) {
      const closeAt = down[i].time + INTERVAL_MS["1h"]
      const htfCut = downHtf.filter((c) => c.time + INTERVAL_MS["4h"] <= closeAt)
      const partial = computeShortSeries(down.slice(0, i + 1), "1h", htfCut, "4h")
      const a = evaluateShortAt(full, i, opts)
      const b = evaluateShortAt(partial, i, opts)
      expect(b.classification).toBe(a.classification)
      expect(b.confidence).toBe(a.confidence)
      expect(b.plan).toEqual(a.plan)
      expect(b.items).toEqual(a.items)
    }
  })

  it("sinyal diketahui saat candle close, berlaku sampai beberapa candle", () => {
    const s = computeShortSeries(down, "1h")
    const ev = evaluateShortAt(s, 500, opts)
    expect(ev.generatedAt).toBe(down[500].time + INTERVAL_MS["1h"])
    expect(ev.expiresAt).toBe(ev.generatedAt + cfg.expiryBars * INTERVAL_MS["1h"])
  })
})

describe("short engine — klasifikasi", () => {
  it("menemukan sinyal short di pasar turun, dengan geometri rencana yang benar", () => {
    const s = computeShortSeries(down, "1h", downHtf, "4h")
    const r = runShortSequence(s, { ...opts, from: 210 })
    expect(r.signals.length).toBeGreaterThan(0)
    for (const sig of r.signals) {
      const p = sig.plan!
      expect(p.stopLoss).toBeGreaterThan(p.entry)
      expect(p.entry).toBeGreaterThan(p.takeProfits[0])
      expect(p.takeProfits[0]).toBeGreaterThan(p.takeProfits[1])
      expect(p.takeProfits[1]).toBeGreaterThan(p.takeProfits[2])
      expect(p.riskReward).toBeGreaterThanOrEqual(cfg.minRiskReward)
      expect(sig.confidence).toBeGreaterThanOrEqual(cfg.shortMinConfidence)
      expect(sig.vetoes).toEqual([])
      expect(sig.gates.every((g) => g.passed)).toBe(true)
    }
  })

  it("tidak pernah memberi short di tren naik kuat walau RSI overbought", () => {
    const up = synth([{ bars: 400, drift: 0.004, vol: 0.006 }], 11)
    const upHtf = synth([{ bars: 200, drift: 0.01 }], 5, 100, INTERVAL_MS["4h"])
    const s = computeShortSeries(up, "1h", upHtf, "4h")
    const overbought = s.rsi.filter((x) => x > 70).length
    expect(overbought).toBeGreaterThan(10)
    const r = runShortSequence(s, { ...opts, from: 210 })
    expect(r.signals).toEqual([])
    expect(r.last!.classification).toBe("AVOID_SHORT")
  })

  it("skor per kelompok dibatasi; total maks 100", () => {
    const s = computeShortSeries(down, "1h", downHtf, "4h")
    for (let i = 100; i < down.length; i += 7) {
      const ev = evaluateShortAt(s, i, { ...opts, market: { fundingRate: 0.001, oiChangePct: 5, bookImbalance: -0.5 } })
      expect(ev.confidence).toBeLessThanOrEqual(100)
      for (const [k, g] of Object.entries(ev.groups)) expect(g.points).toBeLessThanOrEqual(GROUP_MAX[k as keyof typeof GROUP_MAX])
    }
  })

  it("funding sangat negatif = AVOID SHORT", () => {
    const s = computeShortSeries(down, "1h", downHtf, "4h")
    const ev = evaluateShortAt(s, 560, { ...opts, market: { fundingRate: -0.002 } })
    expect(ev.classification).toBe("AVOID_SHORT")
  })

  it("data kurang → WAIT dengan skor 0", () => {
    const s = computeShortSeries(down.slice(0, 30), "1h")
    const ev = evaluateShortAt(s, 29, opts)
    expect(ev.classification).toBe("WAIT")
    expect(ev.confidence).toBe(0)
  })

  it("posisi aktif + harga menembus stop → CLOSE SHORT", () => {
    const s = computeShortSeries(down, "1h")
    const i = 300
    const ev = evaluateShortAt(s, i, { ...opts, activeShort: { entry: down[i].close * 0.9, stopLoss: down[i].close * 0.95 } })
    expect(ev.classification).toBe("CLOSE_SHORT")
  })
})

describe("short engine — urutan sinyal", () => {
  it("tidak ada sinyal baru selama sinyal sebelumnya aktif, dan cooldown dihormati", () => {
    const s = computeShortSeries(down, "1h", downHtf, "4h")
    const r = runShortSequence(s, { ...opts, from: 210 })
    const times = r.signals.map((x) => x.barTime)
    for (let k = 1; k < times.length; k++) {
      const bars = (times[k] - times[k - 1]) / INTERVAL_MS["1h"]
      expect(bars).toBeGreaterThanOrEqual(cfg.cooldownBars)
      const closedBetween = r.closes.some((c) => c.signalKey === r.signals[k - 1].key && c.barTime <= times[k])
      expect(closedBetween).toBe(true)
    }
    expect(new Set(r.signals.map((x) => x.key)).size).toBe(r.signals.length)
  })
})

describe("roundToTick & plan", () => {
  it("pembulatan ke tick tanpa sisa float", () => {
    expect(roundToTick(100.123, 0.1, "up")).toBe(100.2)
    expect(roundToTick(100.123, 0.1, "down")).toBe(100.1)
    expect(roundToTick(0.30000000000000004, 0.1)).toBe(0.3)
  })
  it("stop ≥ 0,8 ATR di atas entry", () => {
    const s = computeShortSeries(down, "1h")
    const p = buildShortPlan(s, 500, cfg)!
    expect(p.stopLoss - p.entry).toBeGreaterThanOrEqual(0.8 * s.atr[500] - 0.01)
  })
})
