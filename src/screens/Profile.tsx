import { useEffect, useRef, useState } from 'react'
import { Download, Info, Loader2, LocateFixed, ScanFace, Trash2, Upload } from 'lucide-react'
import { STYLES } from '../lib/categories'
import { FAMILY_LABEL, type ColorFamily } from '../lib/color'
import { db, exportAll, importAll } from '../lib/db'
import { loadBitmap } from '../lib/image'
import { estimateBody } from '../lib/pose'
import { defaultAvatar, forgetImage, isoDate, useImage, useStore } from '../lib/store'
import { PERSON_IMAGE, vtonDb, type VtonSettings } from '../lib/vton'
import type { Avatar, BodyShape, StyleTag } from '../lib/types'
import { geocode } from '../lib/weather'
import { Chip, Field } from '../ui/kit'
import { Stage } from './TryOn'
import { saveFile } from '../lib/share'

const SKIN = ['#f6d7c3', '#eec1a2', '#d9a98a', '#c68a65', '#a86b48', '#8a5236', '#6b3d27', '#4a2a1c']
const HAIR = ['#121010', '#3b2a20', '#6b4a2f', '#9a6b3f', '#c9a06a', '#e6cf9b', '#8e3b26', '#b9b4ae']
const EYES = ['#3a2a1d', '#5a4632', '#6b7a3f', '#4a6f8f', '#7a8a96']
const SHAPES: { id: BodyShape; label: string; v: Partial<Avatar> }[] = [
  { id: 'sanduhr', label: 'Sanduhr', v: { shoulders: 1, bust: 1.1, waist: 0.88, hips: 1.08 } },
  { id: 'birne', label: 'Birne', v: { shoulders: 0.94, bust: 0.95, waist: 0.95, hips: 1.15 } },
  { id: 'apfel', label: 'Apfel', v: { shoulders: 1.02, bust: 1.1, waist: 1.15, hips: 0.98 } },
  { id: 'rechteck', label: 'Rechteck', v: { shoulders: 1, bust: 0.95, waist: 1.05, hips: 0.98 } },
  { id: 'dreieck', label: 'V-Form', v: { shoulders: 1.14, bust: 1.02, waist: 0.98, hips: 0.92 } },
]
const FAMS = Object.keys(FAMILY_LABEL) as ColorFamily[]

