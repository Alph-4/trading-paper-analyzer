import type { Candle } from './chartMarket'

export const indicatorSources = {
  close: 'Clôture',
  open: 'Ouverture',
  high: 'Plus haut',
  low: 'Plus bas',
  typical: 'Prix typique (HLC/3)',
} as const

export type IndicatorSource = keyof typeof indicatorSources
export type IndicatorKind = 'EMA' | 'RSI'

type IndicatorStyle = {
  id: string
  period: number
  source: IndicatorSource
  color: string
  width: 1 | 2 | 3 | 4
  visible: boolean
}

export type Indicator = IndicatorStyle & (
  { kind: 'EMA' } | { kind: 'RSI'; upper: number; lower: number }
)

export function newIndicator(kind: IndicatorKind): Indicator {
  const shared = {
    id: crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-'),
    period: kind === 'EMA' ? 20 : 14,
    source: 'close',
    visible: true,
    color: kind === 'EMA' ? '#eeb76d' : '#b2a1ff',
    width: 2,
  } as const
  return kind === 'EMA' ? { ...shared, kind } : { ...shared, kind, upper: 70, lower: 30 }
}

export function indicatorName(indicator: Indicator) {
  return `${indicator.kind} ${indicator.period}`
}

export function isIndicator(value: unknown): value is Indicator {
  if (!value || typeof value !== 'object') return false
  const item = value as Indicator
  return typeof item.id === 'string' && item.id.length > 0 &&
    Number.isInteger(item.period) && item.period >= 2 && item.period <= 500 &&
    Object.prototype.hasOwnProperty.call(indicatorSources, item.source) && /^#[0-9a-f]{6}$/i.test(item.color) &&
    [1, 2, 3, 4].includes(item.width) && typeof item.visible === 'boolean' &&
    (item.kind === 'EMA' || (item.kind === 'RSI' && item.lower >= 0 && item.upper <= 100 &&
      item.lower < item.upper && Number.isFinite(item.lower) && Number.isFinite(item.upper)))
}

type Average = {
  input: number
  count: number
  sum: number
  gain: number
  loss: number
  value?: number
}

export function createIndicatorCalculator(indicator: Indicator) {
  const { source, period, kind } = indicator
  let previous: Average | undefined
  let current: Average | undefined
  let time: number | undefined

  return (bar: Candle) => {
    if (time !== bar.time) {
      previous = current
      time = bar.time
    }
    const input = source === 'typical' ? (bar.high + bar.low + bar.close) / 3 : bar[source]
    const next: Average = { input, count: (previous?.count ?? 0) + 1, sum: 0, gain: 0, loss: 0 }
    if (kind === 'EMA') {
      if (previous?.value === undefined) {
        next.sum = (previous?.sum ?? 0) + input
        if (next.count === period) next.value = next.sum / period
      } else {
        next.value = previous.value + (input - previous.value) * 2 / (period + 1)
      }
    } else if (previous) {
      const change = input - previous.input
      const gain = Math.max(change, 0)
      const loss = Math.max(-change, 0)
      if (previous.count <= period) {
        next.gain = previous.gain + gain / period
        next.loss = previous.loss + loss / period
      } else {
        next.gain = (previous.gain * (period - 1) + gain) / period
        next.loss = (previous.loss * (period - 1) + loss) / period
      }
      if (previous.count >= period) {
        next.value = next.loss === 0 ? (next.gain === 0 ? 50 : 100) : 100 - 100 / (1 + next.gain / next.loss)
      }
    }
    current = next
    return next.value === undefined ? { time: bar.time } : { time: bar.time, value: next.value }
  }
}
