import { CAT, currentSeason } from './categories'
import { colorName } from './color'
import { uid } from './db'
import type { CategoryId, Item, Season } from './types'

export function seasonsFor(cat: CategoryId, warmth: number): Season[] {
  if (['tasche', 'accessoire', 'jeans', 'sneaker'].includes(cat)) return []
  if (warmth >= 4) return ['herbst', 'winter']
  if (warmth <= 1) return ['fruehling', 'sommer']
  return ['fruehling', 'herbst']
}

export function blankItem(cat: CategoryId = 'tshirt', owned = true): Item {
  const now = new Date().toISOString()
  const c = CAT[cat]
  return {
    id: uid(), name: '', category: cat, owned, color: '#8a8178', colorName: colorName('#8a8178'), pattern: 'uni', material: '', brand: '', size: '',
    seasons: seasonsFor(cat, c.warmth), styles: [], formality: c.formality, warmth: c.warmth, wearCount: 0, createdAt: now, updatedAt: now,
  }
}
export const _season = currentSeason
