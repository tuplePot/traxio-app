import { describe, expect, it } from "vitest"
import { accountSnapshot, maxDrawdown } from "./account"
import { d } from "./decimal"
import {
  PaperTradeError,
  closeShort,
  fundingPayment,
  liquidationPrice,
  openShort,
  processTriggers,
  unrealizedPnl,
} from "./position"
import { DEFAULT_AUTOMATION_RULES, checkAutomationRules, sizeShort } from "./risk"
import type { ContractSpec, CostSettings } from "./types"

const BTC: ContractSpec = {
  symbol: "BTCUSDT",
  tickSize: "0.1",
  qtyStep: "0.0001",
  minQty: "0.0001",
  minNotional: "5",
  maxLeverage: 150,
  makerFeeRate: "0.0002",
  takerFeeRate: "0.0006",
  mmr: "0.004",
  fundingIntervalHours: 8,
}
const NO_COST: CostSettings = { takerFeeRate: "0", makerFeeRate: "0", slippageRate: "0" }
const COSTS: CostSettings = { takerFeeRate: "0.0006", makerFeeRate: "0.0002", slippageRate: "0.0005" }
const SPEC_FINE = { ...BTC, qtyStep: "0.001", minQty: "0.001" }

describe("contoh simulasi dari spesifikasi (sebelum biaya)", () => {
  // Saldo 100, short BTC @100.000, margin 20, 5x → notional 100 → qty 0,001.
  const open = () =>
    openShort({
      spec: SPEC_FINE,
      costs: NO_COST,
      price: "100000",
      qty: "0.001",
      leverage: 5,
      orderType: "MARKET",
      stopLoss: "101000",
      takeProfits: [{ price: "98000", fraction: "1" }],
    })

  it("margin 20, notional 100", () => {
    const { position, fill } = open()
    expect(position.margin).toBe("20")
    expect(fill.notional).toBe("100")
  })

  it("harga turun ke 98.000 → untung 2, saldo 102", () => {
    const { position, fill } = open()
    const r = processTriggers(position, { open: "99000", high: "99000", low: "98000", last: "98000" }, SPEC_FINE, NO_COST)
    expect(r.closed).toBe(true)
    expect(r.fills[0].reason).toBe("TAKE_PROFIT")
    expect(r.fills[0].grossPnl).toBe("2")
    const balance = d(100).plus(fill.balanceDelta).plus(r.fills[0].balanceDelta)
    expect(balance.toString()).toBe("102")
  })

  it("harga naik ke 101.000 → rugi 1, saldo 99", () => {
    const { position, fill } = open()
    const r = processTriggers(position, { open: "100500", high: "101000", low: "100400", last: "101000" }, SPEC_FINE, NO_COST)
    expect(r.fills[0].reason).toBe("STOP_LOSS")
    expect(r.fills[0].grossPnl).toBe("-1")
    expect(d(100).plus(fill.balanceDelta).plus(r.fills[0].balanceDelta).toString()).toBe("99")
  })
})

describe("PnL short & biaya", () => {
  it("short untung saat harga turun, rugi saat harga naik", () => {
    const pos = { entryPrice: "50000", qty: "0.01" }
    expect(unrealizedPnl(pos, "49000").toString()).toBe("10")
    expect(unrealizedPnl(pos, "51000").toString()).toBe("-10")
  })

  it("fee taker + slippage dipotong (presisi desimal)", () => {
    const { position, fill } = openShort({ spec: SPEC_FINE, costs: COSTS, price: "100000", qty: "0.001", leverage: 5, orderType: "MARKET" })
    // Jual dengan slippage 0,05%: 99950 (dibulatkan ke bawah ke tick 0,1).
    expect(fill.price).toBe("99950")
    expect(fill.fee).toBe("0.05997") // 99,95 × 0,0006
    expect(fill.slippage).toBe("0.05")
    const close = closeShort(position, { spec: SPEC_FINE, costs: COSTS, price: "98000", reason: "MANUAL" })
    expect(close.fill.price).toBe("98049") // beli 98000 × 1,0005
    expect(close.fill.grossPnl).toBe("1.901")
    expect(close.fill.fee).toBe("0.0588294")
    // Net = 1,901 − 0,05997 − 0,0588294
    expect(d(fill.balanceDelta).plus(close.fill.balanceDelta).toString()).toBe("1.7822006")
  })

  it("0.1 + 0.2 tidak menghasilkan sisa float", () => {
    const pos = { entryPrice: "0.3", qty: "1" }
    expect(unrealizedPnl(pos, d("0.1").plus("0.2")).toString()).toBe("0")
  })

  it("order limit memakai fee maker tanpa slippage", () => {
    const { fill } = openShort({ spec: SPEC_FINE, costs: COSTS, price: "100000", qty: "0.001", leverage: 1, orderType: "LIMIT" })
    expect(fill.price).toBe("100000")
    expect(fill.fee).toBe("0.02")
    expect(fill.slippage).toBe("0")
  })
})

