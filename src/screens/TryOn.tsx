import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { Bookmark, CalendarCheck, Download, Eye, EyeOff, Info, RotateCw, Shirt, X } from 'lucide-react'
import { CAT } from '../lib/categories'
import { uid } from '../lib/db'
import { isoDate, useStore } from '../lib/store'
import type { Item, Slot } from '../lib/types'
import { Chip, Field, ItemImage, Sheet, go } from '../ui/kit'
import { wearOn } from './Closet'
import type { View } from '../three/AvatarScene'

const AvatarScene = lazy(() => import('../three/AvatarScene'))

const SLOTS: { id: Slot; label: string }[] = [
  { id: 'top', label: 'Oberteil' }, { id: 'bottom', label: 'Hose & Rock' }, { id: 'onepiece', label: 'Kleid' },
  { id: 'outer', label: 'Jacke' }, { id: 'shoes', label: 'Schuhe' }, { id: 'bag', label: 'Tasche' }, { id: 'accessory', label: 'Accessoire' },
]

export function Stage({ items, compact }: { items: Item[]; compact?: boolean }) {
  const { avatar } = useStore()
  const [view, setView] = useState<View>('front')
  const [spin, setSpin] = useState(false)
  const [drawn, setDrawn] = useState(false)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const save = () => {
    const c = canvas.current; if (!c) return
    const a = document.createElement('a')
    a.href = c.toDataURL('image/png'); a.download = `alma-outfit-${isoDate()}.png`; a.click()
  }
  return (
    <div className="stage" style={compact ? { height: 420 } : undefined}>
      <Suspense fallback={<div style={{ display: 'grid', placeItems: 'center', height: '100%' }} className="muted small">3D wird geladen …</div>}>
        <AvatarScene avatar={avatar} items={items} view={view} spin={spin} onReady={(c) => (canvas.current = c)} onFrame={() => setDrawn(true)} compact={compact} />
      </Suspense>
      {!drawn && <div className="stage-loading muted small" aria-live="polite">3D wird geladen …</div>}
      <div className="stage-tools">
        <button className={'icon-btn' + (spin ? ' on' : '')} onClick={() => setSpin(!spin)} aria-label="Drehen" aria-pressed={spin}><RotateCw size={18} /></button>
        {!compact && <button className="icon-btn" onClick={save} aria-label="Bild speichern"><Download size={18} /></button>}
      </div>
      <div className="stage-label" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <span className="row" style={{ gap: 6, alignItems: 'flex-start', maxWidth: 230 }}><Info size={13} style={{ flex: 'none', marginTop: 2 }} />Vereinfachte 3D-Darstellung aus Farbe, Muster und Schnitt deiner Fotos. Keine Stoffsimulation.</span>
        <div className="seg" style={{ background: 'color-mix(in oklab, var(--card) 80%, transparent)' }}>
          {(['front', 'side', 'back'] as View[]).map((v) => <button key={v} aria-pressed={view === v} onClick={() => { setSpin(false); setView(v) }}>{v === 'front' ? 'Vorne' : v === 'side' ? 'Seite' : 'Hinten'}</button>)}
        </div>
      </div>
    </div>
  )
}

export default function TryOn() {
  const { items, wearing, setWearing, saveOutfit, calendar, setDay, saveItem, say } = useStore()
  const [hidden, setHidden] = useState<string[]>([])
  const [slot, setSlot] = useState<Slot>('top')
  const [wish, setWish] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const worn = useMemo(() => wearing.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[], [wearing, items])
  const visible = worn.filter((i) => !hidden.includes(i.id))
  const options = items.filter((i) => CAT[i.category].slot === slot && (wish || i.owned))

  async function wearToday() {
    const today = isoDate()
    const day = calendar.find((c) => c.date === today)
    await setDay({ date: today, itemIds: worn.map((i) => i.id), worn: true, outfitId: day?.outfitId, note: day?.note })
    for (const i of worn.filter((x) => x.owned)) await saveItem({ ...i, wearCount: i.wearCount + 1, lastWorn: today })
    say('Als heutiges Outfit eingetragen')
  }

  return (
    <div className="stack" style={{ ['--gap' as any]: '18px' }}>
      <div className="spread">
        <h1 className="h1">Anprobe</h1>
        {worn.length > 0 && <button className="link" onClick={() => setWearing([])}>Alles ausziehen</button>}
      </div>
      <Stage items={visible} />
      {items.length === 0 && (
        <div className="panel flat note"><Info size={16} /><span>Noch keine Kleidung im Schrank. <button className="link" onClick={() => go('/neu')}>Erstes Teil hinzufügen</button>. Den Körper stellst du unter <button className="link" onClick={() => go('/profil')}>Profil</button> ein.</span></div>
      )}
      {worn.length > 0 && (
        <div className="wear-list">
          {worn.map((i) => (
            <div key={i.id} className="wear-row">
              <div className="thumb"><ItemImage item={i} size={18} /></div>
              <div className="grow"><div className="h3" style={{ fontSize: 14 }}>{i.name}</div><div className="tiny">{CAT[i.category].label}{!i.owned && ' · Wunschteil'}</div></div>
              <button className="icon-btn" onClick={() => setHidden(hidden.includes(i.id) ? hidden.filter((x) => x !== i.id) : [...hidden, i.id])} aria-label={hidden.includes(i.id) ? 'Einblenden' : 'Ausblenden'}>{hidden.includes(i.id) ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              <button className="icon-btn" onClick={() => setWearing(wearing.filter((x) => x !== i.id))} aria-label="Ausziehen"><X size={18} /></button>
            </div>
          ))}
          <div className="grid2">
            <button className="btn" onClick={() => { setName(''); setSaving(true) }}><Bookmark size={17} />Outfit speichern</button>
            <button className="btn ghost" onClick={wearToday}><CalendarCheck size={17} />Heute tragen</button>
          </div>
        </div>
      )}
      <div className="stack" style={{ ['--gap' as any]: '10px' }}>
        <div className="spread"><p className="h3">Anziehen</p><Chip on={wish} onClick={() => setWish(!wish)}>Wunschteile zeigen</Chip></div>
        <div className="chips">{SLOTS.map((s) => <Chip key={s.id} on={slot === s.id} onClick={() => setSlot(s.id)}>{s.label}</Chip>)}</div>
        {options.length === 0 ? (
          <div className="panel flat row small"><Shirt size={18} />Noch nichts in „{SLOTS.find((s) => s.id === slot)?.label}“. <button className="link" onClick={() => go('/neu')}>Hinzufügen</button></div>
        ) : (
          <div className="picker">
            {options.map((i) => {
              const on = wearing.includes(i.id)
              return (
                <button key={i.id} aria-pressed={on} aria-label={i.name} onClick={() => setWearing(on ? wearing.filter((x) => x !== i.id) : wearOn(items, wearing, i))}>
                  <ItemImage item={i} size={22} />
                  {!i.owned && <span className="badge wish" style={{ top: 4, left: 4, height: 18, fontSize: 9 }}>Wunsch</span>}
                </button>
              )
            })}
          </div>
        )}
      </div>
      {saving && (
        <Sheet title="Outfit speichern" onClose={() => setSaving(false)}>
          <div className="stack">
            <Field label="Name"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Sonntag im Café" /></Field>
            <button className="btn block" onClick={async () => { await saveOutfit({ id: uid(), name: name.trim() || 'Mein Outfit', itemIds: worn.map((i) => i.id), createdAt: new Date().toISOString(), source: 'anprobe', favorite: true }); setSaving(false); say('Outfit gespeichert') }}>Speichern</button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
