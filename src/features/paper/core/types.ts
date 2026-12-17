/**
 * Tipe inti simulasi futures (PAPER TRADING SAJA). Semua angka uang/harga/qty
 * berupa string desimal.
 */

/** Spesifikasi kontrak dari Bitget (instruments + position-tier). */
export interface ContractSpec {
  symbol: string
  tickSize: string
  qtyStep: string
  minQty: string
  /** Nilai order minimal USDT. */
  minNotional: string
  maxLeverage: number
  makerFeeRate: string
  takerFeeRate: string
  /** Maintenance margin rate tier pertama. */
  mmr: string
  fundingIntervalHours: number
}

/** Biaya yang bisa diatur user (menimpa fee kontrak). */
export interface CostSettings {
  takerFeeRate: string
  makerFeeRate: string
  /** Slippage per sisi untuk order market & stop (pecahan). */
  slippageRate: string
}

export type OrderType = "MARKET" | "LIMIT"
export type ExitReason =
  | "MANUAL"
  | "STOP_LOSS"
  | "TRAILING_STOP"
  | "TAKE_PROFIT"
  | "LIQUIDATION"
  | "SIGNAL_CLOSE"
  | "TIME_EXIT"
  | "ACCOUNT_RESET"

export interface TakeProfitLevel {
  price: string
  /** Porsi dari qty AWAL yang ditutup di level ini (0–1). */
  fraction: string
  hit: boolean
}

export interface TrailingStop {
  /** Jarak trailing sebagai pecahan harga (0.01 = 1%). */
  distanceRate: string
  /** Trailing mulai bekerja setelah harga ≤ ini; null = langsung aktif. */
  activationPrice: string | null
  active: boolean
  /** Harga terendah sejak trailing aktif. */
  extreme: string | null
}

export interface PositionState {
  symbol: string
  side: "SHORT"
  leverage: number
  entryPrice: string
  /** Qty yang masih terbuka. */
  qty: string
  initialQty: string
  /** Margin isolated untuk qty yang masih terbuka. */
  margin: string
  mmr: string
  liquidationPrice: string
  stopLoss: string | null
  takeProfits: TakeProfitLevel[]
  trailing: TrailingStop | null
  /** Geser stop ke entry setelah TP1. */
  breakevenAfterTp1: boolean
  /** Akumulasi: PnL kotor terealisasi, fee, funding (+ = diterima), biaya slippage. */
  realizedPnl: string
  fees: string
  funding: string
  slippage: string
}

export interface Fill {
  kind: "OPEN" | "CLOSE"
  reason: ExitReason | "ENTRY"
  orderType: OrderType
  /** Harga referensi (trigger / mark) sebelum slippage. */
  refPrice: string
  price: string
  qty: string
  notional: string
  fee: string
  /** Biaya slippage dalam USDT (|fill − ref| × qty). */
  slippage: string
  /** Hanya CLOSE: PnL kotor bagian yang ditutup. */
  grossPnl: string
  /** Perubahan saldo wallet akibat fill ini (fee & PnL; margin tidak termasuk). */
  balanceDelta: string
  /** Margin yang dikunci (OPEN, positif) atau dilepas (CLOSE, negatif). */
  marginDelta: string
}

export interface AccountTotals {
  /** Saldo wallet = awal + PnL terealisasi − fee + funding. */
  balance: string
  usedMargin: string
  /** Margin yang dicadangkan order limit yang belum terisi. */
  reservedMargin: string
}
