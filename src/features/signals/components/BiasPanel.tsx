import { ArrowDown, ArrowUp, Minus, TriangleAlert } from "lucide-react"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Typography } from "@/components/ui/typography"
import { INTERVAL_LABELS } from "@/features/watchlist/constants"
import { cn } from "@/lib/utils"
import { ALIGNMENT_LABEL, BIAS_LABEL, TIERS } from "../engine/bias"
import type { OverallBias } from "../engine/bias"
import { WARN_TEXT, biasClass } from "../format"
import { InfoRow } from "./InfoRow"

// Progress sudah merender track-nya sendiri; warna diisi lewat data-slot.
const FILL: Record<string, string> = {
  "1": "[&_[data-slot=progress-indicator]]:bg-[#16c784]",
  "0": "[&_[data-slot=progress-indicator]]:bg-muted-foreground/50",
  "-1": "[&_[data-slot=progress-indicator]]:bg-[#ea3943]",
}
const ICON = { "1": ArrowUp, "0": Minus, "-1": ArrowDown } as const

/** Deviasi tingkatan −50…+50 ditampilkan sebagai kekuatan 0–100 ke arahnya. */
const strengthOf = (deviation: number | null) => (deviation === null ? 0 : Math.min(100, Math.abs(deviation) * 2))

/**
 * Bias keseluruhan dari 8 timeframe. Bukan voting: tiap tingkatan punya bobot
 * (makro 40%, swing 30%, intraday 20%, scalping 10%) dan konflik makro vs swing
 * memotong bias.
 */
export function BiasPanel({ bias }: { bias: OverallBias }) {
  const Icon = ICON[String(bias.bias) as keyof typeof ICON]
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Typography variant="caption">Bias keseluruhan</Typography>
          <Typography as="span" size="3xl" weight="semibold" className="flex items-center gap-1.5 leading-none">
            <Icon className={cn("size-6", biasClass(bias.bias))} aria-hidden />
            {BIAS_LABEL[String(bias.bias)]}
          </Typography>
        </div>
        <Typography variant="caption" className="text-end">
          Data {Math.round(bias.coverage * 100)}% dari bobot
        </Typography>
      </div>
      <Meter label="Kekuatan" value={bias.strength} fill={FILL[String(bias.bias)]} />

      <Separator />
      <div className="flex flex-col gap-2.5">
        {bias.tiers.map((t) => {
          const weight = TIERS.find((x) => x.id === t.id)?.weight ?? 0
          return (
            <div key={t.id} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2">
                <Typography size="xs" weight="medium">
                  {t.label}{" "}
                  <span className="font-normal text-muted-foreground">
                    {Math.round(weight * 100)}% · {t.used.map((iv) => INTERVAL_LABELS[iv]).join(" ") || "tanpa data"}
                  </span>
                </Typography>
                <Typography as="span" size="xs" weight="medium" className="font-mono">
                  {t.deviation === null ? "–" : `${BIAS_LABEL[String(t.direction)]} ${t.deviation >= 0 ? "+" : ""}${Math.round(t.deviation)}`}
                </Typography>
              </div>
              <Meter value={strengthOf(t.deviation)} fill={FILL[String(t.direction)]} thin />
            </div>
          )
        })}
      </div>

      <Separator />
      <div className="flex flex-col gap-1">
        <InfoRow label="Timeframe besar (makro & swing)">{ALIGNMENT_LABEL[bias.htfAlignment]}</InfoRow>
        <InfoRow label="Momentum jangka pendek" className={biasClass(bias.shortTermMomentum)}>
          {BIAS_LABEL[String(bias.shortTermMomentum)]}
        </InfoRow>
      </div>
      {bias.conflicts.map((c) => (
        <Typography key={c} as="div" variant="caption" className={cn("flex items-start gap-1.5", WARN_TEXT)}>
          <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-label="Konflik" />
          {c}
        </Typography>
      ))}
      <ul className="flex flex-col gap-1">
        {bias.reasoning.map((r) => (
          <li key={r}>
            <Typography variant="caption">{r}</Typography>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Meter({ label, value, fill, thin }: { label?: string; value: number; fill: string; thin?: boolean }) {
  return (
    <Progress
      value={value}
      aria-label={label ?? "Kekuatan"}
      className={cn("gap-x-3 gap-y-1.5", !thin && "[&_[data-slot=progress-track]]:h-1.5", fill)}
    >
      {label && (
        <>
          <Typography as="span" variant="caption">
            {label}
          </Typography>
          <Typography as="span" size="xs" weight="medium" className="ms-auto font-mono">
            {Math.round(value)}/100
          </Typography>
        </>
      )}
    </Progress>
  )
}
