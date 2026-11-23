import { useEffect, useRef, useState } from 'react'
import {
  CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, createChart,
  type ISeriesApi, type Logical, type MouseEventParams, type UTCTimestamp,
} from 'lightweight-charts'
import { defaultAppearance, type ChartAppearance } from '@/lib/chartAppearance'
import { drawingPane, volumeProfile, type Drawing, type DrawingPoint } from '@/lib/chartDrawings'
import { createIndicatorCalculator, indicatorName, type Indicator } from '@/lib/chartIndicators'
import {
  candleStart, createCandle, createHistory, formatChange, formatPrice,
  HISTORY_LENGTH, TIMEFRAMES, type Candle, type Instrument, type Timeframe,
} from '@/lib/chartMarket'
import { cn } from '@/lib/utils'
import DrawingControls from './DrawingControls'
import { drawingTools, type Tool } from './chartTools'

const clock = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'UTC', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
})
const volumeFormat = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 })
const rsiFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

type Readout = { bar: Candle; indicators: Map<string, number> }
type Study = {
  config: Indicator
  series: ISeriesApi<'Line'>
  compute: ReturnType<typeof createIndicatorCalculator>
}

export default function PriceChart({ instrument, timeframe, indicators, appearance, drawings, favorites, onFavorites, onEditIndicator }: {
  instrument: Instrument
  timeframe: Timeframe
  indicators: Indicator[]
  appearance: ChartAppearance
  drawings: Drawing[]
  favorites: Tool[]
  onFavorites: (favorites: Tool[]) => void
  onEditIndicator: (id: string) => void
}) {
  const workspace = useRef<HTMLElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const actions = useRef<{
    undo: () => void
    reset: () => void
    cancel: () => void
    setAppearance: (appearance: ChartAppearance) => void
    setIndicators: (indicators: Indicator[]) => void
  } | null>(null)
  const latestTool = useRef<Tool>('cursor')
  const [tool, setTool] = useState<Tool>('cursor')
  const [placed, setPlaced] = useState(0)
  const [drawingError, setDrawingError] = useState('')
  const [drawingCount, setDrawingCount] = useState(drawings.length)
  const [readout, setReadout] = useState<Readout | null>(null)

  useEffect(() => {
    if (!host.current) return
    const interval = TIMEFRAMES[timeframe]
    const chart = createChart(host.current, {
      autoSize: true,
      layout: { attributionLogo: true, fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 11 },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { scaleMargins: { top: 0.14, bottom: 0.12 } },
      timeScale: { timeVisible: timeframe !== '1D', secondsVisible: false },
      localization: { locale: 'fr-FR', dateFormat: 'dd MMM yyyy' },
    })
    const scale = chart.timeScale()
    const priceFormat = { type: 'price' as const, precision: instrument.precision, minMove: 10 ** -instrument.precision }
    const candles = chart.addSeries(CandlestickSeries, { priceFormat })
    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false,
    }, 1)
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.22, bottom: 0 } })
    chart.panes()[0].setStretchFactor(4.6)
    chart.panes()[1].setStretchFactor(1)

    const drawState: Parameters<typeof drawingPane>[2] = { drawings, firstTime: 0 }
    let requestDraw: (() => void) | undefined
    const views = [drawingPane(chart, candles, drawState, interval, instrument.precision)]
    candles.attachPrimitive({
      attached: ({ requestUpdate }) => { requestDraw = requestUpdate },
      paneViews: () => views,
    })

    let colors = defaultAppearance
    const studies: Study[] = []
    const bars = new Map<number, Candle>()
    let latest: Candle
    let latestTick: number
    let hoveredTime: number | undefined
    const previewPoints: DrawingPoint[] = []
    const volumeBar = (bar: Candle) => ({
      time: bar.time, value: bar.volume, color: (bar.close >= bar.open ? colors.up : colors.down) + '7a',
    })

    function showReadout() {
      const bar = bars.get(hoveredTime ?? latest.time) ?? latest
      const index = ((bar.time - drawState.firstTime) / interval) as Logical
      const values = new Map<string, number>()
      for (const { series, config } of studies) {
        const data = series.dataByIndex(index)
        if (data && 'value' in data) values.set(config.id, data.value)
      }
      setReadout({ bar, indicators: values })
    }

    function load(now: number) {
      const history = createHistory(instrument, interval, now)
      latestTick = now
      drawState.firstTime = history[0].time
      bars.clear()
      history.forEach((bar) => bars.set(bar.time, bar))
      latest = history[history.length - 1]
      candles.setData(history)
      volume.setData(history.map(volumeBar))
      for (const study of studies) {
        study.compute = createIndicatorCalculator(study.config)
        study.series.setData(history.map(study.compute))
      }
      showReadout()
    }

    function put(bar: Candle) {
      candles.update(bar)
      volume.update(volumeBar(bar))
      for (const { series, compute } of studies) series.update(compute(bar))
      latest = bar
      bars.set(bar.time, bar)
    }

    function tick() {
      const now = Math.floor(Date.now() / 1000)
      const current = candleStart(now, interval)
      if (now < latestTick || current - latest.time >= interval * HISTORY_LENGTH) {
        load(now)
        return
      }
      const previousTime = latest.time
      for (let time: number = latest.time; time <= current; time += interval) {
        const bar = createCandle(instrument, time, interval, Math.min(time + interval, now))
        if (bar.time === latest.time) {
          bar.high = Math.max(bar.high, latest.high)
          bar.low = Math.min(bar.low, latest.low)
        }
        put(bar)
      }
      latestTick = now
      if (hoveredTime === undefined || hoveredTime === previousTime || hoveredTime >= current) showReadout()
    }

    function setAppearance(next: ChartAppearance) {
      colors = next
      chart.applyOptions({
        layout: {
          background: next.gradient
            ? { type: ColorType.VerticalGradient, topColor: next.background, bottomColor: next.backgroundBottom }
            : { type: ColorType.Solid, color: next.background },
          textColor: next.axisText,
          panes: { separatorColor: next.separators, separatorHoverColor: next.crosshair },
        },
        grid: {
          vertLines: { color: next.gridColor, visible: next.verticalGrid },
          horzLines: { color: next.gridColor, visible: next.horizontalGrid },
        },
        crosshair: { vertLine: { color: next.crosshair }, horzLine: { color: next.crosshair } },
        rightPriceScale: { borderColor: next.axisLine },
        timeScale: { borderColor: next.axisLine },
      })
      candles.applyOptions({
        upColor: next.up, downColor: next.down,
        wickVisible: next.wicks, wickUpColor: next.wickUp, wickDownColor: next.wickDown,
        borderVisible: next.borders, borderUpColor: next.borderUp, borderDownColor: next.borderDown,
      })
      volume.setData(Array.from(bars.values(), volumeBar))
    }

    function setIndicators(next: Indicator[]) {
      const visibleRange = scale.getVisibleLogicalRange()
      studies.splice(0).forEach(({ series }) => chart.removeSeries(series))
      const history = [...bars.values()]
      for (const config of next.filter((indicator) => indicator.visible)) {
        const rsi = config.kind === 'RSI'
        const series = chart.addSeries(LineSeries, {
          title: rsi ? indicatorName(config) : '',
          priceFormat: rsi ? { type: 'price', precision: 2, minMove: 0.01 } : priceFormat,
          color: config.color,
          lineWidth: config.width,
          lastValueVisible: rsi,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
          autoscaleInfoProvider: rsi ? () => ({ priceRange: { minValue: 0, maxValue: 100 } }) : undefined,
        }, rsi ? 2 : 0)
        if (config.kind === 'RSI') {
          for (const threshold of [config.lower, config.upper]) {
            series.createPriceLine({
              price: threshold, color: config.color + '88', lineWidth: 1,
              lineStyle: LineStyle.Dashed, axisLabelVisible: true,
            })
          }
          series.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.08 } })
          chart.panes()[2].setStretchFactor(1.25)
        }
        const compute = createIndicatorCalculator(config)
        series.setData(history.map(compute))
        studies.push({ config, series, compute })
      }
      if (visibleRange) scale.setVisibleLogicalRange(visibleRange)
      showReadout()
    }

    function pointAt(logical: number, y: number): DrawingPoint | undefined {
      const price = candles.coordinateToPrice(y)
      const time = (drawState.firstTime + Math.round(logical) * interval) as UTCTimestamp
      if (price != null) return { time, price }
    }

    function cancelPlacement() {
      previewPoints.length = 0
      drawState.preview = undefined
      setPlaced(0)
      setDrawingError('')
      requestDraw?.()
    }

    function crosshair(event: MouseEventParams) {
      const next = typeof event.time === 'number' ? event.time : undefined
      if (hoveredTime !== next) {
        hoveredTime = next
        showReadout()
      }
      const mode = latestTool.current
      if (!previewPoints.length || mode === 'cursor') return
      const point = event.paneIndex === 0 && event.point && event.logical !== undefined
        ? pointAt(event.logical, event.point.y)
        : undefined
      drawState.preview = { type: mode, points: point ? [...previewPoints, point] : [...previewPoints] }
      requestDraw?.()
    }

    function placePoint(point: DrawingPoint) {
      const mode = latestTool.current
      if (mode === 'cursor') return
      const previous = previewPoints[previewPoints.length - 1]
      if (previous?.time === point.time && previous.price === point.price) return
      const opening = previewPoints[0]
      if (mode === 'position' && opening) {
        const direction = Math.sign(point.price - opening.price)
        if (!direction || (previewPoints.length === 2 && Math.sign(previewPoints[1].price - opening.price) === direction)) {
          setDrawingError(previewPoints.length === 1 ? 'Placez le stop à un autre prix.' : 'Placez l’objectif du côté opposé au stop.')
          return
        }
      }
      const points = [...previewPoints, point]
      const drawing: Drawing = { type: mode, points }
      if (points.length < drawingTools[mode].points) {
        previewPoints.push(point)
        drawState.preview = drawing
        setPlaced(previewPoints.length)
        setDrawingError('')
        requestDraw?.()
        return
      }
      if (mode === 'profile') {
        drawing.profile = volumeProfile(bars.values(), points[0].time, point.time)
        if (!drawing.profile.length) {
          setDrawingError('Choisissez une plage contenant des bougies.')
          return
        }
      }
      drawings.push(drawing)
      setDrawingCount(drawings.length)
      cancelPlacement()
    }

    const pricePane = chart.panes()[0].getHTMLElement()
    let press: { id: number; x: number; y: number } | undefined

    // Use pointer events so quick successive placements are independent of the chart's double-click handling.
    function pointerDown(event: PointerEvent) {
      if (latestTool.current !== 'cursor' && event.isPrimary && event.button === 0) {
        press = { id: event.pointerId, x: event.clientX, y: event.clientY }
      }
    }

    function pointerUp(event: PointerEvent) {
      if (!press || press.id !== event.pointerId || !pricePane) return
      const previous = press
      press = undefined
      if (Math.hypot(event.clientX - previous.x, event.clientY - previous.y) > 5) return
      const bounds = pricePane.getBoundingClientRect()
      const x = event.clientX - bounds.left
      const y = event.clientY - bounds.top
      const size = chart.paneSize()
      if (x < 0 || x >= size.width || y < 0 || y >= size.height) return
      const logical = scale.coordinateToLogical(x)
      if (logical === null) return
      const point = pointAt(logical, y)
      if (point) placePoint(point)
    }

    function cancelPointer() { press = undefined }

    function resetView() {
      const lastIndex = bars.size - 1
      candles.priceScale().setAutoScale(true)
      scale.setVisibleLogicalRange({ from: lastIndex - 100, to: lastIndex + 9 })
    }

    actions.current = {
      undo: () => {
        if (previewPoints.length) {
          cancelPlacement()
          return
        }
        drawings.pop()
        setDrawingCount(drawings.length)
        requestDraw?.()
      },
      reset: resetView,
      cancel: cancelPlacement,
      setAppearance,
      setIndicators,
    }
    load(Math.floor(Date.now() / 1000))
    resetView()
    chart.subscribeCrosshairMove(crosshair)
    pricePane?.addEventListener('pointerdown', pointerDown)
    pricePane?.addEventListener('pointerup', pointerUp)
    pricePane?.addEventListener('pointercancel', cancelPointer)
    const timer = window.setInterval(tick, 1000)
    return () => {
      window.clearInterval(timer)
      chart.unsubscribeCrosshairMove(crosshair)
      pricePane?.removeEventListener('pointerdown', pointerDown)
      pricePane?.removeEventListener('pointerup', pointerUp)
      pricePane?.removeEventListener('pointercancel', cancelPointer)
      chart.remove()
      actions.current = null
    }
  }, [drawings, instrument, timeframe])

  useEffect(() => { actions.current?.setAppearance(appearance) }, [appearance, drawings, instrument, timeframe])
  useEffect(() => { actions.current?.setIndicators(indicators) }, [indicators, drawings, instrument, timeframe])

  function setActiveTool(next: Tool) {
    latestTool.current = next
    setTool(next)
    actions.current?.cancel()
  }

  const bar = readout?.bar
  const change = bar ? bar.close / bar.open - 1 : 0
  const values = bar && [
    ['O', 'Ouverture', bar.open], ['H', 'Plus haut', bar.high], ['L', 'Plus bas', bar.low], ['C', 'Clôture', bar.close],
  ] as const
  const visible = indicators.filter((indicator) => indicator.visible)
  const placement = tool === 'position' ? ['Entrée', 'Stop', 'Objectif'][placed] :
    tool === 'extension' ? ['Départ', 'Fin du mouvement', 'Fin du retracement'][placed] :
    drawingTools[tool].points === 1 ? 'Placez le niveau' :
    placed ? 'Placez le second point' : 'Placez le premier point'

  return (
    <section aria-label="Graphique et dessins" className="charting-workspace" ref={workspace}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && tool !== 'cursor') setActiveTool('cursor')
      }}>
      <DrawingControls area={workspace} tool={tool} favorites={favorites} onFavorites={onFavorites}
        onSelect={setActiveTool} canUndo={!!drawingCount || !!placed}
        onUndo={() => actions.current?.undo()} onReset={() => actions.current?.reset()} />
      <div className="charting-plot">
        <div className="charting-readout">
          <div className="charting-status-line">
            <div className="charting-instrument">
              <h2 title={instrument.symbol}>{instrument.symbol}</h2>
              <span className="charting-instrument-name">{instrument.name}</span>
              <span className="charting-interval">{timeframe}</span>
            </div>
            {(appearance.showOhlc || appearance.showChange) && (
              <div className="charting-ohlc" aria-label="OHLC et variation de la bougie">
                {appearance.showOhlc && values?.map(([label, full, value]) => (
                  <span key={label} title={full}><span>{label}</span> {formatPrice(value, instrument.precision)}</span>
                ))}
                {appearance.showChange && bar && <span title="Variation ouverture → clôture"
                  style={{ color: change < 0 ? appearance.down : appearance.up }}>{formatChange(change)}</span>}
              </div>
            )}
          </div>
          {(appearance.showVolume || !!visible.length) && <div className="charting-legend">
            {appearance.showVolume && <span>Vol. <b>{bar ? volumeFormat.format(bar.volume) : '—'}</b></span>}
            {visible.map((indicator) => {
              const value = readout?.indicators.get(indicator.id)
              return <button key={indicator.id} type="button" title={`Régler ${indicatorName(indicator)}`}
                style={{ color: indicator.color }} onClick={() => onEditIndicator(indicator.id)}>
                {indicatorName(indicator)}
                {value !== undefined && ` · ${indicator.kind === 'RSI' ? rsiFormat.format(value) : formatPrice(value, instrument.precision)}`}
              </button>
            })}
          </div>}
        </div>
        <div className={cn('charting-canvas', tool !== 'cursor' && 'charting-drawing')} ref={host} tabIndex={0}
          role="region" aria-label={`Bougies ${instrument.symbol}, période ${timeframe}, et volume`} />
        <div className="charting-plot-footer">
          <span role="status">
            {tool === 'cursor' ? 'Échelle linéaire' : `${drawingTools[tool].short} · ${drawingError || placement}`}
          </span>
          <a className="charting-attribution" href="https://www.tradingview.com/" target="_blank" rel="noreferrer"
            title="TradingView Lightweight Charts™">© 2025 TradingView, Inc.</a>
          <time dateTime={bar ? new Date(bar.time * 1000).toISOString() : undefined}>
            {bar ? `${clock.format(bar.time * 1000)} · UTC` : 'UTC'}
          </time>
        </div>
      </div>
    </section>
  )
}
