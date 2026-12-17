/**
 * Penilaian short untuk satu candle CLOSE. Fungsi murni: input deret kausal +
 * index → hasil. Dipakai identik oleh scanner live, otomasi, chart, dan backtest.
 *
 * Skor = jumlah poin dari 7 kelompok independen (maks 100), masing-masing
 * dibatasi (GROUP_MAX). Skor TIDAK dikalibrasi sebagai peluang profit.
 * Overbought saja tidak pernah memberi poin: momentum hanya dihitung kalau
 * sudah berbalik turun.
 */
import { INTERVAL_MS } from "@/types/market"
import type { MarketInterval } from "@/types/market"
import { GROUP_MAX, SHORT_STRATEGY_VERSION } from "./types"
import type {
  Direction,
  GroupScore,
  MarketInputs,
  ScoreGroup,
  ScoreItem,
  ShortClass,
  ShortEngineConfig,
  ShortEvaluation,
  ShortIndicators,
  TradePlan,
} from "./types"
import { MIN_BARS, directionOf } from "./series"
import type { ShortSeries } from "./series"

export interface EvaluateOptions {
  symbol: string
  config: ShortEngineConfig
  market?: MarketInputs
  /** Posisi/sinyal short yang masih aktif → engine bisa memberi CLOSE SHORT. */
  activeShort?: { entry: number; stopLoss: number } | null
}

const fmt = (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : "–")
const pct = (n: number, d = 2) => `${(n * 100).toFixed(d)}%`

export function roundToTick(price: number, tick: number | null, mode: "up" | "down" | "near" = "near"): number {
  if (!tick || !(tick > 0)) return price
  const steps = price / tick
  const n = mode === "up" ? Math.ceil(steps - 1e-9) : mode === "down" ? Math.floor(steps + 1e-9) : Math.round(steps)
  // Bulatkan ke jumlah desimal tick supaya tidak ada sisa float (0.1 × 3 = 0.30000000000000004).
  const decimals = Math.max(0, -Math.floor(Math.log10(tick)) + 1)
  return Number((n * tick).toFixed(Math.min(decimals + 2, 12)))
}

function atrRank(series: ShortSeries, i: number): number {
  const cur = series.atr[i] / series.candles[i].close
  if (!Number.isFinite(cur)) return 0.5
  let below = 0
  let total = 0
  for (let j = Math.max(14, i - 100); j < i; j++) {
    const v = series.atr[j] / series.candles[j].close
    if (!Number.isFinite(v)) continue
    total++
    if (v < cur) below++
  }
  return total === 0 ? 0.5 : below / total
}

export function indicatorsAt(series: ShortSeries, i: number): ShortIndicators {
  const c = series.candles[i]
  const atr = series.atr[i]
  const vs = series.volSma20[i]
  return {
    close: c.close,
    ema9: series.ema9[i],
    ema21: series.ema21[i],
    ema50: series.ema50[i],
    ema200: series.ema200[i],
    rsi: series.rsi[i],
    macdHist: series.macdHist[i],
    stochK: series.stochK[i],
    stochD: series.stochD[i],
    atr,
    atrPct: (atr / c.close) * 100,
    atrRank: atrRank(series, i),
    bbUpper: series.bbUpper[i],
    bbMiddle: series.bbMiddle[i],
    bbLower: series.bbLower[i],
    bbWidth: (series.bbUpper[i] - series.bbLower[i]) / series.bbMiddle[i],
    rvol: vs > 0 ? c.volume / vs : 0,
  }
}

