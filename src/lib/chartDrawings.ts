import type { Coordinate, IChartApi, IPrimitivePaneView, ISeriesApi, Logical, UTCTimestamp } from 'lightweight-charts'
import type { Tool } from '../components/charting/chartTools'
import { formatChange, formatPrice, type Candle } from './chartMarket'

export type DrawingPoint = { time: UTCTimestamp; price: number }
type VolumeRow = { top: number; bottom: number; share: number }
export type Drawing = {
  type: Exclude<Tool, 'cursor'>
  points: DrawingPoint[]
  profile?: VolumeRow[]
}

const retracement = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]
const extension = [0, 0.618, 1, 1.272, 1.618, 2.618]
const fibColors = ['#b0bcca', '#efa29b', '#e7b86c', '#84d3b0', '#72badb', '#a8a3f4', '#bea8fa']

function elapsedTime(seconds: number) {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor(seconds / 3600) % 24
  const minutes = Math.floor(seconds / 60) % 60
  return [days && `${days} j`, hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(' ') || '0 min'
}

export function volumeProfile(bars: Iterable<Candle>, from: number, to: number): VolumeRow[] {
  const selected = [...bars].filter((bar) => bar.time >= Math.min(from, to) && bar.time <= Math.max(from, to))
  if (!selected.length) return []
  const low = selected.reduce((price, bar) => Math.min(price, bar.low), Infinity)
  const high = selected.reduce((price, bar) => Math.max(price, bar.high), -Infinity)
  const height = (high - low) / 24 || Math.max(high * 0.00001, 0.00001)
  const bins = Array.from({ length: 24 }, (_, i) => ({
    bottom: low + i * height, top: low + (i + 1) * height, volume: 0,
  }))
  for (const bar of selected) {
    if (bar.high === bar.low) {
      const i = Math.min(bins.length - 1, Math.floor((bar.low - low) / height))
      bins[i].volume += bar.volume
      continue
    }
    for (const bin of bins) {
      const overlap = Math.min(bar.high, bin.top) - Math.max(bar.low, bin.bottom)
      if (overlap > 0) bin.volume += bar.volume * overlap / (bar.high - bar.low)
    }
  }
  const max = Math.max(...bins.map((bin) => bin.volume))
  return bins.map(({ bottom, top, volume }) => ({ bottom, top, share: max ? volume / max : 0 }))
}

type RenderingState = {
  drawings: Drawing[]
  preview?: Drawing
  firstTime: number
}

export function drawingPane(
  chart: IChartApi,
  candles: ISeriesApi<'Candlestick'>,
  state: RenderingState,
  interval: number,
  precision: number,
): IPrimitivePaneView {
  const scale = chart.timeScale()
  const xAt = (time: number) => scale.logicalToCoordinate(((time - state.firstTime) / interval) as Logical)
  const yAt = (price: number) => candles.priceToCoordinate(price)
  const ink = '#c0adff'

  return {
    zOrder: () => 'top',
    renderer: () => ({
      draw(target) {
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
          function line(x: number, y: number, x2: number, y2: number, color = ink, dashed = false) {
            ctx.strokeStyle = color
            ctx.lineWidth = 1.4
            ctx.setLineDash(dashed ? [4, 4] : [])
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(x2, y2)
            ctx.stroke()
          }

          function label(value: string, x: number, y: number, color = ink) {
            if (y < 0 || y > mediaSize.height) return
            ctx.font = '11px ui-monospace, Consolas, monospace'
            const width = ctx.measureText(value).width + 10
            const left = Math.min(Math.max(x, 2), Math.max(2, mediaSize.width - width - 2))
            const top = Math.max(0, y - 16)
            ctx.fillStyle = '#141a25'
            ctx.fillRect(left, top, width, 16)
            ctx.fillStyle = color
            ctx.fillText(value, left + 5, top + 11.5)
          }

          function zone(x: number, y: number, x2: number, y2: number, color: string, preview: boolean) {
            const left = Math.min(x, x2)
            const top = Math.min(y, y2)
            const width = Math.abs(x2 - x)
            const height = Math.abs(y2 - y)
            ctx.fillStyle = color + '25'
            ctx.strokeStyle = color
            ctx.lineWidth = 1
            ctx.setLineDash(preview ? [4, 4] : [])
            ctx.fillRect(left, top, width, height)
            ctx.strokeRect(left, top, width, height)
          }

          function anchor(x: number, y: number) {
            ctx.fillStyle = ink
            ctx.beginPath()
            ctx.arc(x, y, 2.8, 0, 2 * Math.PI)
            ctx.fill()
          }

          function coordinates(point: DrawingPoint): [Coordinate, Coordinate] | undefined {
            const x = xAt(point.time)
            const y = yAt(point.price)
            if (x != null && y != null) return [x, y]
          }

          function draw(drawing: Drawing, preview = false) {
            const { type, points } = drawing
            const [a, b, c] = points
            const first = coordinates(a)
            if (!first) return
            const [x, y] = first
            if (type === 'level' || type === 'ray' || type === 'liquidity') {
              const color = type === 'liquidity' ? '#eac377' : ink
              line(type === 'level' ? 0 : x, y, mediaSize.width, y, color, type !== 'ray')
              if (type === 'liquidity' && x < mediaSize.width) label('Liquidité', x + 4, y, color)
              if (type !== 'level') anchor(x, y)
              return
            }
            const second = b && coordinates(b)
            anchor(x, y)
            if (!second) return
            const [x2, y2] = second
            const left = Math.min(x, x2)
            const right = Math.max(x, x2)
            const intersects = right >= 0 && left <= mediaSize.width
            if (type === 'trend') {
              line(x, y, x2, y2, ink, preview)
            } else if (type === 'range' || type === 'block' || type === 'gap') {
              const color = type === 'gap' ? '#6cd8bd' : type === 'block' ? '#7ca9f1' : ink
              zone(x, y, x2, y2, color, preview)
              if (intersects && type === 'range') {
                const duration = Math.abs(b.time - a.time)
                const count = Math.round(duration / interval)
                const difference = formatPrice(b.price - a.price, precision)
                label(`${difference} · ${formatChange(b.price / a.price - 1)} · ${elapsedTime(duration)} · ${count} b.`, left, Math.min(y, y2))
              }
              if (intersects && type !== 'range') label(type === 'gap' ? 'FVG' : 'Order Block', left, Math.min(y, y2), color)
            } else if (type === 'profile') {
              if (!drawing.profile) {
                line(x, 0, x, mediaSize.height, ink, true)
                line(x2, 0, x2, mediaSize.height, ink, true)
              }
              for (const bin of drawing.profile ?? []) {
                const top = yAt(bin.top)
                const bottom = yAt(bin.bottom)
                if (top == null || bottom == null || !bin.share) continue
                ctx.fillStyle = bin.share === 1 ? '#e7b86cbb' : '#aa9af584'
                ctx.fillRect(left, top, Math.max(8, right - left) * bin.share * 0.65, Math.max(1, bottom - top - 1))
              }
            } else if (type === 'position') {
              line(x, y, x2, y2, ink, true)
              const third = c && coordinates(c)
              if (!third) return
              const end = Math.max(x + 16, x2, third[0])
              const stop = y2
              zone(x, y, end, stop, '#ed8094', preview)
              zone(x, y, end, third[1], '#5cd7b0', preview)
              const risk = Math.abs(a.price - b.price)
              const ratio = risk && (Math.abs(c.price - a.price) / risk).toFixed(2)
              if (end >= 0 && x < mediaSize.width) label(`${b.price < a.price ? 'Long' : 'Short'} · R/R ${ratio}`, x, y)
              anchor(third[0], third[1])
            } else {
              line(x, y, x2, y2, ink, true)
              const third = c && coordinates(c)
              if (type === 'extension' && !third) return
              if (third) {
                line(x2, y2, third[0], third[1], ink, true)
                anchor(third[0], third[1])
              }
              const ext = type === 'extension'
              const base = ext ? c.price : b.price
              const delta = ext ? b.price - a.price : a.price - b.price
              const start = ext ? third![0] : left
              const end = ext ? mediaSize.width : right
              const ratios = ext ? extension : retracement
              ratios.forEach((ratio, index) => {
                const level = yAt(base + delta * ratio)
                if (level == null || end < 0 || start > mediaSize.width) return
                const color = fibColors[index]
                line(start, level, end, level, color, preview)
                label(String(ratio), start + 3, level, color)
              })
            }
            anchor(x2, y2)
          }

          ctx.save()
          state.drawings.forEach((drawing) => draw(drawing))
          if (state.preview) draw(state.preview, true)
          ctx.restore()
        })
      },
    }),
  }
}
