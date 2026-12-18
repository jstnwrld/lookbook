import { CAT, OCCASIONS, STYLE_LABEL, currentSeason } from './categories'
import { FAMILY_LABEL, NEUTRALS, family, harmony, toHsl, parseHex } from './color'
import type { Item, Occasion, Season, Slot, StyleTag, Taste } from './types'

export interface StyleRequest {
  look: Occasion | StyleTag
  temp?: number            // °C
  rain?: number            // Regenwahrscheinlichkeit %
  season?: Season
  favoriteColors?: string[]   // Farbfamilien
  avoidColors?: string[]
  favoriteBrands?: string[]
  mood?: string            // gewünschte Wirkung, frei
  includeWishlist?: boolean
  locked?: Partial<Record<Slot, string>> // Teile, die bleiben sollen
  exclude?: string[]       // Teile, die nicht vorkommen sollen
  formalityShift?: number  // −2 … +2
  warmthShift?: number
  styleBoost?: StyleTag[]
  colorWish?: string       // Farbfamilie, die vorkommen soll
  colorful?: number        // −1 dezenter … +1 farbiger
  dropSlots?: Slot[]
  wantSlots?: Slot[]
  recentlyWorn?: Record<string, number> // itemId → Tage seit getragen
}

export interface Suggestion {
  items: Item[]
  score: number
  reason: string
  signature: string
  target: { formality: [number, number]; styles: StyleTag[]; label: string }
}

const sig = (ids: string[]) => [...ids].sort().join('|')
export const emptyTaste = (): Taste => ({ pair: {}, item: {}, style: {}, color: {}, rejected: [] })

function target(look: StyleRequest['look']) {
  const occ = OCCASIONS.find((o) => o.id === look)
  if (occ) return { formality: occ.formality, styles: occ.styles, label: occ.label }
  const st = look as StyleTag
  const f: Record<StyleTag, [number, number]> = {
    casual: [1, 3], business: [3, 5], elegant: [4, 5], streetwear: [1, 3], sportlich: [1, 2], minimal: [2, 4],
    oldmoney: [3, 5], luxury: [3, 5], trendy: [2, 4], boho: [1, 3], romantisch: [2, 4],
  }
  return { formality: f[st] ?? [1, 5], styles: [st], label: STYLE_LABEL[st] ?? st }
}

/** Benötigte Wärme der Kleidung aus der Temperatur */
function warmthNeed(temp?: number) {
  if (temp == null) return null
  if (temp >= 25) return 2.0
  if (temp >= 19) return 3.0
  if (temp >= 13) return 4.5
  if (temp >= 7) return 6.5
  if (temp >= 0) return 8.0
  return 9.5
}

const isNeutral = (i: Item) => NEUTRALS.includes(family(i.color))
const sat = (i: Item) => toHsl(parseHex(i.color)).s

function itemScore(i: Item, req: StyleRequest, t: ReturnType<typeof target>, taste: Taste, season: Season) {
  let s = 0
  const [lo, hi] = [t.formality[0] + (req.formalityShift ?? 0), t.formality[1] + (req.formalityShift ?? 0)]
  if (i.formality < lo) s -= (lo - i.formality) * 1.2
  if (i.formality > hi) s -= (i.formality - hi) * 1.0
  const styles = [...t.styles, ...(req.styleBoost ?? [])]
  const overlap = i.styles.filter((x) => styles.includes(x)).length
  s += overlap * 0.8
  if (req.styleBoost?.some((x) => i.styles.includes(x))) s += 1.2
  if (i.seasons.length && !i.seasons.includes(season)) s -= 1.2
  const fam = family(i.color)
  if (req.favoriteColors?.includes(fam)) s += 0.5
  if (req.avoidColors?.includes(fam)) s -= 2
  if (req.colorWish && fam === req.colorWish) s += 3
  if (req.favoriteBrands?.some((b) => b.toLowerCase() === i.brand?.toLowerCase())) s += 0.3
  s += (taste.item[i.id] ?? 0) * 0.35
  s += (taste.color[fam] ?? 0) * 0.15
  for (const st of i.styles) s += (taste.style[st] ?? 0) * 0.08
  if (i.favorite) s += 0.4
  if (!i.owned) s -= req.includeWishlist ? 0 : 99
  const days = req.recentlyWorn?.[i.id]
  if (days != null && days < 3) s -= 1.5 - days * 0.4
  if (req.rain != null && req.rain > 60 && /wildleder|seide|satin/i.test(i.material)) s -= 1
  return s
}

