import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import { Crosshair, List, Scan, Search, Star, Undo2, X } from 'lucide-react'
import { drawingTools, toolGroups, type Tool } from './chartTools'

export default function DrawingControls({ area, tool, favorites, onFavorites, onSelect, canUndo, onUndo, onReset }: {
  area: RefObject<HTMLElement | null>
  tool: Tool
  favorites: Tool[]
  onFavorites: (favorites: Tool[]) => void
  onSelect: (tool: Tool) => void
  canUndo: boolean
  onUndo: () => void
  onReset: () => void
}) {
  const [menu, setMenu] = useState(false)
  const [wheel, setWheel] = useState<'key' | 'button' | null>(null)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState<Tool | null>(null)
  const held = useRef(false)
  const pointed = useRef<Tool | null>(null)
  const catalogButton = useRef<HTMLButtonElement>(null)
  const wheelButton = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const wheelRef = useRef<HTMLDivElement>(null)
  const ToolIcon = tool === 'cursor' ? List : drawingTools[tool].icon
  const search = query.trim().toLocaleLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const tools = (Object.keys(drawingTools) as Tool[]).filter((id) =>
    drawingTools[id].label.toLocaleLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(search)
  )

  function closeWheel() {
    held.current = false
    pointed.current = null
    setHighlight(null)
    setWheel(null)
  }

  function choose(id: Tool) {
    closeWheel()
    setMenu(false)
    onSelect(id)
    area.current?.querySelector<HTMLElement>('.charting-canvas')?.focus({ preventScroll: true })
  }

  function toggleFavorite(id: Tool) {
    onFavorites(favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id])
  }

  const keyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && (menu || wheel)) {
      event.preventDefault()
      const trigger = menu ? catalogButton.current : wheelButton.current
      setMenu(false)
      closeWheel()
      trigger?.focus()
      return
    }
    if (event.key !== 'Alt') {
      if (held.current) closeWheel()
      return
    }
    const target = event.target
    if (event.repeat || event.shiftKey || event.ctrlKey || event.metaKey || menu || wheel ||
      document.querySelector('.charting-dialog[open]')) return
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]')) return
    if (!area.current?.matches(':hover') && !(target instanceof Node && area.current?.contains(target))) return
    event.preventDefault()
    pointed.current = null
    held.current = true
    setWheel('key')
  })

  const keyUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Alt' || !held.current) return
    event.preventDefault()
    if (pointed.current) choose(pointed.current)
    else closeWheel()
  })

  const outside = useEffectEvent((event: PointerEvent) => {
    const target = event.target
    if (!(target instanceof Node)) return
    if (menu && !menuRef.current?.contains(target) && !catalogButton.current?.contains(target)) setMenu(false)
    if (wheel && !wheelRef.current?.contains(target) && !wheelButton.current?.contains(target)) closeWheel()
  })

  useEffect(() => {
    function blur() { closeWheel() }
    document.addEventListener('keydown', keyDown)
    document.addEventListener('keyup', keyUp)
    document.addEventListener('pointerdown', outside)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('keydown', keyDown)
      document.removeEventListener('keyup', keyUp)
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('blur', blur)
    }
  }, [])

  useEffect(() => {
    if (menu) menuRef.current?.querySelector('input')?.focus()
    if (wheel === 'button') wheelRef.current?.querySelector('button')?.focus()
  }, [menu, wheel])

  return (
    <>
      <div className="charting-tools" role="group" aria-label="Outils de dessin">
        <button type="button" className="charting-icon" aria-label="Curseur" title="Curseur"
          aria-pressed={tool === 'cursor'} onClick={() => choose('cursor')}><Crosshair size={17} /></button>
        <button type="button" className="charting-icon" aria-label="Catalogue des outils" title="Catalogue des outils"
          aria-expanded={menu} aria-controls="charting-tool-catalog" ref={catalogButton} onClick={() => {
            setQuery('')
            closeWheel()
            setMenu(!menu)
          }}><ToolIcon size={17} /></button>
        <button type="button" className="charting-icon charting-favorite-trigger" aria-label="Roue des favoris"
          title="Roue des favoris · Alt" aria-expanded={!!wheel} aria-controls="charting-favorite-wheel" ref={wheelButton}
          onClick={() => { setMenu(false); if (wheel) closeWheel(); else setWheel('button') }}>
          <Star size={17} />
        </button>
        <span className="charting-tool-divider" />
        <button type="button" className="charting-icon" title="Annuler le dernier dessin" aria-label="Annuler le dernier dessin"
          disabled={!canUndo} onClick={onUndo}><Undo2 size={17} /></button>
        <button type="button" className="charting-icon charting-reset" title="Recentrer le graphique" aria-label="Recentrer le graphique"
          onClick={onReset}><Scan size={17} /></button>
      </div>
      {menu && <div className="charting-tool-catalog" id="charting-tool-catalog" ref={menuRef} aria-label="Outils et favoris">
        <div className="charting-tool-search">
          <Search size={15} />
          <input className="charting-input" aria-label="Rechercher un outil" placeholder="Rechercher un outil"
            value={query} onChange={(event) => setQuery(event.target.value)} />
          <button type="button" className="charting-icon" aria-label="Fermer les outils" onClick={() => {
            setMenu(false)
            catalogButton.current?.focus()
          }}><X size={15} /></button>
        </div>
        {toolGroups.map((group) => {
          const matches = tools.filter((id) => drawingTools[id].group === group)
          if (!matches.length) return null
          return <div className="charting-tool-group" key={group}>
            <h3>{group}</h3>
            {matches.map((id) => {
              const { icon: Icon, label } = drawingTools[id]
              const isFavorite = favorites.includes(id)
              return <div className="charting-tool-row" key={id}>
                <button className="charting-button" type="button" aria-pressed={tool === id}
                  onClick={() => choose(id)}><Icon size={16} /> {label}</button>
                <button type="button" className="charting-icon charting-tool-star" aria-pressed={isFavorite}
                  aria-label={`Favori · ${label}`} title={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  onClick={() => toggleFavorite(id)}><Star size={15} fill={isFavorite ? 'currentColor' : 'none'} /></button>
              </div>
            })}
          </div>
        })}
        {!tools.length && <p className="charting-empty">Aucun outil trouvé.</p>}
      </div>}
      {wheel && <div className="charting-wheel" id="charting-favorite-wheel" aria-label="Favoris de dessin" ref={wheelRef}>
        <div className="charting-wheel-center" onPointerEnter={() => {
          pointed.current = null
          setHighlight(null)
        }}>
          <Star size={18} aria-hidden="true" />
          <strong>{highlight ? drawingTools[highlight].short : 'Favoris'}</strong>
          {wheel === 'key' && <small>Relâcher Alt</small>}
          {wheel === 'button' && <button type="button" className="charting-wheel-close" aria-label="Fermer les favoris"
            onClick={() => { closeWheel(); wheelButton.current?.focus() }}><X size={15} /></button>}
        </div>
        {favorites.map((id, index) => {
          const { icon: Icon, label, short } = drawingTools[id]
          const angle = -Math.PI / 2 + (index * 2 * Math.PI) / favorites.length
          return <button className="charting-wheel-item" type="button" key={id} aria-label={label} title={label}
            aria-pressed={highlight === id}
            style={{ left: `${50 + 36 * Math.cos(angle)}%`, top: `${50 + 36 * Math.sin(angle)}%` }}
            onPointerEnter={() => { pointed.current = id; setHighlight(id) }}
            onPointerLeave={() => { pointed.current = null; setHighlight(null) }}
            onClick={() => choose(id)}>
            <Icon size={17} /><span>{short}</span>
          </button>
        })}
        {!favorites.length && <button type="button" className="charting-button charting-wheel-empty" onClick={() => {
          closeWheel()
          setQuery('')
          setMenu(true)
        }}>Gérer les favoris</button>}
      </div>}
    </>
  )
}
