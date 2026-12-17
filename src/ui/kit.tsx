import { useEffect, useState, type ReactNode } from 'react'
import { Heart, Shirt, X } from 'lucide-react'
import { CAT } from '../lib/categories'
import { useImage } from '../lib/store'
import type { Item, Slot } from '../lib/types'

/* ---------- Router (Hash, funktioniert auf GitHub Pages) ---------- */
export function useRoute() {
  const [h, setH] = useState(() => location.hash.slice(1) || '/start')
  useEffect(() => {
    const on = () => { setH(location.hash.slice(1) || '/start'); window.scrollTo({ top: 0 }) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  const [path, query] = h.split('?')
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(query ?? '') }
}
export const go = (to: string) => { location.hash = to }

/* ---------- Bögen ---------- */
export function Sheet({ title, onClose, children, actions }: { title: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [onClose])
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="grab" />
        <div className="sheet-head">
          <h2 className="h2">{title}</h2>
          <div className="row">{actions}<button className="icon-btn" onClick={onClose} aria-label="Schließen"><X size={20} /></button></div>
        </div>
        {children}
      </div>
    </>
  )
}

/* ---------- Bilder ---------- */
export function ItemImage({ item, size = 28 }: { item: Item; size?: number }) {
  const url = useImage(item.imageId)
  if (url) return <img src={url} alt={item.name} loading="lazy" decoding="async" />
  return (
    <div className="ph" style={{ background: `color-mix(in oklab, ${item.color} 22%, var(--paper-2))` }}>
      <Shirt size={size} strokeWidth={1.4} color={item.color} aria-hidden />
    </div>
  )
}

export function ItemCard({ item, onClick, onFav }: { item: Item; onClick?: () => void; onFav?: () => void }) {
  return (
    <div style={{ position: 'relative' }}>
      <button className="item-card" onClick={onClick} style={{ width: '100%' }}>
        <div className="frame">
          <ItemImage item={item} />
          {!item.owned && <span className="badge wish">Wunsch</span>}
        </div>
        <div className="meta">
          <span className="name">{item.name || CAT[item.category].label}</span>
          <span className="sub"><span className="swatch" style={{ background: item.color }} />{[item.brand, item.size].filter(Boolean).join(' · ') || CAT[item.category].label}</span>
        </div>
      </button>
      {onFav && (
        <button className="icon-btn fav" onClick={onFav} aria-label={item.favorite ? 'Favorit entfernen' : 'Als Favorit merken'} aria-pressed={!!item.favorite}>
          <Heart size={17} fill={item.favorite ? 'var(--accent)' : 'none'} color={item.favorite ? 'var(--accent)' : 'var(--ink-2)'} />
        </button>
      )}
    </div>
  )
}

/** Outfit als Collage, wie ausgelegt auf dem Bett */
const POS: Record<Slot, React.CSSProperties> = {
  outer: { left: '2%', top: '2%', width: '52%', height: '50%' },
  top: { left: '30%', top: '3%', width: '46%', height: '42%' },
  onepiece: { left: '22%', top: '4%', width: '56%', height: '70%' },
  bottom: { left: '28%', top: '40%', width: '44%', height: '48%' },
  shoes: { left: '6%', top: '72%', width: '34%', height: '25%' },
  bag: { left: '68%', top: '46%', width: '30%', height: '30%' },
  accessory: { left: '72%', top: '8%', width: '24%', height: '24%' },
}
export function OutfitBoard({ items, style }: { items: Item[]; style?: React.CSSProperties }) {
  const hasOuter = items.some((i) => CAT[i.category].slot === 'outer')
  return (
    <div className="board" style={style}>
      {items.map((it) => {
        const slot = CAT[it.category].slot
        let pos = POS[slot]
        if (slot === 'top' && hasOuter) pos = { left: '40%', top: '4%', width: '44%', height: '40%' }
        if (slot === 'top' && !hasOuter) pos = { left: '18%', top: '3%', width: '56%', height: '42%' }
        if (slot === 'bottom' && !hasOuter) pos = { left: '24%', top: '40%', width: '48%', height: '50%' }
        return <div key={it.id} className="slot" style={pos}><ItemImage item={it} size={34} /></div>
      })}
    </div>
  )
}

export function Thumb({ item }: { item: Item }) {
  return <div className="thumb" style={{ position: 'relative', aspectRatio: '4/5', borderRadius: 8, background: 'var(--paper-2)', overflow: 'hidden', display: 'grid', placeItems: 'center' }}><ItemImage item={item} size={20} /></div>
}

export function Chip({ on, children, onClick, dot }: { on?: boolean; children: ReactNode; onClick?: () => void; dot?: string }) {
  return <button className="chip" aria-pressed={!!on} onClick={onClick}>{dot && <span className="dot" style={{ background: dot }} />}{children}</button>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function Progress({ value }: { value: number }) {
  return <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(3, value * 100)}%` }} /></div>
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch">
      <span><span className="h3" style={{ display: 'block' }}>{label}</span>{hint && <span className="tiny">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', opts)
