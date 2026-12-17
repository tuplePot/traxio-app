import { describe, expect, it } from "vitest"
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { aggregateCandles } from "@/utils/candles"
import { closeLast, syntheticCandles } from "../baseline/test-data"
import { advanceSession, runHistory } from "./engine"
import type { SessionInput, SignalSession } from "./engine"
import { PRESETS, RESEARCH_CONFIG } from "./presets"
import { ALL_STRATEGIES } from "./strategies"
import { TIMEFRAMES } from "./timeframes"
import { VALIDATION_TABLE } from "./validation-data"
import type { EngineConfig, TrackedSignal } from "./types"
import { TERMINAL_STATUSES } from "./types"

/**
 * Jaminan inti engine: sinyal terkonfirmasi tidak berubah oleh data masa
 * depan, hasil realtime = hasil hitung ulang, sesi lama tidak dimutasi, dan
 * koreksi data tidak menghapus sinyal diam-diam.
 */

const H1 = INTERVAL_MS["1h"]
const START = Date.UTC(2025, 0, 6)
const ALL: OHLCV[] = syntheticCandles(3200, H1, 21).map((c) => ({
  ...c,
  time: c.time + START,
  volume: c.volume * 1000,
}))

/** Konteks seperti yang diterima app: candle HTF terakhir hanya close bila waktunya sudah lewat. */
function contextOf(candles: OHLCV[], iv: MarketInterval): OHLCV[] {
  const agg = aggregateCandles(candles, INTERVAL_MS[iv]).map((c) => ({ ...c }))
  const end = candles.at(-1)!.time + H1
  const last = agg.at(-1)
  if (last && last.time + INTERVAL_MS[iv] <= end) last.closed = true
  return agg
}

/** Input saat `count` candle sudah close, plus (opsional) candle berjalan. */
function inputAt(count: number, config: EngineConfig = RESEARCH_CONFIG, running = false): SessionInput {
  const done = ALL.slice(0, count)
  const candles = running ? [...done, { ...ALL[count], close: (ALL[count].open + ALL[count].close) / 2 }] : closeLast(done)
  return {
    candles,
    interval: "1h",
    source: "binance",
    exchange: "BINANCE",
    symbol: "BTCUSDT",
    context: { "4h": contextOf(done, "4h"), "1d": contextOf(done, "1d") },
    config,
  }
}

/** Bagian sinyal yang ditetapkan saat konfirmasi (lifecycle boleh berlanjut). */
const creation = (s: TrackedSignal) => ({
  id: s.id,
  kind: s.kind,
  strategy: s.strategy,
  time: s.time,
  confirmedAt: s.confirmedAt,
  price: s.price,
  plan: s.plan,
  score: s.score,
  regime: s.regime,
  mtf: s.mtf,
  filters: s.filters,
  evidence: s.evidence,
  risks: s.risks,
  invalidationText: s.invalidationText,
})

const full = runHistory(inputAt(ALL.length)).signals

