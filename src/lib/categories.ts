import type { CategoryId, Occasion, Pattern, Season, Slot, StyleTag } from './types'

export interface CategoryDef {
  id: CategoryId
  label: string
  plural: string
  slot: Slot
  formality: number
  warmth: number
  /** englische Beschreibung für die Bilderkennung (CLIP) */
  prompt: string
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'tshirt', label: 'T-Shirt', plural: 'T-Shirts', slot: 'top', formality: 1, warmth: 1, prompt: 'a t-shirt' },
  { id: 'top', label: 'Top', plural: 'Tops', slot: 'top', formality: 2, warmth: 1, prompt: 'a tank top or camisole' },
  { id: 'hemd', label: 'Hemd', plural: 'Hemden', slot: 'top', formality: 3, warmth: 2, prompt: 'a button-up shirt with collar' },
  { id: 'bluse', label: 'Bluse', plural: 'Blusen', slot: 'top', formality: 3, warmth: 1, prompt: 'a women\'s blouse' },
  { id: 'pullover', label: 'Pullover', plural: 'Pullover', slot: 'top', formality: 2, warmth: 4, prompt: 'a knitted sweater' },
  { id: 'hoodie', label: 'Hoodie', plural: 'Hoodies', slot: 'top', formality: 1, warmth: 3, prompt: 'a hoodie sweatshirt' },
  { id: 'jeans', label: 'Jeans', plural: 'Jeans', slot: 'bottom', formality: 2, warmth: 3, prompt: 'a pair of jeans' },
  { id: 'stoffhose', label: 'Stoffhose', plural: 'Stoffhosen', slot: 'bottom', formality: 4, warmth: 2, prompt: 'tailored trousers' },
  { id: 'shorts', label: 'Shorts', plural: 'Shorts', slot: 'bottom', formality: 1, warmth: 1, prompt: 'a pair of shorts' },
  { id: 'rock', label: 'Rock', plural: 'Röcke', slot: 'bottom', formality: 3, warmth: 1, prompt: 'a skirt' },
  { id: 'kleid', label: 'Kleid', plural: 'Kleider', slot: 'onepiece', formality: 3, warmth: 1, prompt: 'a dress' },
  { id: 'jacke', label: 'Jacke', plural: 'Jacken', slot: 'outer', formality: 2, warmth: 3, prompt: 'a jacket' },
  { id: 'mantel', label: 'Mantel', plural: 'Mäntel', slot: 'outer', formality: 4, warmth: 5, prompt: 'a long coat' },
  { id: 'schuhe', label: 'Schuhe', plural: 'Schuhe', slot: 'shoes', formality: 4, warmth: 2, prompt: 'a pair of heels, boots or leather shoes' },
  { id: 'sneaker', label: 'Sneaker', plural: 'Sneaker', slot: 'shoes', formality: 1, warmth: 2, prompt: 'a pair of sneakers' },
  { id: 'tasche', label: 'Tasche', plural: 'Taschen', slot: 'bag', formality: 3, warmth: 0, prompt: 'a handbag' },
  { id: 'accessoire', label: 'Accessoire', plural: 'Accessoires', slot: 'accessory', formality: 3, warmth: 0, prompt: 'an accessory like a belt, scarf, hat, sunglasses or jewelry' },
  { id: 'sport', label: 'Sportkleidung', plural: 'Sportkleidung', slot: 'top', formality: 1, warmth: 1, prompt: 'athletic sportswear like leggings or a sports bra' },
]

export const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, CategoryDef>

export const PATTERNS: { id: Pattern; label: string; prompt: string }[] = [
  { id: 'uni', label: 'Uni', prompt: 'a plain solid color garment' },
  { id: 'streifen', label: 'Streifen', prompt: 'a striped garment' },
  { id: 'karo', label: 'Karo', prompt: 'a plaid or checkered garment' },
  { id: 'blumen', label: 'Blumen', prompt: 'a floral print garment' },
  { id: 'punkte', label: 'Punkte', prompt: 'a polka dot garment' },
  { id: 'print', label: 'Print / Grafik', prompt: 'a garment with a graphic print or logo' },
  { id: 'denim', label: 'Denim', prompt: 'a denim garment' },
  { id: 'strick', label: 'Strick', prompt: 'a chunky knit garment' },
  { id: 'leo', label: 'Animal', prompt: 'a leopard or animal print garment' },
]

