import { X } from "lucide-react"
import { Typography } from "@/components/ui/typography"
import type { Evaluation } from "../engine/engine"
import { STRATEGY_LABEL } from "../engine/strategies"
import { VALIDATION_LABEL } from "../engine/validation"
import { BEAR_TEXT, BULL_TEXT } from "../format"

/** Setup yang terdeteksi di candle terakhir dan filter yang menahannya. */
export function CandidateList({ evaluation }: { evaluation: Evaluation }) {
  const { candidates } = evaluation
  if (candidates.length === 0)
    return (
      <Typography variant="caption">
        Tidak ada setup strategi di candle terakhir. Engine sengaja diam saat tidak ada keunggulan yang jelas.
      </Typography>
    )
  return (
    <ul className="flex flex-col gap-3">
      {candidates.map((c) => {
        const blocked = c.filters.filter((f) => !f.passed && f.severity === "block")
        return (
          <li key={`${c.setup.strategy}-${c.setup.side}`} className="flex flex-col gap-1">
            <Typography size="xs" weight="medium" className={c.setup.side === 1 ? BULL_TEXT : BEAR_TEXT}>
              {STRATEGY_LABEL[c.setup.strategy]} {c.setup.side === 1 ? "naik" : "turun"} ·{" "}
              {VALIDATION_LABEL[c.validation]}
            </Typography>
            {!c.plan && <Typography variant="caption">Tidak ada rencana trade yang masuk akal.</Typography>}
            {blocked.map((f) => (
              <div key={f.id} className="flex items-start gap-1.5">
                <X className="mt-0.5 size-3 shrink-0 text-muted-foreground" aria-label="Tidak lolos" />
                <Typography variant="caption">
                  {f.label}: {f.detail}
                </Typography>
              </div>
            ))}
          </li>
        )
      })}
    </ul>
  )
}
