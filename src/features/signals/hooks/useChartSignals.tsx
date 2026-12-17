import { useCallback, useMemo } from "react"
import type { MarketSymbol } from "@/features/watchlist/market"
import { CHART_BARS, INTERVAL_LABELS } from "@/features/watchlist/constants"
import { INTERVAL_MS } from "@/types/market"
import type { CandleSource, MarketInterval } from "@/types/market"
import type { OHLCV } from "@/types/trading"
import { EXIT_SUFFIX, PREVIEW_PREFIX, buildLevels, buildMarkers, openSignal } from "../chart-view"
import { SignalCard } from "../components/SignalCard"
import { SignalInfoBar } from "../components/SignalInfoBar"
import { SignalSettingsMenu } from "../components/SignalSettingsMenu"
import { ENGINE_VERSION, configHash } from "../engine/presets"
import { validationMarket } from "../engine/validation"
import type { PersistScope } from "../persistence"
import { useSignalSettings } from "../settings"
import { useSignalAlerts } from "./useSignalAlerts"
import { useSignalEngine } from "./useSignalEngine"
import { useSignalPersistence } from "./useSignalPersistence"

interface UseChartSignalsOptions {
  item: MarketSymbol
  interval: MarketInterval
  candles: OHLCV[]
  source: CandleSource | null
}

/** Semua yang dibutuhkan TradingViewChart untuk menampilkan sinyal. */
export function useChartSignals({ item, interval, candles, source }: UseChartSignalsOptions) {
  const settings = useSignalSettings()
  const { enabled, config, notional } = settings
  const { showLong, showShort, showExits, showHistory, showPreview, showLevels, showZones } = settings
  const engine = useSignalEngine({ item, interval, candles, source, config, enabled })
  const { signals, since, confirmed, quality, profile, runtime } = engine
  // Sumber dengan histori pendek: candle tertua di chart tidak punya penanda.
  const chartStart = (candles.at(-CHART_BARS) ?? candles.at(0))?.time ?? 0
  const arrowsSince = since !== null && since > chartStart ? since : null
  const intervalMs = INTERVAL_MS[interval]

  const preview = engine.preview?.signal ?? null
  // Preview dibuat ulang tiap tick; penanda cukup disusun ulang saat preview
  // muncul, hilang, atau berganti.
  const previewId = preview?.id ?? null
  const markers = useMemo(
    () =>
      enabled ? buildMarkers(signals, preview, { showLong, showShort, showExits, showHistory, showPreview }) : [],
    [enabled, signals, previewId, showLong, showShort, showExits, showHistory, showPreview]
  )

  const open = useMemo(() => openSignal(signals), [signals])
  const levels = useMemo(
    () => (enabled ? buildLevels(open, confirmed, { showLevels, showZones }) : []),
    [enabled, open, confirmed, showLevels, showZones]
  )

  const costs = runtime?.costs ?? profile.costs
  const renderMarkerCard = useCallback(
    (id: string) => {
      const signal = id.startsWith(PREVIEW_PREFIX)
        ? preview
        : signals.find((s) => s.id === id.replace(EXIT_SUFFIX, ""))
      return signal ? (
        <SignalCard
          signal={signal}
          interval={interval}
          market={validationMarket(profile.venue)}
          costs={costs}
          notional={notional}
        />
      ) : null
    },
    [signals, preview, interval, profile.venue, costs, notional]
  )

  const ready = enabled && confirmed !== null
  const persistScope = useMemo<PersistScope | null>(
    () =>
      ready
        ? {
            engineVersion: ENGINE_VERSION,
            configHash: configHash(config),
            assetClass: profile.assetClass,
            exchange: item.exchange,
            symbol: item.symbol,
            interval,
          }
        : null,
    [ready, config, profile.assetClass, item.exchange, item.symbol, interval]
  )
  useSignalPersistence({ scope: persistScope, signals, corrections: engine.corrections })

  useSignalAlerts({
    scope: confirmed ? `${item.exchange}:${item.symbol}:${interval}:${JSON.stringify(config)}` : null,
    title: `${item.symbol} ${INTERVAL_LABELS[interval]}`,
    signals,
    intervalMs,
    notify: enabled && settings.notify,
    sound: enabled && settings.sound,
  })

  return {
    markers,
    levels,
    renderMarkerCard,
    toolbarExtra: <SignalSettingsMenu settings={settings} />,
    infoBar:
      enabled && candles.length > 0 ? (
        <SignalInfoBar
          quality={quality}
          isLoading={engine.isLoading}
          evaluation={confirmed}
          preview={showPreview ? preview : null}
          open={open}
          lastSignal={signals.at(-1)}
          corrections={engine.corrections}
          arrowsSince={arrowsSince}
        />
      ) : null,
  }
}
