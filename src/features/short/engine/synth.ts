import { INTERVAL_MS } from "@/types/market"
import type { OHLCV } from "@/types/trading"

/** Random walk deterministik dengan drift per segmen. */
export function synth(drifts: { bars: number; drift: number; vol?: number }[], seed = 7, start = 100, ms = INTERVAL_MS["1h"]): OHLCV[] {
  let s = seed
  const rnd = () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
  const out: OHLCV[] = []
  let price = start
  let t = 1_700_000_000_000 - (1_700_000_000_000 % ms)
  for (const seg of drifts)
    for (let k = 0; k < seg.bars; k++) {
      const v = seg.vol ?? 0.01
      const open = price
      const close = Math.max(0.01, open * (1 + seg.drift + (rnd() - 0.5) * 2 * v))
      const high = Math.max(open, close) * (1 + rnd() * v * 0.6)
      const low = Math.min(open, close) * (1 - rnd() * v * 0.6)
      const volume = 1000 * (1 + rnd()) * (close < open ? 1 + Math.abs(seg.drift) * 40 : 1)
      out.push({ time: t, open, high, low, close, volume })
      price = close
      t += ms
    }
  return out
}
