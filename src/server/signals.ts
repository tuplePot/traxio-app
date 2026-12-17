import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/db"
import { signalCorrectionsTable, signalRecordsTable } from "@/db/schema"
import { nowText } from "@/db/schema/_common"
import { auth } from "@/lib/auth"
import { recordSignalsSchema } from "@/features/signals/persistence"

async function requireUserId(): Promise<string> {
  const request = getRequest()
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user.id) throw new Error("Unauthorized")
  return session.user.id
}

/** Kolom siklus hidup; kolom saat sinyal dibuat tidak pernah ditimpa. */
const LIFECYCLE = ["status", "history", "entryTime", "exitTime", "netR", "mfeR", "maeR", "outcome"] as const

/**
 * Simpan sinyal & koreksi. Idempoten: kirim ulang data yang sama tidak
 * menambah baris. Hanya menyimpan analisis — tidak ada order yang dibuat.
 */
export const recordSignals = createServerFn({ method: "POST" })
  .validator(recordSignalsSchema)
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    if (data.records.length > 0) {
      const set: Record<string, unknown> = { updatedAt: nowText }
      for (const key of LIFECYCLE) set[key] = sql.raw(`excluded.${signalRecordsTable[key].name}`)
      await db
        .insert(signalRecordsTable)
        .values(data.records.map((r) => ({ ...r, userId })))
        .onConflictDoUpdate({ target: [signalRecordsTable.userId, signalRecordsTable.signalKey], set })
    }
    if (data.corrections.length > 0)
      await db
        .insert(signalCorrectionsTable)
        .values(data.corrections.map((c) => ({ ...c, userId })))
        .onConflictDoNothing()
    return { records: data.records.length, corrections: data.corrections.length }
  })

/** Riwayat sinyal tersimpan milik user untuk satu simbol, terbaru dulu. */
export const listSignalRecords = createServerFn()
  .validator(
    z.object({
      exchange: z.string().min(1).max(40),
      symbol: z.string().min(1).max(60),
      limit: z.number().int().min(1).max(200).default(50),
    })
  )
  .handler(async ({ data }) => {
    const userId = await requireUserId()
    return db
      .select({
        id: signalRecordsTable.id,
        engineVersion: signalRecordsTable.engineVersion,
        configHash: signalRecordsTable.configHash,
        interval: signalRecordsTable.interval,
        kind: signalRecordsTable.kind,
        strategy: signalRecordsTable.strategy,
        validation: signalRecordsTable.validation,
        directional: signalRecordsTable.directional,
        confirmedAt: signalRecordsTable.confirmedAt,
        price: signalRecordsTable.price,
        status: signalRecordsTable.status,
        netR: signalRecordsTable.netR,
        mfeR: signalRecordsTable.mfeR,
        maeR: signalRecordsTable.maeR,
      })
      .from(signalRecordsTable)
      .where(
        and(
          eq(signalRecordsTable.userId, userId),
          eq(signalRecordsTable.exchange, data.exchange),
          eq(signalRecordsTable.symbol, data.symbol)
        )
      )
      .orderBy(desc(signalRecordsTable.confirmedAt))
      .limit(data.limit)
  })
