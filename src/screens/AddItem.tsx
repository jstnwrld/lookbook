import { useEffect, useRef, useState } from 'react'
import { Camera, Check, Images, Info, Link2, Loader2, PencilLine, ScanBarcode, Sparkles, Wand2 } from 'lucide-react'
import { CAT, categoryFromName } from '../lib/categories'
import { colorName as baseColorName } from '../lib/color'
import { db, uid } from '../lib/db'
import { applyMask, canvasBlob, colorsOf, isMulticolor, loadBitmap, opaqueShare, quickCutout, toCanvas } from '../lib/image'
import { fetchImage, importProduct, shopName, type ImportedProduct } from '../lib/importer'
import { blankItem, seasonsFor } from '../lib/newItem'
import { detectCodes, lookupGtin, ocr, parseLabel, validGtin } from '../lib/scan'
import { useStore } from '../lib/store'
import type { CategoryId, Item, Pattern, StyleTag } from '../lib/types'
import { onModelProgress, recognize, segmentAI, type Recognition } from '../lib/vision'
import ItemForm from '../ui/ItemForm'
import { Field, Progress, Toggle, go, useRoute } from '../ui/kit'

type Mode = 'foto' | 'etikett' | 'link' | 'manuell'
type Cut = 'schnell' | 'ki' | 'original'
/** Shop-Namen in GROSSBUCHSTABEN lesbar machen: „MANTEL MIT GÜRTEL“ → „Mantel mit Gürtel“ (Kürzel wie ZW bleiben) */
function tidyName(n: string) {
  const t = n.trim().replace(/\s+/g, ' ')
  if (!t || t !== t.toUpperCase()) return t
  const small = new Set(['mit', 'aus', 'und', 'in', 'im', 'von', 'zum', 'zur', 'der', 'die', 'das', 'für', 'ohne', 'am', 'an', 'auf', 'oder'])
  return t.toLocaleLowerCase('de-DE').split(' ').map((w, i) =>
    i > 0 && small.has(w) ? w : w.length <= 2 ? w.toUpperCase() : w.split('-').map((p) => p.charAt(0).toLocaleUpperCase('de-DE') + p.slice(1)).join('-')).join(' ')
}
/** Länge nur übernehmen, wenn die Erkennung sicher ist – sonst typische Länge der Kategorie */
const DEFAULT_LENGTH: Partial<Record<CategoryId, 'kurz' | 'mittel' | 'lang'>> = {
  mantel: 'lang', jacke: 'kurz', shorts: 'kurz', jeans: 'lang', stoffhose: 'lang', kleid: 'mittel', rock: 'mittel',
}