/** Rencana trade short: stop di atas swing high terdekat (atau 1,5 ATR), TP 1R/2R/3R. */
export function buildShortPlan(series: ShortSeries, i: number, config: ShortEngineConfig): TradePlan | null {
  const c = series.candles[i]
  const atr = series.atr[i]
  if (!(atr > 0)) return null
  const st = series.structure[i]
  const entry = c.close
  let stop = entry + 1.5 * atr
  if (st.lastHigh !== null && st.lastHigh > entry && st.lastHigh - entry <= 3.5 * atr)
    stop = Math.max(st.lastHigh + 0.25 * atr, entry + 0.8 * atr)
  stop = roundToTick(stop, config.tickSize, "up")
  const risk = stop - entry
  if (!(risk > 0)) return null
  const support = st.support ? st.support.high : null
  // Target akhir = 3R, KECUALI ada support lebih dekat (antara 1R dan 3R): target
  // ditaruh tepat di atas support itu. RR jadi mencerminkan ruang gerak nyata.
  let final = entry - 3 * risk
  if (support !== null && support + 0.1 * atr < entry - 1.1 * risk && support > final) final = support + 0.1 * atr
  const tp1 = entry - risk
  const tp2 = Math.max(entry - 2 * risk, (tp1 + final) / 2)
  const tp = [
    roundToTick(tp1, config.tickSize, "down"),
    roundToTick(tp2, config.tickSize, "down"),
    roundToTick(final, config.tickSize, "up"),
  ] as [number, number, number]
  if (tp[2] <= 0 || !(tp[0] > tp[1] && tp[1] > tp[2])) return null
  const cost = entry * 2 * (config.feeRate + config.slippageRate)
  const riskReward = (entry - tp[2] - cost) / (risk + cost)
  return {
    entry,
    entryLow: roundToTick(entry - 0.15 * atr, config.tickSize, "down"),
    entryHigh: roundToTick(entry + 0.35 * atr, config.tickSize, "up"),
    stopLoss: stop,
    takeProfits: tp,
    riskReward,
    rrTargets: tp.map((t) => (entry - t) / risk) as [number, number, number],
    nearestSupport: support !== null && support < entry ? support : null,
  }
}

function emptyGroups(): Record<ScoreGroup, GroupScore> {
  const g = {} as Record<ScoreGroup, GroupScore>
  for (const k of Object.keys(GROUP_MAX) as ScoreGroup[]) g[k] = { points: 0, max: GROUP_MAX[k], available: false, confirms: false }
  return g
}

