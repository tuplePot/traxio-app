# Bitget short + paper trading: progress notes

Branch: `feat/bitget-short-paper-trading` (nothing committed yet). Migration `drizzle/0004_paper_trading.sql` is **NOT applied** to Neon. Ask before running `bunx drizzle-kit migrate`.

## Done (tested)
- `src/lib/bitget/`: REST client, WebSocket manager, parsers, rate limit and cache. 19 tests.
- `src/features/short/engine/`: short signal engine. 11 tests.
- `src/features/paper/core/`: decimal position math, risk, account. 29 tests.
- `src/features/paper/backtest/` and `analytics.ts`. 12 tests.
- `src/features/paper/server/`, the server side of paper trading:
  - `market.ts`: Bitget market port.
  - `service.ts`: orders, triggers, funding, journal, lease, restart catch-up from 1m candles.
  - `automation.ts`: automated trading.
  - `runner.ts`: worker loop.
  - `service.test.ts`: 22 tests on PGlite.
- Total: 93/93 tests pass.
- Worker integration:
  - `src/bot/worker.ts` starts the paper engine (`PAPER_ENGINE=off` disables it).
  - `bun run paper` runs the engine on its own.
  - `/api/cron/paper` is a cron fallback using `CRON_SECRET`.
- Server functions: `src/server/short.ts` (scanner and detail) and `src/server/paper.ts` (overview, orders, close, risk edits, reset, journal, automation, backtest).
- Bitget added as a candle source in `src/server/market-data.ts`.
- Chart: EMA 9/21/200 indicators added.
- Nav items `/short` and `/paper`.
- UI done:
  - Routes `src/routes/_app/short.tsx` and `paper.tsx`.
  - Short `Content.tsx`, `ScannerTabContent.tsx`, `ShortClassBadge`, `hooks/useBitgetLive.ts`.
  - Paper `Content.tsx`, `PaperBadge`, `EngineStatus`, `format.ts`, `hooks/usePaperOverview.ts`.
  - `src/components/charts/TimeSeriesChart.tsx`.

## Remaining (the build is currently BROKEN until these exist)
1. `src/features/short/detail/ChartTabContent.tsx`:
   - Symbol input and timeframe toggle, using `getShortDetail`.
   - `TradingViewChart` markers: signals, CLOSE SHORT events, trade entries and exits.
   - Price levels: plan entry, SL and TPs; positions' stop and liquidation.
   - Overlay toggles (ToggleGroup, multiple).
   - Live candles via `useLiveKline`; for 1d/1w, poll REST instead.
   - Side card: score groups, gates, reasons, risks, invalidation, an RR bar, and funding/OI/book values.
   - A "Paper short" button that opens the order dialog with the plan and `evaluationKey`.
2. ~~OrderDialog~~ — DONE: `src/features/paper/components/OrderDialog.tsx` (`<OrderDialog trigger={<Button/>} defaults={{symbol, interval, stopLoss, takeProfits, signalKey}} />`).
3. Paper detail tabs in `src/features/paper/detail/`:
   - `OverviewTabContent`:
     - Balance, equity, available, margin, realized and unrealized PnL, ROI, fees, funding, daily PnL, max drawdown (use `useLivePositions`).
     - Equity chart from `getPaperEquity` (baseline chart) and a drawdown chart (`drawdownSeries`).
     - Reset dialog (AlertDialog) calling `resetPaperAccount` with confirm "RESET".
   - `PositionsTabContent`:
     - Open positions with live PnL, a close action (partial: 25/50/100%), and edit SL/TP/trailing via `updatePaperPositionRisk`.
     - Pending orders with a cancel button; order and ledger history (`getPaperOrderHistory`).
     - Fee/slippage/leverage settings (`updatePaperSettings`).
   - `AutomationTabContent`: config form (`updatePaperAutomation`), Start/Pause/Resume/Stop (`controlPaperAutomation`), and the decision log (`getPaperAutomation`).
   - `JournalTabContent`: `getPaperJournal`; filter, search and sort; CSV export (client side); a signal snapshot dialog.
   - `AnalyticsTabContent`:
     - `computeMetrics` and `groupMetrics` across all dimensions, filtered by date range.
     - `pnlHistogram` and `dailyPnl` charts.
     - Sample-quality warning.
   - `BacktestTabContent`: form calling `runPaperBacktest` (OOS / walk-forward), the results and equity, and the saved-backtest list.
4. Delete `src/components/ui/switch.tsx` if it stays unused.
5. Docs: `docs/PAPER_TRADING.md` and `docs/SHORT_ENGINE.md` covering:
   - Scoring, gates, no repainting, conservative same-candle SL/TP ordering.
   - Limits: no order book or OI in backtests; WS kline only up to 4h; 6000-bar backtest cap.
6. Verification:
   - `bun run build` (this also regenerates `routeTree.gen.ts`), `bun run typecheck`, `bun run lint`, `bun test`.
   - Smoke test the production server: `PORT=3005 node .output/server/index.mjs`, then curl `/login` and `/api/auth/get-session`.
7. Ask the user before applying migration 0004 to Neon. Commit and push only when asked.
