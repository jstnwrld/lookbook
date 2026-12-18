import { useMemo, useState } from 'react'
import { CalendarCheck, ExternalLink, Heart, PersonStanding, Plus, Search, ShoppingBag, SlidersHorizontal, Trash2 } from 'lucide-react'
import { CAT, CATEGORIES, SEASONS, STYLES } from '../lib/categories'
import { FAMILY_LABEL, family, type ColorFamily } from '../lib/color'
import { isoDate, useStore } from '../lib/store'
import { matchesFor } from '../lib/stylist'
import type { CategoryId, Item, Season, StyleTag } from '../lib/types'
import ItemForm from '../ui/ItemForm'
import { Chip, ItemCard, ItemImage, Sheet, Thumb, go } from '../ui/kit'

const FAM_HEX: Record<ColorFamily, string> = {
  schwarz: '#1b1b1b', weiss: '#f7f7f4', grau: '#9a9a98', beige: '#d8c4a5', braun: '#6b4a32', navy: '#1f2a4a', blau: '#3d6fd1',
  denim: '#5a7aa3', gruen: '#3e8a56', oliv: '#6b6b3a', gelb: '#e7c341', orange: '#e48a3b', rot: '#c4302b', bordeaux: '#6b2232',
  rosa: '#eaa7b8', lila: '#8a5ab8', creme: '#efe6d2',
}
type Sort = 'neu' | 'oft' | 'selten' | 'kauf' | 'name'

export function wearOn(items: Item[], wearing: string[], it: Item) {
  const slot = CAT[it.category].slot
  const rest = wearing.filter((id) => {
    const o = items.find((x) => x.id === id); if (!o) return false
    const s = CAT[o.category].slot
    if (s === slot) return false
    if (slot === 'onepiece' && (s === 'top' || s === 'bottom')) return false
    if ((slot === 'top' || slot === 'bottom') && s === 'onepiece') return false
    return true
  })
  return [...rest, it.id]
}

/** Bunte Teile (mehrfarbig erkannt) bilden eine eigene Filterfarbe statt ihrer Mischfarbe */
type Fam = ColorFamily | 'bunt'
const famOf = (i: Item): Fam => (i.colorName === 'Bunt' ? 'bunt' : family(i.color))
const BUNT_DOT = 'conic-gradient(#d9534f, #f0ad4e, #5cb85c, #5bc0de, #8e6bbf, #d9534f)'

