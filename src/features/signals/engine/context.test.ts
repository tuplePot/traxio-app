import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import { aggregateCandles } from "@/utils/candles"
import { syntheticCandles } from "../baseline/test-data"
import { ALIGNMENT_LABEL, overallBias } from "./bias"
import type { TimeframeReading } from "./bias"
import { buildContextSeries, contextAt, monthlyFromDaily } from "./mtf"
import { resolveAssetProfile } from "./profiles"
import { checkDataQuality } from "./quality"
import { IDX_SESSION, US_SESSION, isFirstBarOfDay, isSessionOpen } from "./sessions"
import { initStructure, pushStructure } from "./structure"
import type { StructureSnapshot } from "./types"

const H1 = INTERVAL_MS["1h"]
const D1 = INTERVAL_MS["1d"]

describe("konteks timeframe besar tanpa kebocoran masa depan", () => {
  const hourly = syntheticCandles(6000, H1, 5)
  const daily = aggregateCandles(hourly, D1)
  const full = buildContextSeries(daily, "1d")

  it("contextAt hanya mengembalikan candle yang sudah close pada waktu itu", () => {
    for (let t = daily[80].time; t < daily.at(-1)!.time; t += 7 * H1) {
      const p = contextAt(full, t)
      if (p) expect(p.closeTime).toBeLessThanOrEqual(t)
      const next = full.find((x) => x.closeTime > t)
      if (p && next) expect(full.indexOf(next)).toBe(full.indexOf(p) + 1)
    }
  })

  it("konteks dari data terpotong = konteks dari data lengkap (candle HTF berjalan diabaikan)", () => {
    for (const cut of [2000, 3333, 4800]) {
      const seen = hourly.slice(0, cut)
      // Candle harian terakhir masih berjalan → closed tidak di-set.
      const partial = aggregateCandles(seen, D1)
      const lastDone = partial.at(-1)!.time + D1 <= seen.at(-1)!.time + H1
      if (lastDone) partial[partial.length - 1] = { ...partial.at(-1)!, closed: true }
      const series = buildContextSeries(partial, "1d")
      const at = seen.at(-1)!.time + H1
      expect(contextAt(series, at)).toEqual(contextAt(full, at))
    }
  })

  it("bulanan dari harian: OHLC benar, bulan berjalan tidak dianggap close", () => {
    const d = syntheticCandles(70, D1, 2).map((c) => ({ ...c, time: c.time + Date.UTC(2026, 0, 1) }))
    const m = monthlyFromDaily(d)
    expect(m).toHaveLength(3)
    const jan = d.filter((c) => new Date(c.time).getUTCMonth() === 0)
    expect(m[0]).toMatchObject({
      open: jan[0].open,
      close: jan.at(-1)!.close,
      high: Math.max(...jan.map((c) => c.high)),
      low: Math.min(...jan.map((c) => c.low)),
      closed: true,
    })
    expect(m[2].closed).toBeFalsy()
  })
})

describe("struktur pasar", () => {
  /** Zigzag jelas: naik 10 candle (puncak di fase 10), turun 4, naik lagi, … */
  const zig = Array.from({ length: 80 }, (_, i) => {
    const phase = i % 15
    const base = 100 + Math.floor(i / 15) * 6 + (phase < 10 ? phase : 10 - (phase - 10) * 1.2)
    return { time: i * H1, open: base - 0.2, high: base + 0.5, low: base - 0.5, close: base + 0.2, volume: 1 }
  })
  const run = (n: number) => {
    const st = initStructure(3)
    let snap: StructureSnapshot | null = null
    const all: StructureSnapshot[] = []
    for (const c of zig.slice(0, n)) {
      snap = pushStructure(st, c, 50, 1, H1)
      all.push(structuredClone(snap))
    }
    return all
  }
  const snaps = run(zig.length)

  it("pivot baru dikenali setelah `strength` candle di kanannya", () => {
    const first = snaps.findIndex((s) => s.lastHigh)
    expect(first).toBe(10 + 3)
    expect(snaps[first].lastHigh!.time).toBe(zig[10].time)
    expect(snaps[first].lastHigh!.confirmedAt).toBe(zig[13].time + H1)
  })

  it("tren naik: higher high & higher low, ada BOS naik", () => {
    const last = snaps.at(-1)!
    expect(last.swingBias).toBe(1)
    expect(snaps.some((s) => s.events.some((e) => e.type === "BOS" && e.side === 1))).toBe(true)
    expect(snaps.some((s) => s.events.some((e) => e.side === -1 && e.type === "BOS"))).toBe(false)
  })

  it("event dicatat pada candle saat terdeteksi; data terpotong tidak mengubah masa lalu", () => {
    const cut = run(50)
    expect(cut).toEqual(snaps.slice(0, 50))
  })
})

