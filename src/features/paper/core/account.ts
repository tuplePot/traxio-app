/** Ringkasan akun dari saldo wallet + posisi terbuka (murni, Decimal). */
import { ZERO, d, str } from "./decimal"
import type { DecInput } from "./decimal"
import { unrealizedPnl } from "./position"
import type { PositionState } from "./types"

export interface AccountSnapshot {
  balance: string
  equity: string
  usedMargin: string
  reservedMargin: string
  available: string
  unrealizedPnl: string
}

/**
 * equity    = saldo wallet + PnL belum terealisasi
 * available = saldo wallet − margin posisi − margin order limit − rugi belum terealisasi
 *             (untung belum terealisasi tidak boleh dipakai buka posisi baru)
 */
export function accountSnapshot(
  balance: DecInput,
  positions: Pick<PositionState, "entryPrice" | "qty" | "margin" | "symbol">[],
  marks: Map<string, DecInput>,
  reservedMargin: DecInput = 0
): AccountSnapshot {
  let used = ZERO
  let upnl = ZERO
  let lossOnly = ZERO
  for (const p of positions) {
    used = used.plus(p.margin)
    const mark = marks.get(p.symbol)
    if (mark === undefined) continue
    const u = unrealizedPnl(p, mark)
    upnl = upnl.plus(u)
    if (u.lt(0)) lossOnly = lossOnly.plus(u)
  }
  const bal = d(balance)
  const available = bal.minus(used).minus(reservedMargin).plus(lossOnly)
  return {
    balance: str(bal),
    equity: str(bal.plus(upnl)),
    usedMargin: str(used),
    reservedMargin: str(reservedMargin),
    available: str(available.lt(0) ? 0 : available),
    unrealizedPnl: str(upnl),
  }
}

/** Drawdown maksimal (pecahan) dari deret ekuitas. */
export function maxDrawdown(equity: DecInput[]): { maxDd: number; peak: string } {
  let peak = ZERO
  let maxDd = ZERO
  for (const e of equity.map(d)) {
    if (e.gt(peak)) peak = e
    if (peak.gt(0)) {
      const dd = peak.minus(e).div(peak)
      if (dd.gt(maxDd)) maxDd = dd
    }
  }
  return { maxDd: maxDd.toNumber(), peak: str(peak) }
}
