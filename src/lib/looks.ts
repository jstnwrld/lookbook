// Meine Looks (Prinzip wie Zaras „My Looks“):
// 1. Aus Gesichts- und Ganzkörperfoto entsteht in ChatGPT ein Abbild im Studio-Look.
// 2. Für jeden Look bekommt ChatGPT das Abbild, das Gesichtsfoto und die Kleidungsfotos und ändert nur die Kleidung.
// 3. Zurück in der App setzt kopf.ts das Gesicht aus dem Abbild wieder ein, damit es in allen Looks gleich bleibt.
// Lookbook hat keinen eigenen Bildgenerator: Die Bilder macht die ChatGPT-App der Nutzerin (Übergabe über das Teilen-Menü).
import { CAT } from './categories'
import { db } from './db'
import { onWhite } from './vton'
import type { Item } from './types'

export const ABBILD = 'abbild'
export const ABBILD_FACE = 'abbild-gesicht'
export const ABBILD_BODY = 'abbild-koerper'
const PENDING = 'alma-look-wartet'

export const ABBILD_PROMPT =
  'Erstelle ein fotorealistisches Bild: Bild 1 zeigt das Gesicht, Bild 2 den ganzen Körper derselben Person. ' +
  'Erzeuge daraus einen digitalen Zwilling wie bei Zaras „My Looks“: dieselbe Person mit exakt gleichem Gesicht, gleicher Frisur und gleicher Statur, ' +
  'frontal und gerade stehend, Arme locker neben dem Körper, neutraler Blick in die Kamera, ganzer Körper von Kopf bis Fuß sichtbar. ' +
  'Schlichter Studiohintergrund in hellem Blaugrau, weiches gleichmäßiges Studiolicht, Hochformat 2:3. ' +
  'Kleidung: schlichtes weißes T-Shirt, hellblaue gerade Jeans, weiße Sneaker. Keine Accessoires, kein Text.'

function itemLabel(i: Item) {
  const cat = CAT[i.category].label
  return i.name && i.name.toLowerCase() !== cat.toLowerCase() ? `${cat} („${i.name}“)` : cat
}

export function lookPrompt(items: Item[]) {
  const list = items.map((i, n) => `Bild ${n + 3}: ${itemLabel(i)}`).join('; ')
  const shoes = items.some((i) => CAT[i.category].slot === 'shoes')
  const what = shoes ? 'die Kleidung und die Schuhe' : 'die Kleidung'
  return (
    `Bildbearbeitung, kein neues Bild: Bearbeite Bild 1 und ändere AUSSCHLIESSLICH ${what}. ` +
    `Neue Kleidung, Schnitt, Farbe, Muster und Logos genau wie auf den Produktfotos: ${list}.` +
    (shoes ? '' : ' Die Schuhe passen zum Outfit.') +
    ' Alles andere bleibt exakt wie in Bild 1: Gesicht, Gesichtsausdruck, Lächeln, Augen, Nase, Kopfform, Ohren, Haare, Hals, Hände, Haut, ' +
    'Körperhaltung, Hintergrund, Licht, Bildausschnitt und Größe der Person. Bild 2 ist ein echtes Foto des Gesichts als Referenz, ' +
    'das Gesicht darf sich nicht verändern. Fotorealistisch, gleiches Format wie Bild 1, kein Text.'
  )
}

async function asJpeg(blob: Blob, name: string, maxSide = 1536): Promise<File> {
  const bmp = await createImageBitmap(blob)
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
  const b = await new Promise<Blob>((r, j) => c.toBlob((x) => (x ? r(x) : j(new Error('Bild konnte nicht vorbereitet werden'))), 'image/jpeg', 0.9))
  return new File([b], name, { type: 'image/jpeg' })
}

/** Dateien für das Abbild (vorher vorbereiten, damit der Tipp auf „Teilen“ sofort wirkt) */
export async function abbildFiles(): Promise<File[]> {
  const [f, b] = await Promise.all([db.getImage(ABBILD_FACE), db.getImage(ABBILD_BODY)])
  if (!f || !b) throw new Error('Bitte zuerst ein Gesichts- und ein Ganzkörperfoto wählen.')
  return [await asJpeg(f, '1-gesicht.jpg'), await asJpeg(b, '2-koerper.jpg')]
}

/** Dateien für einen Look: Abbild, Gesichtsfoto, dann jedes Teil auf Weiß */
export async function lookFiles(items: Item[]): Promise<File[]> {
  const [a, f] = await Promise.all([db.getImage(ABBILD), db.getImage(ABBILD_FACE)])
  if (!a) throw new Error('Bitte zuerst dein Abbild erstellen.')
  const files = [await asJpeg(a, '1-abbild.jpg')]
  if (f) files.push(await asJpeg(f, '2-gesicht.jpg'))
  for (const [n, i] of items.entries()) {
    const img = (i.originalImageId && (await db.getImage(i.originalImageId))) || (i.imageId && (await db.getImage(i.imageId)))
    if (!img) throw new Error(`Für „${i.name}“ fehlt ein Foto.`)
    files.push(await asJpeg(await onWhite(img), `${n + 3}-${CAT[i.category].label.toLowerCase().replace(/[^a-zäöüß]+/g, '-')}.jpg`))
  }
  return files
}

/** Bilder + Auftrag an ChatGPT übergeben. Muss direkt im Tipp aufgerufen werden (Safari verlangt einen frischen Tipp). */
export function handOff(files: File[], text: string): Promise<'geteilt' | 'abgebrochen' | 'nicht-moeglich'> {
  // Auftrag zusätzlich in die Zwischenablage: Manche Apps übernehmen beim Teilen nur die Bilder.
  navigator.clipboard?.writeText(text).catch(() => {})
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (!nav.share || !nav.canShare?.({ files })) return Promise.resolve('nicht-moeglich')
  return nav.share({ files, text }).then(() => 'geteilt' as const, (e) => ((e as Error).name === 'AbortError' ? 'abgebrochen' : 'nicht-moeglich'))
}

/** Bild aus der Zwischenablage (in ChatGPT: Bild gedrückt halten → Kopieren) */
export async function pasteImage(): Promise<Blob | null> {
  const cb = navigator.clipboard as Clipboard & { read?: () => Promise<ClipboardItem[]> }
  if (!cb?.read) return null
  for (const it of await cb.read()) {
    const t = it.types.find((x) => x.startsWith('image/'))
    if (t) return it.getType(t)
  }
  return null
}

export interface Pending { kind: 'abbild' | 'look'; itemIds: string[]; at: string }
export const pending = {
  get(): Pending | null { try { return JSON.parse(localStorage.getItem(PENDING) ?? 'null') } catch { return null } },
  set(p: Pending | null) { try { if (p) localStorage.setItem(PENDING, JSON.stringify(p)); else localStorage.removeItem(PENDING) } catch { /* egal */ } },
}
