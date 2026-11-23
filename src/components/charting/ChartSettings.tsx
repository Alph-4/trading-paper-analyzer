import { useState, type ReactNode } from 'react'
import { Activity, Eye, EyeOff, Plus, Settings2, Trash2, X } from 'lucide-react'
import { defaultAppearance, type ChartAppearance } from '@/lib/chartAppearance'
import {
  indicatorName, indicatorSources, newIndicator, type Indicator, type IndicatorKind, type IndicatorSource,
} from '@/lib/chartIndicators'

function ChartDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <dialog
      className="charting-dialog"
      ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal() }}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
    >
      <header><h2>{title}</h2>
        <button type="button" className="charting-icon" aria-label="Fermer" onClick={onClose}><X size={18} /></button>
      </header>
      {children}
    </dialog>
  )
}

function ColorField({ label, color, onChange }: { label: string; color: string; onChange: (color: string) => void }) {
  return <input className="charting-swatch" type="color" aria-label={label} title={label} value={color}
    onChange={(event) => onChange(event.target.value)} />
}

export function AppearanceDialog({ appearance, onSave, onClose }: {
  appearance: ChartAppearance
  onSave: (appearance: ChartAppearance) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(appearance)
  const [section, setSection] = useState('Bougies')
  const set = <K extends keyof ChartAppearance>(key: K, value: ChartAppearance[K]) =>
    setDraft((previous) => ({ ...previous, [key]: value }))

  const check = (key: 'wicks' | 'borders' | 'verticalGrid' | 'horizontalGrid' | 'showOhlc' | 'showChange' | 'showVolume', label: string) =>
    <label className="charting-check"><input type="checkbox" checked={draft[key]}
      onChange={(event) => set(key, event.target.checked)} />{label}</label>
  const color = (key: 'up' | 'down' | 'wickUp' | 'wickDown' | 'borderUp' | 'borderDown' | 'background' |
    'backgroundBottom' | 'gridColor' | 'crosshair' | 'axisText' | 'axisLine' | 'separators', label: string) =>
    <ColorField label={label} color={draft[key]} onChange={(value) => set(key, value)} />
  const row = (label: ReactNode, control: ReactNode) =>
    <div className="charting-setting-row"><span>{label}</span><div>{control}</div></div>

  return (
    <ChartDialog title="Réglages du graphique" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); onSave(draft) }}>
        <div className="charting-dialog-nav" role="group" aria-label="Catégorie de réglages">
          {['Bougies', 'Toile', 'Affichage'].map((label) =>
            <button key={label} type="button" className="charting-button" aria-pressed={section === label}
              onClick={() => setSection(label)}>{label}</button>
          )}
        </div>
        <div className="charting-dialog-content">
          {section === 'Bougies' && <>
            <div className="charting-palette-labels"><span>Hausse</span><span>Baisse</span></div>
            {row('Corps', <>{color('up', 'Corps haussier')}{color('down', 'Corps baissier')}</>)}
            {row(check('wicks', 'Mèches'), <>{color('wickUp', 'Mèche haussière')}{color('wickDown', 'Mèche baissière')}</>)}
            {row(check('borders', 'Bordures'), <>{color('borderUp', 'Bordure haussière')}{color('borderDown', 'Bordure baissière')}</>)}
          </>}
          {section === 'Toile' && <>
            {row(<label htmlFor="charting-bg-type">Arrière-plan</label>, <>
              <select id="charting-bg-type" className="charting-input" value={draft.gradient ? 'gradient' : 'solid'}
                onChange={(event) => set('gradient', event.target.value === 'gradient')}>
                <option value="solid">Uni</option><option value="gradient">Dégradé</option>
              </select>
              {color('background', 'Couleur du fond')}
              {draft.gradient && color('backgroundBottom', 'Couleur du bas du fond')}
            </>)}
            {row('Couleur de la grille', color('gridColor', 'Couleur de la grille'))}
            {row(check('verticalGrid', 'Grille verticale'), null)}
            {row(check('horizontalGrid', 'Grille horizontale'), null)}
            {row('Mire', color('crosshair', 'Couleur de la mire'))}
            {row('Texte des axes', color('axisText', 'Couleur du texte des axes'))}
            {row('Bordure des axes', color('axisLine', 'Couleur de la bordure des axes'))}
            {row('Séparateurs de panneaux', color('separators', 'Couleur des séparateurs'))}
          </>}
          {section === 'Affichage' && <>
            {row(check('showOhlc', 'Valeurs OHLC'), null)}
            {row(check('showChange', 'Variation de la bougie'), null)}
            {row(check('showVolume', 'Valeur du volume'), null)}
          </>}
        </div>
        <footer>
          <button type="button" className="charting-button charting-reset-settings" onClick={() => setDraft(defaultAppearance)}>
            Valeurs par défaut
          </button>
          <button type="button" className="charting-button" onClick={onClose}>Annuler</button>
          <button type="submit" className="charting-button charting-primary">Appliquer</button>
        </footer>
      </form>
    </ChartDialog>
  )
}