describe("engine v2", () => {
  it("menghasilkan sinyal di data sintetis (prasyarat test lain)", () => {
    expect(full.length).toBeGreaterThan(5)
    expect(new Set(full.map((s) => s.time)).size).toBe(full.length)
    expect(full.every((s) => s.engineVersion && s.status !== "DEVELOPING")).toBe(true)
  })

  it("tidak repaint: memotong data tidak mengubah sinyal yang sudah terkonfirmasi", () => {
    for (const count of [900, 1500, 2222, 2900]) {
      const cut = runHistory(inputAt(count)).signals
      const lastTime = ALL[count - 1].time
      expect(cut.map(creation)).toEqual(full.filter((s) => s.time <= lastTime).map(creation))
    }
  })

  it("sinyal yang sudah selesai di data terpotong punya hasil yang sama di data lengkap", () => {
    const cut = runHistory(inputAt(2500)).signals.filter((s) => TERMINAL_STATUSES.has(s.status))
    const byId = new Map(full.map((s) => [s.id, s]))
    expect(cut.length).toBeGreaterThan(0)
    for (const s of cut) expect(byId.get(s.id)?.outcome).toEqual(s.outcome)
  })

  it("realtime candle demi candle (dengan candle berjalan) = hitung ulang dari awal", () => {
    let session: SignalSession | null = null
    for (let n = 1800; n <= 2300; n++) session = advanceSession(session, inputAt(n, RESEARCH_CONFIG, true)).session
    const fresh = runHistory(inputAt(2300)).signals
    expect(session!.signals.map(creation)).toEqual(fresh.map(creation))
    expect(session!.signals.map((s) => s.status)).toEqual(fresh.map((s) => s.status))
  })

  it("sesi lama tidak dimutasi (aman untuk React)", () => {
    const first = advanceSession(null, inputAt(2000)).session
    const before = JSON.stringify(first)
    advanceSession(first, inputAt(2100))
    advanceSession(first, inputAt(2100, RESEARCH_CONFIG, true))
    expect(JSON.stringify(first)).toBe(before)
  })

  it("preview candle berjalan berstatus DEVELOPING dan tidak masuk riwayat", () => {
    // Cari candle yang memicu sinyal, lalu tampilkan sebagai candle berjalan.
    const target = full.find((s) => s.time > ALL[1500].time)!
    const index = ALL.findIndex((c) => c.time === target.time)
    const input = inputAt(index, RESEARCH_CONFIG, true)
    input.candles[input.candles.length - 1] = { ...ALL[index] }
    const { session, preview } = advanceSession(null, input)
    expect(preview?.signal?.status).toBe("DEVELOPING")
    expect(session.signals.some((s) => s.id === preview?.signal?.id)).toBe(false)
  })

  it("koreksi data: sinyal yang hilang dibatalkan dan dicatat, bukan dihapus diam-diam", () => {
    const base = advanceSession(null, inputAt(2600)).session
    const victim = base.signals.find((s) => s.time > ALL[2000].time)!
    const i = ALL.findIndex((c) => c.time === victim.time)
    const input = inputAt(2600)
    // Exchange "mengoreksi" candle sinyal menjadi candle datar.
    const c = input.candles[i]
    input.candles[i] = { ...c, high: c.open, low: c.open, close: c.open }
    const { session } = advanceSession(base, input, 123)
    const kept = session.signals.find((s) => s.id === victim.id)
    expect(kept?.status).toBe("CANCELLED")
    expect(session.corrections).toContainEqual(expect.objectContaining({ signalId: victim.id, kind: "REMOVED", detectedAt: 123 }))
  })

  it("paling banyak satu sinyal per candle; jeda antar sinyal searah dihormati", () => {
    const tf = TIMEFRAMES["1h"]
    const bySide = new Map<string, number[]>()
    for (const s of full) {
      const k = s.kind
      bySide.set(k, [...(bySide.get(k) ?? []), s.bar])
    }
    for (const bars of bySide.values())
      for (let j = 1; j < bars.length; j++) expect(bars[j] - bars[j - 1]).toBeGreaterThanOrEqual(tf.cooldownBars)
  })

  it("spot tidak memberi SHORT_ENTRY; arah turun menjadi BEARISH_WARNING tanpa lifecycle", () => {
    expect(full.some((s) => s.kind === "SHORT_ENTRY")).toBe(false)
    for (const s of full.filter((x) => x.kind === "BEARISH_WARNING")) {
      expect(s.exitPolicy).toBeNull()
      expect(s.outcome).toBeNull()
    }
  })

  it("gerbang validasi: tanpa data validasi, preset normal tidak memberi entry", () => {
    const gated = runHistory(inputAt(ALL.length, PRESETS.balanced)).signals
    expect(gated.filter((s) => s.validation === "NOT_VALIDATED" || s.validation === "INSUFFICIENT_DATA")).toEqual([])
  })

  it("riset/backtest tidak dipengaruhi tabel validasi (status berasal dari data test)", () => {
    const records = VALIDATION_TABLE.records
    const strip = (xs: TrackedSignal[]) => xs.map((x) => ({ ...creation(x), validation: undefined, filters: undefined }))
    const base = strip(runHistory(inputAt(ALL.length)).signals)
    const saved = { ...records }
    try {
      // Semua kombinasi "terbukti" di BINANCE (crypto): urutan pemilihan tidak boleh berubah.
      for (const iv of ["1h"] as const)
        for (const strategy of ALL_STRATEGIES)
          for (const side of ["long", "short"])
            records[`CRYPTO:${iv}:${strategy}:${side}`] = {
              status: strategy === "REVERSAL" ? "VALIDATED" : "NOT_VALIDATED",
              trades: 99,
              expectancyR: 1,
              ciLowR: 0.1,
              ciHighR: 2,
              winRate: 0.5,
              profitFactor: 2,
              period: "x",
            }
      expect(strip(runHistory(inputAt(ALL.length)).signals)).toEqual(base)
    } finally {
      for (const k of Object.keys(records)) delete records[k]
      Object.assign(records, saved)
    }
  })

  it("tanpa konteks timeframe besar, filter HTF tidak bisa lolos diam-diam", () => {
    const input = { ...inputAt(ALL.length), context: {} }
    const signals = runHistory(input).signals
    for (const s of signals) {
      const htf = s.filters.find((f) => f.id === "htf_conflict")
      if (htf) expect(htf.detail).toBeTruthy()
    }
  })
})