describe("leverage, margin & likuidasi", () => {
  it("margin = notional / leverage", () => {
    for (const lev of [1, 2, 10]) {
      const { position } = openShort({ spec: SPEC_FINE, costs: NO_COST, price: "100000", qty: "0.001", leverage: lev, orderType: "MARKET" })
      expect(d(position.margin).toString()).toBe(d(100).div(lev).toString())
    }
  })

  it("harga likuidasi short isolated = (margin + entry×qty)/(qty×(1+mmr+fee))", () => {
    const liq = liquidationPrice("100000", "0.001", "20", "0.004", "0.0006")
    expect(liq.toDecimalPlaces(2).toString()).toBe("119450.53")
    // 1x: harga harus hampir dua kali lipat sebelum likuidasi.
    expect(liquidationPrice("100000", "0.001", "100", "0.004", "0.0006").gt(199000)).toBe(true)
  })

  it("likuidasi menghabiskan tepat seluruh margin", () => {
    const { position } = openShort({ spec: SPEC_FINE, costs: COSTS, price: "100000", qty: "0.001", leverage: 10, orderType: "MARKET" })
    const r = processTriggers(position, { open: "100000", high: "120000", low: "100000", last: "120000" }, SPEC_FINE, COSTS)
    expect(r.fills[0].reason).toBe("LIQUIDATION")
    expect(d(r.fills[0].balanceDelta).toString()).toBe(d(position.margin).neg().toString())
  })

  it("stop di atas harga likuidasi ditolak", () => {
    expect(() =>
      openShort({ spec: SPEC_FINE, costs: NO_COST, price: "100000", qty: "0.001", leverage: 50, orderType: "MARKET", stopLoss: "105000" })
    ).toThrow(PaperTradeError)
  })

  it("leverage di atas maksimal kontrak ditolak", () => {
    expect(() => openShort({ spec: SPEC_FINE, costs: NO_COST, price: "100000", qty: "0.001", leverage: 200, orderType: "MARKET" })).toThrow(/maksimal/)
  })
})

describe("stop, take profit, trailing, partial", () => {
  const base = () =>
    openShort({
      spec: SPEC_FINE,
      costs: NO_COST,
      price: "100000",
      qty: "0.003",
      leverage: 1,
      orderType: "MARKET",
      stopLoss: "102000",
      takeProfits: [
        { price: "98000", fraction: "0.3334" },
        { price: "96000", fraction: "0.3333" },
        { price: "94000", fraction: "1" },
      ],
    }).position

  it("stop dan TP tersentuh di candle yang sama → stop dulu (konservatif)", () => {
    const r = processTriggers(base(), { open: "100000", high: "102500", low: "97000", last: "99000" }, SPEC_FINE, NO_COST)
    expect(r.fills.map((f) => f.reason)).toEqual(["STOP_LOSS"])
    expect(r.closed).toBe(true)
  })

  it("gap di atas stop terisi di harga open (lebih buruk)", () => {
    const r = processTriggers(base(), { open: "103000", high: "103500", low: "102900", last: "103000" }, SPEC_FINE, NO_COST)
    expect(r.fills[0].price).toBe("103000")
  })

  it("TP bertingkat menutup sebagian lalu sisanya", () => {
    let p = base()
    let r = processTriggers(p, { open: "99000", high: "99000", low: "97500", last: "97600" }, SPEC_FINE, NO_COST)
    expect(r.fills[0].qty).toBe("0.001")
    p = r.position
    expect(p.qty).toBe("0.002")
    r = processTriggers(p, { open: "97000", high: "97000", low: "93000", last: "93500" }, SPEC_FINE, NO_COST)
    expect(r.fills.map((f) => f.reason)).toEqual(["TAKE_PROFIT", "TAKE_PROFIT"])
    expect(r.closed).toBe(true)
    expect(r.position.realizedPnl).toBe(String(2 + 4 + 6))
  })

  it("penutupan sebagian melepas margin proporsional", () => {
    const p = base()
    const r = closeShort(p, { spec: SPEC_FINE, costs: NO_COST, price: "99000", qty: "0.001", reason: "MANUAL" })
    expect(r.position.qty).toBe("0.002")
    expect(r.fill.marginDelta).toBe("-100")
    expect(r.position.margin).toBe("200")
  })

  it("trailing stop mengikuti harga terendah lalu memicu saat harga berbalik", () => {
    let p = openShort({
      spec: SPEC_FINE,
      costs: NO_COST,
      price: "100000",
      qty: "0.001",
      leverage: 1,
      orderType: "MARKET",
      stopLoss: "103000",
      trailing: { distanceRate: "0.01", activationPrice: "99000" },
    }).position
    let r = processTriggers(p, { open: "100000", high: "100000", low: "98000", last: "98000" }, SPEC_FINE, NO_COST)
    p = r.position
    expect(p.trailing!.active).toBe(true)
    expect(p.trailing!.extreme).toBe("98000")
    r = processTriggers(p, { open: "98000", high: "99100", low: "98000", last: "99000" }, SPEC_FINE, NO_COST)
    expect(r.fills[0].reason).toBe("TRAILING_STOP")
    expect(r.fills[0].price).toBe("98980")
  })
})

