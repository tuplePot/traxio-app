import { describe, expect, it } from "vitest"
import type { OHLCV } from "@/types/trading"
import { stepSignal } from "./lifecycle"
import type { IntrabarResolver } from "./lifecycle"
import type { CostModel, ExitPolicy, Side, TrackedSignal } from "./types"

/**
 * Aturan eksekusi hipotetis: entry paling cepat di open candle berikutnya,
 * stop lebih dulu bila stop & target di candle sama, gap diisi di open,
 * trailing berlaku mulai candle berikutnya, biaya dikurangkan dalam R.
 */

const NO_COST: CostModel = { buyFeePct: 0, sellFeePct: 0, slippagePct: 0, halfSpreadPct: 0 }
const TARGET_ONLY: ExitPolicy = { trailAtr: null, targetsR: [1, 2, 3], scaleOut: [0, 1, 0], maxBars: null, breakevenR: null }

function signal(side: Side = 1, exit: ExitPolicy = TARGET_ONLY): TrackedSignal {
  const long = side === 1
  return {
    id: "t",
    kind: long ? "LONG_ENTRY" : "SHORT_ENTRY",
    side,
    status: "CONFIRMED",
    history: [],
    bar: 10,
    plan: {
      entryLow: long ? 99 : 99,
      entryHigh: long ? 101 : 101,
      stop: long ? 95 : 105,
      targets: long ? [105, 110, 115] : [95, 90, 85],
      targetCapped: [false, false, false],
      invalidation: long ? 97 : 103,
      risk: 5,
      netRewardRisk: 2,
      costR: 0,
      expiresAfterBars: 2,
      delayBars: 0,
      horizon: "",
      tickSize: 0.01,
      tickSource: "inferred",
    },
    exitPolicy: exit,
    entry: null,
    stop: null,
    extreme: null,
    remaining: 1,
    exits: [],
    mfeR: 0,
    maeR: 0,
    outcome: null,
  } as unknown as TrackedSignal
}

const bar = (o: number, h: number, l: number, c: number, time = 0): OHLCV => ({ time, open: o, high: h, low: l, close: c, volume: 1 })

function run(sig: TrackedSignal, candles: OHLCV[], opts: { costs?: CostModel; atr?: number; intrabar?: IntrabarResolver } = {}) {
  candles.forEach((c, i) =>
    stepSignal(sig, { candle: { ...c, time: c.time || (i + 1) * 1000 }, atr: opts.atr ?? 1, bar: 11 + i, costs: opts.costs ?? NO_COST, intrabar: opts.intrabar })
  )
  return sig
}

describe("entry", () => {
  it("open di dalam zona → isi di open", () => {
    const s = run(signal(), [bar(100, 101, 99.5, 100.5)])
    expect(s.status).toBe("ACTIVE")
    expect(s.entry).toMatchObject({ price: 100, bar: 11 })
  })

  it("open di atas zona lalu turun ke zona → isi di tepi atas; target candle itu tidak dihitung", () => {
    const s = run(signal(), [bar(103, 111, 100.5, 104)])
    expect(s.entry?.price).toBe(101)
    expect(s.status).toBe("ACTIVE")
    expect(s.exits).toHaveLength(0)
  })

  it("tidak pernah masuk zona → EXPIRED setelah masa berlaku", () => {
    const s = run(signal(), [bar(103, 104, 102, 103), bar(103, 104, 102, 103), bar(103, 104, 102, 103)])
    expect(s.status).toBe("EXPIRED")
    expect(s.entry).toBeNull()
  })

  it("dibuka melewati stop → INVALIDATED tanpa entry", () => {
    expect(run(signal(), [bar(94, 96, 93, 95)]).status).toBe("INVALIDATED")
  })

  it("close di bawah level invalidasi sebelum entry → INVALIDATED", () => {
    const s = run(signal(), [bar(98, 98.5, 96, 96.5)])
    expect(s.status).toBe("INVALIDATED")
  })

  it("penundaan eksekusi menggeser candle entry", () => {
    const s = signal()
    s.plan!.delayBars = 1
    run(s, [bar(100, 101, 99.5, 100.5), bar(100.2, 101, 99.5, 100.5)])
    expect(s.entry?.bar).toBe(12)
  })
})

