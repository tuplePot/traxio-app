import type { OHLCV } from "@/types/trading"
import { isNum } from "./primitives"
import { BREAKOUT_FAMILY, TREND_FAMILY } from "./strategies"
import { VALIDATION_LABEL, isTradable } from "./validation"
import type {
  EngineConfig,
  FilterResult,
  IndicatorSnapshot,
  MtfContext,
  Regime,
  ScoreResult,
  Setup,
  StructureSnapshot,
  TradePlan,
  ValidationStatus,
} from "./types"
import { CONTEXT_LABEL } from "./timeframes"
import type { TimeframeProfile } from "./timeframes"

/**
 * Lapisan validasi setelah strategi mengusulkan setup. Semua aturan memakai
 * data yang sudah ada saat candle close, jadi hasilnya bisa diulang persis.
 */
export interface FilterInput {
  candle: OHLCV
  setup: Setup
  plan: TradePlan
  s: IndicatorSnapshot
  structure: StructureSnapshot
  regime: Regime
  mtf: MtfContext
  score: ScoreResult
  config: EngineConfig
  tf: TimeframeProfile
  validation: ValidationStatus
  /** Nilai transaksi harian rata-rata & batas minimalnya. */
  dailyTurnover: number
  minDailyTurnover: number
  /** Spread live dalam persen; null = tidak diketahui (tidak dinilai). */
  spreadPct: number | null
  /** Candle sejak sinyal searah / berlawanan terakhir; null = belum ada. */
  barsSinceSame: number | null
  barsSinceOpposite: number | null
  /** Sudah ada sinyal searah yang belum selesai (menunggu entry / aktif). */
  hasOpenSameSide: boolean
  /** Ada celah data di candle terakhir (riwayat tidak lengkap). */
  recentGap: boolean
  firstBarOfSession: boolean
  /** Candle sejak dugaan aksi korporasi (gap ekstrem saham); null = tidak ada. */
  barsSinceCorporateAction: number | null
}

const fmt = (n: number) => (n >= 100 ? n.toFixed(2) : n.toPrecision(5))

