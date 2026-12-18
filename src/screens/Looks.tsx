import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, ClipboardPaste, Download, ImagePlus, Info, Plus, ScanFace, Send, Shirt, Trash2, UserRound } from 'lucide-react'
import { CAT } from '../lib/categories'
import { db } from '../lib/db'
import { forgetImage, useImage, useStore } from '../lib/store'
import { deleteLook, saveLook, vtonDb, type Look } from '../lib/vton'
import { ABBILD, ABBILD_BODY, ABBILD_FACE, ABBILD_PROMPT, abbildFiles, handOff, lookFiles, lookPrompt, pasteImage, pending, type Pending } from '../lib/looks'
import { transferHead } from '../lib/kopf'
import { saveFile } from '../lib/share'
import type { Item, Slot } from '../lib/types'
import { Chip, ItemImage, Sheet, go } from '../ui/kit'
import { wearOn } from './Closet'

const SLOTS: { id: Slot; label: string }[] = [
  { id: 'top', label: 'Oberteil' }, { id: 'bottom', label: 'Hose & Rock' }, { id: 'onepiece', label: 'Kleid' },
  { id: 'outer', label: 'Jacke' }, { id: 'shoes', label: 'Schuhe' }, { id: 'bag', label: 'Tasche' }, { id: 'accessory', label: 'Accessoire' },
]

function Img({ id, alt }: { id: string; alt: string }) {
  const url = useImage(id)
  return url ? <img src={url} alt={alt} decoding="async" /> : null
}

/** Unsichtbares Datei-Feld im <label>: iOS öffnet die Fotoauswahl so direkt, ohne programmatischen Klick */
function FileInput({ onFile, disabled }: { onFile: (f: File) => void; disabled?: boolean }) {
  return <input className="file-hide" type="file" accept="image/*" disabled={disabled} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
}

function PhotoTile({ id, v, set, label, hint, onImage }: { id: string; v: number; set: boolean; label: string; hint: string; onImage: (f: File) => void }) {
  return (
    <label className="photo-tile" aria-label={label + (set ? ' ändern' : ' wählen')}>
      {set ? <Img key={id + v} id={id} alt="" /> : <span className="photo-ph">{label === 'Gesicht' ? <ScanFace size={26} strokeWidth={1.4} /> : <UserRound size={26} strokeWidth={1.4} />}</span>}
      <span className="photo-cap"><b>{label}</b><span>{set ? 'Tippen zum Ändern' : hint}</span></span>
      <FileInput onFile={onImage} />
    </label>
  )
}

/** Bild aus einem Einfüge-Ereignis (lange drücken → „Einsetzen“). Liefert anders als clipboard.read auch JPEG. */
async function imageFromPaste(e: React.ClipboardEvent<HTMLDivElement>): Promise<Blob | null> {
  for (const it of Array.from(e.clipboardData?.items ?? [])) {
    if (it.kind === 'file' && it.type.startsWith('image/')) { const f = it.getAsFile(); if (f) { e.preventDefault(); return f } }
  }
  // Manche Quellen fügen nur ein <img> ein: kurz warten und dessen Quelle laden
  const box = e.currentTarget
  await new Promise((r) => setTimeout(r, 50))
  const src = box.querySelector('img')?.getAttribute('src')
  box.innerHTML = ''
  if (!src) return null
  try { return await (await fetch(src)).blob() } catch { return null }
}

/** Bild wählen: aus Fotos/Dateien oder aus der Zwischenablage */
function PickImage({ onImage, label = 'Aus Fotos', busy }: { onImage: (b: Blob) => void; label?: string; busy?: boolean }) {
  const { say } = useStore()
  const canRead = !!(navigator.clipboard as any)?.read
  const [field, setField] = useState(!canRead)
  return (
    <div className="stack" style={{ ['--gap' as any]: '10px' }}>
      <div className="grid2">
        <label className="btn" aria-disabled={busy || undefined}><ImagePlus size={17} />{label}<FileInput onFile={onImage} disabled={busy} /></label>
        <button className="btn ghost" disabled={busy} onClick={async () => {
          if (!canRead) { setField(true); return }
          try { const b = await pasteImage(); if (b) { setField(false); onImage(b) } else setField(true) }
          catch { setField(true) }
        }}><ClipboardPaste size={17} />Einfügen</button>
      </div>
      {field && !busy && (
        <div className="paste-zone" ref={(el) => { if (el && document.activeElement !== el) el.focus({ preventScroll: true }) }} contentEditable suppressContentEditableWarning role="textbox" aria-label="Bild hier einsetzen" inputMode="none"
          onPaste={async (e) => { const b = await imageFromPaste(e); if (b) { setField(false); onImage(b) } else say('Das war kein Bild. In ChatGPT das Bild gedrückt halten und „Kopieren“ wählen.') }}
          onInput={(e) => { if (!e.currentTarget.querySelector('img')) e.currentTarget.textContent = '' }}>
        </div>
      )}
    </div>
  )
}

