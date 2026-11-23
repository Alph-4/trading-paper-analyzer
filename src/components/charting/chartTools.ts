import {
  Activity, AlignLeft, ChartNoAxesColumnIncreasing, Crosshair, GitCommitHorizontal,
  Layers2, Minus, MoveUpRight, Ruler, ScanLine, SquareDashed, TrendingUp,
} from 'lucide-react'

export const drawingTools = {
  cursor: { label: 'Curseur', short: 'Curseur', icon: Crosshair, group: 'Lignes', points: 0 },
  trend: { label: 'Ligne de tendance', short: 'Tendance', icon: MoveUpRight, group: 'Lignes', points: 2 },
  level: { label: 'Ligne horizontale', short: 'Horizontale', icon: Minus, group: 'Lignes', points: 1 },
  ray: { label: 'Rayon horizontal', short: 'Rayon', icon: GitCommitHorizontal, group: 'Lignes', points: 1 },
  retracement: { label: 'Retracement de Fibonacci', short: 'Retracement', icon: AlignLeft, group: 'Fibonacci', points: 2 },
  extension: { label: 'Extension de Fibonacci', short: 'Extension', icon: Layers2, group: 'Fibonacci', points: 3 },
  gap: { label: 'Fair Value Gap', short: 'FVG', icon: SquareDashed, group: 'Zones', points: 2 },
  block: { label: 'Order Block', short: 'Order block', icon: ScanLine, group: 'Zones', points: 2 },
  liquidity: { label: 'Niveau de liquidité', short: 'Liquidité', icon: Activity, group: 'Zones', points: 1 },
  position: { label: 'Position long / short', short: 'Position', icon: TrendingUp, group: 'Mesure et volume', points: 3 },
  range: { label: 'Mesure date et prix', short: 'Date et prix', icon: Ruler, group: 'Mesure et volume', points: 2 },
  profile: { label: 'Profil de volume à plage fixe', short: 'Profil volume', icon: ChartNoAxesColumnIncreasing, group: 'Mesure et volume', points: 2 },
} as const

export type Tool = keyof typeof drawingTools

export const toolGroups = ['Lignes', 'Fibonacci', 'Zones', 'Mesure et volume'] as const
export const defaultFavorites: Tool[] = [
  'trend', 'level', 'ray', 'retracement', 'extension', 'gap', 'cursor', 'block', 'liquidity', 'position', 'range', 'profile',
]

export function readFavorites(value: unknown) {
  if (!Array.isArray(value)) return defaultFavorites
  const tools = value.filter((tool): tool is Tool =>
    typeof tool === 'string' && Object.prototype.hasOwnProperty.call(drawingTools, tool)
  )
  return [...new Set(tools)]
}