export function evaluateFilters(f: FilterInput): FilterResult[] {
  const { candle: c, setup, plan, s, regime, mtf, score, config, tf } = f
  const d = setup.side
  const out: FilterResult[] = []
  const add = (
    id: FilterResult["id"],
    label: string,
    passed: boolean,
    detail: string,
    severity: FilterResult["severity"] = "block"
  ) => out.push({ id, label, passed, severity, detail })

  add(
    "data_quality",
    "Riwayat candle lengkap",
    !f.recentGap,
    f.recentGap ? "Ada celah data di 20 candle terakhir" : "Tanpa celah"
  )

  const liquid = f.dailyTurnover >= f.minDailyTurnover
  add(
    "liquidity",
    "Likuiditas cukup",
    liquid,
    isNum(f.dailyTurnover)
      ? `Nilai transaksi ±${compact(f.dailyTurnover)}/hari, minimal ${compact(f.minDailyTurnover)}`
      : "Volume tidak tersedia"
  )
  if (f.spreadPct !== null) {
    const spreadR = (c.close * f.spreadPct) / 100 / plan.risk
    add(
      "spread",
      "Spread wajar",
      f.spreadPct <= 0.3 && spreadR <= 0.1,
      `Spread ${f.spreadPct.toFixed(3)}% (${spreadR.toFixed(2)}R)`
    )
  }

  add(
    "abnormal",
    "Kondisi pasar normal",
    regime.abnormal.length === 0,
    regime.abnormal.join("; ") || "Tidak ada anomali harga/volume"
  )
  add(
    "volatility",
    "Volatilitas tidak ekstrem",
    regime.volatility !== "EXTREME",
    `Volatilitas ${regime.volatility.toLowerCase()} (persentil ATR ${Math.round(s.atrRank * 100)})`,
    regime.volatility === "EXTREME" ? "block" : "warn"
  )

  const trendFamily = TREND_FAMILY.has(setup.strategy)
  if (trendFamily && config.minTrendEr > 0)
    add(
      "chop",
      "Pasar tidak choppy",
      !(s.er < config.minTrendEr && !(s.adx >= 25)),
      `Efisiensi ${s.er.toFixed(2)}, ADX ${isNum(s.adx) ? s.adx.toFixed(0) : "–"}`
    )

  const majorAgainst = mtf.major?.direction === -d
  const confAgainst = mtf.confirmation?.direction === -d
  const majorLabel = mtf.majorInterval ? CONTEXT_LABEL[mtf.majorInterval] : "–"
  const confLabel = mtf.confirmationInterval ? CONTEXT_LABEL[mtf.confirmationInterval] : "–"
  const reversalFamily = setup.strategy === "REVERSAL" || setup.strategy === "RANGE_REVERSION"
  if (config.htfAlignment !== "none" && !reversalFamily) {
    add(
      "htf_conflict",
      `Tren ${majorLabel} tidak berlawanan`,
      !majorAgainst,
      mtf.major ? `Tren ${majorLabel}: ${mtf.major.trend.toLowerCase()}` : `Data ${majorLabel} belum cukup`
    )
    add(
      "htf_conflict",
      `Tren ${confLabel} tidak berlawanan`,
      !confAgainst,
      mtf.confirmation ? `Tren ${confLabel}: ${mtf.confirmation.trend.toLowerCase()}` : `Data ${confLabel} belum cukup`,
      config.htfAlignment === "both" ? "block" : "warn"
    )
  } else if (majorAgainst || confAgainst) {
    add("htf_conflict", "Searah timeframe besar", false, "Sinyal melawan tren timeframe besar (counter-trend)", "warn")
  }

  const directional = Math.round(score.directional)
  // Strategi kontra-tren masuk saat skor arah belum pulih: cukup tidak sangat berlawanan.
  const minScore = reversalFamily ? Math.max(0, config.minDirectionalScore - 30) : config.minDirectionalScore
  add(
    "score",
    d === 1 ? `Skor arah minimal ${minScore}` : `Skor arah maksimal ${100 - minScore}`,
    d === 1 ? directional >= minScore : directional <= 100 - minScore,
    `${directional}/100`
  )

  if (trendFamily && isNum(s.rsi))
    add(
      "momentum",
      "Momentum tidak melawan",
      d * (s.rsi - 50) >= -5,
      `RSI ${s.rsi.toFixed(0)}`
    )

  if (!reversalFamily) {
    const extension = (d * (c.close - s.emaFast)) / s.atr
    add(
      "overextended",
      "Harga tidak terlalu jauh dari EMA20",
      extension <= config.maxExtensionAtr && (d === 1 ? s.rsi <= 80 : s.rsi >= 20),
      `${extension.toFixed(1)} ATR dari EMA20, RSI ${s.rsi.toFixed(0)}`,
      // Hanya peringatan: ablasi train+validation (1H/4H/1D crypto) menunjukkan
      // memblokir di sini menurunkan expectancy +0,08–0,11R. Lihat BACKTESTING.md.
      "warn"
    )
  }

  if (BREAKOUT_FAMILY.has(setup.strategy)) {
    const range = c.high - c.low
    const wick = d === 1 ? c.high - c.close : c.close - c.low
    const beyond = (d * (c.close - setup.invalidation)) / s.atr
    add(
      "fake_breakout",
      "Breakout bersih",
      range > 0 && wick / range < 0.5 && beyond >= 0.1,
      `Ekor ${range > 0 ? Math.round((wick / range) * 100) : 0}% dari rentang, close ${beyond.toFixed(2)} ATR di luar level`
    )
    add(
      "volume",
      "Breakout dengan volume",
      s.rvol >= Math.max(1, config.minBreakoutRvol),
      `${s.rvol.toFixed(2)}× rata-rata`
    )
  } else {
    add("volume", "Volume tidak kering", s.rvol >= 0.6 || s.rvol === 0, `${s.rvol.toFixed(2)}× rata-rata`, "warn")
  }

  const opposing = d === 1 ? f.structure.resistance : f.structure.support
  const entry = (plan.entryLow + plan.entryHigh) / 2
  if (opposing && config.minRoomR > 0) {
    const edge = d === 1 ? opposing.low : opposing.high
    const room = (d * (edge - entry)) / plan.risk
    // Zona yang sudah ditembus candle ini bukan penghalang lagi.
    if (room > 0)
      add(
        "room",
        `Ruang ke ${d === 1 ? "resistance" : "support"} ≥ ${config.minRoomR}R`,
        room >= config.minRoomR,
        `${d === 1 ? "Resistance" : "Support"} ${fmt(edge)} = ${room.toFixed(1)}R`
      )
  }

  add(
    "cost",
    "Biaya wajar terhadap risiko",
    plan.costR <= config.maxCostR,
    `Biaya bolak-balik ${plan.costR.toFixed(2)}R`
  )

  add(
    "cooldown",
    `Jeda ${tf.cooldownBars} candle antar sinyal`,
    f.barsSinceSame === null || f.barsSinceSame >= tf.cooldownBars,
    f.barsSinceSame === null ? "Belum ada sinyal searah" : `${f.barsSinceSame} candle sejak sinyal searah`
  )
  add(
    "flip",
    "Tidak bolak-balik arah",
    f.barsSinceOpposite === null || f.barsSinceOpposite >= tf.flipGuardBars,
    f.barsSinceOpposite === null
      ? "Belum ada sinyal berlawanan"
      : `${f.barsSinceOpposite} candle sejak sinyal berlawanan (minimal ${tf.flipGuardBars})`
  )
  add(
    "duplicate",
    "Tidak ada sinyal searah yang masih berjalan",
    !f.hasOpenSameSide,
    f.hasOpenSameSide ? "Sinyal sebelumnya masih menunggu entry / aktif" : "Kosong"
  )
  if (f.firstBarOfSession)
    add("session", "Bukan candle pembukaan sesi", false, "Candle pertama hari bursa rawan gap & lelang pembukaan")
  if (f.barsSinceCorporateAction !== null)
    add(
      "corporate_action",
      "Tidak dekat dugaan aksi korporasi",
      f.barsSinceCorporateAction > 20,
      `Gap ekstrem ${f.barsSinceCorporateAction} candle lalu (split/right issue?)`
    )

  if (config.validationGate) {
    const ok = isTradable(f.validation)
    add(
      "validation",
      "Strategi tervalidasi di backtest",
      ok || config.allowUnvalidated,
      VALIDATION_LABEL[f.validation],
      ok ? "block" : config.allowUnvalidated ? "warn" : "block"
    )
  }
  return out
}

export const blockingFailures = (filters: FilterResult[]) =>
  filters.filter((x) => !x.passed && x.severity === "block")

function compact(n: number): string {
  if (!isNum(n)) return "–"
  const abs = Math.abs(n)
  if (abs >= 1e12) return `${(n / 1e12).toFixed(1)}T`
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)}M`
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}jt`
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}rb`
  return n.toFixed(0)
}
