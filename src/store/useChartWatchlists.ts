import { create } from 'zustand'
import { DEFAULT_SYMBOLS } from '@/lib/chartMarket'

type Watchlist = { id: number; name: string; symbols: string[] }
type Data = { lists: Watchlist[]; activeId: number | null }
type Store = Data & {
  storageError: boolean
  selectList: (id: number) => void
  createList: (name: string) => void
  renameList: (id: number, name: string) => void
  removeList: (id: number) => void
  addSymbol: (id: number, symbol: string) => void
  removeSymbol: (id: number, symbol: string) => void
}

const storageKey = 'chart-watchlists-v1'
const defaults: Data = {
  lists: [{ id: 1, name: 'Marchés', symbols: DEFAULT_SYMBOLS }],
  activeId: 1,
}

function readLists(): Data & { storageError: boolean } {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const data = JSON.parse(saved) as Data
      if (Array.isArray(data.lists) && data.lists.every((list) =>
        Number.isInteger(list?.id) && typeof list.name === 'string' &&
        Array.isArray(list.symbols) && list.symbols.every((symbol) => typeof symbol === 'string')
      )) {
        const activeId = data.lists.find((list) => list.id === data.activeId)?.id ?? data.lists[0]?.id ?? null
        return { lists: data.lists, activeId, storageError: false }
      }
      return { ...defaults, storageError: true }
    }
    return { ...defaults, storageError: false }
  } catch {
    return { ...defaults, storageError: true }
  }
}

export const useChartWatchlists = create<Store>()((set, get) => {
  function save(lists: Watchlist[], activeId = get().activeId) {
    let storageError = false
    try {
      localStorage.setItem(storageKey, JSON.stringify({ lists, activeId }))
    } catch {
      storageError = true
    }
    set({ lists, activeId, storageError })
  }

  return {
    ...readLists(),
    selectList: (activeId) => save(get().lists, activeId),
    createList: (name) => {
      const { lists } = get()
      const id = lists.reduce((max, list) => Math.max(max, list.id), 0) + 1
      save([...lists, { id, name, symbols: [] }], id)
    },
    renameList: (id, name) => save(get().lists.map((list) => list.id === id ? { ...list, name } : list)),
    removeList: (id) => {
      const { lists, activeId } = get()
      const remaining = lists.filter((list) => list.id !== id)
      save(remaining, id === activeId ? remaining[0]?.id ?? null : activeId)
    },
    addSymbol: (id, symbol) => save(get().lists.map((list) =>
      list.id === id && !list.symbols.includes(symbol) ? { ...list, symbols: [...list.symbols, symbol] } : list
    )),
    removeSymbol: (id, symbol) => save(get().lists.map((list) =>
      list.id === id ? { ...list, symbols: list.symbols.filter((item) => item !== symbol) } : list
    )),
  }
})