export default function ProfileScreen() {
  const { avatar, setAvatar, profile, setProfile, items, say, load } = useStore()
  const [a, setA] = useState<Avatar>(avatar)
  const [city, setCity] = useState(profile.city ?? '')
  const [brands, setBrands] = useState(profile.favoriteBrands.join(', '))
  const [busy, setBusy] = useState<string | null>(null)
  const [wipe, setWipe] = useState(false)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const photo = useRef<HTMLInputElement>(null)
  const restore = useRef<HTMLInputElement>(null)
  const upA = (p: Partial<Avatar>) => { const n = { ...a, ...p }; setA(n); setAvatar(n) }
  const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v])
  navigator.storage?.persisted?.().then(setPersisted).catch(() => {})

  async function fromPhoto(f?: File | null) {
    if (!f) return
    setBusy('Körperproportionen werden geschätzt …')
    try {
      const r = await estimateBody(await loadBitmap(f))
      const { confidence, ...vals } = r
      upA(vals)
      say(`Proportionen übernommen (Sicherheit ${Math.round(confidence * 100)} %). Feinschliff mit den Reglern.`)
    } catch (e: any) { say(e.message) } finally { setBusy(null) }
  }
  async function saveCity() {
    if (!city.trim()) return
    try { const g = await geocode(city.trim()); await setProfile({ ...profile, city: g.name, lat: g.lat, lon: g.lon }); setCity(g.name); say('Ort gespeichert: ' + g.name) }
    catch { say('Ort nicht gefunden') }
  }
  function locate() {
    navigator.geolocation?.getCurrentPosition(async (p) => {
      await setProfile({ ...profile, city: 'Mein Standort', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }); setCity('Mein Standort'); say('Standort für Wetter gespeichert')
    }, () => say('Standort nicht freigegeben'))
  }
  const slider = (label: string, key: keyof Avatar, min: number, max: number, step = 0.01, fmt?: (v: number) => string) => (
    <Field label={`${label} · ${fmt ? fmt(a[key] as number) : Math.round(((a[key] as number) - 1) * 100) + ' %'}`}>
      <input className="range" type="range" min={min} max={max} step={step} value={a[key] as number} onChange={(e) => upA({ [key]: +e.target.value } as any)} />
    </Field>
  )

  return (
    <div className="stack" style={{ ['--gap' as any]: '30px' }}>
      <div className="stack" style={{ ['--gap' as any]: '6px' }}>
        <h1 className="h1">Profil</h1>
        <Field label="Dein Name"><input className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} placeholder="Wie soll Lookbook dich nennen?" /></Field>
      </div>

      <section className="stack" style={{ ['--gap' as any]: '16px' }}>
        <h2 className="h2">Dein Avatar</h2>
        <div className="avatar-edit">
          <Stage items={[]} compact />
          <div className="stack" style={{ ['--gap' as any]: '16px' }}>
            <div className="seg"><button aria-pressed={a.sex === 'weiblich'} onClick={() => upA({ sex: 'weiblich' })}>Weiblich</button><button aria-pressed={a.sex === 'maennlich'} onClick={() => upA({ sex: 'maennlich', hair: a.hair === 'lang' ? 'kurz' : a.hair })}>Männlich</button></div>
            <div className="field"><span>Körperform</span><div className="chips wrap">{SHAPES.map((s) => <Chip key={s.id} on={a.shape === s.id} onClick={() => upA({ ...s.v, shape: s.id })}>{s.label}</Chip>)}</div></div>
            <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => { fromPhoto(e.target.files?.[0]); e.target.value = '' }} />
            <button className="btn ghost" disabled={!!busy} onClick={() => photo.current?.click()}>{busy ? <Loader2 size={17} className="spin" /> : <ScanFace size={17} />}{busy ?? 'Proportionen aus Ganzkörperfoto schätzen'}</button>
            <p className="note"><Info size={14} />Schätzt Schultern, Hüfte und Beinlänge auf dem Gerät. Das Foto wird nicht gespeichert. Ein echter 3D-Scan aus Fotos braucht einen Server und ist nicht eingebaut.</p>
            {slider('Größe', 'height', 145, 200, 1, (v) => `${v} cm`)}
            {slider('Schultern', 'shoulders', 0.8, 1.25)}
            {slider(a.sex === 'weiblich' ? 'Brust' : 'Brustkorb', 'bust', 0.75, 1.35)}
            {slider('Taille', 'waist', 0.75, 1.35)}
            {slider('Hüfte', 'hips', 0.8, 1.3)}
            {slider('Beinlänge', 'legs', 0.85, 1.15)}
            {slider('Statur', 'weight', 0.85, 1.3)}
            <div className="field"><span>Hautton</span><div className="swatches">{SKIN.map((c) => <button key={c} style={{ background: c }} aria-label={'Hautton ' + c} aria-pressed={a.skin === c} onClick={() => upA({ skin: c })} />)}<input type="color" value={a.skin} onChange={(e) => upA({ skin: e.target.value })} aria-label="Eigener Hautton" style={{ width: 36, height: 36, border: 0, padding: 0, background: 'none' }} /></div></div>
            <div className="field"><span>Frisur</span><div className="chips wrap">{(['lang', 'bob', 'zopf', 'dutt', 'locken', 'kurz'] as Avatar['hair'][]).map((h) => <Chip key={h} on={a.hair === h} onClick={() => upA({ hair: h })}>{{ lang: 'Lang', bob: 'Bob', zopf: 'Zopf', dutt: 'Dutt', locken: 'Locken', kurz: 'Kurz' }[h]}</Chip>)}</div></div>
            <div className="field"><span>Haarfarbe</span><div className="swatches">{HAIR.map((c) => <button key={c} style={{ background: c }} aria-label={'Haarfarbe ' + c} aria-pressed={a.hairColor === c} onClick={() => upA({ hairColor: c })} />)}</div></div>
            <div className="field"><span>Augenfarbe</span><div className="swatches">{EYES.map((c) => <button key={c} style={{ background: c }} aria-label={'Augenfarbe ' + c} aria-pressed={a.eyes === c} onClick={() => upA({ eyes: c })} />)}</div></div>
            <button className="link" onClick={() => { setA(defaultAvatar); setAvatar(defaultAvatar) }}>Avatar zurücksetzen</button>
          </div>
        </div>
      </section>

      <KiSetup />

      <section className="stack" style={{ ['--gap' as any]: '16px' }}>
        <h2 className="h2">Dein Stil</h2>
        <div className="field"><span>Lieblingsfarben</span><div className="chips wrap">{FAMS.map((f) => <Chip key={f} on={profile.favoriteColors.includes(f)} onClick={() => setProfile({ ...profile, favoriteColors: toggle(profile.favoriteColors, f) })}>{FAMILY_LABEL[f]}</Chip>)}</div></div>
        <div className="field"><span>Farben, die du nicht trägst</span><div className="chips wrap">{FAMS.map((f) => <Chip key={f} on={profile.avoidColors.includes(f)} onClick={() => setProfile({ ...profile, avoidColors: toggle(profile.avoidColors, f) })}>{FAMILY_LABEL[f]}</Chip>)}</div></div>
        <div className="field"><span>Persönlicher Stil</span><div className="chips wrap">{STYLES.map((s) => <Chip key={s.id} on={profile.styles.includes(s.id)} onClick={() => setProfile({ ...profile, styles: toggle(profile.styles, s.id as StyleTag) })}>{s.label}</Chip>)}</div></div>
        <Field label="Lieblingsmarken (mit Komma)"><input className="input" value={brands} onChange={(e) => setBrands(e.target.value)} onBlur={() => setProfile({ ...profile, favoriteBrands: brands.split(',').map((b) => b.trim()).filter(Boolean) })} placeholder="Zara, COS, Mango" /></Field>
      </section>

      <section className="stack" style={{ ['--gap' as any]: '12px' }}>
        <h2 className="h2">Wetter</h2>
        <div className="row"><input className="input grow" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ort, z. B. Köln" onKeyDown={(e) => e.key === 'Enter' && saveCity()} /><button className="btn" onClick={saveCity}>Speichern</button></div>
        <button className="btn ghost small" onClick={locate}><LocateFixed size={16} />Aktuellen Standort nutzen</button>
        <p className="tiny">Wetterdaten von Open-Meteo. Gespeichert wird nur der Ort, gerundet.</p>
      </section>

      <section className="stack" style={{ ['--gap' as any]: '12px' }}>
        <h2 className="h2">Deine Daten</h2>
        <p className="small muted">Alles liegt nur auf diesem Gerät ({items.length} {items.length === 1 ? "Teil" : "Teile"}). Ausnahmen: Für Looks schickst du selbst Fotos über das Teilen-Menü an ChatGPT. Bei der KI-Anprobe gehen dein Foto und die Kleidungsfotos zum Berechnen an Hugging Face. {persisted === false && 'Tipp: Füge Lookbook zum Home-Bildschirm hinzu (Teilen → Zum Home-Bildschirm), dann bleibt alles sicher gespeichert. '}Mach ab und zu eine Sicherung.</p>
        <div className="row wrap">
          <button className="btn ghost" onClick={async () => { await saveFile(await exportAll(), `lookbook-sicherung-${isoDate()}.json`) }}><Download size={17} />Sicherung speichern</button>
          <input ref={restore} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await importAll(f); await load(); say('Sicherung eingespielt') } catch (er: any) { say(er.message) } e.target.value = '' }} />
          <button className="btn ghost" onClick={() => restore.current?.click()}><Upload size={17} />Sicherung laden</button>
        </div>
        {wipe
          ? <button className="btn danger" onClick={async () => { await db.wipe(); await vtonDb.wipe(); localStorage.removeItem('alma-wearing'); localStorage.removeItem('alma-look-wartet'); await load(); setWipe(false); say('Alles gelöscht') }}><Trash2 size={17} />Wirklich alles löschen</button>
          : <button className="link" style={{ color: 'var(--danger)', justifySelf: 'start' }} onClick={() => setWipe(true)}>Alle Daten löschen …</button>}
      </section>

      <section className="panel flat stack small" style={{ ['--gap' as any]: '8px' }}>
        <p className="h3">So arbeitet Lookbook</p>
        <p>Erkennung: Marqo FashionSigLIP (Apache-2.0), läuft auf dem Gerät. Freistellen: RMBG-1.4 (BRIA), ebenfalls auf dem Gerät; als Ausweichweg ein schnelles Verfahren ohne KI. Etiketten: Tesseract (Apache-2.0), Barcodes: ZXing (MIT). Proportionen: MediaPipe Pose (Apache-2.0).</p>
        <p>Looks: Die Bilder erzeugt deine ChatGPT-App. Das Gesicht aus deinem Abbild setzt Lookbook danach auf dem Gerät wieder ein (MediaPipe Face Landmarker, Apache-2.0), damit es in jedem Look gleich bleibt.</p>
        <p>Die 3D-Anprobe ist eine vereinfachte Darstellung (Form, Farbe, Muster aus deinen Fotos), keine Stoffsimulation. Die KI-Anprobe auf deinem Foto nutzt IDM-VTON (Oberteile) und OOTDiffusion bzw. Leffa (Hosen, Röcke, Kleider) über Hugging Face – nur mit deiner Zustimmung. Shop-Import nutzt Microlink und Jina (nur der Link wird übertragen), Wetter Open-Meteo.</p>
      </section>
    </div>
  )
}

