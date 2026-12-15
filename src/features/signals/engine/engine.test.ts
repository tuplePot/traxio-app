import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { aggregateCandles } from "@/utils/candles"
import type { EngineInput, Signal } from "../types"
import { advanceSession, stableSince } from "./engine"
import type { SignalSession } from "./engine"
import { buildHtfTrend, htfTrendAt } from "./htf"
import { PRESETS } from "./presets"
import { closeLast, syntheticCandles } from "./test-data"

const H4 = INTERVAL_MS["4h"]
const D1 = INTERVAL_MS["1d"]
const ALL = syntheticCandles(3000, H4)

/** Data seperti yang diterima app kalau `count` candle 4H sudah close. */
function inputAt(count: number, patch: Partial<EngineInput> = {}): EngineInput {
  const base = ALL.slice(0, count)
  const days = aggregateCandles(base, D1)
  const lastDayDone = days[days.length - 1].time + D1 <= count * H4
  return {
    candles: closeLast(base),
    interval: "4h",
    source: "binance",
    htfCandles: lastDayDone ? closeLast(days) : days,
    config: PRESETS.balanced,
    ...patch,
  }
}

const signalsAt = (count: number, patch?: Partial<EngineInput>) =>
  advanceSession(null, inputAt(count, patch)).session.signals

const full = signalsAt(ALL.length)

describe("advanceSession", () => {
  it("menghasilkan cukup sinyal untuk test lain, BUY dan SELL bergantian", () => {
    expect(full.length).toBeGreaterThan(8)
    full.forEach((s, i) => expect(s.type).toBe(i % 2 === 0 ? "BUY" : "SELL"))
    expect(new Set(full.map((s) => s.time)).size).toBe(full.length)
    expect(full.every((s) => s.status === "CONFIRMED")).toBe(true)
  })

  it("tidak melihat masa depan: memotong data tidak mengubah sinyal sebelumnya", () => {
    for (const count of [400, 611, 900, 1203, 2100, 2999])
      expect(signalsAt(count)).toEqual(full.filter((s) => s.time < count * H4))
  })

  it("realtime candle demi candle = hitung ulang dari awal", () => {
    let session: SignalSession | null = null
    for (let n = 300; n <= ALL.length; n++)
      session = advanceSession(session, inputAt(n)).session
    expect(session?.signals).toEqual(full)
    expect(session?.evaluation).toEqual(
      advanceSession(null, inputAt(ALL.length)).session.evaluation
    )
  })

  it("preview tidak masuk sinyal terkonfirmasi dan tidak mengubah sesi", () => {
    const buy = full.find((s) => s.type === "BUY")!
    const count = buy.time / H4
    const before = advanceSession(null, inputAt(count)).session
    const running = { ...ALL[count], closed: false }
    const tick = advanceSession(before, {
      ...inputAt(count),
      candles: [...ALL.slice(0, count), running],
    })
    expect(tick.preview?.signal).toMatchObject({
      type: "BUY",
      status: "PREVIEW",
    })
    expect(tick.session).toBe(before)

    // Candle berbalik sebelum close → BUY tidak jadi.
    const faded: OHLCV = { ...ALL[count], close: ALL[count].low, closed: true }
    const after = advanceSession(tick.session, {
      ...inputAt(count + 1),
      candles: [...ALL.slice(0, count), faded],
    })
    expect(after.session.signals).toEqual(before.signals)
  })

  it("SELL mencatat alasan dan hasil dalam R", () => {
    const sells = full.filter((s) => s.type === "SELL")
    for (const s of sells) {
      const buy: Signal = full[full.indexOf(s) - 1]
      expect(s.exit?.entryPrice).toBe(buy.price)
      expect(s.exit?.resultR).toBeCloseTo(
        (s.price - buy.price) / (buy.price - buy.stopLoss!)
      )
    }
  })

  it("jeda setelah SELL dipatuhi", () => {
    for (let i = 2; i < full.length; i += 2)
      expect((full[i].time - full[i - 1].time) / H4).toBeGreaterThanOrEqual(
        PRESETS.balanced.cooldownBars
      )
  })

  it("menunggu candle 1D yang tutup bersamaan sebelum memproses candle 4H", () => {
    const count = 606 // kelipatan 6 → candle 4H ini tutup bareng candle 1D
    const ready = inputAt(count)
    const late = {
      ...ready,
      htfCandles: ready.htfCandles.map((c) => ({ ...c, closed: false })),
    }
    const waiting = advanceSession(null, late)
    expect(waiting.session.lastCandle?.time).toBe((count - 2) * H4)
    expect(waiting.preview).toBeNull()
    const done = advanceSession(waiting.session, ready)
    expect(done.session.lastCandle?.time).toBe((count - 1) * H4)
    expect(done.session.signals).toEqual(signalsAt(count))
  })

  it("menghitung ulang kalau data timeframe besar baru tersedia belakangan", () => {
    const early = advanceSession(
      null,
      inputAt(ALL.length, { htfCandles: [] })
    ).session
    expect(early.signals).toEqual([])
    expect(advanceSession(early, inputAt(ALL.length)).session.signals).toEqual(
      full
    )
  })

  it("menghitung ulang kalau candle final dikoreksi atau config diganti", () => {
    const session = advanceSession(null, inputAt(900)).session
    const fixed = inputAt(900)
    fixed.candles[899] = {
      ...fixed.candles[899],
      close: ALL[899].close * 1.001,
    }
    expect(advanceSession(session, fixed).session.lastCandle).toBe(
      fixed.candles[899]
    )
    expect(
      advanceSession(session, inputAt(900, { config: PRESETS.aggressive }))
        .session.config
    ).toBe(PRESETS.aggressive)
  })

  it("data kosong atau terlalu pendek aman", () => {
    const empty = inputAt(1, { candles: [], htfCandles: [] })
    expect(advanceSession(null, empty)).toMatchObject({
      session: { signals: [], evaluation: null },
      preview: null,
    })
    expect(advanceSession(null, inputAt(100)).session.evaluation?.ready).toBe(
      false
    )
  })
})

