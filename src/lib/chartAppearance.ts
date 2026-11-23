export type ChartAppearance = {
  up: string
  down: string
  wickUp: string
  wickDown: string
  borderUp: string
  borderDown: string
  wicks: boolean
  borders: boolean
  background: string
  backgroundBottom: string
  gradient: boolean
  gridColor: string
  verticalGrid: boolean
  horizontalGrid: boolean
  crosshair: string
  axisText: string
  axisLine: string
  separators: string
  showOhlc: boolean
  showChange: boolean
  showVolume: boolean
}

export const defaultAppearance: ChartAppearance = {
  up: '#42cba5',
  down: '#ee7689',
  wickUp: '#42cba5',
  wickDown: '#ee7689',
  borderUp: '#42cba5',
  borderDown: '#ee7689',
  wicks: true,
  borders: false,
  background: '#11151b',
  backgroundBottom: '#141b25',
  gradient: false,
  gridColor: '#222a36',
  verticalGrid: true,
  horizontalGrid: true,
  crosshair: '#8294ab',
  axisText: '#aab8cb',
  axisLine: '#283241',
  separators: '#283241',
  showOhlc: true,
  showChange: true,
  showVolume: true,
}

export function readAppearance(value: unknown) {
  if (!value || typeof value !== 'object') return defaultAppearance
  const source = value as Partial<ChartAppearance>
  const appearance = { ...defaultAppearance }
  for (const key of Object.keys(defaultAppearance) as (keyof ChartAppearance)[]) {
    const item = source[key]
    if (typeof item === 'boolean' && typeof defaultAppearance[key] === 'boolean') {
      Object.assign(appearance, { [key]: item })
    }
    if (typeof item === 'string' && typeof defaultAppearance[key] === 'string' && /^#[0-9a-f]{6}$/i.test(item)) {
      Object.assign(appearance, { [key]: item })
    }
  }
  return appearance
}