function KiSetup() {
  const { say } = useStore()
  const [st, setSt] = useState<VtonSettings | null>(null)
  const [token, setToken] = useState('')
  const [hasPhoto, setHasPhoto] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const url = useImage(hasPhoto ? PERSON_IMAGE : undefined)
  useEffect(() => { (async () => { const s = await vtonDb.getSettings(); setSt(s); setToken(s.token ?? ''); setHasPhoto(!!(await db.getImage(PERSON_IMAGE))) })() }, [])
  useEffect(() => { if (st && location.hash.includes('ki=1')) setTimeout(() => document.getElementById('ki-anprobe')?.scrollIntoView({ block: 'start' }), 60) }, [st])
  if (!st) return null
  const save = async (n: VtonSettings) => { setSt(n); await vtonDb.putSettings(n) }
  async function setPhoto(f?: File | null) {
    if (!f) return
    const bmp = await createImageBitmap(f)
    const sc = Math.min(1, 1400 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
    const b = await new Promise<Blob>((r) => c.toBlob((x) => r(x!), 'image/jpeg', 0.9))
    await db.putImage(PERSON_IMAGE, b); forgetImage(PERSON_IMAGE); setHasPhoto(false); setTimeout(() => setHasPhoto(true), 0)
    say('Foto für die KI-Anprobe gespeichert')
  }
  return (
    <section id="ki-anprobe" className="stack" style={{ ['--gap' as any]: '14px' }}>
      <h2 className="h2">KI-Anprobe auf deinem Foto</h2>
      <p className="small muted">Wie die neue Anprobe in der Zara-App: Die KI zieht Teile aus deinem Schrank auf ein Foto von dir. Anders als alles andere in Lookbook läuft das nicht auf dem Handy. Dein Foto und die Kleidungsfotos gehen zum Berechnen an freie KI-Dienste bei Hugging Face (IDM-VTON, OOTDiffusion, Leffa).</p>
      <label className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
        <input type="checkbox" checked={st.consent} onChange={(e) => save({ ...st, consent: e.target.checked })} style={{ marginTop: 3, width: 18, height: 18 }} />
        <span className="small">Ich bin einverstanden, dass mein Foto und die Kleidungsfotos dafür an Hugging Face geschickt werden.</span>
      </label>
      {st.consent && <>
        <div className="row" style={{ alignItems: 'center', gap: 14 }}>
          <div style={{ width: 84, aspectRatio: '3/4', borderRadius: 10, overflow: 'hidden', background: 'var(--paper-2)', flex: 'none', display: 'grid', placeItems: 'center' }}>
            {url ? <img src={url} alt="Dein Foto für die KI-Anprobe" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ScanFace size={22} />}
          </div>
          <div className="stack" style={{ ['--gap' as any]: '6px' }}>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { setPhoto(e.target.files?.[0]); e.target.value = '' }} />
            <button className="btn ghost small" onClick={() => file.current?.click()}><Upload size={16} />{hasPhoto ? 'Anderes Foto' : 'Ganzkörperfoto wählen'}</button>
            {hasPhoto && <button className="link" style={{ justifySelf: 'start' }} onClick={async () => { await db.delImage(PERSON_IMAGE); forgetImage(PERSON_IMAGE); setHasPhoto(false) }}>Foto löschen</button>}
          </div>
        </div>
        <p className="tiny">Am besten: von vorne, ganzer Körper, Arme locker neben dem Körper, schlichte Kleidung, ruhiger Hintergrund.</p>
        <Field label="Hugging-Face-Schlüssel (freiwillig)">
          <input className="input" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} onBlur={() => save({ ...st, token: token.trim() || undefined })} placeholder="hf_…" />
        </Field>
        <p className="tiny">Ohne Schlüssel gibt es ein kleines freies Kontingent pro Internetanschluss, genug für etwa 1–2 Teile am Tag. Für mehr: kostenloses Konto bei huggingface.co → Settings → Access Tokens → „Fine-grained“ und <strong>kein einziges Häkchen</strong> setzen. Der Schlüssel dient nur dazu, dich beim KI-Dienst zu erkennen, und geht bei jeder Anprobe mit an dessen Server. Deshalb ohne Rechte anlegen. Gespeichert wird er nur auf diesem Gerät, nicht in der Sicherung.</p>
      </>}
    </section>
  )
}