describe("funding", () => {
  it("rate positif: short menerima; negatif: short membayar", () => {
    expect(fundingPayment({ qty: "0.01" }, "100000", "0.0001").toString()).toBe("0.1")
    expect(fundingPayment({ qty: "0.01" }, "100000", "-0.0002").toString()).toBe("-0.2")
  })
})

describe("ukuran posisi & saldo", () => {
  it("risiko 1% dari 100 USDT dengan stop 2% → kerugian di stop ≈ 1 USDT", () => {
    const r = sizeShort({ equity: "100", available: "100", riskRate: "0.01", entry: "100000", stop: "102000", leverage: 1, spec: BTC, costs: COSTS })
    expect(r.ok).toBe(true)
    expect(Number(r.riskAmount)).toBeLessThanOrEqual(1)
    // qty dibulatkan ke bawah ke 0.0001 BTC (≈10 USDT per langkah) → risiko nyata sedikit di bawah 1.
    expect(Number(r.riskAmount)).toBeGreaterThan(0.85)
  })

  it("saldo tidak cukup → ditolak dengan alasan", () => {
    const r = sizeShort({ equity: "100", available: "3", riskRate: "0.01", entry: "100000", stop: "102000", leverage: 1, spec: BTC, costs: COSTS })
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toMatch(/minimal/)
  })

  it("dibatasi margin tersedia", () => {
    const r = sizeShort({ equity: "100", available: "40", riskRate: "0.05", entry: "100000", stop: "100500", leverage: 1, spec: BTC, costs: COSTS })
    expect(r.ok).toBe(true)
    expect(r.marginCapped).toBe(true)
    expect(Number(r.margin)).toBeLessThanOrEqual(40)
  })

  it("ekuitas & saldo tersedia: rugi belum terealisasi mengurangi tersedia, untung tidak menambah", () => {
    const pos = [{ symbol: "BTCUSDT", entryPrice: "100000", qty: "0.001", margin: "20" }]
    const loss = accountSnapshot("100", pos, new Map([["BTCUSDT", "101000"]]))
    expect(loss.equity).toBe("99")
    expect(loss.available).toBe("79")
    const gain = accountSnapshot("100", pos, new Map([["BTCUSDT", "99000"]]))
    expect(gain.equity).toBe("101")
    expect(gain.available).toBe("80")
  })

  it("drawdown maksimal", () => {
    expect(maxDrawdown(["100", "110", "88", "120"]).maxDd).toBeCloseTo(0.2)
  })
})

describe("aturan otomasi", () => {
  const ctx = (over: Partial<Parameters<typeof checkAutomationRules>[1]> = {}) => ({
    now: 1_000,
    signal: { key: "k1", symbol: "BTCUSDT", interval: "1h", confidence: 80, riskReward: 2.5, expiresAt: 2_000, classification: "STRONG_SHORT" },
    openPositions: [],
    dayStartEquity: "100",
    equity: "100",
    consecutiveLosses: 0,
    lastExitAt: null,
    usedSignalKeys: new Set<string>(),
    dataAgeMs: 1_000,
    ...over,
  })

  it("sinyal valid lolos", () => {
    expect(checkAutomationRules(DEFAULT_AUTOMATION_RULES, ctx()).ok).toBe(true)
  })
  it("sinyal duplikat ditolak", () => {
    const r = checkAutomationRules(DEFAULT_AUTOMATION_RULES, ctx({ usedSignalKeys: new Set(["k1"]) }))
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toMatch(/duplikat/)
  })
  it("kedaluwarsa, basi, confidence & RR rendah ditolak", () => {
    const r = checkAutomationRules(
      DEFAULT_AUTOMATION_RULES,
      ctx({ now: 5_000, dataAgeMs: 60_000, signal: { ...ctx().signal, confidence: 60, riskReward: 1.2, expiresAt: 2_000 } })
    )
    expect(r.reasons).toHaveLength(4)
  })
  it("rugi harian & rugi beruntun menjeda otomasi", () => {
    expect(checkAutomationRules(DEFAULT_AUTOMATION_RULES, ctx({ equity: "94" })).pause).toMatch(/harian/)
    expect(checkAutomationRules(DEFAULT_AUTOMATION_RULES, ctx({ consecutiveLosses: 3 })).pause).toMatch(/beruntun/)
  })
  it("batas posisi bersamaan & posisi ganda di simbol sama", () => {
    const three = [{ symbol: "A" }, { symbol: "B" }, { symbol: "C" }]
    expect(checkAutomationRules(DEFAULT_AUTOMATION_RULES, ctx({ openPositions: three })).ok).toBe(false)
    expect(checkAutomationRules(DEFAULT_AUTOMATION_RULES, ctx({ openPositions: [{ symbol: "BTCUSDT" }] })).ok).toBe(false)
  })
  it("cooldown setelah trade terakhir", () => {
    expect(checkAutomationRules(DEFAULT_AUTOMATION_RULES, ctx({ now: 10 * 60_000, lastExitAt: 0 })).ok).toBe(false)
  })
})