export const STYLES: { id: StyleTag; label: string; prompt: string }[] = [
  { id: 'casual', label: 'Casual', prompt: 'casual everyday clothing' },
  { id: 'business', label: 'Business', prompt: 'formal business office clothing' },
  { id: 'elegant', label: 'Elegant', prompt: 'elegant evening clothing' },
  { id: 'streetwear', label: 'Streetwear', prompt: 'streetwear clothing' },
  { id: 'sportlich', label: 'Sportlich', prompt: 'sporty athletic clothing' },
  { id: 'minimal', label: 'Minimalistisch', prompt: 'minimalist clean clothing' },
  { id: 'oldmoney', label: 'Old Money', prompt: 'classic preppy old money style clothing' },
  { id: 'luxury', label: 'Luxury', prompt: 'luxury designer clothing' },
  { id: 'trendy', label: 'Trendy', prompt: 'trendy fashionable clothing' },
  { id: 'boho', label: 'Boho', prompt: 'bohemian style clothing' },
  { id: 'romantisch', label: 'Romantisch', prompt: 'romantic feminine clothing' },
]
export const STYLE_LABEL = Object.fromEntries(STYLES.map((s) => [s.id, s.label])) as Record<StyleTag, string>

export const SEASONS: { id: Season; label: string }[] = [
  { id: 'fruehling', label: 'Frühling' },
  { id: 'sommer', label: 'Sommer' },
  { id: 'herbst', label: 'Herbst' },
  { id: 'winter', label: 'Winter' },
]

export const OCCASIONS: { id: Occasion; label: string; formality: [number, number]; styles: StyleTag[] }[] = [
  { id: 'alltag', label: 'Alltag', formality: [1, 3], styles: ['casual', 'minimal', 'trendy'] },
  { id: 'buero', label: 'Büro', formality: [3, 5], styles: ['business', 'minimal', 'oldmoney'] },
  { id: 'businesscasual', label: 'Business Casual', formality: [2, 4], styles: ['business', 'minimal', 'casual', 'oldmoney'] },
  { id: 'date', label: 'Date', formality: [2, 4], styles: ['elegant', 'romantisch', 'trendy'] },
  { id: 'party', label: 'Party', formality: [2, 5], styles: ['trendy', 'elegant', 'streetwear', 'luxury'] },
  { id: 'urlaub', label: 'Urlaub', formality: [1, 3], styles: ['casual', 'boho', 'minimal'] },
  { id: 'sport', label: 'Sport', formality: [1, 1], styles: ['sportlich'] },
  { id: 'elegant', label: 'Elegant', formality: [4, 5], styles: ['elegant', 'luxury', 'oldmoney'] },
]

/** Stil-Vorgaben im Stylisten (Prompt-Liste) */
export const LOOKS: { id: StyleTag | Occasion; label: string }[] = [
  { id: 'alltag', label: 'Alltag' }, { id: 'buero', label: 'Büro' },
  { id: 'businesscasual', label: 'Business Casual' }, { id: 'date', label: 'Date' },
  { id: 'party', label: 'Party' }, { id: 'urlaub', label: 'Urlaub' },
  { id: 'sport', label: 'Sport' }, { id: 'elegant', label: 'Elegant' },
  { id: 'casual', label: 'Casual' }, { id: 'streetwear', label: 'Streetwear' },
  { id: 'minimal', label: 'Minimalistisch' }, { id: 'oldmoney', label: 'Old Money' },
  { id: 'luxury', label: 'Luxury' }, { id: 'trendy', label: 'Trendy' },
]

export function currentSeason(d = new Date()): Season {
  const m = d.getMonth() + 1
  if (m >= 3 && m <= 5) return 'fruehling'
  if (m >= 6 && m <= 8) return 'sommer'
  if (m >= 9 && m <= 11) return 'herbst'
  return 'winter'
}

/** Kategorie aus dem Produktnamen eines Shops (z. B. „Wollmantel mit Gürtel“ → Mantel). Nur eindeutige Wörter. */
const NAME_HINTS: [RegExp, CategoryId][] = [
  [/kleid|dress/i, 'kleid'], [/mantel|trenchcoat|\bcoat\b/i, 'mantel'],
  [/stiefel|boots?\b|pumps|sandale|loafer|schuh|ballerina|mules/i, 'schuhe'], [/sneaker|turnschuh/i, 'sneaker'],
  [/jacke|blazer|jacket|parka|^weste|\bweste\b/i, 'jacke'],
  [/rock\b|skirt/i, 'rock'], [/shorts|bermuda/i, 'shorts'], [/jeans/i, 'jeans'],
  [/hose|trousers|pants|chino|culotte/i, 'stoffhose'], [/hoodie|kapuzen/i, 'hoodie'],
  [/pullover|strick|sweater|sweatshirt|cardigan/i, 'pullover'], [/bluse|blouse/i, 'bluse'], [/t-shirt|tee\b/i, 'tshirt'], [/hemd|\bshirt\b/i, 'hemd'],
  [/tasche|bag\b|shopper|clutch/i, 'tasche'],
]
export function categoryFromName(name?: string): CategoryId | null {
  if (!name) return null
  for (const [re, id] of NAME_HINTS) if (re.test(name)) return id
  return null
}
