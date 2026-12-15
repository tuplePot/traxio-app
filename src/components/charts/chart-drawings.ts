import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from "lightweight-charts"

export type DrawingTool = "cursor" | "trendline" | "hline" | "fib" | "measure"
export type DrawingKind = Exclude<DrawingTool, "cursor">

export interface DrawingPoint {
  time: Time
  price: number
}

export interface Drawing {
  id: string
  kind: DrawingKind
  points: DrawingPoint[]
}

/** Jumlah klik yang dibutuhkan untuk menyelesaikan satu drawing. */
export const DRAWING_POINTS: Record<DrawingKind, number> = {
  trendline: 2,
  hline: 1,
  fib: 2,
  measure: 2,
}

export interface DrawingStyle {
  line: string
  up: string
  down: string
  text: string
}

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]
const FONT =
  "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif"

type Target = Parameters<IPrimitivePaneRenderer["draw"]>[0]
type Ctx = CanvasRenderingContext2D
type Attached = SeriesAttachedParameter<Time>

/**
 * Series primitive yang menggambar semua drawing user (trend line, horizontal
 * line, fib retracement, measure) di atas pane chart. Koordinat disimpan
 * sebagai time/price supaya ikut bergeser saat chart di-scroll / di-zoom.
 */
export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: Attached | null = null
  private drawings: Drawing[] = []
  private draft: Drawing | null = null
  private visible = true
  private readonly view: IPrimitivePaneView

  constructor(
    private style: DrawingStyle,
    private formatPrice: (price: number) => string = (p) => p.toFixed(2)
  ) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => this.draw(target),
    }
    this.view = { renderer: () => renderer }
  }

  attached(param: Attached) {
    this.attachedParam = param
  }

  detached() {
    this.attachedParam = null
  }

  paneViews() {
    return [this.view]
  }

  update(next: {
    drawings?: Drawing[]
    draft?: Drawing | null
    visible?: boolean
    style?: DrawingStyle
    formatPrice?: (price: number) => string
  }) {
    if (next.drawings !== undefined) this.drawings = next.drawings
    if (next.draft !== undefined) this.draft = next.draft
    if (next.visible !== undefined) this.visible = next.visible
    if (next.style !== undefined) this.style = next.style
    if (next.formatPrice !== undefined) this.formatPrice = next.formatPrice
    this.attachedParam?.requestUpdate()
  }

  private toXY(p: DrawingPoint) {
    const param = this.attachedParam
    if (!param) return null
    const x = param.chart.timeScale().timeToCoordinate(p.time)
    const y = param.series.priceToCoordinate(p.price)
    return x === null || y === null ? null : { x, y }
  }

  private draw(target: Target) {
    if (!this.visible || !this.attachedParam) return
    const items = this.draft ? [...this.drawings, this.draft] : this.drawings
    if (items.length === 0) return

    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      context.save()
      context.font = FONT
      context.lineWidth = 1.5
      for (const d of items) {
        switch (d.kind) {
          case "hline":
            this.drawHLine(context, mediaSize.width, d)
            break
          case "trendline":
            this.drawTrendLine(context, d)
            break
          case "fib":
            this.drawFib(context, mediaSize.width, d)
            break
          case "measure":
            this.drawMeasure(context, d)
            break
        }
      }
      context.restore()
    })
  }

  private drawHLine(ctx: Ctx, width: number, d: Drawing) {
    const y = this.attachedParam?.series.priceToCoordinate(d.points[0].price)
    if (y == null) return
    ctx.strokeStyle = this.style.line
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
    this.label(ctx, this.formatPrice(d.points[0].price), width - 4, y - 4, "right")
  }

  private drawTrendLine(ctx: Ctx, d: Drawing) {
    const a = this.toXY(d.points[0])
    const b = this.toXY(d.points[1])
    if (!a || !b) return
    ctx.strokeStyle = this.style.line
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    ctx.fillStyle = this.style.line
    for (const p of [a, b]) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private drawFib(ctx: Ctx, width: number, d: Drawing) {
    const [p1, p2] = d.points
    const a = this.toXY(p1)
    const b = this.toXY(p2)
    const series = this.attachedParam?.series
    if (!a || !b || !series) return
    const left = Math.min(a.x, b.x)

    ctx.setLineDash([4, 3])
    ctx.strokeStyle = this.style.line
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1

    for (const level of FIB_LEVELS) {
      const price = p2.price + (p1.price - p2.price) * level
      const y = series.priceToCoordinate(price)
      if (y === null) continue
      ctx.strokeStyle = level === 0.5 || level === 0.618 ? this.style.up : this.style.line
      ctx.beginPath()
      ctx.moveTo(left, y)
      ctx.lineTo(width, y)
      ctx.stroke()
      this.label(ctx, `${level} (${this.formatPrice(price)})`, left + 4, y - 4, "left")
    }
  }

  private drawMeasure(ctx: Ctx, d: Drawing) {
    const [p1, p2] = d.points
    const a = this.toXY(p1)
    const b = this.toXY(p2)
    const chart = this.attachedParam?.chart
    if (!a || !b || !chart) return

    const diff = p2.price - p1.price
    const pct = p1.price !== 0 ? (diff / p1.price) * 100 : 0
    const color = diff >= 0 ? this.style.up : this.style.down
    const spacing = chart.timeScale().options().barSpacing
    const bars = Math.round((b.x - a.x) / spacing)

    ctx.fillStyle = color
    ctx.globalAlpha = 0.15
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y)
    ctx.globalAlpha = 1
    ctx.strokeStyle = color
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y)

    const sign = diff >= 0 ? "+" : ""
    const text = `${sign}${this.formatPrice(diff)} (${sign}${pct.toFixed(2)}%) · ${bars} bar`
    const tw = ctx.measureText(text).width + 12
    const cx = (a.x + b.x) / 2
    const cy = b.y + (b.y < a.y ? -14 : 14)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(cx - tw / 2, cy - 10, tw, 20, 4)
    ctx.fill()
    ctx.fillStyle = "#ffffff"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(text, cx, cy)
  }

  private label(ctx: Ctx, text: string, x: number, y: number, align: CanvasTextAlign) {
    ctx.fillStyle = this.style.text
    ctx.textAlign = align
    ctx.textBaseline = "alphabetic"
    ctx.fillText(text, x, y)
  }
}
