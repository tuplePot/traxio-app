import { useEffect, useRef } from "react"
import { recordSignals } from "@/server/signals"
import type { Correction } from "../engine/engine"
import type { TrackedSignal } from "../engine/types"
import {
  MAX_RECORDS_PER_CALL,
  fingerprint,
  selectForPersistence,
  toCorrectionPayload,
  toRecordPayload,
} from "../persistence"
import type { PersistScope } from "../persistence"

interface UseSignalPersistenceOptions {
  /** null = engine belum siap. Harus referensi stabil (useMemo). */
  scope: PersistScope | null
  signals: TrackedSignal[]
  corrections: Correction[]
}

/**
 * Simpan sinyal yang muncul selagi chart terbuka (dan perubahan statusnya)
 * sebagai jejak audit. Gagal (mis. belum login atau tabel belum dibuat) =
 * berhenti diam-diam untuk sesi ini; chart tetap jalan.
 */
export function useSignalPersistence({ scope, signals, corrections }: UseSignalPersistenceOptions) {
  const scopeKey = scope ? JSON.stringify(scope) : null
  const state = useRef<{ key: string | null; since: number; sent: Map<string, string>; corrections: Set<string> }>({
    key: null,
    since: 0,
    sent: new Map(),
    corrections: new Set(),
  })
  const disabled = useRef(false)

  useEffect(() => {
    if (!scope || !scopeKey || disabled.current) return
    const st = state.current
    if (st.key !== scopeKey) {
      // Scope baru: hanya sinyal mulai sekarang yang disimpan.
      state.current = { key: scopeKey, since: Date.now(), sent: new Map(), corrections: new Set() }
      return
    }
    const due = selectForPersistence(signals, st.sent, st.since).slice(-MAX_RECORDS_PER_CALL)
    const newCorrections = corrections
      .filter((c) => c.detectedAt >= st.since && !st.corrections.has(`${c.signalId}:${c.detectedAt}`))
      .slice(-MAX_RECORDS_PER_CALL)
    if (due.length === 0 && newCorrections.length === 0) return
    // Tandai dulu supaya render berikutnya tidak mengirim ulang selagi request berjalan.
    for (const s of due) st.sent.set(s.id, fingerprint(s))
    for (const c of newCorrections) st.corrections.add(`${c.signalId}:${c.detectedAt}`)
    recordSignals({
      data: {
        records: due.map((s) => toRecordPayload(scope, s)),
        corrections: newCorrections.map((c) => toCorrectionPayload(scope, c)),
      },
    }).catch((error: unknown) => {
      disabled.current = true
      console.warn("Riwayat sinyal tidak tersimpan:", error)
    })
  }, [scope, scopeKey, signals, corrections])
}
