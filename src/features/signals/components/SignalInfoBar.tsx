import { ChevronDown, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ResponsivePopover } from "@/components/overlays/ResponsivePopover"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"
import type { Correction, Evaluation } from "../engine/engine"
import type { DataQuality } from "../engine/quality"
import { TREND_LABEL, VOLATILITY_LABEL } from "../engine/regime"
import { CLASSIFICATION_LABEL } from "../engine/scoring"
import { CONTEXT_LABEL } from "../engine/timeframes"
import type { TrackedSignal } from "../engine/types"
import { CandidateList } from "./CandidateList"
import {
  KIND_LABEL,
  WARN_TEXT,
  classificationClass,
  formatAgo,
  formatSignalTime,
  trendClass,
} from "../format"

interface SignalInfoBarProps {
  quality: DataQuality
  isLoading: boolean
  evaluation: Evaluation | null
  preview: TrackedSignal | null
  /** Sinyal entry yang menunggu entry atau aktif. */
  open: TrackedSignal | null
  lastSignal: TrackedSignal | undefined
  corrections: Correction[]
  /** Terisi kalau candle tertua di chart berada di luar rentang sinyal. */
  arrowsSince: number | null
}

/** Ringkasan keadaan engine di atas chart, dari candle close terakhir. */
export function SignalInfoBar({
  quality,
  isLoading,
  evaluation,
  preview,
  open,
  lastSignal,
  corrections,
  arrowsSince,
}: SignalInfoBarProps) {
  if (isLoading)
    return (
      <Bar>
        <Typography variant="caption">Memuat timeframe konteks & menghitung sinyal…</Typography>
      </Bar>
    )
  if (quality.blocking) {
    const issue = quality.issues.find((i) => i.severity === "block")
    return (
      <Bar>
        <Badge variant="secondary">NO TRADE</Badge>
        <Typography variant="caption">{issue?.message ?? "Data tidak layak untuk sinyal."}</Typography>
      </Bar>
    )
  }
  if (!evaluation) return null

  const { score, regime, mtf } = evaluation
  const justWarned = evaluation.signal?.kind === "BEARISH_WARNING"
  const state = open
    ? open.status === "ACTIVE"
      ? `${KIND_LABEL[open.kind]} aktif`
      : `${KIND_LABEL[open.kind]}: menunggu entry`
    : justWarned
      ? "Peringatan bearish"
      : evaluation.ready
        ? "WAIT"
        : "Belum cukup data"
  const warnings = quality.issues.filter((i) => i.severity !== "block")

  return (
    <Bar>
      <Badge
        variant={open || justWarned ? "default" : "secondary"}
        className={cn(
          open?.side === 1 && "bg-[#16c784] text-white",
          open?.side === -1 && "bg-[#ea3943] text-white",
          justWarned && !open && "bg-amber-500 text-white"
        )}
      >
        {state}
      </Badge>
      {preview && <Badge variant="outline">Developing {KIND_LABEL[preview.kind]}: tunggu close</Badge>}
      <Item label="Klasifikasi" className={classificationClass(score.classification)}>
        {CLASSIFICATION_LABEL[score.classification]} {Math.round(score.directional)}
      </Item>
      <Item label="Rezim" className={trendClass(regime.trend)}>
        {TREND_LABEL[regime.trend]}
      </Item>
      <Item label="Volatilitas">{VOLATILITY_LABEL[regime.volatility]}</Item>
      {([
        [mtf.confirmationInterval, mtf.confirmation],
        [mtf.majorInterval, mtf.major],
      ] as const).map(([ci, point]) =>
        ci ? (
          <Item key={ci} label={`Tren ${CONTEXT_LABEL[ci]}`} className={trendClass(point?.trend)}>
            {point ? TREND_LABEL[point.trend] : "Data kurang"}
          </Item>
        ) : null
      )}
      <Item label="Sinyal terakhir">
        {lastSignal ? `${KIND_LABEL[lastSignal.kind]}, ${formatAgo(lastSignal.confirmedAt)}` : "Belum ada"}
      </Item>
      {arrowsSince !== null && <Item label="Sinyal dihitung sejak">{formatSignalTime(arrowsSince)}</Item>}

      {!open && evaluation.ready && <WhyWait evaluation={evaluation} />}
      {regime.abnormal.length > 0 && <Warning>Kondisi abnormal: {regime.abnormal[0]}</Warning>}
      {warnings.map((w) => (
        <Warning key={w.code}>{w.message}</Warning>
      ))}
      {quality.stale && quality.lastClosedAt !== null && (
        <Warning>Data terakhir {formatAgo(quality.lastClosedAt)} — mungkin tidak segar</Warning>
      )}
      {corrections.length > 0 && (
        <Warning>{corrections.length} sinyal berubah karena data exchange dikoreksi</Warning>
      )}
    </Bar>
  )
}

/** Setup apa yang terdeteksi di candle terakhir dan filter mana yang menahannya. */
function WhyWait({ evaluation }: { evaluation: Evaluation }) {
  return (
    <ResponsivePopover
      title="Kenapa belum ada sinyal?"
      align="start"
      popoverClassName="w-80"
      trigger={<Button variant="ghost" size="xs" className="shrink-0" />}
      triggerContent={
        <>
          Kenapa WAIT? ({evaluation.candidates.length} setup)
          <ChevronDown />
        </>
      }
    >
      <CandidateList evaluation={evaluation} />
      <Typography variant="caption">Sinyal hanya muncul kalau semua syarat terpenuhi saat candle close.</Typography>
    </ResponsivePopover>
  )
}

function Bar({ children }: { children: ReactNode }) {
  return (
    // Mobile: satu baris yang bisa digeser, supaya chart tidak terdorong ke bawah.
    <div className="scrollbar-none flex items-center gap-x-4 gap-y-1.5 overflow-x-auto border-t px-3 py-2 sm:flex-wrap sm:overflow-visible">
      {children}
    </div>
  )
}

function Item({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <Typography as="span" variant="caption" className="whitespace-nowrap">
      {label} <span className={cn("font-medium text-foreground", className)}>{children}</span>
    </Typography>
  )
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <Typography
      as="span"
      variant="caption"
      className={cn("flex shrink-0 items-center gap-1.5 max-sm:whitespace-nowrap", WARN_TEXT)}
    >
      <TriangleAlert className="size-3 shrink-0" />
      {children}
    </Typography>
  )
}
