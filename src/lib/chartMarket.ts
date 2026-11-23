import type { UTCTimestamp } from 'lightweight-charts'

export const TIMEFRAMES = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1H': 3600,
  '4H': 14400,
  '1D': 86400,
} as const

export type Timeframe = keyof typeof TIMEFRAMES

export const HISTORY_LENGTH = 650
export const DEFAULT_SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'SPX', 'BTCUSD', 'ETHUSD', 'NVDA']

const instruments: Record<string, readonly [string, number, number, number]> = {
  EURUSD: ['Euro / Dollar US', 1.086, 5, 0.005],
  GBPUSD: ['Livre / Dollar US', 1.273, 5, 0.006],
  USDJPY: ['Dollar US / Yen', 149.32, 3, 0.006],
  XAUUSD: ['Or / Dollar US', 2624.8, 2, 0.012],
  SPX: ['S&P 500', 5868.7, 2, 0.01],
  BTCUSD: ['Bitcoin / Dollar US', 71245.1, 2, 0.027],
  ETHUSD: ['Ethereum / Dollar US', 3495.4, 2, 0.032],
  NVDA: ['Nvidia', 146.3, 2, 0.022],
}

export interface Candle {
  time: UTCTimestamp
  open: number
  high: number
  low: number
  close: number
  volume: number
}

function hash(value: number) {
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}

export function normalizeSymbol(value: string) {
  const symbol = value.trim().toUpperCase().replace(/\s*\/\s*/g, '')
  return /^[A-Z0-9^][A-Z0-9.^:=_-]*$/.test(symbol) ? symbol : ''
}

export function getInstrument(symbol: string) {
  const seed = Array.from(symbol).reduce((sum, char) => Math.imul(sum, 31) + char.charCodeAt(0), 0) | 0
  const [name, base, precision, volatility] = instruments[symbol] ??
    ['Instrument personnalisé', 25 + hash(seed) * 600, 2, 0.015]
  return { symbol, name, base, precision, volatility, seed }
}

export type Instrument = ReturnType<typeof getInstrument>

const priceFormatters = new Map<number, Intl.NumberFormat>()
export function formatPrice(value: number, precision: number) {
  let formatter = priceFormatters.get(precision)
  if (!formatter) {
    formatter = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: precision, maximumFractionDigits: precision })
    priceFormatters.set(precision, formatter)
  }
  return formatter.format(value)
}

const percentFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero',
})

export function formatChange(change: number) {
  return percentFormatter.format(change)
}

function noise(time: number, interval: number, seed: number) {
  const index = Math.floor(time / interval)
  const phase = time / interval - index
  const blend = phase * phase * (3 - 2 * phase)
  const first = hash(index ^ seed)
  return (first + (hash((index + 1) ^ seed) - first) * blend) * 2 - 1
}

function priceAt(instrument: Instrument, time: number) {
  const { base, seed, volatility, precision } = instrument
  const movement = noise(time, 2592000, seed) * 4 +
    noise(time, 259200, seed) * 1.7 +
    noise(time, 21600, seed) * 0.65 +
    noise(time, 1800, seed) * 0.2 +
    noise(time, 120, seed) * 0.06 +
    noise(time, 11, seed) * 0.022
  return Number((base * Math.exp(movement * volatility)).toFixed(precision))
}

export function getQuote(instrument: Instrument, now: number) {
  const price = priceAt(instrument, now)
  return { price, change: price / priceAt(instrument, now - 86400) - 1 }
}

export function candleStart(time: number, interval: number) {
  return Math.floor(time / interval) * interval
}

export function createCandle(instrument: Instrument, time: number, interval: number, end: number): Candle {
  const open = priceAt(instrument, time)
  let high = open
  let low = open
  let volume = 0
  const close = priceAt(instrument, end)
  const sampleStep = interval / 16

  for (let sample = time; sample < end; sample += sampleStep) {
    const next = Math.min(sample + sampleStep, end)
    const price = priceAt(instrument, next)
    high = Math.max(high, price)
    low = Math.min(low, price)
    const activity = 0.4 + hash(Math.floor(sample * 2) ^ instrument.seed) * 1.6
    volume += (next - sample) * activity * (2 + hash(instrument.seed) * 6)
  }

  return { time: time as UTCTimestamp, open, high, low, close, volume: Math.round(volume) }
}

export function createHistory(instrument: Instrument, interval: number, now: number) {
  const current = candleStart(now, interval)
  return Array.from({ length: HISTORY_LENGTH }, (_, index) => {
    const time = current - (HISTORY_LENGTH - 1 - index) * interval
    return createCandle(instrument, time, interval, Math.min(time + interval, now))
  })
}
