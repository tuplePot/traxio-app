import { Check, ChevronDown, TriangleAlert, X } from "lucide-react"
import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Typography } from "@/components/ui/typography"
import { cn } from "@/lib/utils"
import type { Eligibility } from "../engine/eligibility"
import type { MarketSummary } from "../engine/market"
import {
  BEAR_TEXT,
  BULL_TEXT,
  formatAgo,
  formatSignalTime,
  trendClass,
  trendLabel,
} from "../format"
import type { Condition, Evaluation, Signal } from "../types"

interface SignalInfoBarProps {
  eligibility: Eligibility
  isLoading: boolean
  evaluation: Evaluation | null
  preview: Signal | null
  summary: MarketSummary | null
  lastSignal: Signal | undefined
  /** Terisi kalau candle tertua di chart berada di luar rentang sinyal. */
  arrowsSince: number | null
  /** Milidetik satu candle, untuk menghitung waktu close sinyal terakhir. */
  intervalMs: number
  htfLabel: string | null
  arrowsHidden: boolean
  onShowArrows: () => void
}

const TREND = {
  BULLISH: { label: "Bullish", className: BULL_TEXT },
  BEARISH: { label: "Bearish", className: BEAR_TEXT },
  MIXED: { label: "Campuran", className: undefined },
}
const MOMENTUM = { STRONG: "Kuat", MODERATE: "Sedang", WEAK: "Lemah" }
const VOLATILITY = { HIGH: "Tinggi", MEDIUM: "Sedang", LOW: "Rendah" }
const VOLUME = {
  ABOVE_AVERAGE: "Di atas rata-rata",
  AVERAGE: "Rata-rata",
  BELOW_AVERAGE: "Di bawah rata-rata",
}

/** Ringkasan sinyal & kondisi market di atas chart, dari candle close terakhir. */
export function SignalInfoBar({
  eligibility,
  isLoading,
  evaluation,
  preview,
  summary,
  lastSignal,
  arrowsSince,
  intervalMs,
  htfLabel,
  arrowsHidden,
  onShowArrows,
}: SignalInfoBarProps) {
  if (eligibility.level === "BLOCKED" || isLoading) {
    return (
      <Bar>
        <Typography variant="caption">
          {isLoading ? "Menghitung sinyal…" : eligibility.message}
        </Typography>
      </Bar>
    )
  }
  if (!evaluation?.bullish || !evaluation.bearish || !summary) return null

  const { open, htfTrend, conditions } = evaluation
  const justSold = evaluation.signal?.type === "SELL"
  const state = open ? "BUY aktif" : justSold ? "SELL" : "WAIT"
  const score = justSold ? evaluation.bearish.total : evaluation.bullish.total

  return (
    <Bar>
      <Badge
        variant={open || justSold ? "default" : "secondary"}
        className={cn(
          open && "bg-[#16c784] text-white",
          justSold && "bg-[#ea3943] text-white"
        )}
      >
        {state}
      </Badge>
      {preview && (
        <Badge variant="outline">Preview {preview.type}: tunggu close</Badge>
      )}
      <Item label={justSold ? "Skor bearish" : "Skor bullish"}>
        {Math.round(score)}/100
      </Item>
      <Item label="Tren" className={TREND[summary.trend].className}>
        {TREND[summary.trend].label}
      </Item>
      {htfLabel && (
        <Item label={`Tren ${htfLabel}`} className={trendClass(htfTrend)}>
          {trendLabel(htfTrend)}
        </Item>
      )}
      <Item label="Market">
        {summary.condition === "TRENDING" ? "Trending" : "Sideways"}
      </Item>
      <Item label="Momentum">
        {MOMENTUM[summary.momentum]}{" "}
        {summary.momentumDirection === "UP" ? "naik" : "turun"}
      </Item>
      <Item label="Volatilitas">{VOLATILITY[summary.volatility]}</Item>
      <Item label="Volume">{VOLUME[summary.volume]}</Item>
      <Item label="Sinyal terakhir">
        {lastSignal
          ? `${lastSignal.type}, ${formatAgo(lastSignal.time + intervalMs)}`
          : "Belum ada"}
      </Item>
      {arrowsSince !== null && (
        <Item label="Panah dihitung sejak">
          {formatSignalTime(arrowsSince)}
        </Item>
      )}

      {!open && <ConditionsPopover conditions={conditions} />}
      {open && htfTrend === -1 && (
        <Warning>BUY ini berlawanan dengan tren {htfLabel}</Warning>
      )}
      {eligibility.message && <Warning>{eligibility.message}</Warning>}
      {arrowsHidden && (
        <Button variant="outline" size="xs" onClick={onShowArrows}>
          Tampilkan panah
        </Button>
      )}
    </Bar>
  )
}

function ConditionsPopover({ conditions }: { conditions: Condition[] }) {
  const passed = conditions.filter((c) => c.passed).length
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="xs" />}>
        Syarat BUY {passed}/{conditions.length}
        <ChevronDown />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <PopoverTitle>Syarat BUY</PopoverTitle>
        <ul className="flex flex-col gap-2">
          {conditions.map((c) => {
            const Icon = c.passed ? Check : X
            return (
              <li key={c.id} className="flex items-start gap-2">
                <Icon
                  role="img"
                  aria-label={c.passed ? "Terpenuhi" : "Belum terpenuhi"}
                  className={cn(
                    "mt-0.5 size-3.5 shrink-0",
                    c.passed ? BULL_TEXT : "text-muted-foreground"
                  )}
                />
                <div>
                  <Typography size="xs" weight="medium">
                    {c.label}
                  </Typography>
                  <Typography variant="caption">{c.detail}</Typography>
                </div>
              </li>
            )
          })}
        </ul>
        <Typography variant="caption">
          Panah BUY muncul kalau semua syarat terpenuhi saat candle close.
        </Typography>
      </PopoverContent>
    </Popover>
  )
}

function Bar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t px-3 py-2">
      {children}
    </div>
  )
}

interface ItemProps {
  label: string
  className?: string
  children: ReactNode
}

function Item({ label, className, children }: ItemProps) {
  return (
    <Typography as="span" variant="caption" className="whitespace-nowrap">
      {label}{" "}
      <span className={cn("font-medium text-foreground", className)}>
        {children}
      </span>
    </Typography>
  )
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <Typography
      as="span"
      variant="caption"
      className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400"
    >
      <TriangleAlert className="size-3 shrink-0" />
      {children}
    </Typography>
  )
}
