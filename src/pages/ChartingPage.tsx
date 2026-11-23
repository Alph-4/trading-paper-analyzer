import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Activity, ArrowRight, PanelRight, Search, Settings2 } from 'lucide-react'
import PriceChart from '@/components/charting/PriceChart'
import ChartWatchlist from '@/components/charting/ChartWatchlist'
import { AppearanceDialog, IndicatorsDialog } from '@/components/charting/ChartSettings'
import { defaultFavorites, readFavorites, type Tool } from '@/components/charting/chartTools'
import { defaultAppearance, readAppearance, type ChartAppearance } from '@/lib/chartAppearance'
import type { Drawing } from '@/lib/chartDrawings'
import { isIndicator, type Indicator } from '@/lib/chartIndicators'
import {
  DEFAULT_SYMBOLS, getInstrument, normalizeSymbol, TIMEFRAMES, type Timeframe,
} from '@/lib/chartMarket'
import { useChartWatchlists } from '@/store/useChartWatchlists'
import '@/components/charting/charting.css'

type Preferences = { indicators: Indicator[]; appearance: ChartAppearance; favorites: Tool[] }
const storageKey = 'paper-trader-chart-preferences'
const defaultPreferences: Preferences = { indicators: [], appearance: defaultAppearance, favorites: defaultFavorites }

function readPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<Preferences> | null
    if (!saved) return defaultPreferences
    const indicators = Array.isArray(saved.indicators) ? saved.indicators.filter(isIndicator) : []
    return {
      indicators: [...new Map(indicators.map((indicator) => [indicator.id, indicator])).values()],
      appearance: readAppearance(saved.appearance),
      favorites: readFavorites(saved.favorites),
    }
  } catch {
    return defaultPreferences
  }
}

function SymbolPicker({ symbol, onSelect }: { symbol: string; onSelect: (symbol: string) => void }) {
  const lists = useChartWatchlists((state) => state.lists)
  const candidates = useMemo(() => [...new Set([...DEFAULT_SYMBOLS, ...lists.flatMap((list) => list.symbols)])], [lists])
  const [query, setQuery] = useState(symbol)
  const [invalid, setInvalid] = useState(false)

  function pick(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = normalizeSymbol(query)
    setInvalid(!next)
    if (next) {
      setQuery(next)
      onSelect(next)
    }
  }

  return (
    <form className="charting-symbol-picker" onSubmit={pick}>
      <Search size={15} aria-hidden="true" />
      <input
        className="charting-input"
        aria-label="Ticker actif"
        aria-invalid={invalid}
        aria-describedby={invalid ? 'charting-invalid-symbol' : undefined}
        list="charting-symbols"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onFocus={(event) => event.target.select()}
        onChange={(event) => { setQuery(event.target.value); setInvalid(false) }}
      />
      <datalist id="charting-symbols">
        {candidates.map((ticker) => <option key={ticker} value={ticker} />)}
      </datalist>
      <button className="charting-icon" type="submit" aria-label="Afficher le ticker" title="Afficher le ticker"><ArrowRight size={15} /></button>
      {invalid && <span id="charting-invalid-symbol" className="charting-picker-error" role="alert">Ticker invalide</span>}
    </form>
  )
}

export default function ChartingPage() {
  const [{ symbol, timeframe, drawings }, setStream] = useState<{
    symbol: string; timeframe: Timeframe; drawings: Drawing[]
  }>({ symbol: 'EURUSD', timeframe: '1H', drawings: [] })
  const [preferences, setPreferences] = useState(readPreferences)
  const [storageError, setStorageError] = useState(false)
  const [dialog, setDialog] = useState<{ type: 'appearance' } | { type: 'indicators'; editId?: string } | null>(null)
  const [watchlistOpen, setWatchlistOpen] = useState(true)
  const [savedDrawings] = useState(() => new Map<string, Drawing[]>())
  const instrument = useMemo(() => getInstrument(symbol), [symbol])
  const streamKey = `${symbol}/${timeframe}`

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }, [preferences])

  function switchStream(nextSymbol: string, nextTimeframe: Timeframe) {
    savedDrawings.set(streamKey, drawings)
    setStream({
      symbol: nextSymbol,
      timeframe: nextTimeframe,
      drawings: savedDrawings.get(`${nextSymbol}/${nextTimeframe}`) ?? [],
    })
  }

  function selectSymbol(nextSymbol: string) {
    if (nextSymbol !== symbol) switchStream(nextSymbol, timeframe)
  }

  return (
    <div className="charting-page">
      <h1 className="sr-only">Graphiques de marché</h1>
      <div className="charting-terminal">
        <div className="charting-toolbar">
          <SymbolPicker key={symbol} symbol={symbol} onSelect={selectSymbol} />
          <div className="charting-timeframes" role="group" aria-label="Unité de temps">
            {(Object.keys(TIMEFRAMES) as Timeframe[]).map((frame) => (
              <button className="charting-button" type="button" key={frame} aria-pressed={timeframe === frame}
                onClick={() => { if (frame !== timeframe) switchStream(symbol, frame) }}>{frame}</button>
            ))}
          </div>
          <div className="charting-chart-actions">
            <button type="button" className="charting-button charting-outline" aria-haspopup="dialog"
              onClick={() => setDialog({ type: 'indicators' })}><Activity size={16} /> Indicateurs
              {!!preferences.indicators.length && <span className="charting-indicator-count">{preferences.indicators.length}</span>}
            </button>
            <button type="button" className="charting-icon" aria-label="Réglages du graphique" title="Réglages du graphique"
              aria-haspopup="dialog" onClick={() => setDialog({ type: 'appearance' })}><Settings2 size={17} /></button>
          </div>
          <div className="charting-toolbar-end">
            <span className="charting-simulation"><i /> <span>Données simulées</span></span>
            <button className="charting-button charting-toggle-watch" type="button" aria-pressed={watchlistOpen}
              onClick={() => setWatchlistOpen((open) => !open)}><PanelRight size={16} /> <span>Watchlists</span></button>
          </div>
        </div>
        {storageError && <p className="charting-error" role="status">Le navigateur ne peut pas enregistrer les réglages.</p>}
        <div className="charting-body" data-watchlist={watchlistOpen}>
          <PriceChart key={streamKey} instrument={instrument} timeframe={timeframe}
            indicators={preferences.indicators} appearance={preferences.appearance} drawings={drawings}
            favorites={preferences.favorites}
            onFavorites={(favorites) => setPreferences((previous) => ({ ...previous, favorites }))}
            onEditIndicator={(editId) => setDialog({ type: 'indicators', editId })} />
          {watchlistOpen && <ChartWatchlist symbol={symbol} onSelect={selectSymbol} />}
        </div>
      </div>
      {dialog?.type === 'appearance' && <AppearanceDialog appearance={preferences.appearance}
        onClose={() => setDialog(null)} onSave={(appearance) => {
          setPreferences((previous) => ({ ...previous, appearance }))
          setDialog(null)
        }} />}
      {dialog?.type === 'indicators' && <IndicatorsDialog indicators={preferences.indicators} editId={dialog.editId}
        onClose={() => setDialog(null)} onChange={(indicators) => {
          setPreferences((previous) => ({ ...previous, indicators }))
          setDialog(null)
        }} />}
    </div>
  )
}