describe("exit", () => {
  it("target tercapai → TARGET_REACHED dengan R kotor tepat", () => {
    const s = run(signal(), [bar(100, 101, 99.5, 100.5), bar(101, 111, 100, 110)])
    expect(s.status).toBe("TARGET_REACHED")
    expect(s.outcome).toMatchObject({ reason: "TARGET", exitPrice: 110 })
    expect(s.outcome!.grossR).toBeCloseTo(2, 10)
  })

  it("stop & target di candle yang sama → stop dianggap lebih dulu", () => {
    const s = run(signal(), [bar(100, 101, 99.5, 100.5), bar(101, 111, 94, 100)])
    expect(s.status).toBe("STOP_LOSS_REACHED")
    expect(s.outcome!.grossR).toBeCloseTo(-1, 10)
  })

  it("data timeframe kecil membuktikan target lebih dulu → target", () => {
    const s = run(signal(), [bar(100, 101, 99.5, 100.5), bar(101, 111, 94, 100)], { intrabar: () => "target" })
    expect(s.status).toBe("TARGET_REACHED")
  })

  it("gap melewati stop → keluar di open (lebih buruk dari −1R)", () => {
    const s = run(signal(), [bar(100, 101, 99.5, 100.5), bar(92, 93, 90, 91)])
    expect(s.outcome).toMatchObject({ exitPrice: 92, reason: "STOP_LOSS" })
    expect(s.outcome!.grossR).toBeCloseTo(-1.6, 10)
  })

  it("gap melewati target → isi di open (lebih baik)", () => {
    const s = run(signal(), [bar(100, 101, 99.5, 100.5), bar(112, 113, 111, 112)])
    expect(s.outcome!.exitPrice).toBe(112)
  })

  it("trailing stop baru berlaku di candle berikutnya", () => {
    const trail: ExitPolicy = { trailAtr: 2, targetsR: [1, 2, 3], scaleOut: [0, 0, 0], maxBars: null, breakevenR: null }
    const s = run(signal(1, trail), [bar(100, 101, 99.5, 100.5), bar(101, 110, 107, 109)], { atr: 1 })
    expect(s.status).toBe("ACTIVE")
    expect(s.stop).toBe(108)
    run(s, [bar(109, 109.5, 107.5, 108)], { atr: 1 })
    expect(s.outcome).toMatchObject({ reason: "TRAILING_STOP", exitPrice: 108 })
    expect(s.outcome!.grossR).toBeCloseTo(1.6, 10)
  })

  it("keluar sebagian: 50% di TP1, 50% di TP2", () => {
    const split: ExitPolicy = { trailAtr: null, targetsR: [1, 2, 3], scaleOut: [0.5, 0.5, 0], maxBars: null, breakevenR: null }
    const s = run(signal(1, split), [bar(100, 101, 99.5, 100.5), bar(101, 106, 100, 105), bar(105, 111, 104, 110)])
    expect(s.exits.map((e) => e.price)).toEqual([105, 110])
    expect(s.outcome!.grossR).toBeCloseTo(0.5 * 1 + 0.5 * 2, 10)
  })

  it("break-even: stop pindah ke entry setelah MFE ≥ 1R", () => {
    const be: ExitPolicy = { trailAtr: null, targetsR: [1, 2, 3], scaleOut: [0, 0, 1], maxBars: null, breakevenR: 1 }
    const s = run(signal(1, be), [bar(100, 101, 99.5, 100.5), bar(101, 106, 100.5, 104), bar(104, 104, 99, 99.5)])
    expect(s.outcome).toMatchObject({ reason: "BREAKEVEN_STOP", exitPrice: 100 })
  })

  it("batas waktu → keluar di close", () => {
    const timed: ExitPolicy = { trailAtr: null, targetsR: [1, 2, 3], scaleOut: [0, 0, 1], maxBars: 2, breakevenR: null }
    const s = run(signal(1, timed), [bar(100, 101, 99.5, 100.5), bar(100.5, 102, 99, 101), bar(101, 103, 100, 102)])
    expect(s.status).toBe("CLOSED")
    expect(s.outcome).toMatchObject({ reason: "TIME", exitPrice: 102, bars: 2 })
  })

  it("short: cermin dari long", () => {
    const s = run(signal(-1), [bar(100, 100.5, 99, 99.5), bar(99, 100, 89, 90)])
    expect(s.status).toBe("TARGET_REACHED")
    expect(s.outcome!.grossR).toBeCloseTo(2, 10)
  })

  it("biaya mengurangi R bersih; MFE & MAE tercatat", () => {
    const costs: CostModel = { buyFeePct: 0.1, sellFeePct: 0.1, slippagePct: 0, halfSpreadPct: 0 }
    const s = run(signal(), [bar(100, 101, 97.5, 100.5), bar(101, 111, 100, 110)], { costs })
    expect(s.outcome!.netR).toBeCloseTo(2 - (100 * 0.001 + 110 * 0.001) / 5, 10)
    expect(s.maeR).toBeCloseTo(0.5, 10)
    expect(s.mfeR).toBeGreaterThanOrEqual(2)
  })
})
