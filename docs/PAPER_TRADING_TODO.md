# Bitget short + paper trading: progress notes

Migration 0004 APPLIED to Neon on 2026-12-17 (11 pt_ tables). Merged to main (3f0c761).

## Done
- Backend, engine, backtest, analytics, worker/cron integration, server functions (see git history).
- UI, completed 2026-12-18:
  - Short `detail/ChartTabContent.tsx`: symbol input, chart timeframes, markers (signals, CLOSE SHORT, trade entry/exit,
    positions), levels (active plan, position entry/SL/TP/liquidation), overlay toggles, live WS candles (REST poll for
    1d/1w), `components/ShortSignalPanel.tsx`, "Paper short" button with plan + `evaluationKey`.
    Pure helpers in `chart-view.ts` (+ tests).
  - Paper tabs: Overview (stats, equity + drawdown charts, reset dialog), Positions (live PnL, partial close,
    SL/TP/trailing edit, pending orders, order/ledger history, fee settings), Automation (config form, controls,
    decision log), Journal (filters, sort, CSV export, snapshot dialog), Analytics (metrics, groups, histogram,
    daily PnL, date range, sample warning), Backtest (form, OOS / walk-forward, saved list).
  - Shared components in `src/features/paper/components/`; `csv.ts` (+ tests).
  - `src/components/ui/switch.tsx` deleted.
- Docs: `docs/PAPER_TRADING.md`, `docs/SHORT_ENGINE.md`.
- Verified: typecheck clean, 281/281 tests, `bun run build` ok, prod smoke test (`/login`, `/api/auth/get-session` 200).

## Remaining
1. `bun run lint` still fails on pre-existing errors in files outside this UI work (server/*.ts, paper/server/*,
   short/server/scan.ts, EngineStatus.tsx) — mostly `no-unnecessary-condition`.
2. Manual browser check of the new tabs while logged in (with the worker running).
3. Commit and push only when asked.