export default function Closet({ id }: { id?: string }) {
  const { items, saveItem } = useStore()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<CategoryId | 'alle'>('alle')
  const [own, setOwn] = useState<'alle' | 'habe' | 'wunsch'>('habe')
  const [colors, setColors] = useState<Fam[]>([])
  const [season, setSeason] = useState<Season | null>(null)
  const [style, setStyle] = useState<StyleTag | null>(null)
  const [brand, setBrand] = useState('')
  const [onlyFav, setOnlyFav] = useState(false)
  const [sort, setSort] = useState<Sort>('neu')
  const [filters, setFilters] = useState(false)

  const brands = useMemo(() => Array.from(new Set(items.map((i) => i.brand).filter(Boolean))).sort(), [items])
  const presentFams = useMemo(() => Array.from(new Set(items.map(famOf))), [items])
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    let r = items.filter((i) =>
      (own === 'alle' || (own === 'habe' ? i.owned : !i.owned)) &&
      (cat === 'alle' || i.category === cat) &&
      (!colors.length || colors.includes(famOf(i))) &&
      (!season || i.seasons.includes(season) || i.seasons.length === 0) &&
      (!style || i.styles.includes(style)) &&
      (!brand || i.brand === brand) && (!onlyFav || i.favorite) &&
      (!s || [i.name, i.brand, i.material, i.size, CAT[i.category].label, i.colorName, i.notes].join(' ').toLowerCase().includes(s)))
    r = [...r].sort((a, b) => sort === 'oft' ? b.wearCount - a.wearCount : sort === 'selten' ? a.wearCount - b.wearCount
      : sort === 'kauf' ? (b.purchaseDate ?? '').localeCompare(a.purchaseDate ?? '') : sort === 'name' ? a.name.localeCompare(b.name) : b.createdAt.localeCompare(a.createdAt))
    return r
  }, [items, q, cat, own, colors, season, style, brand, onlyFav, sort])
  const cats = CATEGORIES.filter((c) => items.some((i) => i.category === c.id))
  const active = colors.length + (season ? 1 : 0) + (style ? 1 : 0) + (brand ? 1 : 0) + (onlyFav ? 1 : 0) + (sort !== 'neu' ? 1 : 0)
  const open = items.find((i) => i.id === id)

  return (
    <div>
      <div className="spread" style={{ marginBottom: 16 }}>
        <h1 className="h1">Mein <span className="em">Schrank</span></h1>
        <button className="btn small" onClick={() => go('/neu')}><Plus size={16} />Hinzufügen</button>
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <label className="grow" style={{ position: 'relative' }}>
          <Search size={17} style={{ position: 'absolute', left: 14, top: 15, color: 'var(--ink-3)' }} aria-hidden />
          <input className="input" style={{ paddingLeft: 40 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen: Marke, Farbe, Material …" aria-label="Kleiderschrank durchsuchen" />
        </label>
        <button className={'icon-btn line' + (active ? ' on' : '')} onClick={() => setFilters(true)} aria-label={`Filter${active ? ` (${active} aktiv)` : ''}`}><SlidersHorizontal size={19} /></button>
      </div>
      <div className="seg" style={{ marginBottom: 12 }}>
        {(['habe', 'wunsch', 'alle'] as const).map((o) => <button key={o} aria-pressed={own === o} onClick={() => setOwn(o)}>{o === 'habe' ? 'Mein Schrank' : o === 'wunsch' ? 'Wunschteile' : 'Alles'}</button>)}
      </div>
      {cats.length > 1 && (
        <div className="chips" style={{ marginBottom: 18 }}>
          <Chip on={cat === 'alle'} onClick={() => setCat('alle')}>Alle</Chip>
          {cats.map((c) => <Chip key={c.id} on={cat === c.id} onClick={() => setCat(c.id)}>{c.plural}</Chip>)}
        </div>
      )}
      <p className="tiny" style={{ marginBottom: 12 }}>{list.length} {list.length === 1 ? 'Teil' : 'Teile'}</p>
      {items.length === 0 ? (
        <div className="empty">
          <ShoppingBag size={30} strokeWidth={1.3} />
          <p className="h2">Dein Schrank ist noch leer</p>
          <p className="muted small" style={{ maxWidth: 320 }}>Fotografiere dein erstes Lieblingsteil. Freistellen und Erkennen übernimmt die App.</p>
          <button className="btn" onClick={() => go('/neu')}><Plus size={17} />Erstes Teil hinzufügen</button>
        </div>
      ) : list.length === 0 ? (
        <div className="empty"><p className="h3">Nichts gefunden</p><button className="link" onClick={() => { setQ(''); setCat('alle'); setColors([]); setSeason(null); setStyle(null); setBrand(''); setOnlyFav(false); setOwn('alle') }}>Filter zurücksetzen</button></div>
      ) : (
        <div className="grid-items">
          {list.map((i) => <ItemCard key={i.id} item={i} onClick={() => go('/schrank/' + i.id)} onFav={() => saveItem({ ...i, favorite: !i.favorite })} />)}
        </div>
      )}

      {filters && (
        <Sheet title="Filter" onClose={() => setFilters(false)}>
          <div className="stack" style={{ ['--gap' as any]: '20px' }}>
            <div className="field"><span>Farbe</span>
              <div className="chips wrap">{(presentFams.length ? presentFams : (Object.keys(FAMILY_LABEL) as Fam[])).map((f) => (
                <Chip key={f} dot={f === 'bunt' ? BUNT_DOT : FAM_HEX[f]} on={colors.includes(f)} onClick={() => setColors(colors.includes(f) ? colors.filter((x) => x !== f) : [...colors, f])}>{f === 'bunt' ? 'Bunt' : FAMILY_LABEL[f]}</Chip>))}
              </div>
            </div>
            <div className="field"><span>Jahreszeit</span><div className="chips wrap">{SEASONS.map((s) => <Chip key={s.id} on={season === s.id} onClick={() => setSeason(season === s.id ? null : s.id)}>{s.label}</Chip>)}</div></div>
            <div className="field"><span>Stil / Anlass</span><div className="chips wrap">{STYLES.map((s) => <Chip key={s.id} on={style === s.id} onClick={() => setStyle(style === s.id ? null : s.id)}>{s.label}</Chip>)}</div></div>
            {brands.length > 0 && <div className="field"><span>Marke</span><div className="chips wrap">{brands.map((b) => <Chip key={b} on={brand === b} onClick={() => setBrand(brand === b ? '' : b)}>{b}</Chip>)}</div></div>}
            <div className="field"><span>Sortieren</span>
              <div className="chips wrap">{([['neu', 'Zuletzt hinzugefügt'], ['oft', 'Oft getragen'], ['selten', 'Selten getragen'], ['kauf', 'Kaufdatum'], ['name', 'Name']] as [Sort, string][]).map(([k, l]) => <Chip key={k} on={sort === k} onClick={() => setSort(k)}>{l}</Chip>)}</div>
            </div>
            <Chip on={onlyFav} onClick={() => setOnlyFav(!onlyFav)}><Heart size={14} />Nur Favoriten</Chip>
            <button className="btn block" onClick={() => setFilters(false)}>{list.length} {list.length === 1 ? "Teil" : "Teile"} anzeigen</button>
          </div>
        </Sheet>
      )}
      {open && <ItemSheet item={open} onClose={() => go('/schrank')} />}
    </div>
  )
}

export function ItemSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const { items, saveItem, removeItem, wearing, setWearing, calendar, setDay, say } = useStore()
  const [edit, setEdit] = useState(false)
  const [draft, setDraft] = useState(item)
  const [confirm, setConfirm] = useState(false)
  const matches = useMemo(() => matchesFor(item, items), [item, items])
  const today = isoDate()
  const wornToday = calendar.find((c) => c.date === today)?.itemIds.includes(item.id)

  async function wearToday() {
    const day = calendar.find((c) => c.date === today) ?? { date: today, itemIds: [], worn: true }
    await setDay({ ...day, worn: true, itemIds: Array.from(new Set([...day.itemIds, item.id])) })
    await saveItem({ ...item, wearCount: item.wearCount + 1, lastWorn: today })
    say('Für heute als getragen eingetragen')
  }

  return (
    <Sheet title={edit ? 'Bearbeiten' : item.name || CAT[item.category].label} onClose={onClose}
      actions={!edit && <button className="icon-btn" onClick={() => saveItem({ ...item, favorite: !item.favorite })} aria-label="Favorit" aria-pressed={!!item.favorite}><Heart size={19} fill={item.favorite ? 'var(--accent)' : 'none'} color={item.favorite ? 'var(--accent)' : 'currentColor'} /></button>}>
      {edit ? (
        <div className="stack" style={{ ['--gap' as any]: '18px' }}>
          <ItemForm item={draft} onChange={setDraft} />
          <div className="row"><button className="btn ghost" onClick={() => setEdit(false)}>Abbrechen</button><button className="btn grow" onClick={async () => { await saveItem(draft); setEdit(false); say('Gespeichert') }}>Speichern</button></div>
        </div>
      ) : (
        <div className="stack" style={{ ['--gap' as any]: '20px' }}>
          <div className="item-card"><div className="frame" style={{ aspectRatio: '1', maxHeight: 340 }}><ItemImage item={item} size={60} />{!item.owned && <span className="badge wish">Wunschteil</span>}</div></div>
          <div className="row wrap">
            <span className="tag">{CAT[item.category].label}</span>
            <span className="tag"><span className="swatch" style={{ background: item.color, marginRight: 6 }} />{item.colorName}</span>
            {item.styles.map((s) => <span key={s} className="tag">{STYLES.find((x) => x.id === s)?.label}</span>)}
          </div>
          <dl className="kv">
            {item.brand && <><dt>Marke</dt><dd>{item.brand}</dd></>}
            {item.size && <><dt>Größe</dt><dd>{item.size}</dd></>}
            {item.material && <><dt>Material</dt><dd>{item.material}</dd></>}
            <dt>Jahreszeit</dt><dd>{item.seasons.length ? item.seasons.map((s) => SEASONS.find((x) => x.id === s)?.label).join(', ') : 'ganzjährig'}</dd>
            {item.owned && <><dt>Getragen</dt><dd className="num">{item.wearCount}× {item.lastWorn && <span className="muted">· zuletzt {new Date(item.lastWorn).toLocaleDateString('de-DE')}</span>}</dd></>}
            {item.price != null && <><dt>Preis</dt><dd className="num">{item.price.toLocaleString('de-DE', { style: 'currency', currency: item.currency ?? 'EUR' })}{item.owned && item.wearCount > 0 && <span className="muted"> · {(item.price / item.wearCount).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} pro Tragen</span>}</dd></>}
            {item.notes && <><dt>Notiz</dt><dd style={{ whiteSpace: 'pre-line' }}>{item.notes}</dd></>}
          </dl>
          <div className="grid2">
            <button className="btn" onClick={() => { setWearing(wearOn(items, wearing, item)); go('/anprobe') }}><PersonStanding size={18} />Anprobieren</button>
            {item.owned
              ? <button className="btn ghost" disabled={wornToday} onClick={wearToday}><CalendarCheck size={18} />{wornToday ? 'Heute getragen' : 'Heute getragen?'}</button>
              : <button className="btn ghost" onClick={() => { saveItem({ ...item, owned: true, purchaseDate: today }); say('In den Schrank übernommen') }}><ShoppingBag size={18} />Gekauft</button>}
          </div>
          {item.shopUrl && <a className="btn ghost block" href={item.shopUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} />Im Shop ansehen{item.shopName ? ` · ${item.shopName}` : ''}</a>}
          {matches.length > 0 && (
            <div className="stack" style={{ ['--gap' as any]: '10px' }}>
              <p className="h3">Passt gut dazu</p>
              <div className="scroller" style={{ gridAutoColumns: '28%' }}>
                {matches.map((m) => <button key={m.id} style={{ border: 0, background: 'none', padding: 0 }} onClick={() => go('/schrank/' + m.id)} aria-label={m.name}><Thumb item={m} /></button>)}
              </div>
            </div>
          )}
          <div className="row">
            <button className="btn ghost grow" onClick={() => { setDraft(item); setEdit(true) }}>Bearbeiten</button>
            {confirm
              ? <button className="btn danger" onClick={async () => { await removeItem(item.id); say('Gelöscht'); onClose() }}><Trash2 size={17} />Wirklich löschen</button>
              : <button className="icon-btn line" onClick={() => setConfirm(true)} aria-label="Löschen"><Trash2 size={18} /></button>}
          </div>
          {item.aiGuess && <p className="tiny">Erkannt mit {item.aiGuess.source}{item.aiGuess.category ? `, Sicherheit ${Math.round(item.aiGuess.category * 100)} %` : ''}.</p>}
        </div>
      )}
    </Sheet>
  )
}
