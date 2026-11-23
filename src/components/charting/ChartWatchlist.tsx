import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Bookmark, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { formatChange, formatPrice, getInstrument, getQuote, normalizeSymbol } from '@/lib/chartMarket'
import { useChartWatchlists } from '@/store/useChartWatchlists'

export default function ChartWatchlist({ symbol, onSelect }: {
  symbol: string
  onSelect: (symbol: string) => void
}) {
  const { lists, activeId, storageError, selectList, createList, renameList, removeList, addSymbol, removeSymbol } =
    useChartWatchlists()
  const active = lists.find((list) => list.id === activeId)
  const instruments = useMemo(() => active?.symbols.map(getInstrument) ?? [], [active])
  const [watchlistAction, setWatchlistAction] = useState<'add' | 'rename' | 'delete' | null>(null)
  const [listName, setListName] = useState('')
  const [ticker, setTicker] = useState('')
  const [tickerError, setTickerError] = useState('')
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [])

  function changeList(id: number) {
    selectList(id)
    setWatchlistAction(null)
    setTicker('')
    setTickerError('')
  }

  function nameList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = listName.trim()
    if (!name) return
    if (watchlistAction === 'rename' && active) renameList(active.id, name)
    else createList(name)
    setWatchlistAction(null)
    setTicker('')
    setTickerError('')
  }

  function submitTicker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!active) return
    const next = normalizeSymbol(ticker)
    if (!next) {
      setTickerError('Saisissez un ticker valide, par ex. AAPL ou EUR/USD.')
      return
    }
    if (active.symbols.includes(next)) {
      setTickerError('Ce ticker figure déjà dans la liste.')
      return
    }
    addSymbol(active.id, next)
    setTicker('')
    setTickerError('')
  }

  return (
    <aside className="charting-watchlist" aria-labelledby="charting-watchlist-title">
      <div className="charting-watch-heading">
        <h2 id="charting-watchlist-title"><Bookmark size={17} /> Watchlists</h2>
        <button className="charting-icon" type="button" aria-label="Créer une watchlist" title="Créer une watchlist"
          onClick={() => { setListName(''); setWatchlistAction('add') }}><Plus size={17} /></button>
      </div>
      {active && (
        <div className="charting-watch-picker">
          <select className="charting-input" aria-label="Watchlist active" value={active.id}
            onChange={(event) => changeList(Number(event.target.value))}>
            {lists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
          </select>
          <button className="charting-icon" type="button" aria-label="Renommer la watchlist" title="Renommer la watchlist"
            onClick={() => { setListName(active.name); setWatchlistAction('rename') }}><Pencil size={15} /></button>
          <button className="charting-icon" type="button" aria-label="Supprimer la watchlist" title="Supprimer la watchlist"
            onClick={() => setWatchlistAction('delete')}><Trash2 size={15} /></button>
        </div>
      )}
      {(watchlistAction === 'add' || watchlistAction === 'rename') && (
        <form className="charting-watch-form" aria-label={watchlistAction === 'add' ? 'Nouvelle watchlist' : 'Renommer'}
          onSubmit={nameList}>
          <input className="charting-input" aria-label="Nom de la watchlist" placeholder="Nom de la watchlist"
            autoFocus required value={listName} onChange={(event) => setListName(event.target.value)} />
          <button className="charting-icon" type="submit" aria-label="Enregistrer la watchlist" disabled={!listName.trim()}>
            <Check size={17} />
          </button>
          <button className="charting-icon" type="button" aria-label="Annuler" onClick={() => setWatchlistAction(null)}>
            <X size={17} />
          </button>
        </form>
      )}
      {watchlistAction === 'delete' && active && (
        <div className="charting-delete">
          <p>Supprimer « {active.name} » ?</p>
          <div>
            <button type="button" className="charting-button" onClick={() => setWatchlistAction(null)}>Annuler</button>
            <button type="button" className="charting-button charting-negative" onClick={() => {
              removeList(active.id)
              setWatchlistAction(null)
              setTicker('')
              setTickerError('')
            }}>Supprimer</button>
          </div>
        </div>
      )}
      {storageError && <p className="charting-error" role="status">Stockage local indisponible pour cette session.</p>}
      {active ? (
        <>
          <div className="charting-watch-columns" aria-hidden="true">
            <span>Symbole</span><span>Dernier</span><span>24 h</span><span />
          </div>
          <ul className="charting-watch-rows" aria-label="Symboles de la watchlist">
            {instruments.map((instrument) => {
              const quote = getQuote(instrument, now)
              const selected = instrument.symbol === symbol
              return <li className="charting-quote" key={instrument.symbol} data-active={selected}>
                <button className="charting-quote-main" type="button" aria-pressed={selected}
                  aria-label={`Afficher ${instrument.symbol}`} onClick={() => onSelect(instrument.symbol)}>
                  <span className="charting-quote-symbol">
                    <strong title={instrument.symbol}>{instrument.symbol}</strong>
                    <small>{instrument.name}</small>
                  </span>
                  <span className="charting-quote-price">{formatPrice(quote.price, instrument.precision)}</span>
                  <span className={quote.change < 0 ? 'charting-negative' : 'charting-positive'}>{formatChange(quote.change)}</span>
                </button>
                <button className="charting-remove" type="button" title={`Retirer ${instrument.symbol}`}
                  aria-label={`Retirer ${instrument.symbol}`} onClick={() => removeSymbol(active.id, instrument.symbol)}>
                  <X size={13} />
                </button>
              </li>
            })}
            {!instruments.length && <li className="charting-empty">Aucun symbole dans cette liste.</li>}
          </ul>
          <form className="charting-add-symbol" onSubmit={submitTicker}>
            <input className="charting-input" aria-label="Ticker à ajouter" placeholder="Ajouter un ticker"
              value={ticker} onChange={(event) => { setTicker(event.target.value); setTickerError('') }}
              aria-invalid={!!tickerError} aria-describedby={tickerError ? 'charting-ticker-error' : undefined} />
            <button className="charting-icon" type="submit" aria-label="Ajouter le ticker" title="Ajouter le ticker"
              disabled={!ticker.trim()}><Plus size={17} /></button>
            {tickerError && <p id="charting-ticker-error" className="charting-error" role="alert">{tickerError}</p>}
          </form>
        </>
      ) : <p className="charting-empty">Créez une watchlist pour suivre vos symboles.</p>}
    </aside>
  )
}
