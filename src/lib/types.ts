export type Slot = 'top' | 'bottom' | 'onepiece' | 'outer' | 'shoes' | 'bag' | 'accessory'

export type CategoryId =
  | 'tshirt' | 'top' | 'hemd' | 'bluse' | 'pullover' | 'hoodie'
  | 'jeans' | 'stoffhose' | 'shorts' | 'rock'
  | 'kleid'
  | 'jacke' | 'mantel'
  | 'schuhe' | 'sneaker'
  | 'tasche' | 'accessoire'
  | 'sport'

export type Season = 'fruehling' | 'sommer' | 'herbst' | 'winter'
export type Pattern = 'uni' | 'streifen' | 'karo' | 'blumen' | 'punkte' | 'print' | 'denim' | 'strick' | 'leo'
export type StyleTag =
  | 'casual' | 'business' | 'elegant' | 'streetwear' | 'sportlich' | 'minimal'
  | 'oldmoney' | 'luxury' | 'trendy' | 'boho' | 'romantisch'
export type Occasion =
  | 'alltag' | 'buero' | 'businesscasual' | 'date' | 'party' | 'urlaub' | 'sport' | 'elegant'

export interface RGB { r: number; g: number; b: number }

export interface Item {
  id: string
  name: string
  category: CategoryId
  owned: boolean                 // false = Wunschteil aus einem Shop
  color: string                  // Hex der Hauptfarbe
  colorName: string
  colors2?: string[]             // weitere Farben
  pattern: Pattern
  material: string               // Freitext, z. B. "100 % Baumwolle"
  brand: string
  size: string
  seasons: Season[]
  styles: StyleTag[]
  formality: number              // 1 = sehr lässig … 5 = sehr formell
  warmth: number                 // 1 = luftig … 5 = sehr warm
  fit?: 'eng' | 'normal' | 'weit'
  length?: 'kurz' | 'mittel' | 'lang'
  purchaseDate?: string
  price?: number
  currency?: string
  shopUrl?: string
  shopName?: string
  ean?: string
  notes?: string
  favorite?: boolean
  wearCount: number
  lastWorn?: string
  imageId?: string               // freigestelltes Bild (PNG mit Alpha)
  originalImageId?: string       // nur falls die Nutzerin das Original behalten will
  createdAt: string
  updatedAt: string
  aiGuess?: { category?: number; source: string } // Konfidenz der Erkennung
}

export interface Outfit {
  id: string
  name: string
  itemIds: string[]
  occasion?: Occasion
  style?: StyleTag
  reason?: string
  favorite?: boolean
  createdAt: string
  source: 'stylist' | 'manuell' | 'anprobe'
}

export interface CalendarEntry {
  date: string          // JJJJ-MM-TT
  outfitId?: string
  itemIds: string[]
  note?: string
  worn: boolean
}

export type BodyShape = 'sanduhr' | 'birne' | 'apfel' | 'rechteck' | 'dreieck'

export interface Avatar {
  sex: 'weiblich' | 'maennlich'
  height: number        // cm
  shoulders: number     // 0.8 … 1.2 relativ
  bust: number
  waist: number
  hips: number
  legs: number          // Beinlänge relativ
  weight: number        // Fülle 0.85 … 1.25
  skin: string
  hair: 'lang' | 'bob' | 'zopf' | 'dutt' | 'kurz' | 'locken'
  hairColor: string
  eyes: string
  shape?: BodyShape
}

export interface Profile {
  name: string
  favoriteColors: string[]
  avoidColors: string[]
  favoriteBrands: string[]
  styles: StyleTag[]
  city?: string
  lat?: number
  lon?: number
  onboarded: boolean
}

/** Gelernte Vorlieben: Gewichte steigen mit Likes, sinken mit Ablehnungen */
export interface Taste {
  pair: Record<string, number>     // "itemA|itemB" → Gewicht
  item: Record<string, number>
  style: Record<string, number>
  color: Record<string, number>    // Farbfamilie → Gewicht
  rejected: string[]               // Signaturen abgelehnter Outfits
}