/** Fallback ohne Teilen-Menü (z. B. am Computer): Bilder speichern, Auftrag liegt in der Zwischenablage */
async function fallback(files: File[], say: (m: string) => void) {
  for (const f of files) await saveFile(f, f.name)
  say('Bilder gespeichert und Auftrag kopiert. In ChatGPT: Bilder anhängen, Text einfügen, senden.')
}

function AbbildSetup({ onDone, compact }: { onDone: () => void; compact?: boolean }) {
  const { say } = useStore()
  const [v, setV] = useState(0)
  const [has, setHas] = useState({ face: false, body: false })
  const [files, setFiles] = useState<File[] | null>(null)
  const [sent, setSent] = useState(pending.get()?.kind === 'abbild')

  useEffect(() => { (async () => {
    const [f, b] = await Promise.all([db.getImage(ABBILD_FACE), db.getImage(ABBILD_BODY)])
    setHas({ face: !!f, body: !!b })
    setFiles(f && b ? await abbildFiles() : null)
  })() }, [v])

  async function put(id: string, f: Blob) { await db.putImage(id, f); forgetImage(id); setV(v + 1) }
  function send() {
    if (!files) return
    handOff(files, ABBILD_PROMPT).then(async (r) => {
      if (r === 'abgebrochen') return
      if (r === 'nicht-moeglich') await fallback(files, say)
      pending.set({ kind: 'abbild', itemIds: [], at: new Date().toISOString() }); setSent(true)
    })
  }
  async function result(b: Blob) {
    await db.putImage(ABBILD, b); forgetImage(ABBILD)
    pending.set(null); say('Dein Abbild ist gespeichert'); onDone()
  }

  return (
    <div className={compact ? 'stack' : 'panel stack'} style={{ ['--gap' as any]: '14px' }}>
      {!compact && <div className="stack" style={{ ['--gap' as any]: '6px' }}>
        <p className="h2">Dein Abbild</p>
        <p className="small muted">Aus einem Gesichts- und einem Ganzkörperfoto macht ChatGPT ein Studiobild von dir. Darauf entstehen danach alle deine Looks.</p>
      </div>}
      <ol className="steps">
        <li>
          <p className="h3">Zwei Fotos wählen</p>
          <div className="grid2">
            <PhotoTile id={ABBILD_FACE} v={v} set={has.face} label="Gesicht" hint="Von vorne, gutes Licht" onImage={(f) => void put(ABBILD_FACE, f)} />
            <PhotoTile id={ABBILD_BODY} v={v} set={has.body} label="Ganzkörper" hint="Kopf bis Fuß, gerade" onImage={(f) => void put(ABBILD_BODY, f)} />
          </div>
        </li>
        <li>
          <p className="h3">An ChatGPT schicken</p>
          <p className="small muted">Im Teilen-Menü „ChatGPT“ wählen. Der Auftrag ist schon kopiert: im Textfeld gedrückt halten, „Einsetzen“, senden.</p>
          <button className="btn accent block" disabled={!files} onClick={send}><Send size={17} />{sent ? 'Nochmal an ChatGPT schicken' : 'An ChatGPT schicken'}</button>
        </li>
        <li>
          <p className="h3">Fertiges Bild holen</p>
          <p className="small muted">In ChatGPT das Bild gedrückt halten, dann „Kopieren“ oder „Zu Fotos hinzufügen“.</p>
          <PickImage onImage={result} />
        </li>
      </ol>
    </div>
  )
}