export function IndicatorsDialog({ indicators, editId, onChange, onClose }: {
  indicators: Indicator[]
  editId?: string
  onChange: (indicators: Indicator[]) => void
  onClose: () => void
}) {
  const [drafts, setDrafts] = useState(indicators)
  const [selectedId, setSelectedId] = useState(editId ?? indicators[0]?.id)
  const selected = drafts.find(({ id }) => id === selectedId)
  const valid = drafts.every(({ period, ...config }) => Number.isInteger(period) && period >= 2 && period <= 500 &&
    (config.kind !== 'RSI' || (config.lower >= 0 && config.upper <= 100 && config.lower < config.upper)))

  function add(kind: IndicatorKind) {
    const indicator = newIndicator(kind)
    setDrafts([...drafts, indicator])
    setSelectedId(indicator.id)
  }

  function update(indicator: Indicator) {
    setDrafts(drafts.map((item) => item.id === indicator.id ? indicator : item))
  }

  function remove(id: string) {
    const remaining = drafts.filter((item) => item.id !== id)
    setDrafts(remaining)
    if (selectedId === id) setSelectedId(remaining[0]?.id)
  }

  return (
    <ChartDialog title="Indicateurs" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); if (valid) onChange(drafts) }}>
        <div className="charting-dialog-nav">
          <button type="button" className="charting-button charting-outline" onClick={() => add('EMA')}><Plus size={14} /> EMA</button>
          <button type="button" className="charting-button charting-outline" onClick={() => add('RSI')}><Plus size={14} /> RSI</button>
        </div>
        <div className="charting-dialog-content charting-study-content">
          <ul className="charting-study-list" aria-label="Indicateurs ajoutés">
            {drafts.map((indicator) => {
              const name = indicatorName(indicator)
              const Visibility = indicator.visible ? Eye : EyeOff
              return (
                <li key={indicator.id} data-selected={indicator.id === selectedId}>
                  <button type="button" className="charting-button charting-study-name" aria-pressed={indicator.id === selectedId}
                    onClick={() => setSelectedId(indicator.id)}>
                    <span style={{ background: indicator.color }} /> {name}
                  </button>
                  <button type="button" className="charting-icon" aria-label={`${indicator.visible ? 'Masquer' : 'Afficher'} ${name}`}
                    onClick={() => update({ ...indicator, visible: !indicator.visible })}><Visibility size={15} /></button>
                  <button type="button" className="charting-icon" aria-label={`Retirer ${name}`}
                    onClick={() => remove(indicator.id)}><Trash2 size={15} /></button>
                </li>
              )
            })}
            {!drafts.length && <li className="charting-empty"><Activity size={18} /> Aucun indicateur ajouté.</li>}
          </ul>
          {selected && <fieldset className="charting-study-fields">
            <legend><Settings2 size={14} /> {selected.kind}</legend>
            <label>Période
              <input type="number" className="charting-input" min={2} max={500} step={1} required
                value={Number.isFinite(selected.period) ? selected.period : ''}
                onChange={(event) => update({ ...selected, period: event.target.valueAsNumber })} />
            </label>
            <label>Source
              <select className="charting-input" value={selected.source}
                onChange={(event) => update({ ...selected, source: event.target.value as IndicatorSource })}>
                {Object.entries(indicatorSources).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <div className="charting-setting-row"><span>Couleur</span>
              <ColorField label="Couleur de la ligne" color={selected.color} onChange={(color) => update({ ...selected, color })} />
            </div>
            <label>Épaisseur
              <select className="charting-input" value={selected.width}
                onChange={(event) => update({ ...selected, width: Number(event.target.value) as Indicator['width'] })}>
                {[1, 2, 3, 4].map((width) => <option key={width} value={width}>{width} px</option>)}
              </select>
            </label>
            {selected.kind === 'RSI' && <>
              <label>Seuil bas
                <input className="charting-input" type="number" min={0} max={100} step="any" required
                  value={Number.isFinite(selected.lower) ? selected.lower : ''}
                  onChange={(event) => update({ ...selected, lower: event.target.valueAsNumber })} />
              </label>
              <label>Seuil haut
                <input className="charting-input" type="number" min={0} max={100} step="any" required
                  value={Number.isFinite(selected.upper) ? selected.upper : ''}
                  onChange={(event) => update({ ...selected, upper: event.target.valueAsNumber })} />
              </label>
              {selected.lower >= selected.upper && <p className="charting-error">Le seuil haut doit dépasser le seuil bas.</p>}
            </>}
          </fieldset>}
        </div>
        <footer>
          <button type="button" className="charting-button" onClick={onClose}>Annuler</button>
          <button type="submit" className="charting-button charting-primary" disabled={!valid}>Appliquer</button>
        </footer>
      </form>
    </ChartDialog>
  )
}