export default function AddItem() {
  const { query } = useRoute()
  const { saveItem, say } = useStore()
  const [mode, setMode] = useState<Mode>((query.get('modus') as Mode) || 'foto')
  const [item, setItem] = useState<Item>(() => blankItem('tshirt', query.get('wunsch') !== '1'))
  const [source, setSource] = useState<Blob | null>(null)
  const [cutUrl, setCutUrl] = useState<string>()
  const [cutBlob, setCutBlob] = useState<Blob | null>(null)
  const [cut, setCut] = useState<Cut>('schnell')
  const [palette, setPalette] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [dl, setDl] = useState<{ stage: string; p: number } | null>(null)
  const [recog, setRecog] = useState<Recognition | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [keepOriginal, setKeepOriginal] = useState(false)
  const [labelInfo, setLabelInfo] = useState<string[]>([])
  const [url, setUrl] = useState(query.get('url') ?? '')
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const labelRef = useRef<HTMLInputElement>(null)

  useEffect(() => { const off = onModelProgress((p) => setDl({ stage: p.stage, p: p.loaded / p.total })); return () => { off() } }, [])

  useEffect(() => { if (query.get('url')) onLink() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Daten aus dem „Zu Lookbook“-Lesezeichen (läuft auf der Shop-Seite im eigenen Browser)
  useEffect(() => {
    const raw = query.get('import')
    if (!raw) return
    try {
      const d = JSON.parse(decodeURIComponent(escape(atob(raw))))
      setMode('link')
      fromProduct({ url: d.u, shop: shopName(d.u), name: d.n, brand: d.b, price: d.p ? +d.p : undefined, currency: d.c, image: d.i, material: d.m, sizes: d.s, description: d.d, color: d.col, source: 'Lesezeichen' }, false)
    } catch { setError('Die übergebenen Produktdaten konnten nicht gelesen werden.') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Bunte Teile heißen „bunt“ statt nach der Mischfarbe der Pixel (sonst wird aus Streifen „Grau“)
  const multi = useRef(false)
  const colorName = (h: string) => (multi.current ? 'Bunt' : baseColorName(h))

  async function runCut(blob: Blob, how: Cut) {
    const bmp = await loadBitmap(blob)
    const base = toCanvas(bmp, 1024)
    let out = base
    if (how === 'schnell') {
      setBusy('Hintergrund wird entfernt …')
      const c = quickCutout(toCanvas(bmp, 1024))
      const share = opaqueShare(c)
      if (share > 0.08 && share < 0.97) out = c
      else { how = 'original'; say('Hintergrund war zu unruhig – Originalbild behalten.') }
    } else if (how === 'ki') {
      setBusy('Hintergrund wird entfernt (beim ersten Mal lädt Lookbook einmalig ca. 90 MB) …')
      const small = await canvasBlob(toCanvas(bmp, 1024), 'image/jpeg', 0.9)
      const m = await segmentAI(small)
      const masked = applyMask(toCanvas(bmp, 1024), m.data, m.width, m.height, m.channels)
      const share = opaqueShare(masked)
      if (share > 0.03) out = masked
      else { how = 'original'; say('Kein Kleidungsstück gefunden – Originalbild behalten.') }
    }
    const b = await canvasBlob(out, 'image/png')
    setCut(how)
    setCutBlob(b)
    setCutUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(b) })
    const cols = colorsOf(out).map((c) => c.color)
    multi.current = isMulticolor(out)
    setPalette(cols)
    return { canvas: out, blob: b, colors: cols }
  }

  function applyRecognition(r: Recognition, base: Item, colors: string[], keepCategory = false): Item {
    // Bei Shop-Importen nennt der Produktname die Kategorie meist eindeutig („Wollmantel“) – das schlägt die Bilderkennung
    const hint = base.shopUrl ? categoryFromName(base.name) : null
    const cat = (keepCategory ? base.category : hint ?? r.category[0].id) as CategoryId
    const c = CAT[cat]
    const styles = r.style.filter((s, i) => i === 0 || s.p > 0.18).slice(0, 2).map((s) => s.id as StyleTag)
    const mat = r.material[0]
    const color = colors[0] ?? base.color
    return {
      ...base, category: cat, pattern: r.pattern[0].id as Pattern, styles: base.styles.length ? base.styles : styles,
      material: base.material || (mat.p > 0.6 ? mat.id : ''), color, colorName: colorName(color), colors2: colors.slice(1, 3),
      formality: Math.min(5, Math.max(1, c.formality + (styles.includes('elegant') || styles.includes('business') ? 1 : 0) - (styles.includes('sportlich') ? 1 : 0))),
      warmth: c.warmth, seasons: base.seasons.length && keepCategory ? base.seasons : seasonsFor(cat, c.warmth),
      fit: (r.fit[0].p > 0.6 ? r.fit[0].id : 'normal') as Item['fit'],
      length: (r.length[0].p > 0.7 && !(hint && hint !== r.category[0].id) ? r.length[0].id : DEFAULT_LENGTH[cat] ?? 'mittel') as Item['length'],
      name: base.name || (multi.current ? `${c.label}, bunt` : `${c.label} in ${colorName(color)}`),
      aiGuess: { category: r.category[0].p, source: 'Marqo FashionSigLIP (auf dem Gerät)' },
    }
  }

  async function analyse(blob: Blob, base: Item, keepCategory = false) {
    setError(null); setReady(false); setRecog(null)
    try {
      // Standard ist das KI-Freistellen (RMBG): das schnelle Verfahren schneidet helle Kleidung auf
      // hellem Hintergrund weg. Klappt die KI nicht (altes Gerät, kein Netz beim ersten Laden), Rückfall.
      let cutRes
      try { cutRes = await runCut(blob, 'ki') } catch { cutRes = await runCut(blob, 'schnell') }
      const { blob: cb, colors } = cutRes
      setBusy('Kleidungsstück wird erkannt …')
      let next = { ...base, color: colors[0] ?? base.color, colorName: colorName(colors[0] ?? base.color) }
      try {
        const r = await recognize(cb)
        setRecog(r)
        next = applyRecognition(r, base, colors, keepCategory)
      } catch (e: any) {
        setError('Die automatische Erkennung hat nicht geklappt (' + e.message + '). Bitte Kategorie selbst wählen – Farbe ist erkannt.')
      }
      setItem(next)
      setReady(true)
    } finally { setBusy(null); setDl(null) }
  }

  async function onPhoto(f?: File | null) {
    if (!f) return
    setSource(f)
    const base = mode === 'link' ? { ...item, owned: false } : item
    await analyse(f, base, mode === 'etikett' || !!item.shopUrl)
  }

  async function onLabel(f?: File | null) {
    if (!f) return
    setError(null); setBusy('Barcode und QR-Codes werden gesucht …')
    const notes: string[] = []
    let next = { ...item }
    try {
      const bmp = await loadBitmap(f)
      const codes = await detectCodes(bmp).catch(() => [])
      for (const c of codes) {
        notes.push(`${c.format === "qr_code" ? "QR-Code" : "Barcode"}: ${c.value}`)
        if (/^https?:\/\//.test(c.value)) next.shopUrl = c.value
        if (validGtin(c.value)) {
          next.ean = c.value
          const hit = await lookupGtin(c.value)
          if (hit) { notes.push(`Produkt gefunden: ${hit.name ?? ''} ${hit.brand ?? ''}`); next.name ||= hit.name ?? ''; next.brand ||= hit.brand ?? '' }
          else notes.push('Zu diesem Barcode gibt es in den freien Produktdatenbanken keinen Eintrag (bei Kleidung üblich).')
        }
      }
      setBusy('Etikett wird gelesen (Texterkennung) …')
      const text = await ocr(f, (p) => setDl({ stage: 'Texterkennung', p }))
      const info = parseLabel(text)
      if (info.material) { next.material = info.material; notes.push('Material: ' + info.material) }
      if (info.size) { next.size = info.size; notes.push('Größe: ' + info.size) }
      if (info.brand) { next.brand = info.brand; notes.push('Marke: ' + info.brand) }
      if (info.care.length) { next.notes = [next.notes, 'Pflege: ' + info.care.join(', ')].filter(Boolean).join('\n'); notes.push('Pflege: ' + info.care.join(', ')) }
      if (info.codes.length && !next.ean) notes.push('Artikelnummer: ' + info.codes.slice(0, 2).join(', '))
      if (!notes.length) notes.push('Auf dem Foto war nichts Lesbares. Etikett gerade, scharf und nah fotografieren.')
      setItem(next); setLabelInfo(notes)
    } catch (e: any) { setError('Etikett konnte nicht gelesen werden: ' + e.message) }
    finally { setBusy(null); setDl(null) }
  }

  async function fromProduct(p: ImportedProduct, ask = true) {
    void ask
    let next: Item = {
      ...item, owned: false, name: tidyName(p.name ?? ''), brand: p.brand ?? p.shop, price: p.price, currency: p.currency ?? 'EUR',
      shopUrl: p.url, shopName: p.shop, material: p.material ?? '', notes: p.description?.slice(0, 400), size: '',
    }
    setItem(next)
    if (p.image) {
      try {
        setBusy('Produktbild wird geladen …')
        const img = await fetchImage(p.image)
        setSource(img)
        await analyse(img, next)
      } catch (e: any) { setError(e.message); setReady(true) }
      finally { setBusy(null) }
    } else setReady(true)
    if (p.sizes?.length) setLabelInfo([`Größen im Shop: ${p.sizes.join(', ')}`])
  }

  async function onLink() {
    setError(null); setBusy('Produktdaten werden abgerufen …')
    try { await fromProduct(await importProduct(url)) }
    catch (e: any) { setError(e.message) }
    finally { setBusy(null) }
  }

  async function switchCut(how: Cut) {
    if (!source) return
    try {
      setError(null)
      const { blob: b, colors } = await runCut(source, how)
      setItem((it) => ({ ...it, color: colors[0] ?? it.color, colorName: colorName(colors[0] ?? it.color) }))
      void b
    } catch (e: any) { setError('Freistellen fehlgeschlagen: ' + e.message) }
    finally { setBusy(null); setDl(null) }
  }

  async function save() {
    const it = { ...item, name: item.name.trim() || CAT[item.category].label }
    if (cutBlob) { const id = uid(); await db.putImage(id, cutBlob); it.imageId = id }
    if (keepOriginal && source) { const id = uid(); await db.putImage(id, source); it.originalImageId = id }
    await saveItem(it)
    say(it.owned ? 'Im Schrank gespeichert' : 'Als Wunschteil gespeichert')
    go(it.owned ? '/schrank/' + it.id : '/entdecken')
  }

  const modes: { id: Mode; label: string; icon: any; hint: string }[] = [
    { id: 'foto', label: 'Foto', icon: Camera, hint: 'Fotografieren oder aus der Galerie' },
    { id: 'etikett', label: 'Etikett', icon: ScanBarcode, hint: 'Barcode, QR und Pflegeetikett' },
    { id: 'link', label: 'Shop-Link', icon: Link2, hint: 'Produkt aus einem Onlineshop' },
    { id: 'manuell', label: 'Von Hand', icon: PencilLine, hint: 'Alles selbst eintragen' },
  ]

  return (
    <div className="stack" style={{ ['--gap' as any]: '22px' }}>
      <div className="stack" style={{ ['--gap' as any]: '6px' }}>
        <h1 className="h1">{item.owned ? <>Neues Teil <span className="em">für den Schrank</span></> : <>Neues <span className="em">Wunschteil</span></>}</h1>
        <p className="muted">Fotos werden nur auf diesem Gerät verarbeitet und gespeichert.</p>
      </div>
      {!ready && (
        <div className="choice" role="group" aria-label="Wie hinzufügen?">
          {modes.map(({ id, label, icon: I, hint }) => (
            <button key={id} aria-pressed={mode === id} onClick={() => { setMode(id); setError(null); if (id === 'manuell') setReady(true) }}>
              <I size={22} strokeWidth={1.5} /><span>{label}<span className="tiny" style={{ display: 'block', marginTop: 2, fontVariationSettings: "'wght' 450" }}>{hint}</span></span>
            </button>
          ))}
        </div>
      )}

      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={labelRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onLabel(e.target.files?.[0]); e.target.value = '' }} />

      {busy && (
        <div className="panel stack" aria-live="polite">
          <div className="row"><Loader2 size={18} className="spin" /><span className="h3">{busy}</span></div>
          {dl && <><Progress value={dl.p} /><p className="tiny">{dl.stage}: {Math.round(dl.p * 100)} % · nur beim ersten Mal, danach offline verfügbar</p></>}
        </div>
      )}
      {error && <div className="panel flat note" role="alert"><Info size={16} />{error}</div>}

      {!ready && !busy && mode === 'foto' && (
        <div className="drop">
          <Sparkles size={26} strokeWidth={1.4} />
          <p className="h3">Leg das Teil flach auf einen ruhigen Untergrund</p>
          <p className="small muted" style={{ maxWidth: 360 }}>Bett, Boden oder Wand, gutes Licht, das ganze Teil im Bild. Die App stellt frei, erkennt Kategorie, Farbe, Muster, Stil und Material.</p>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={() => camRef.current?.click()}><Camera size={18} />Foto aufnehmen</button>
            <button className="btn ghost" onClick={() => galRef.current?.click()}><Images size={18} />Aus Galerie</button>
          </div>
        </div>
      )}

      {!ready && !busy && mode === 'etikett' && (
        <div className="stack">
          <div className="drop">
            <ScanBarcode size={26} strokeWidth={1.4} />
            <p className="h3">Etikett oder Preisschild fotografieren</p>
            <p className="small muted" style={{ maxWidth: 380 }}>Erkennt Barcodes (EAN), QR-Codes, Materialzusammensetzung, Größe, Marke und Pflegehinweise.</p>
            <button className="btn" onClick={() => labelRef.current?.click()}><Camera size={18} />Etikett aufnehmen</button>
          </div>
          {labelInfo.length > 0 && (
            <div className="panel stack">
              <p className="h3">Gelesen</p>
              <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{labelInfo.map((n, i) => <li key={i}>{n}</li>)}</ul>
              {item.shopUrl && <button className="btn ghost small" onClick={() => { setUrl(item.shopUrl!); setMode('link') }}><Link2 size={16} />Link aus QR-Code öffnen</button>}
              <p className="small muted">Bitte bestätigen: Jetzt noch das Teil selbst fotografieren, die gelesenen Angaben bleiben erhalten.</p>
              <div className="row wrap">
                <button className="btn" onClick={() => camRef.current?.click()}><Camera size={18} />Teil fotografieren</button>
                <button className="btn ghost" onClick={() => setReady(true)}>Ohne Foto weiter</button>
              </div>
            </div>
          )}
        </div>
      )}

      {!ready && !busy && mode === 'link' && (
        <div className="panel stack">
          <Field label="Produktlink aus dem Shop">
            <input className="input" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.zara.com/de/de/…" onKeyDown={(e) => e.key === 'Enter' && onLink()} />
          </Field>
          <button className="btn" disabled={!url.trim()} onClick={onLink}>Produkt übernehmen</button>
          <p className="note"><Info size={15} />Große Shops wie Zara, Zalando und H&M sperren automatische Abrufe. Dort klappt es mit dem Lesezeichen „Zu Lookbook“ (unter Entdecken einrichten) oder per Screenshot.</p>
          <button className="btn ghost" onClick={() => galRef.current?.click()}><Images size={18} />Screenshot hochladen</button>
        </div>
      )}

      {ready && (
        <div className="stack" style={{ ['--gap' as any]: '20px' }}>
          {cutUrl && (
            <div className="stack" style={{ ['--gap' as any]: '10px' }}>
              <div className="preview-cut"><img src={cutUrl} alt="Freigestelltes Kleidungsstück" /></div>
              <div className="row wrap" style={{ justifyContent: 'center' }}>
                <div className="seg" role="group" aria-label="Freistellen">
                  <button aria-pressed={cut === 'ki'} onClick={() => switchCut('ki')}><Wand2 size={13} style={{ verticalAlign: -2 }} /> KI genau</button>
                  <button aria-pressed={cut === 'schnell'} onClick={() => switchCut('schnell')}>Schnell</button>
                  <button aria-pressed={cut === 'original'} onClick={() => switchCut('original')}>Original</button>
                </div>
              </div>
              {recog && (
                <p className="tiny" style={{ textAlign: 'center' }}>
                  Erkannt: {CAT[recog.category[0].id as CategoryId].label} ({Math.round(recog.category[0].p * 100)} %)
                  {recog.category[1] && <>, sonst {CAT[recog.category[1].id as CategoryId].label} ({Math.round(recog.category[1].p * 100)} %)</>}. Alles änderbar.
                </p>
              )}
            </div>
          )}
          {!cutUrl && mode !== 'manuell' && (
            <div className="row wrap">
              <button className="btn ghost" onClick={() => camRef.current?.click()}><Camera size={18} />Foto hinzufügen</button>
              <button className="btn ghost" onClick={() => galRef.current?.click()}><Images size={18} />Aus Galerie</button>
            </div>
          )}
          {mode === 'manuell' && !cutUrl && (
            <div className="row wrap">
              <button className="btn ghost small" onClick={() => camRef.current?.click()}><Camera size={16} />Foto (optional)</button>
              <button className="btn ghost small" onClick={() => galRef.current?.click()}><Images size={16} />Galerie</button>
            </div>
          )}
          {labelInfo.length > 0 && <div className="panel flat small">{labelInfo.join(' · ')}</div>}
          <div className="seg" role="group" aria-label="Besitz">
            <button aria-pressed={item.owned} onClick={() => setItem({ ...item, owned: true })}>Habe ich</button>
            <button aria-pressed={!item.owned} onClick={() => setItem({ ...item, owned: false })}>Wunschteil</button>
          </div>
          <ItemForm item={item} onChange={setItem} extraColors={palette} />
          {source && <Toggle label="Originalfoto zusätzlich behalten" hint="Aus Datenschutzgründen sonst nur das freigestellte Bild" checked={keepOriginal} onChange={setKeepOriginal} />}
          <div className="row save-bar">
            <button className="btn ghost" onClick={() => history.back()}>Abbrechen</button>
            <button className="btn accent grow" onClick={save}><Check size={18} />Speichern</button>
          </div>
        </div>
      )}
    </div>
  )
}
