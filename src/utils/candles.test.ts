import { describe, expect, it } from "vitest"
import type { OHLCV } from "@/types/trading"
import { closedCount, mergeCandle, fetchPaged } from "./candles"

const c = (time: number, close = 1, closed?: boolean): OHLCV => ({
  time,
  open: 1,
  high: 2,
  low: 0.5,
  close,
  volume: 1,
  closed,
})

describe("closedCount", () => {
  it("candle terakhir hanya dihitung kalau ditandai final", () => {
    expect(closedCount([])).toBe(0)
    expect(closedCount([c(1), c(2)])).toBe(1)
    expect(closedCount([c(1), c(2, 1, true)])).toBe(2)
  })
})

describe("mergeCandle", () => {
  it("mengganti candle berjalan dan menambah candle baru", () => {
    expect(mergeCandle([c(1), c(2)], c(2, 9), 10).map((x) => x.close)).toEqual([
      1, 9,
    ])
    expect(mergeCandle([c(1), c(2)], c(3), 2).map((x) => x.time)).toEqual([
      2, 3,
    ])
  })

  it("mengabaikan update telat", () => {
    const list = [c(1), c(2, 5, true)]
    expect(mergeCandle(list, c(1, 9), 10)).toBe(list)
    expect(mergeCandle(list, c(2, 9, false), 10)).toBe(list)
  })
})

describe("fetchPaged", () => {
  const history = Array.from({ length: 2500 }, (_, i) => ({
    time: i * 10,
    open: 1,
    high: 1,
    low: 1,
    close: 1,
    volume: 1,
  }))
  const api =
    (rows: typeof history) =>
    (size: number, end = Infinity) =>
      Promise.resolve(rows.filter((k) => k.time <= end).slice(-size))

  it("menyambung halaman tanpa candle ganda atau bolong", async () => {
    expect(await fetchPaged(2000, 1000, api(history))).toEqual(
      history.slice(-2000)
    )
  })

  it("berhenti saat histori habis", async () => {
    const young = history.slice(0, 1300)
    expect(await fetchPaged(2000, 1000, api(young))).toEqual(young)
    expect(await fetchPaged(2000, 1000, api([]))).toEqual([])
  })

  it("tetap mengembalikan halaman terbaru kalau halaman lama gagal", async () => {
    const page = api(history)
    const out = await fetchPaged(2000, 1000, (size, end) =>
      end === undefined ? page(size) : Promise.resolve([])
    )
    expect(out).toEqual(history.slice(-1000))
  })
})
