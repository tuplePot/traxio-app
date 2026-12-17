CREATE TABLE "pt_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"session" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"initial_balance" numeric(38, 18) NOT NULL,
	"balance" numeric(38, 18) NOT NULL,
	"realized_pnl" numeric(38, 18) DEFAULT '0' NOT NULL,
	"total_fees" numeric(38, 18) DEFAULT '0' NOT NULL,
	"total_funding" numeric(38, 18) DEFAULT '0' NOT NULL,
	"total_slippage" numeric(38, 18) DEFAULT '0' NOT NULL,
	"peak_equity" numeric(38, 18) NOT NULL,
	"max_drawdown" double precision DEFAULT 0 NOT NULL,
	"settings" jsonb NOT NULL,
	"created_at" bigint NOT NULL,
	"archived_at" bigint
);
--> statement-breakpoint
CREATE TABLE "pt_automation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'STOPPED' NOT NULL,
	"pause_reason" text,
	"rules" jsonb NOT NULL,
	"state" jsonb NOT NULL,
	"started_at" bigint,
	"last_tick_at" bigint,
	"last_scan_at" bigint,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "pt_automation_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "pt_backtests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"interval" text NOT NULL,
	"from_time" bigint NOT NULL,
	"to_time" bigint NOT NULL,
	"strategy_version" text NOT NULL,
	"config" jsonb NOT NULL,
	"summary" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pt_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid,
	"at" bigint NOT NULL,
	"symbol" text,
	"interval" text,
	"signal_key" text,
	"action" text NOT NULL,
	"classification" text,
	"confidence" integer,
	"reasons" jsonb NOT NULL,
	"detail" jsonb
);
--> statement-breakpoint
CREATE TABLE "pt_engine" (
	"id" uuid PRIMARY KEY NOT NULL,
	"last_tick_at" bigint NOT NULL,
	"source" text NOT NULL,
	"market_feed" text NOT NULL,
	"last_error" text,
	"lease_holder" text,
	"lease_until" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pt_equity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"at" bigint NOT NULL,
	"balance" numeric(38, 18) NOT NULL,
	"equity" numeric(38, 18) NOT NULL,
	"unrealized_pnl" numeric(38, 18) NOT NULL,
	"used_margin" numeric(38, 18) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pt_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"position_id" uuid,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	"order_type" text,
	"ref_price" numeric(38, 18),
	"price" numeric(38, 18),
	"qty" numeric(38, 18),
	"notional" numeric(38, 18),
	"fee" numeric(38, 18) DEFAULT '0' NOT NULL,
	"slippage" numeric(38, 18) DEFAULT '0' NOT NULL,
	"gross_pnl" numeric(38, 18) DEFAULT '0' NOT NULL,
	"balance_delta" numeric(38, 18) NOT NULL,
	"balance_after" numeric(38, 18) NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pt_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"interval" text,
	"side" text DEFAULT 'SHORT' NOT NULL,
	"type" text NOT NULL,
	"status" text NOT NULL,
	"price" numeric(38, 18) NOT NULL,
	"qty" numeric(38, 18) NOT NULL,
	"leverage" integer NOT NULL,
	"reserved_margin" numeric(38, 18) DEFAULT '0' NOT NULL,
	"stop_loss" numeric(38, 18),
	"exit_plan" jsonb NOT NULL,
	"signal_key" text,
	"signal_snapshot" jsonb,
	"mode" text NOT NULL,
	"reason" text,
	"expires_at" bigint,
	"position_id" uuid,
	"checked_at" bigint NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pt_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"interval" text,
	"status" text NOT NULL,
	"state" jsonb NOT NULL,
	"entry_price" numeric(38, 18) NOT NULL,
	"qty" numeric(38, 18) NOT NULL,
	"margin" numeric(38, 18) NOT NULL,
	"leverage" integer NOT NULL,
	"signal_key" text,
	"signal_snapshot" jsonb,
	"strategy_version" text,
	"confidence" integer,
	"mode" text NOT NULL,
	"entry_reason" text,
	"exit_reason" text,
	"exit_price" numeric(38, 18),
	"opened_at" bigint NOT NULL,
	"closed_at" bigint,
	"last_funding_at" bigint NOT NULL,
	"checked_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pt_signals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"signal_key" text NOT NULL,
	"symbol" text NOT NULL,
	"interval" text NOT NULL,
	"strategy_version" text NOT NULL,
	"classification" text NOT NULL,
	"confidence" integer NOT NULL,
	"bar_time" bigint NOT NULL,
	"generated_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"price" numeric(38, 18) NOT NULL,
	"plan" jsonb,
	"snapshot" jsonb NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	CONSTRAINT "pt_signals_signal_key_unique" UNIQUE("signal_key")
);
--> statement-breakpoint
CREATE TABLE "pt_trades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"position_id" uuid NOT NULL,
	"session" integer NOT NULL,
	"symbol" text NOT NULL,
	"interval" text,
	"signal_key" text,
	"strategy_version" text,
	"direction" text DEFAULT 'SHORT' NOT NULL,
	"mode" text NOT NULL,
	"entry_price" numeric(38, 18) NOT NULL,
	"exit_price" numeric(38, 18) NOT NULL,
	"qty" numeric(38, 18) NOT NULL,
	"leverage" integer NOT NULL,
	"entry_time" bigint NOT NULL,
	"exit_time" bigint NOT NULL,
	"duration_ms" bigint NOT NULL,
	"stop_loss" numeric(38, 18),
	"take_profits" jsonb NOT NULL,
	"gross_pnl" numeric(38, 18) NOT NULL,
	"net_pnl" numeric(38, 18) NOT NULL,
	"fees" numeric(38, 18) NOT NULL,
	"funding" numeric(38, 18) NOT NULL,
	"slippage" numeric(38, 18) NOT NULL,
	"initial_risk" numeric(38, 18),
	"planned_risk_reward" double precision,
	"confidence" integer,
	"result" text NOT NULL,
	"entry_reason" text,
	"exit_reason" text NOT NULL,
	"market_conditions" jsonb,
	"indicators" jsonb,
	"signal_snapshot" jsonb,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	CONSTRAINT "pt_trades_position_id_unique" UNIQUE("position_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "pt_accounts_active_user_idx" ON "pt_accounts" USING btree ("user_id") WHERE status = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "pt_accounts_user_idx" ON "pt_accounts" USING btree ("user_id","session");--> statement-breakpoint
CREATE INDEX "pt_backtests_user_idx" ON "pt_backtests" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "pt_decisions_user_idx" ON "pt_decisions" USING btree ("user_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "pt_decisions_user_signal_action_idx" ON "pt_decisions" USING btree ("user_id","signal_key","action") WHERE signal_key is not null;--> statement-breakpoint
CREATE INDEX "pt_equity_account_idx" ON "pt_equity" USING btree ("account_id","at");--> statement-breakpoint
CREATE INDEX "pt_ledger_account_idx" ON "pt_ledger" USING btree ("account_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "pt_orders_account_signal_idx" ON "pt_orders" USING btree ("account_id","signal_key") WHERE signal_key is not null;--> statement-breakpoint
CREATE INDEX "pt_orders_status_idx" ON "pt_orders" USING btree ("status","symbol");--> statement-breakpoint
CREATE INDEX "pt_orders_account_idx" ON "pt_orders" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "pt_positions_account_status_idx" ON "pt_positions" USING btree ("account_id","status");--> statement-breakpoint
CREATE INDEX "pt_positions_status_symbol_idx" ON "pt_positions" USING btree ("status","symbol");--> statement-breakpoint
CREATE INDEX "pt_signals_symbol_idx" ON "pt_signals" USING btree ("symbol","interval","generated_at");--> statement-breakpoint
CREATE INDEX "pt_trades_user_exit_idx" ON "pt_trades" USING btree ("user_id","exit_time");--> statement-breakpoint
CREATE INDEX "pt_trades_account_idx" ON "pt_trades" USING btree ("account_id");