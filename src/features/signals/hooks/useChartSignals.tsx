import { useCallback, useMemo } from "react"
import type { MarketSymbol } from "@/features/watchlist/market"
import { CHART_BARS, INTERVAL_LABELS } from "@/features/watchlist/constants"
import { INTERVAL_MS } from "@/types/market"
import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { PREVIEW_PREFIX, buildLevels, buildMarkers } from "../chart-view"
import { SignalCard } from "../components/SignalCard"
import { SignalInfoBar } from "../components/SignalInfoBar"
import { SignalSettingsMenu } from "../components/SignalSettingsMenu"
import { updateSignalSettings, useSignalSettings } from "../settings"
import { useSignalAlerts } from "./useSignalAlerts"
import { useSignalEngine } from "./useSignalEngine"

interface UseChartSignalsOptions {
  item: MarketSymbol
  interval: MarketInterval
  candles: OHLCV[]
  source: CandleSource | null
}

/** Semua yang dibutuhkan TradingViewChart untuk menampilkan sinyal. */
export function useChartSignals({
  item,
  interval,
  candles,
  source,
}: UseChartSignalsOptions) {
  const settings = useSignalSettings()
  const { enabled, config, feePct, slippagePct, notional } = settings
  const { showBuy, showSell, showHistory, showPreview } = settings
  const engine = useSignalEngine({
    item,
    interval,
    candles,
    source,
    config,
    enabled,
  })
  const { signals, since, confirmed, eligibility, htfInterval } = engine
  // Sumber dengan histori pendek: candle tertua di chart tidak punya panah.
  const chartStart = (candles.at(-CHART_BARS) ?? candles.at(0))?.time ?? 0
  const arrowsSince = since !== null && since > chartStart ? since : null
  const intervalMs = INTERVAL_MS[interval]
  const htfLabel = htfInterval ? INTERVAL_LABELS[htfInterval] : null

  const arrowsVisible =
    enabled && (eligibility.arrowsByDefault || settings.showOnShortTimeframes)

  const preview = engine.preview?.signal ?? null
  // Preview dibuat ulang tiap tick; panah cukup disusun ulang saat preview
  // muncul, hilang, atau berganti.
  const previewId = preview?.id ?? null
  const markers = useMemo(
    () =>
      arrowsVisible
        ? buildMarkers(signals, preview, {
            showBuy,
            showSell,
            showHistory,
            showPreview,
          })
        : [],
    [
      arrowsVisible,
      signals,
      previewId,
      showBuy,
      showSell,
      showHistory,
      showPreview,
    ]
  )

  const costs = useMemo(() => ({ feePct, slippagePct }), [feePct, slippagePct])
  const levelsVisible = arrowsVisible && settings.showLevels
  const levels = useMemo(
    () =>
      levelsVisible
        ? buildLevels(
            confirmed,
            signals.find((s) => s.id === confirmed?.open?.signalId),
            costs
          )
        : [],
    [levelsVisible, confirmed, signals, costs]
  )

  const renderMarkerCard = useCallback(
    (id: string) => {
      const signal = id.startsWith(PREVIEW_PREFIX)
        ? preview
        : signals.find((s) => s.id === id)
      return signal ? (
        <SignalCard
          signal={signal}
          htfLabel={htfLabel}
          costs={costs}
          notional={notional}
        />
      ) : null
    },
    [signals, preview, htfLabel, costs, notional]
  )

  useSignalAlerts({
    scope: confirmed
      ? `${item.exchange}:${item.symbol}:${interval}:${JSON.stringify(config)}`
      : null,
    title: `${item.symbol} ${INTERVAL_LABELS[interval]}`,
    signals,
    intervalMs,
    notify: arrowsVisible && settings.notify,
    sound: arrowsVisible && settings.sound,
  })

  return {
    markers,
    levels,
    renderMarkerCard,
    toolbarExtra: <SignalSettingsMenu settings={settings} />,
    infoBar:
      enabled && candles.length > 0 ? (
        <SignalInfoBar
          eligibility={eligibility}
          isLoading={engine.isLoading}
          evaluation={confirmed}
          preview={arrowsVisible && showPreview ? preview : null}
          summary={engine.summary}
          lastSignal={signals.at(-1)}
          arrowsSince={arrowsVisible ? arrowsSince : null}
          intervalMs={intervalMs}
          htfLabel={htfLabel}
          arrowsHidden={!arrowsVisible}
          onShowArrows={() =>
            updateSignalSettings({ showOnShortTimeframes: true })
          }
        />
      ) : null,
  }
}