function comboScore(items: Item[], req: StyleRequest, taste: Taste) {
  let s = 0, n = 0
  for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
    const w = CAT[items[a].category].slot === 'accessory' || CAT[items[b].category].slot === 'accessory' ? 0.5 : 1
    s += harmony(items[a].color, items[b].color) * w; n += w
    s += (taste.pair[sig([items[a].id, items[b].id])] ?? 0) * 0.25
  }
  let total = n ? (s / n) * 4 : 0
  const loud = items.filter((i) => !isNeutral(i) && sat(i) > 0.45).length
  const patterned = items.filter((i) => i.pattern !== 'uni' && i.pattern !== 'denim').length
  const colorful = req.colorful ?? 0
  if (loud > 2) total -= (loud - 2) * (colorful > 0 ? 0.3 : 1.2)
  if (colorful > 0) total += Math.min(loud, 2) * 0.6
  if (colorful < 0) total -= loud * 0.8
  if (patterned > 1) total -= (patterned - 1) * 1.1
  if (items.some((i) => i.pattern === 'denim') && items.filter((i) => i.pattern === 'denim').length > 1) total -= 0.6
  // Wärme
  const need = warmthNeed(req.temp)
  if (need != null) {
    const have = items.reduce((a, i) => a + (CAT[i.category].slot === 'accessory' || CAT[i.category].slot === 'bag' ? 0 : i.warmth), 0)
    const wanted = need + (req.warmthShift ?? 0) * 1.5
    total -= Math.abs(have - wanted) * 0.35
  } else if (req.warmthShift) {
    const have = items.reduce((a, i) => a + i.warmth, 0)
    total += req.warmthShift * have * 0.15
  }
  // Formalität soll in sich stimmig sein
  const core = items.filter((i) => ['top', 'bottom', 'onepiece', 'shoes', 'outer'].includes(CAT[i.category].slot))
  const fs = core.map((i) => i.formality)
  if (fs.length > 1) total -= (Math.max(...fs) - Math.min(...fs) - 1.5) * 0.5
  return total
}

function reasonFor(items: Item[], req: StyleRequest, t: ReturnType<typeof target>) {
  const parts: string[] = []
  // Bunte Teile haben keine echte Hauptfarbe (die gemessene ist eine Mischfarbe) – sie sind selbst der Blickfang
  const bunt = items.filter((i) => i.colorName === 'Bunt')
  const fams = Array.from(new Set(items.filter((i) => i.colorName !== 'Bunt').map((i) => family(i.color))))
  const neutrals = fams.filter((f) => NEUTRALS.includes(f as any))
  const accents = fams.filter((f) => !NEUTRALS.includes(f as any))
  if (bunt.length) parts.push(`${CAT[bunt[0].category].label} in vielen Farben ist der Blickfang${fams.length ? `, ${fams.map((f) => FAMILY_LABEL[f]).join(' und ')} ${fams.length > 1 ? 'halten' : 'hält'} es ruhig` : ''}`)
  else if (accents.length === 0) parts.push(`Ruhige Basis aus ${neutrals.map((f) => FAMILY_LABEL[f]).join(', ')}, wirkt aufgeräumt und hochwertig`)
  else if (accents.length === 1) parts.push(`${FAMILY_LABEL[accents[0]]} setzt den einen Akzent, ${neutrals.length ? neutrals.map((f) => FAMILY_LABEL[f]).join(' und ') + (neutrals.length > 1 ? ' halten' : ' hält') : 'der Rest hält'} ihn ruhig`)
  else parts.push(`${accents.map((f) => FAMILY_LABEL[f]).join(' und ')} spielen zusammen, die Neutraltöne gleichen aus`)
  const pat = items.find((i) => i.pattern !== 'uni' && i.pattern !== 'denim' && i.colorName !== 'Bunt')
  if (pat && !bunt.length) parts.push(`das Muster am ${CAT[pat.category].label} bleibt der einzige Blickfang`)
  if (req.temp != null) {
    const outer = items.find((i) => CAT[i.category].slot === 'outer')
    parts.push(outer ? `bei ${Math.round(req.temp)} °C hält ${outer.name || CAT[outer.category].label} warm` : `passt zu ${Math.round(req.temp)} °C ohne Jacke`)
  }
  const core = items.filter((i) => ['top', 'bottom', 'onepiece', 'shoes'].includes(CAT[i.category].slot))
  const avg = core.length ? core.reduce((a, i) => a + i.formality, 0) / core.length : 3
  const [lo, hi] = t.formality
  if (avg < lo - 0.4 && lo >= 2) parts.push(`für „${t.label}“ eher lässig – mit einem formelleren Teil im Schrank wird es passender`)
  else if (avg > hi + 0.4) parts.push(`für „${t.label}“ eher schick`)
  else parts.push(`Formalität passt zu „${t.label}“`)
  const wish = items.filter((i) => !i.owned)
  if (wish.length) parts.push(`${wish.length === 1 ? 'ein Wunschteil' : wish.length + ' Wunschteile'} aus dem Shop zum Ausprobieren`)
  const s = parts.join('; ')
  return s.charAt(0).toUpperCase() + s.slice(1) + '.'
}