export function evaluateShortAt(series: ShortSeries, i: number, opts: EvaluateOptions): ShortEvaluation {
  const { config } = opts
  const interval: MarketInterval = series.interval
  const ms = INTERVAL_MS[interval]
  const c = series.candles[i]
  const ind = indicatorsAt(series, i)
  const st = series.structure[i]
  const market = opts.market ?? {}
  const items: ScoreItem[] = []
  const reasons: string[] = []
  const risks: string[] = []
  const vetoes: string[] = []
  const add = (group: ScoreGroup, id: string, label: string, max: number, points: number, available: boolean, detail: string) => {
    items.push({ group, id, label, max, points: available ? points : 0, available, detail })
    if (available && points > 0) reasons.push(`${label}: ${detail}`)
  }
  const ready = i >= MIN_BARS - 1 && ind.atr > 0 && !Number.isNaN(ind.ema50) && !Number.isNaN(ind.macdHist)

  const htfDir = series.htf[i]
  const trend = directionOf(ind.close, ind.ema21, ind.ema50, i >= 3 ? series.ema50[i - 3] : NaN)
  const macdPrev = series.macdHist[i - 1]
  const rsiPrev = series.rsi[i - 1]
  const momentum: Direction =
    ind.macdHist < 0 && ind.macdHist < macdPrev && ind.rsi < 50
      ? "BEARISH"
      : ind.macdHist > 0 && ind.macdHist > macdPrev && ind.rsi > 50
        ? "BULLISH"
        : "NEUTRAL"

  // ── HTF (maks 20) ──
  if (series.htfInterval)
    add(
      "htf",
      "htf_direction",
      `Arah ${series.htfInterval}`,
      20,
      htfDir === "BEARISH" ? 20 : htfDir === "NEUTRAL" ? 8 : 0,
      htfDir !== null,
      htfDir === "BEARISH" ? "turun (di bawah EMA50 yang menurun)" : htfDir === "NEUTRAL" ? "netral" : "naik — melawan short"
    )

  // ── Tren (maks 20) ──
  const below50 = ind.close < ind.ema50
  add("trend", "below_ema50", "Harga di bawah EMA50", 5, below50 ? 5 : 0, !Number.isNaN(ind.ema50), `close ${fmt(ind.close)} vs EMA50 ${fmt(ind.ema50)}`)
  const stack = ind.ema9 < ind.ema21 && ind.ema21 < ind.ema50
  add("trend", "ema_stack", "EMA 9 < 21 < 50", 7, stack ? 7 : 0, true, stack ? "urutan EMA bearish" : "EMA belum berurutan turun")
  const has200 = !Number.isNaN(ind.ema200)
  const below200 = has200 && (ind.ema50 < ind.ema200 || ind.close < ind.ema200)
  add("trend", "ema200", "Di bawah EMA200", 4, below200 ? 4 : 0, has200, has200 ? `EMA200 ${fmt(ind.ema200)}` : "histori < 200 candle")
  const slope21 = i >= 5 ? ind.ema21 - series.ema21[i - 5] : NaN
  add("trend", "ema21_slope", "EMA21 menurun", 4, slope21 < 0 ? 4 : 0, !Number.isNaN(slope21), `kemiringan 5 candle ${fmt(slope21 / ind.atr)} ATR`)

  // ── Struktur & pemicu (maks 20) ──
  const lhll = st.swingBias === -1
  add("structure", "lh_ll", "Lower high & lower low", 8, lhll ? 8 : 0, true, lhll ? "swing terakhir LH + LL" : `swing ${st.lastHighLabel ?? "?"} — belum LH/LL`)
  const bosAge = Math.min(st.eventAge["BOS:-1"] ?? 99, st.eventAge["CHOCH:-1"] ?? 99)
  const bosLevel = st.eventLevel["CHOCH:-1"] ?? st.eventLevel["BOS:-1"] ?? null
  const freshBreak = bosAge <= 3
  add("structure", "bos", "Break of structure turun", 6, freshBreak ? 6 : 0, true, freshBreak ? `close menembus swing low ${fmt(bosLevel ?? NaN)} (${bosAge} candle lalu)` : "tidak ada BOS bearish baru")
  // Breakdown: close di bawah support / low 20 candle, dan belum kembali ke atasnya.
  const supportLow = st.support?.low ?? NaN
  const breakdown =
    (Number.isFinite(series.donLow[i]) && c.close < series.donLow[i]) ||
    (Number.isFinite(supportLow) && c.close < supportLow && series.candles[i - 1]?.close >= supportLow)
  const failedUp = (st.eventAge["FAILED_BREAKOUT:-1"] ?? 99) <= 3
  const sweptHigh = (st.eventAge["SWEEP:-1"] ?? 99) <= 2 && c.close < c.open
  const rejection =
    st.resistance !== null && c.high >= st.resistance.low - 0.2 * ind.atr && c.close < st.resistance.low && c.close < c.open &&
    c.close - c.low < (c.high - c.low) / 3
  const retest = (st.eventAge["RETEST:-1"] ?? 99) <= 2
  const trigger = breakdown || failedUp || sweptHigh || rejection || retest
  const triggerText = breakdown
    ? "breakdown: close di bawah support / low 20 candle"
    : failedUp
      ? "breakout naik gagal (false breakout)"
      : sweptHigh
        ? "high disapu lalu ditutup turun (liquidity sweep)"
        : rejection
          ? "ditolak di resistance"
          : retest
            ? "retest level yang ditembus bertahan"
            : "belum ada pemicu"
  add("structure", "trigger", "Pemicu entry", 6, trigger ? 6 : 0, true, triggerText)

  // False breakdown: tembus ke bawah lalu kembali naik = jebakan short.
  const falseBreakdown =
    (st.eventAge["FAILED_BREAKOUT:1"] ?? 99) <= 3 || ((st.eventAge["SWEEP:1"] ?? 99) <= 1 && c.close > c.open)
  if (falseBreakdown) risks.push("Breakdown palsu baru terjadi (harga kembali ke atas level yang ditembus)")

  // ── Momentum (maks 15) ──
  const macdFalling = ind.macdHist < 0 && ind.macdHist < macdPrev
  add("momentum", "macd", "MACD histogram turun di bawah 0", 5, macdFalling ? 5 : 0, !Number.isNaN(ind.macdHist), `hist ${fmt(ind.macdHist, 4)}`)
  const rsiBear = ind.rsi < 50 && ind.rsi < rsiPrev && ind.rsi > 30
  add("momentum", "rsi", "RSI < 50 dan turun", 4, rsiBear ? 4 : 0, !Number.isNaN(ind.rsi), `RSI ${fmt(ind.rsi, 1)}`)
  const kPrev = series.stochK[i - 1]
  const dPrev = series.stochD[i - 1]
  const stochCross = kPrev >= dPrev && ind.stochK < ind.stochD && kPrev > 50
  const stochBear = ind.stochK < ind.stochD && ind.stochK > 20
  add("momentum", "stoch_rsi", "Stoch RSI berbalik turun", 3, stochCross ? 3 : stochBear ? 2 : 0, !Number.isNaN(ind.stochK), `K ${fmt(ind.stochK, 0)} / D ${fmt(ind.stochD, 0)}`)
  const bearDiv = st.divergence === -1
  add("momentum", "divergence", "Divergensi bearish RSI", 3, bearDiv && ind.macdHist < macdPrev ? 3 : 0, true, bearDiv ? "higher high harga, lower high RSI" : "tidak ada")
  if (ind.rsi > 70 && momentum !== "BEARISH") risks.push("RSI overbought tapi momentum belum berbalik — overbought saja bukan alasan short")

  // ── Volume (maks 10) ──
  const hasVolume = series.volSma20[i] > 0
  const bearCandle = c.close < c.open
  const volConfirm = bearCandle && ind.rvol >= 1.3
  add("volume", "rvol", "Volume konfirmasi candle turun", 6, volConfirm ? 6 : bearCandle && ind.rvol >= 1 ? 3 : 0, hasVolume, `volume ${fmt(ind.rvol, 2)}× rata-rata`)
  let downVol = 0
  let upVol = 0
  for (let j = Math.max(0, i - 4); j <= i; j++) {
    const k = series.candles[j]
    if (k.close < k.open) downVol += k.volume
    else upVol += k.volume
  }
  const sellPressure = downVol > upVol * 1.2
  add("volume", "pressure", "Tekanan jual 5 candle", 4, sellPressure ? 4 : 0, hasVolume, `vol turun/naik ${fmt(upVol > 0 ? downVol / upVol : downVol > 0 ? 9 : 1, 2)}×`)

  // ── Volatilitas (maks 5) ──
  const prevWidth = (series.bbUpper[i - 3] - series.bbLower[i - 3]) / series.bbMiddle[i - 3]
  const expanding = ind.bbWidth > prevWidth && ind.close < ind.bbMiddle
  const extreme = ind.atrRank > 0.95
  add("volatility", "expansion", "Volatilitas melebar ke bawah", 5, expanding && !extreme ? 5 : expanding ? 2 : 0, !Number.isNaN(ind.bbWidth), `lebar BB ${pct(ind.bbWidth)}; ATR ${fmt(ind.atrPct, 2)}% (peringkat ${(ind.atrRank * 100).toFixed(0)})`)
  if (extreme) risks.push("ATR di 5% teratas 100 candle — slippage & stop tersentuh lebih mungkin")

  // ── Pasar derivatif (maks 10; sebagian hanya live) ──
  const fr = market.fundingRate
  add("market", "funding", "Funding positif (long membayar)", 4, fr != null && fr > 0 ? (fr >= 0.0003 ? 4 : 2) : 0, fr != null, fr != null ? `funding ${pct(fr, 4)}` : "tidak tersedia")
  const oi = market.oiChangePct
  add("market", "oi", "Open interest naik saat harga turun", 3, oi != null && oi > 1 && ind.close < series.candles[Math.max(0, i - 5)].close ? 3 : 0, oi != null, oi != null ? `OI ${oi >= 0 ? "+" : ""}${fmt(oi)}%` : "tidak tersedia (tidak ada riwayat)")
  const book = market.bookImbalance
  add("market", "book", "Order book berat di sisi jual", 3, book != null && book < -0.1 ? 3 : 0, book != null, book != null ? `imbalance ${fmt(book * 100, 0)}%` : "tidak tersedia")
  if (fr != null && fr < -0.0005) vetoes.push(`Funding sangat negatif (${pct(fr, 3)}): short sudah ramai, risiko short squeeze`)

  // ── Agregasi kelompok (dengan batas per kelompok) ──
  const groups = emptyGroups()
  for (const it of items) {
    const g = groups[it.group]
    g.points += it.points
    if (it.available) g.available = true
  }
  for (const g of Object.values(groups)) {
    g.points = Math.min(g.points, g.max)
    g.confirms = g.available && g.points >= g.max / 2
  }
  const confidence = ready ? Math.round(Object.values(groups).reduce((s, g) => s + g.points, 0)) : 0
  const confirmations = Object.values(groups).filter((g) => g.confirms).length

  // ── Veto (AVOID SHORT) ──
  if (htfDir === "BULLISH") vetoes.push(`Timeframe ${series.htfInterval} sedang naik`)
  if (st.swingBias === 1 && ind.close > ind.ema50) vetoes.push("Struktur HH/HL dan harga di atas EMA50")
  if (Math.min(st.eventAge["BOS:1"] ?? 99, st.eventAge["CHOCH:1"] ?? 99) <= 3 && ind.close > ind.ema21) vetoes.push("Break of structure NAIK baru saja terjadi")

  // ── Rencana & syarat wajib ──
  const plan = ready ? buildShortPlan(series, i, config) : null
  const room = plan && plan.nearestSupport !== null ? (plan.entry - plan.nearestSupport) / (plan.stopLoss - plan.entry) : null
  const extension = (ind.ema21 - ind.close) / ind.atr
  const gates = [
    { id: "data", label: "Data cukup", passed: ready, detail: ready ? `${i + 1} candle` : `butuh ≥ ${MIN_BARS} candle & indikator siap` },
    { id: "trend", label: "Tren timeframe ini turun", passed: below50 && ind.ema21 < ind.ema50, detail: `close vs EMA50, EMA21 vs EMA50` },
    { id: "trigger", label: "Ada pemicu (breakdown / rejection / false breakout)", passed: trigger && !falseBreakdown, detail: falseBreakdown ? "breakdown palsu baru terjadi" : triggerText },
    { id: "momentum", label: "Momentum ikut turun", passed: momentum === "BEARISH" || macdFalling, detail: `MACD hist ${fmt(ind.macdHist, 4)}, RSI ${fmt(ind.rsi, 1)}` },
    { id: "not_oversold", label: "Tidak mengejar harga oversold", passed: ind.rsi >= 25 && extension <= 3, detail: `RSI ${fmt(ind.rsi, 1)}, jarak ke EMA21 ${fmt(extension, 1)} ATR` },
    { id: "rr", label: `Risk-reward ≥ ${config.minRiskReward}`, passed: !!plan && plan.riskReward >= config.minRiskReward, detail: plan ? `RR target akhir (net) ${fmt(plan.riskReward)}` : "tidak ada rencana" },
    { id: "room", label: "Ruang ke support ≥ 1R", passed: room === null || room >= 1, detail: room === null ? "tidak ada support dekat" : `${fmt(room)}R ke support ${fmt(plan!.nearestSupport!)}` },
  ]
  const gatesPassed = gates.every((g) => g.passed)

  // ── Klasifikasi ──
  let classification: ShortClass = "WAIT"
  const active = opts.activeShort
  const bullBreak = Math.min(st.eventAge["BOS:1"] ?? 99, st.eventAge["CHOCH:1"] ?? 99) <= 2
  if (ready && active && (c.close >= active.stopLoss || (ind.close > ind.ema21 && (bullBreak || momentum === "BULLISH")))) {
    classification = "CLOSE_SHORT"
  } else if (!ready) classification = "WAIT"
  else if (vetoes.length > 0) classification = "AVOID_SHORT"
  else if (gatesPassed && confidence >= config.strongMinConfidence && confirmations >= config.strongMinConfirmations)
    classification = "STRONG_SHORT"
  else if (gatesPassed && confidence >= config.shortMinConfidence && confirmations >= config.shortMinConfirmations)
    classification = "SHORT"

  const invalidation = plan
    ? [
        `Close di atas stop ${fmt(plan.stopLoss, 6).replace(/\.?0+$/, "")}`,
        "Close kembali di atas EMA21 disertai break of structure naik",
        `Entry tidak terisi sebelum ${config.expiryBars} candle berikutnya`,
      ]
    : []

  const generatedAt = c.time + ms
  return {
    symbol: opts.symbol,
    interval,
    strategyVersion: SHORT_STRATEGY_VERSION,
    classification,
    confidence,
    confirmations,
    groups,
    items,
    gates,
    vetoes,
    reasons,
    risks,
    invalidation,
    trend,
    htf: { interval: series.htfInterval, direction: htfDir },
    momentum,
    indicators: ind,
    market,
    plan,
    barTime: c.time,
    generatedAt,
    expiresAt: generatedAt + config.expiryBars * ms,
  }
}

export const isEntryClass = (c: ShortClass) => c === "SHORT" || c === "STRONG_SHORT"

export const signalKey = (e: Pick<ShortEvaluation, "strategyVersion" | "symbol" | "interval" | "barTime">) =>
  `${e.strategyVersion}|${e.symbol}|${e.interval}|${e.barTime}`
