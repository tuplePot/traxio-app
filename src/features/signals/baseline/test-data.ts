import type { OHLCV } from "@/types/trading"

/** Harga acak yang selalu sama untuk seed yang sama, dengan fase tren bergantian. */
export function syntheticCandles(
  count: number,
  intervalMs: number,
  seed = 1
): OHLCV[] {
  let s = seed
  const random = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  const out: OHLCV[] = []
  let price = 100
  for (let i = 0; i < count; i++) {
    const drift = [0.004, 0, -0.003, 0.003][Math.floor(i / 120) % 4]
    const open = price
    const close = open * (1 + drift + (random() - 0.5) * 0.02)
    out.push({
      time: i * intervalMs,
      open,
      close,
      high: Math.max(open, close) * (1 + random() * 0.005),
      low: Math.min(open, close) * (1 - random() * 0.005),
      volume: 50 + random() * 150,
    })
    price = close
  }
  return out
}

/** Tandai candle terakhir sebagai sudah close. */
export function closeLast(candles: OHLCV[]): OHLCV[] {
  return candles.map((c, i) =>
    i === candles.length - 1 ? { ...c, closed: true } : c
  )
}