/** Erzeugt mehrere unterschiedliche Outfits aus dem Kleiderschrank */
export function generate(all: Item[], req: StyleRequest, taste: Taste = emptyTaste(), count = 4, seed = Math.random()): Suggestion[] {
  const t = target(req.look)
  const season = req.season ?? currentSeason()
  const pool = all.filter((i) => (i.owned || req.includeWishlist) && !req.exclude?.includes(i.id))
  const bySlot = (s: Slot) => pool.filter((i) => CAT[i.category].slot === s || (s === 'top' && i.category === 'sport'))
  let rnd = seed * 9973
  const jitter = () => { rnd = (rnd * 16807) % 2147483647; return (rnd % 1000) / 1000 }
  const scored = new Map<string, number>()
  const iscore = (i: Item) => { let v = scored.get(i.id); if (v == null) { v = itemScore(i, req, t, taste, season); scored.set(i.id, v) } return v }
  const pick = (s: Slot, n: number) => {
    const lockedId = req.locked?.[s]
    if (lockedId) { const it = all.find((i) => i.id === lockedId); return it ? [it] : [] }
    return bySlot(s).map((i) => [i, iscore(i) + jitter() * 0.9] as const).sort((a, b) => b[1] - a[1]).slice(0, n).map(([i]) => i)
  }
  const tops = pick('top', 8), bottoms = pick('bottom', 8), dresses = pick('onepiece', 6)
  const shoes = pick('shoes', 6), outers = pick('outer', 5), bags = pick('bag', 4), accs = pick('accessory', 4)
  const cores: Item[][] = []
  const lockedOne = req.locked?.onepiece, lockedTop = req.locked?.top || req.locked?.bottom
  if (!lockedOne) for (const a of tops) for (const b of bottoms) cores.push([a, b])
  if (!lockedTop) for (const d of dresses) cores.push([d])
  if (t.styles.includes('sportlich')) {/* Sport-Teile sind über 'top' abgedeckt */}
  const need = warmthNeed(req.temp)
  const wantOuter = req.wantSlots?.includes('outer') || (need != null && need >= 6.5) || !!req.locked?.outer
  const dropped = new Set(req.dropSlots ?? [])
  const results: Suggestion[] = []
  for (const core of cores) {
    const base = core.reduce((a, i) => a + iscore(i), 0)
    let best: Item[] = core
    let bestScore = -Infinity
    const shoeOpts: (Item | null)[] = shoes.length && !dropped.has('shoes') ? shoes : [null]
    const outerOpts: (Item | null)[] = dropped.has('outer') ? [null] : wantOuter && outers.length ? outers : [null, ...outers.slice(0, 2)]
    for (const sh of shoeOpts) for (const o of outerOpts) {
      const combo = [...core, ...(sh ? [sh] : []), ...(o ? [o] : [])]
      const extra = combo.slice(core.length).reduce((a, i) => a + iscore(i), 0)
      const sc = base + extra + comboScore(combo, req, taste) - (o && !wantOuter && need != null && need < 4 ? 1.5 : 0)
      if (sc > bestScore) { bestScore = sc; best = combo }
    }
    // Tasche und Accessoire nur, wenn sie den Look verbessern
    for (const opt of [dropped.has('bag') ? [] : bags, dropped.has('accessory') ? [] : accs]) {
      let add: Item | null = null, addScore = bestScore
      for (const x of opt) {
        const combo = [...best, x]
        const sc = bestScore + iscore(x) * 0.5 + (comboScore(combo, req, taste) - comboScore(best, req, taste)) + 0.2
        if (sc > addScore) { addScore = sc; add = x }
      }
      if (add) { best = [...best, add]; bestScore = addScore }
    }
    const signature = sig(best.map((i) => i.id))
    if (taste.rejected.includes(signature)) continue
    results.push({ items: best, score: bestScore, reason: '', signature, target: { ...t, styles: t.styles } })
  }
  results.sort((a, b) => b.score - a.score)
  // Vielfalt: nicht zweimal dasselbe Kernteil
  const out: Suggestion[] = []
  const usedCore = new Map<string, number>()
  for (const r of results) {
    const coreIds = r.items.filter((i) => ['top', 'bottom', 'onepiece'].includes(CAT[i.category].slot)).map((i) => i.id)
    const reuse = coreIds.reduce((a, id) => a + (usedCore.get(id) ?? 0), 0)
    if (reuse >= (out.length < 2 ? 1 : 2) && results.length > count * 2) continue
    coreIds.forEach((id) => usedCore.set(id, (usedCore.get(id) ?? 0) + 1))
    out.push({ ...r, reason: reasonFor(r.items, req, t) })
    if (out.length >= count) break
  }
  return out
}

