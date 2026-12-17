import { bigint, doublePrecision, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { nowText } from "./_common"

/**
 * Jejak audit sinyal yang dilihat user secara realtime. Kolom saat sinyal
 * dibuat (harga, rencana, snapshot) ditulis sekali dan tidak pernah diubah —
 * sinyal tidak boleh "repaint". Hanya kolom siklus hidup yang diperbarui.
 * Kunci idempoten: (user_id, signal_key).
 */
export const signalRecordsTable = pgTable(
  "signal_records",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    /** engineVersion|exchange|symbol|interval|configHash|signalId */
    signalKey: text("signal_key").notNull(),
    engineVersion: text("engine_version").notNull(),
    configHash: text("config_hash").notNull(),
    assetClass: text("asset_class", { enum: ["CRYPTO", "STOCK"] }).notNull(),
    exchange: text().notNull(),
    symbol: text().notNull(),
    interval: text().notNull(),
    kind: text({ enum: ["LONG_ENTRY", "SHORT_ENTRY", "BEARISH_WARNING"] }).notNull(),
    side: integer().notNull(),
    strategy: text(),
    validation: text().notNull(),
    classification: text().notNull(),
    directional: doublePrecision().notNull(),
    regime: text().notNull(),
    /** Waktu buka candle konfirmasi (epoch ms). */
    signalTime: bigint("signal_time", { mode: "number" }).notNull(),
    /** Waktu sinyal diketahui = close candle konfirmasi (epoch ms). */
    confirmedAt: bigint("confirmed_at", { mode: "number" }).notNull(),
    price: doublePrecision().notNull(),
    plan: jsonb().$type<Record<string, unknown> | null>(),
    /** Skor, rezim, MTF, bukti, risiko, filter — semua saat sinyal dibuat. */
    snapshot: jsonb().$type<Record<string, unknown>>().notNull(),
    // ── Siklus hidup (boleh diperbarui) ──
    status: text().notNull(),
    history: jsonb().$type<unknown[]>().notNull(),
    entryTime: bigint("entry_time", { mode: "number" }),
    exitTime: bigint("exit_time", { mode: "number" }),
    netR: doublePrecision("net_r"),
    mfeR: doublePrecision("mfe_r").notNull(),
    maeR: doublePrecision("mae_r").notNull(),
    outcome: jsonb().$type<Record<string, unknown> | null>(),
    createdAt: text("created_at").notNull().default(nowText),
    updatedAt: text("updated_at").notNull().default(nowText),
  },
  (t) => [
    uniqueIndex("signal_records_user_key_idx").on(t.userId, t.signalKey),
    index("signal_records_user_symbol_idx").on(t.userId, t.exchange, t.symbol, t.confirmedAt),
  ]
)

/** Sinyal yang berubah/hilang karena data exchange dikoreksi. */
export const signalCorrectionsTable = pgTable(
  "signal_corrections",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    signalKey: text("signal_key").notNull(),
    change: text({ enum: ["REMOVED", "ADDED", "CHANGED"] }).notNull(),
    detectedAt: bigint("detected_at", { mode: "number" }).notNull(),
    detail: text().notNull(),
    createdAt: text("created_at").notNull().default(nowText),
  },
  (t) => [uniqueIndex("signal_corrections_user_key_idx").on(t.userId, t.signalKey, t.detectedAt)]
)
