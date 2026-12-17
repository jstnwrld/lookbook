import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, CalendarCheck, Download, Eye, EyeOff, Info, RotateCw, Shirt, Sparkles, Trash2, X } from 'lucide-react'
import { CAT } from '../lib/categories'
import { db, uid } from '../lib/db'
import { isoDate, useImage, useStore } from '../lib/store'
import type { Item, Slot } from '../lib/types'
import { Chip, Field, ItemImage, Sheet, go } from '../ui/kit'
import { wearOn } from './Closet'
import type { View } from '../three/AvatarScene'
import { deleteLook, kindOf, PERSON_IMAGE, saveLook, tryOnPhoto, vtonDb, type Look } from '../lib/vton'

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
  const [mode, setMode] = useState<'3d' | 'ki'>(() => (sessionStorage.getItem('alma-anprobe') as '3d' | 'ki') || '3d')
  useEffect(() => { sessionStorage.setItem('alma-anprobe', mode) }, [mode])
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
      <div className="seg" role="tablist" aria-label="Art der Anprobe">
        <button role="tab" aria-pressed={mode === '3d'} onClick={() => setMode('3d')}>3D-Avatar</button>
        <button role="tab" aria-pressed={mode === 'ki'} onClick={() => setMode('ki')}>Foto (KI)</button>
      </div>
      {mode === '3d' ? <Stage items={visible} /> : <PhotoTryOn items={visible} />}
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

function LookImage({ id, alt }: { id: string; alt: string }) {
  const url = useImage(id)
  return url ? <img src={url} alt={alt} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null
}

/** KI-Anprobe auf dem eigenen Foto (Prinzip wie Zaras „Try-On“ in der App) */
function PhotoTryOn({ items }: { items: Item[] }) {
  const { say } = useStore()
  const [ready, setReady] = useState<{ consent: boolean; photo: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [looks, setLooks] = useState<Look[]>([])
  const [current, setCurrent] = useState<Look | null>(null)
  const photoUrl = useImage(ready?.photo ? PERSON_IMAGE : undefined)
  const supported = items.filter((i) => kindOf(i))
  const unsupported = items.filter((i) => !kindOf(i))

  useEffect(() => {
    let on = true
    ;(async () => {
      const [s, p, l] = await Promise.all([vtonDb.getSettings(), db.getImage(PERSON_IMAGE), vtonDb.getLooks()])
      if (!on) return
      setReady({ consent: s.consent, photo: !!p }); setLooks(l); setCurrent(l[0] ?? null)
    })()
    return () => { on = false }
  }, [])

  async function run() {
    setError(null)
    try {
      const r = await tryOnPhoto(supported, (t) => setBusy(t))
      const look = await saveLook(r.blob, r.used.map((i) => i.id))
      setLooks([look, ...looks]); setCurrent(look)
      if (r.skipped.length) setError(`Angezogen: ${r.used.map((i) => i.name).join(', ')}. Nicht geklappt: ${r.skipped.map((i) => i.name).join(', ')}.${r.note ? ' ' + r.note : ''}`)
      say('Fertig – unter „Deine KI-Anproben“ gespeichert')
    } catch (e: any) { setError(e?.message ?? String(e)) } finally { setBusy(null) }
  }
  async function remove(id: string) {
    await deleteLook(id)
    const rest = looks.filter((l) => l.id !== id); setLooks(rest)
    if (current?.id === id) setCurrent(rest[0] ?? null)
  }
  async function download(l: Look) {
    const b = await db.getImage(l.imageId); if (!b) return
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `alma-ki-anprobe-${l.createdAt.slice(0, 10)}.png`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }

  if (!ready) return <div className="stage" />
  if (!ready.consent || !ready.photo) {
    return (
      <div className="panel stack">
        <div className="row"><Sparkles size={19} /><p className="h3">Kleidung auf deinem eigenen Foto</p></div>
        <p className="small muted">Die KI zieht deine Teile aus dem Schrank auf ein Ganzkörperfoto von dir, ähnlich wie die neue Anprobe in der Zara-App. Dafür werden dein Foto und die Kleidungsfotos an einen freien KI-Dienst (Hugging Face) geschickt. Deshalb fragt Alma vorher.</p>
        <button className="btn" onClick={() => go('/profil?ki=1')}>Im Profil einrichten</button>
      </div>
    )
  }
  return (
    <div className="stack" style={{ ['--gap' as any]: '12px' }}>
      <div className="stage" style={{ display: 'grid', placeItems: 'center', overflow: 'hidden' }} aria-busy={!!busy}>
        {current ? <LookImage id={current.imageId} alt="KI-Anprobe" /> : photoUrl ? <img src={photoUrl} alt="Dein Foto" style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }} /> : null}
        {busy && <div className="stage-loading small" aria-live="polite" style={{ padding: 24, textAlign: 'center' }}>{busy}</div>}
        <div className="stage-label"><span className="row" style={{ gap: 6 }}><Info size={13} />{current ? 'KI-Bild (IDM-VTON/Leffa). Details können vom echten Teil abweichen.' : 'Dein Foto. Wähle unten Teile und tippe auf „Mit KI anprobieren“.'}</span></div>
      </div>
      {error && <div className="panel flat note" role="alert"><Info size={16} /><span>{error}</span></div>}
      <button className="btn block" disabled={!!busy || supported.length === 0} onClick={run}><Sparkles size={17} />{busy ? 'KI arbeitet …' : supported.length ? `Mit KI anprobieren (${supported.length} ${supported.length === 1 ? 'Teil' : 'Teile'})` : 'Erst unten ein Oberteil, eine Hose oder ein Kleid wählen'}</button>
      {unsupported.length > 0 && <p className="tiny muted">Schuhe, Taschen und Accessoires kann die KI-Anprobe noch nicht – die siehst du im 3D-Avatar.</p>}
      <p className="tiny muted">Pro Teil ca. 30 Sekunden. Ohne Hugging-Face-Konto reicht das freie Kontingent für ein paar Oberteile am Tag. Hosen, Röcke und Kleider brauchen einen kostenlosen Schlüssel (Profil).</p>
      {looks.length > 0 && (
        <div className="stack" style={{ ['--gap' as any]: '8px' }}>
          <p className="h3">Deine KI-Anproben</p>
          <div className="picker">
            {looks.map((l) => (
              <div key={l.id} style={{ position: 'relative' }}>
                <button aria-pressed={current?.id === l.id} aria-label={'KI-Anprobe vom ' + l.createdAt.slice(0, 10)} onClick={() => setCurrent(l)} style={{ padding: 0, overflow: 'hidden' }}><LookImage id={l.imageId} alt="" /></button>
              </div>
            ))}
          </div>
          {current && <div className="grid2">
            <button className="btn ghost" onClick={() => download(current)}><Download size={17} />Speichern</button>
            <button className="btn ghost" onClick={() => remove(current.id)}><Trash2 size={17} />Löschen</button>
          </div>}
        </div>
      )}
    </div>
  )
}