export function missingForOutfit(all: Item[]): string | null {
  const owned = all.filter((i) => i.owned)
  const has = (s: Slot) => owned.some((i) => CAT[i.category].slot === s)
  if (!has('onepiece') && !(has('top') && has('bottom'))) {
    if (!has('top')) return 'Für ein Outfit fehlt noch ein Oberteil (oder ein Kleid).'
    return 'Für ein Outfit fehlt noch eine Hose oder ein Rock (oder ein Kleid).'
  }
  return null
}

/** Freitext-Wünsche wie „tausche nur die Schuhe“, „mach es eleganter“, „wärmer“ verstehen */
export function parseTweak(text: string, current: Item[]): Partial<StyleRequest> & { keepExceptSlots?: Slot[]; note: string } {
  const t = text.toLowerCase()
  const slotWords: [RegExp, Slot][] = [
    [/schuh|sneaker|stiefel|heels|boots/, 'shoes'], [/jacke|mantel|blazer|coat/, 'outer'],
    [/hose|jeans|rock|shorts|unterteil/, 'bottom'], [/oberteil|shirt|top|bluse|pulli|pullover|hemd|hoodie/, 'top'],
    [/kleid/, 'onepiece'], [/tasche|bag/, 'bag'], [/accessoire|schmuck|gürtel|schal|mütze|tuch/, 'accessory'],
  ]
  const mentioned = slotWords.filter(([r]) => r.test(t)).map(([, s]) => s)
  const res: ReturnType<typeof parseTweak> = { note: '' }
  const notes: string[] = []
  if (/tausch|wechsel|ander|neue|ersetz|statt/.test(t) && mentioned.length) {
    res.keepExceptSlots = mentioned
    res.exclude = current.filter((i) => mentioned.includes(CAT[i.category].slot)).map((i) => i.id)
    notes.push(`neu: ${mentioned.map(slotLabel).join(', ')}`)
  }
  if (/ohne/.test(t) && mentioned.length) { res.dropSlots = mentioned; res.keepExceptSlots = mentioned; notes.push(`ohne ${mentioned.map(slotLabel).join(', ')}`) }
  if (/\bmit\b/.test(t) && mentioned.length && !/tausch|ander/.test(t)) { res.wantSlots = mentioned; notes.push(`mit ${mentioned.map(slotLabel).join(', ')}`) }
  if (/elegant|schicker|edler|formell|feiner/.test(t)) { res.formalityShift = 1; res.styleBoost = ['elegant']; notes.push('eleganter') }
  if (/lässig|casual|entspannt|lockerer/.test(t)) { res.formalityShift = -1; res.styleBoost = ['casual']; notes.push('lässiger') }
  if (/sportlich|sporty/.test(t)) { res.formalityShift = -1; res.styleBoost = ['sportlich', 'streetwear']; notes.push('sportlicher') }
  if (/street/.test(t)) { res.styleBoost = ['streetwear']; notes.push('mehr Streetwear') }
  if (/old money|klassisch|preppy/.test(t)) { res.styleBoost = ['oldmoney']; notes.push('klassischer') }
  if (/wärmer|warm|kalt|winter/.test(t)) { res.warmthShift = 1; res.wantSlots = [...(res.wantSlots ?? []), 'outer']; notes.push('wärmer') }
  if (/kühler|luftig|leichter|sommer|heiß/.test(t)) { res.warmthShift = -1; res.dropSlots = [...(res.dropSlots ?? []), 'outer']; notes.push('luftiger') }
  if (/farbig|bunt|knallig|mutig|auffällig/.test(t)) { res.colorful = 1; notes.push('farbiger') }
  if (/dezent|ruhig|neutral|schlicht|minimal/.test(t)) { res.colorful = -1; res.styleBoost = [...(res.styleBoost ?? []), 'minimal']; notes.push('dezenter') }
  for (const [fam, label] of Object.entries(FAMILY_LABEL)) {
    if (new RegExp(`\\b(in |mit |mehr )?${label.toLowerCase()}`).test(t) && !/ohne/.test(t)) { res.colorWish = fam; notes.push(`mit ${label}`); break }
  }
  if (!res.keepExceptSlots && notes.length) {
    // allgemeine Änderung: Kernteile dürfen wechseln, Rest wird neu gewählt
    res.exclude = []
  }
  res.note = notes.join(', ')
  return res
}

