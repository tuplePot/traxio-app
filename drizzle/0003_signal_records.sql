CREATE TABLE "signal_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"signal_key" text NOT NULL,
	"change" text NOT NULL,
	"detected_at" bigint NOT NULL,
	"detail" text NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "signal_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"signal_key" text NOT NULL,
	"engine_version" text NOT NULL,
	"config_hash" text NOT NULL,
	"asset_class" text NOT NULL,
	"exchange" text NOT NULL,
	"symbol" text NOT NULL,
	"interval" text NOT NULL,
	"kind" text NOT NULL,
	"side" integer NOT NULL,
	"strategy" text,
	"validation" text NOT NULL,
	"classification" text NOT NULL,
	"directional" double precision NOT NULL,
	"regime" text NOT NULL,
	"signal_time" bigint NOT NULL,
	"confirmed_at" bigint NOT NULL,
	"price" double precision NOT NULL,
	"plan" jsonb,
	"snapshot" jsonb NOT NULL,
	"status" text NOT NULL,
	"history" jsonb NOT NULL,
	"entry_time" bigint,
	"exit_time" bigint,
	"net_r" double precision,
	"mfe_r" double precision NOT NULL,
	"mae_r" double precision NOT NULL,
	"outcome" jsonb,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	"updated_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "signal_corrections_user_key_idx" ON "signal_corrections" USING btree ("user_id","signal_key","detected_at");--> statement-breakpoint
CREATE UNIQUE INDEX "signal_records_user_key_idx" ON "signal_records" USING btree ("user_id","signal_key");--> statement-breakpoint
CREATE INDEX "signal_records_user_symbol_idx" ON "signal_records" USING btree ("user_id","exchange","symbol","confirmed_at");