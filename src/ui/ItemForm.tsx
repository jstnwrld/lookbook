import { CAT, CATEGORIES, PATTERNS, SEASONS, STYLES } from '../lib/categories'
import { seasonsFor } from '../lib/newItem'
import { colorName } from '../lib/color'
import type { CategoryId, Item, Pattern, Season, StyleTag } from '../lib/types'
import { Chip, Field } from './kit'

/** Kategorie wechseln: automatisch gesetzte Werte (Name, Jahreszeit, Wärme, Formalität) mitziehen */
function changeCategory(item: Item, cat: CategoryId): Partial<Item> {
  const old = CAT[item.category], next = CAT[cat]
  const autoName = item.name === `${old.label} in ${item.colorName}` || !item.name
  const autoSeasons = item.seasons.join() === seasonsFor(item.category, old.warmth).join()
  return {
    category: cat,
    name: autoName ? `${next.label} in ${item.colorName}` : item.name,
    seasons: autoSeasons ? seasonsFor(cat, next.warmth) : item.seasons,
    warmth: item.warmth === old.warmth ? next.warmth : item.warmth,
    formality: item.formality === old.formality ? next.formality : item.formality,
  }
}

const SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '34', '36', '38', '40', '42', '44', '37', '38', '39', '40', '41']

export default function ItemForm({ item, onChange, extraColors }: { item: Item; onChange: (i: Item) => void; extraColors?: string[] }) {
  const up = (p: Partial<Item>) => onChange({ ...item, ...p })
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  return (
    <div className="stack" style={{ ['--gap' as any]: '18px' }}>
      <Field label="Name">
        <input className="input" value={item.name} onChange={(e) => up({ name: e.target.value })} placeholder="z. B. Weiße Leinenbluse" />
      </Field>
      <Field label="Kategorie">
        <select className="select" value={item.category} onChange={(e) => up(changeCategory(item, e.target.value as CategoryId))}>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </Field>
      <div className="field">
        <span>Hauptfarbe · {colorName(item.color)}</span>
        <div className="row wrap">
          <input type="color" value={item.color} onChange={(e) => up({ color: e.target.value, colorName: colorName(e.target.value) })} aria-label="Farbe wählen"
            style={{ width: 46, height: 46, border: '1px solid var(--line)', borderRadius: 12, padding: 3, background: 'var(--card)' }} />
          <div className="swatches">
            {(extraColors ?? []).map((c) => (
              <button key={c} aria-label={colorName(c)} aria-pressed={c === item.color} style={{ background: c }} onClick={() => up({ color: c, colorName: colorName(c) })} />
            ))}
          </div>
        </div>
      </div>
      <div className="field"><span>Muster</span>
        <div className="chips wrap">{PATTERNS.map((p) => <Chip key={p.id} on={item.pattern === p.id} onClick={() => up({ pattern: p.id as Pattern })}>{p.label}</Chip>)}</div>
      </div>
      <div className="grid2">
        <Field label="Marke"><input className="input" value={item.brand} onChange={(e) => up({ brand: e.target.value })} placeholder="z. B. Zara" /></Field>
        <Field label="Größe">
          <input className="input" list="sizes" value={item.size} onChange={(e) => up({ size: e.target.value })} placeholder="z. B. M" />
          <datalist id="sizes">{SIZES.map((s, i) => <option key={i} value={s} />)}</datalist>
        </Field>
      </div>
      <Field label="Material"><input className="input" value={item.material} onChange={(e) => up({ material: e.target.value })} placeholder="z. B. 100 % Baumwolle" /></Field>
      <div className="field"><span>Stil</span>
        <div className="chips wrap">{STYLES.map((s) => <Chip key={s.id} on={item.styles.includes(s.id)} onClick={() => up({ styles: toggle(item.styles, s.id as StyleTag) })}>{s.label}</Chip>)}</div>
      </div>
      <div className="field"><span>Jahreszeit</span>
        <div className="chips wrap">{SEASONS.map((s) => <Chip key={s.id} on={item.seasons.includes(s.id)} onClick={() => up({ seasons: toggle(item.seasons, s.id as Season) })}>{s.label}</Chip>)}</div>
      </div>
      <div className="grid2">
        <Field label={`Formell · ${['', 'sehr lässig', 'lässig', 'smart', 'formell', 'sehr formell'][item.formality]}`}>
          <input className="range" type="range" min={1} max={5} value={item.formality} onChange={(e) => up({ formality: +e.target.value })} />
        </Field>
        <Field label={`Wärme · ${['keine', 'luftig', 'leicht', 'mittel', 'warm', 'sehr warm'][item.warmth]}`}>
          <input className="range" type="range" min={0} max={5} value={item.warmth} onChange={(e) => up({ warmth: +e.target.value })} />
        </Field>
      </div>
      <div className="grid2">
        <Field label="Schnitt">
          <select className="select" value={item.fit ?? 'normal'} onChange={(e) => up({ fit: e.target.value as Item['fit'] })}>
            <option value="eng">eng</option><option value="normal">normal</option><option value="weit">weit / oversized</option>
          </select>
        </Field>
        <Field label="Länge">
          <select className="select" value={item.length ?? 'mittel'} onChange={(e) => up({ length: e.target.value as Item['length'] })}>
            <option value="kurz">kurz</option><option value="mittel">mittel</option><option value="lang">lang</option>
          </select>
        </Field>
      </div>
      <div className="grid2">
        <Field label="Kaufdatum"><input className="input" type="date" value={item.purchaseDate ?? ''} onChange={(e) => up({ purchaseDate: e.target.value })} /></Field>
        <Field label="Preis (€)"><input className="input num" inputMode="decimal" value={item.price ?? ''} onChange={(e) => up({ price: e.target.value ? parseFloat(e.target.value.replace(',', '.')) : undefined })} /></Field>
      </div>
      {!item.owned && <Field label="Shop-Link"><input className="input" value={item.shopUrl ?? ''} onChange={(e) => up({ shopUrl: e.target.value })} placeholder="https://" /></Field>}
      <Field label="Notizen"><textarea className="textarea" value={item.notes ?? ''} onChange={(e) => up({ notes: e.target.value })} placeholder="Pflege, Passform, wozu es gut passt …" /></Field>
    </div>
  )
}