describe("stableSince", () => {
  const barsShown = (count: number) => {
    const window = ALL.slice(-count)
    const since = stableSince(window)
    return since === null ? 0 : window.filter((c) => c.time >= since).length
  }

  it("mencakup seluruh chart (1000 candle) saat app memuat 2000", () => {
    expect(barsShown(2000)).toBe(1000)
  })

  it("menyusut kalau sumbernya punya histori lebih pendek", () => {
    expect(barsShown(1300)).toBe(800)
    expect(barsShown(1000)).toBe(500)
    expect(barsShown(420)).toBe(420)
    expect(stableSince([])).toBeNull()
  })

  it.each(Object.entries(PRESETS))(
    "%s: window 2000 memberi panah yang sama dengan histori penuh",
    (_, config) => {
      for (const end of [2400, 2700, 3000]) {
        const input = inputAt(end, { config })
        const window = {
          ...input,
          candles: input.candles.slice(-2000),
        }
        const since = stableSince(window.candles) ?? 0
        const ids = (signals: Signal[]) =>
          signals.filter((s) => s.time >= since).map((s) => s.id)
        expect(ids(advanceSession(null, window).session.signals)).toEqual(
          ids(advanceSession(null, input).session.signals)
        )
      }
    }
  )
})

describe("timeframe besar", () => {
  it("hanya memakai candle yang sudah close pada saat itu", () => {
    const days = aggregateCandles(ALL, D1)
    const points = buildHtfTrend(days, "1d", PRESETS.balanced)
    // Candle terakhir belum ditandai close.
    expect(points.at(-1)?.closeTime).toBe(days[days.length - 2].time + D1)
    const p = points[40]
    expect(htfTrendAt(points, p.closeTime - 1)).toBe(points[39].trend)
    expect(htfTrendAt(points, p.closeTime)).toBe(p.trend)
    expect(htfTrendAt(points, 0)).toBeNull()
  })
})