describe("jam bursa", () => {
  // 2026-12-10 = Kamis, 2026-12-11 = Jumat (WIB = UTC+7).
  const wib = (d: number, h: number, m = 0) => Date.UTC(2026, 11, d, h - 7, m)

  it("IDX: istirahat Jumat lebih panjang", () => {
    expect(isSessionOpen(IDX_SESSION, wib(10, 11, 45))).toBe(true)
    expect(isSessionOpen(IDX_SESSION, wib(11, 11, 45))).toBe(false)
    expect(isSessionOpen(IDX_SESSION, wib(11, 13, 45))).toBe(false)
    expect(isSessionOpen(IDX_SESSION, wib(11, 14, 5))).toBe(true)
    expect(isSessionOpen(IDX_SESSION, wib(10, 15, 55))).toBe(true)
    expect(isSessionOpen(IDX_SESSION, wib(10, 16, 30))).toBe(false)
    expect(isSessionOpen(IDX_SESSION, Date.UTC(2026, 11, 12, 3))).toBe(false)
  })

  it("US: pembukaan 09.30 New York mengikuti DST", () => {
    expect(isSessionOpen(US_SESSION, Date.UTC(2026, 6, 15, 13, 30))).toBe(true)
    expect(isSessionOpen(US_SESSION, Date.UTC(2026, 0, 15, 14, 0))).toBe(false)
    expect(isSessionOpen(US_SESSION, Date.UTC(2026, 0, 15, 14, 30))).toBe(true)
  })

  it("candle pertama hari bursa baru", () => {
    expect(isFirstBarOfDay(IDX_SESSION, wib(10, 15), wib(11, 9))).toBe(true)
    expect(isFirstBarOfDay(IDX_SESSION, wib(11, 9), wib(11, 10))).toBe(false)
  })
})

describe("kualitas data", () => {
  const crypto = resolveAssetProfile("BINANCE", "BTCUSDT", "binance")
  const good = syntheticCandles(400, H1, 9).map((c) => ({ ...c, time: c.time + Date.UTC(2026, 0, 1) }))
  const now = good.at(-1)!.time + H1

  it("data bersih → GOOD, tidak memblokir", () => {
    const q = checkDataQuality(good, "1h", "binance", crypto, 300, now)
    expect(q.grade).toBe("GOOD")
    expect(q.blocking).toBe(false)
  })

  it("candle ganda, OHLC rusak, celah, CoinGecko → memblokir", () => {
    const dup = [...good.slice(0, 200), good[199], ...good.slice(200)]
    expect(checkDataQuality(dup, "1h", "binance", crypto, 300, now).issues.map((i) => i.code)).toContain("DUPLICATES")
    const bad = good.map((c, i) => (i === 350 ? { ...c, high: c.low - 1 } : c))
    expect(checkDataQuality(bad, "1h", "binance", crypto, 300, now).blocking).toBe(true)
    const gappy = good.filter((_, i) => i % 50 !== 7)
    expect(checkDataQuality(gappy, "1h", "binance", crypto, 300, now).issues.map((i) => i.code)).toContain("GAPS")
    expect(checkDataQuality(good, "1h", "coingecko", crypto, 300, now).blocking).toBe(true)
  })

  it("histori pendek & data basi terdeteksi", () => {
    expect(checkDataQuality(good.slice(0, 50), "1h", "binance", crypto, 300, now).blocking).toBe(true)
    expect(checkDataQuality(good, "1h", "binance", crypto, 300, now + 10 * H1).stale).toBe(true)
  })
})

describe("bias keseluruhan", () => {
  const read = (scores: Partial<Record<TimeframeReading["interval"], number>>, stale: string[] = []): TimeframeReading[] =>
    (["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"] as const).map((interval) => ({
      interval,
      directional: scores[interval] ?? null,
      trend: null,
      stale: stale.includes(interval),
    }))

  it("semua tingkatan bullish → bias bullish, searah naik", () => {
    const b = overallBias(read({ "1w": 80, "1d": 75, "4h": 70, "1h": 72, "30m": 65, "15m": 66, "5m": 60, "1m": 58 }))
    expect(b.bias).toBe(1)
    expect(b.htfAlignment).toBe("ALIGNED_UP")
    expect(ALIGNMENT_LABEL[b.htfAlignment]).toBeTruthy()
    expect(b.conflicts).toHaveLength(0)
  })

  it("bukan voting: 6 timeframe kecil bearish tidak mengalahkan makro & swing bullish", () => {
    const b = overallBias(read({ "1w": 85, "1d": 80, "4h": 75, "1h": 50, "30m": 35, "15m": 30, "5m": 25, "1m": 25 }))
    expect(b.bias).toBe(1)
    expect(b.conflicts.some((c) => c.includes("jangka pendek"))).toBe(true)
  })

  it("makro vs swing berlawanan → keyakinan dipotong dan konflik dicatat", () => {
    const b = overallBias(read({ "1w": 70, "1d": 70, "4h": 30, "1h": 30 }))
    expect(b.htfAlignment).toBe("MIXED")
    expect(b.conflicts.length).toBeGreaterThan(0)
    expect(Math.abs(b.score - 50)).toBeLessThan(10)
  })

  it("data basi diabaikan; tanpa data → netral dengan coverage 0", () => {
    const b = overallBias(read({ "1w": 90, "1d": 90 }, ["1w", "1d"]))
    expect(b.coverage).toBe(0)
    expect(b.bias).toBe(0)
    expect(b.reasoning[0]).toContain("tidak segar")
  })
})