const slotLabel = (s: Slot) => ({ top: 'Oberteil', bottom: 'Hose/Rock', onepiece: 'Kleid', outer: 'Jacke', shoes: 'Schuhe', bag: 'Tasche', accessory: 'Accessoire' })[s]

export function learn(taste: Taste, items: Item[], delta: number, look?: string): Taste {
  const t: Taste = JSON.parse(JSON.stringify(taste))
  for (const i of items) {
    t.item[i.id] = Math.max(-4, Math.min(6, (t.item[i.id] ?? 0) + delta))
    const f = family(i.color)
    t.color[f] = Math.max(-4, Math.min(6, (t.color[f] ?? 0) + delta * 0.5))
    for (const s of i.styles) t.style[s] = Math.max(-4, Math.min(6, (t.style[s] ?? 0) + delta * 0.3))
  }
  for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
    const k = sig([items[a].id, items[b].id])
    t.pair[k] = Math.max(-4, Math.min(6, (t.pair[k] ?? 0) + delta))
  }
  if (delta < 0) t.rejected = Array.from(new Set([...t.rejected, sig(items.map((i) => i.id))])).slice(-300)
  void look
  return t
}

/** Welche Teile passen am besten zu einem bestimmten Teil? (für die Detailansicht) */
export function matchesFor(item: Item, all: Item[], n = 6) {
  const slot = CAT[item.category].slot
  const wantSlots: Slot[] = slot === 'top' ? ['bottom', 'shoes', 'outer'] : slot === 'bottom' ? ['top', 'shoes', 'outer']
    : slot === 'onepiece' ? ['shoes', 'outer', 'bag'] : ['top', 'bottom', 'onepiece']
  return all
    .filter((i) => i.id !== item.id && i.owned && wantSlots.includes(CAT[i.category].slot))
    .map((i) => ({ i, s: harmony(item.color, i.color) * 3 - Math.abs(i.formality - item.formality) * 0.6 + i.styles.filter((s) => item.styles.includes(s)).length * 0.5 }))
    .sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.i)
}
