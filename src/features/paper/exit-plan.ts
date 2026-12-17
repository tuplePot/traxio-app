/**
 * Strategi keluar: mengubah rencana sinyal (TP1–TP3) menjadi aturan posisi.
 * Satu sumber untuk paper trading manual, otomatis, dan backtest.
 */
import type { TradePlan } from "@/features/short/engine/types"

export type ExitMode = "SCALE_OUT" | "SINGLE_TP2" | "SINGLE_TP3" | "TRAILING"

export interface ExitStrategy {
  mode: ExitMode
  /** Jarak trailing (pecahan harga). Dipakai mode TRAILING, dan sisa posisi di SCALE_OUT. */
  trailingRate: number
  /** Geser stop ke entry setelah TP1. */
  breakevenAfterTp1: boolean
}

export const EXIT_MODE_LABEL: Record<ExitMode, string> = {
  SCALE_OUT: "Bertahap 1/3 di TP1, TP2, TP3",
  SINGLE_TP2: "Semua di TP2",
  SINGLE_TP3: "Semua di TP3 (target akhir)",
  TRAILING: "1/2 di TP1, sisanya trailing stop",
}

export interface ExitPlan {
  takeProfits: { price: number; fraction: number }[]
  trailing: { distanceRate: number; activationPrice: number | null } | null
  breakevenAfterTp1: boolean
}

export function buildExitPlan(exit: ExitStrategy, plan: Pick<TradePlan, "takeProfits">): ExitPlan {
  const [tp1, tp2, tp3] = plan.takeProfits
  switch (exit.mode) {
    case "SCALE_OUT":
      return {
        takeProfits: [
          { price: tp1, fraction: 1 / 3 },
          { price: tp2, fraction: 1 / 3 },
          { price: tp3, fraction: 1 },
        ],
        trailing: null,
        breakevenAfterTp1: exit.breakevenAfterTp1,
      }
    case "SINGLE_TP2":
      return { takeProfits: [{ price: tp2, fraction: 1 }], trailing: null, breakevenAfterTp1: false }
    case "SINGLE_TP3":
      return { takeProfits: [{ price: tp3, fraction: 1 }], trailing: null, breakevenAfterTp1: false }
    case "TRAILING":
      return {
        takeProfits: [{ price: tp1, fraction: 0.5 }],
        trailing: { distanceRate: exit.trailingRate, activationPrice: tp1 },
        breakevenAfterTp1: exit.breakevenAfterTp1,
      }
  }
}