function NewLook({ onClose, onSent }: { onClose: () => void; onSent: (p: Pending) => void }) {
  const { items, outfits, say } = useStore()
  const [sel, setSel] = useState<string[]>(() => pending.get()?.kind === 'look' ? pending.get()!.itemIds : [])
  const [slot, setSlot] = useState<Slot>('top')
  const [files, setFiles] = useState<File[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const chosen = useMemo(() => sel.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[], [sel, items])
  const options = items.filter((i) => CAT[i.category].slot === slot)
  const usable = outfits.filter((o) => o.itemIds.some((id) => items.some((i) => i.id === id))).slice(0, 12)

  useEffect(() => {
    let on = true; setFiles(null); setErr(null)
    if (!chosen.length) return
    const t = setTimeout(() => { lookFiles(chosen).then((f) => on && setFiles(f), (e) => on && setErr(e.message)) }, 150)
    return () => { on = false; clearTimeout(t) }
  }, [chosen])

  function send() {
    if (!files) return
    const text = lookPrompt(chosen)
    handOff(files, text).then(async (r) => {
      if (r === 'abgebrochen') return
      if (r === 'nicht-moeglich') await fallback(files, say)
      const p: Pending = { kind: 'look', itemIds: sel, at: new Date().toISOString() }
      pending.set(p); onSent(p)
    })
  }

  return (
    <Sheet title="Neuer Look" onClose={onClose}>
      <div className="stack" style={{ ['--gap' as any]: '16px' }}>
        {usable.length > 0 && (
          <div className="stack" style={{ ['--gap' as any]: '8px' }}>
            <p className="h3">Gespeichertes Outfit</p>
            <div className="chips">{usable.map((o) => <Chip key={o.id} on={o.itemIds.join() === sel.join()} onClick={() => setSel(o.itemIds.filter((id) => items.some((i) => i.id === id)))}>{o.name}</Chip>)}</div>
          </div>
        )}
        <div className="stack" style={{ ['--gap' as any]: '8px' }}>
          <p className="h3">{usable.length ? 'Oder Teile wählen' : 'Teile wählen'}</p>
          <div className="chips">{SLOTS.map((s) => <Chip key={s.id} on={slot === s.id} onClick={() => setSlot(s.id)}>{s.label}</Chip>)}</div>
          {options.length === 0 ? (
            <div className="panel flat row small"><Shirt size={18} />Noch nichts in „{SLOTS.find((s) => s.id === slot)?.label}“. <button className="link" onClick={() => go('/neu')}>Hinzufügen</button></div>
          ) : (
            <div className="picker">
              {options.map((i) => {
                const on = sel.includes(i.id)
                return (
                  <button key={i.id} aria-pressed={on} aria-label={i.name} onClick={() => setSel(on ? sel.filter((x) => x !== i.id) : wearOn(items, sel, i))}>
                    <ItemImage item={i} size={22} />
                  </button>
                )
              })}
            </div>
          )}
        </div>
        {chosen.length > 0 && (
          <div className="wear-list">
            {chosen.map((i) => (
              <div key={i.id} className="wear-row">
                <div className="thumb"><ItemImage item={i} size={18} /></div>
                <div className="grow"><div className="h3" style={{ fontSize: 14 }}>{i.name}</div><div className="tiny">{CAT[i.category].label}</div></div>
                <button className="link" onClick={() => setSel(sel.filter((x) => x !== i.id))}>Entfernen</button>
              </div>
            ))}
          </div>
        )}
        {err && <div className="panel flat note" role="alert"><Info size={16} /><span>{err}</span></div>}
        <button className="btn accent block" disabled={!files} onClick={send}><Send size={17} />{!chosen.length ? 'Erst Teile wählen' : files ? 'In ChatGPT anziehen lassen' : 'Wird vorbereitet …'}</button>
        <p className="tiny muted">Im Teilen-Menü „ChatGPT“ wählen. Der Auftrag ist schon kopiert: im Textfeld gedrückt halten, „Einsetzen“, senden. Danach hier „Bild aus ChatGPT einfügen“.</p>
      </div>
    </Sheet>
  )
}

function Result({ wait, onClose, onSaved }: { wait: Pending; onClose: () => void; onSaved: (l: Look) => void }) {
  const { items, say } = useStore()
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ blob: Blob; url: string; applied: boolean; reason?: string } | null>(null)
  useEffect(() => () => { if (res) URL.revokeObjectURL(res.url) }, [res])
  const worn = wait.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[]

  async function take(b: Blob) {
    setBusy(true)
    try {
      const a = await db.getImage(ABBILD)
      const r = a ? await transferHead(a, b) : { blob: b, applied: false, reason: 'Kein Abbild gespeichert.' }
      setRes({ ...r, url: URL.createObjectURL(r.blob) })
    } catch (e: any) {
      setRes({ blob: b, url: URL.createObjectURL(b), applied: false, reason: 'Gesicht konnte nicht übernommen werden' + (e?.message ? ` (${e.message})` : '') + '.' })
    } finally { setBusy(false) }
  }
  async function save() {
    if (!res) return
    const l = await saveLook(res.blob, wait.itemIds, { source: 'chatgpt', faceKept: res.applied })
    pending.set(null); say('Look gespeichert'); onSaved(l)
  }

  return (
    <Sheet title="Bild aus ChatGPT" onClose={onClose}>
      <div className="stack" style={{ ['--gap' as any]: '14px' }}>
        {worn.length > 0 && <div className="row wrap" style={{ gap: 6 }}>{worn.map((i) => <span key={i.id} className="chip" aria-pressed="false" style={{ pointerEvents: 'none' }}>{i.name}</span>)}</div>}
        {!res ? (
          <>
            <p className="small muted">In ChatGPT das fertige Bild gedrückt halten, dann „Kopieren“ oder „Zu Fotos hinzufügen“. Lookbook setzt danach dein Gesicht aus dem Abbild ein.</p>
            {busy ? <div className="panel flat small" aria-live="polite">Gesicht wird übernommen …</div> : <PickImage onImage={take} />}
          </>
        ) : (
          <>
            <div className="look-big"><img src={res.url} alt="Neuer Look" /></div>
            <div className="panel flat note" role="status">{res.applied ? <Check size={16} /> : <Info size={16} />}<span>{res.applied ? 'Gesicht aus deinem Abbild übernommen.' : `${res.reason} Das Bild wird unverändert gespeichert.`}</span></div>
            <div className="grid2">
              <button className="btn ghost" onClick={() => setRes(null)}>Anderes Bild</button>
              <button className="btn accent" onClick={save}><Check size={17} />Look speichern</button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}

function LookView({ look, onClose, onDelete }: { look: Look; onClose: () => void; onDelete: () => void }) {
  const { items } = useStore()
  const [sure, setSure] = useState(false)
  const url = useImage(look.imageId)
  const worn = look.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[]
  async function download() {
    const b = await db.getImage(look.imageId); if (!b) return
    await saveFile(b, `look-${look.createdAt.slice(0, 10)}.${b.type.includes('png') ? 'png' : 'jpg'}`)
  }
  return (
    <Sheet title="Look" onClose={onClose}>
      <div className="stack" style={{ ['--gap' as any]: '14px' }}>
        <div className="look-big">{url && <img src={url} alt="Look" />}</div>
        {worn.length > 0 && (
          <div className="wear-list">
            {worn.map((i) => (
              <button key={i.id} className="wear-row" style={{ textAlign: 'left', width: '100%' }} onClick={() => go('/schrank/' + i.id)}>
                <div className="thumb"><ItemImage item={i} size={18} /></div>
                <div className="grow"><div className="h3" style={{ fontSize: 14 }}>{i.name}</div><div className="tiny">{CAT[i.category].label}{i.brand ? ' · ' + i.brand : ''}</div></div>
              </button>
            ))}
          </div>
        )}
        <div className="grid2">
          <button className="btn ghost" onClick={download}><Download size={17} />Sichern</button>
          {sure
            ? <button className="btn danger" onClick={onDelete}><Trash2 size={17} />Wirklich löschen</button>
            : <button className="btn ghost" onClick={() => setSure(true)}><Trash2 size={17} />Löschen</button>}
        </div>
      </div>
    </Sheet>
  )
}

export default function Looks() {
  const { items } = useStore()
  const [abbild, setAbbild] = useState<boolean | null>(null)
  const [looks, setLooks] = useState<Look[]>([])
  const [wait, setWait] = useState<Pending | null>(() => pending.get())
  const [sheet, setSheet] = useState<null | 'neu' | 'ergebnis' | 'abbild'>(null)
  const [open, setOpen] = useState<Look | null>(null)
  const [v, setV] = useState(0)

  const refresh = useCallback(async () => {
    const [a, l] = await Promise.all([db.getImage(ABBILD), vtonDb.getLooks()])
    setAbbild(!!a); setLooks(l); setWait(pending.get())
  }, [])
  useEffect(() => { void refresh() }, [refresh, v])
  // Zurück aus ChatGPT: Seite wird wieder sichtbar → Wartezustand neu lesen
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setWait(pending.get())
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  if (abbild === null) return <div />
  return (
    <div className="stack" style={{ ['--gap' as any]: '18px' }}>
      <div className="spread">
        <h1 className="h1">Meine Looks</h1>
        {abbild && (
          <button className="abbild-btn" onClick={() => setSheet('abbild')} aria-label="Mein Abbild">
            <Img key={'a' + v} id={ABBILD} alt="" /><span>Abbild</span>
          </button>
        )}
      </div>

      {!abbild ? (
        <AbbildSetup onDone={() => setV(v + 1)} />
      ) : (
        <>
          {wait?.kind === 'look' && (
            <div className="panel wait">
              <div className="stack" style={{ ['--gap' as any]: '4px' }}>
                <p className="h3">Dein Look ist bei ChatGPT</p>
                <p className="small muted">Wenn das Bild fertig ist: gedrückt halten, „Kopieren“ oder „Zu Fotos hinzufügen“, dann hier einfügen.</p>
              </div>
              <div className="grid2">
                <button className="btn ghost" onClick={() => { pending.set(null); setWait(null) }}>Verwerfen</button>
                <button className="btn accent" onClick={() => setSheet('ergebnis')}><ImagePlus size={17} />Einfügen</button>
              </div>
            </div>
          )}
          <button className="btn accent block" onClick={() => setSheet('neu')} disabled={items.length === 0}><Plus size={18} />Neuer Look</button>
          {items.length === 0 && <p className="small muted">Für Looks brauchst du Teile im Schrank. <button className="link" onClick={() => go('/neu')}>Erstes Teil hinzufügen</button></p>}
          {looks.length === 0 ? (
            <div className="looks-empty">
              <Img key={'e' + v} id={ABBILD} alt="Dein Abbild" />
              <p className="small muted">Noch keine Looks. Wähle Teile aus deinem Schrank und lass sie dir in ChatGPT anziehen.</p>
            </div>
          ) : (
            <div className="looks-grid">
              {looks.map((l) => (
                <button key={l.id} className="look-tile" onClick={() => setOpen(l)} aria-label={'Look vom ' + l.createdAt.slice(0, 10)}>
                  <Img id={l.imageId} alt="" />
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {sheet === 'neu' && <NewLook onClose={() => setSheet(null)} onSent={(p) => { setWait(p); setSheet(null) }} />}
      {sheet === 'ergebnis' && wait && <Result wait={wait} onClose={() => setSheet(null)} onSaved={(l) => { setLooks([l, ...looks]); setWait(null); setSheet(null) }} />}
      {sheet === 'abbild' && (
        <Sheet title="Mein Abbild" onClose={() => setSheet(null)}>
          <div className="stack" style={{ ['--gap' as any]: '14px' }}>
            <div className="look-big"><Img key={'s' + v} id={ABBILD} alt="Dein Abbild" /></div>
            <p className="small muted">Neues Abbild? Fotos ändern, an ChatGPT schicken und das fertige Bild einfügen. Deine Looks bleiben erhalten.</p>
            <AbbildSetup compact onDone={() => { setSheet(null); setV(v + 1) }} />
          </div>
        </Sheet>
      )}
      {open && <LookView look={open} onClose={() => setOpen(null)} onDelete={async () => { await deleteLook(open.id); setOpen(null); setLooks(looks.filter((x) => x.id !== open.id)) }} />}
    </div>
  )
}
