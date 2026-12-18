// KI-Foto-Anprobe: zieht Kleidungsstücke aus dem Schrank auf ein Foto der Person.
// Läuft NICHT auf dem Gerät: Person- und Kleidungsfoto gehen an freie Hugging-Face-Spaces
// (IDM-VTON für Oberteile, OOTDiffusion bzw. Leffa für Hosen, Röcke und Kleider). Nur nach Zustimmung.
import { get, set, del, createStore } from 'idb-keyval'
import { CAT } from './categories'
import { db, uid } from './db'
import type { Item } from './types'

const store = createStore('alma-vton', 'vton')

export interface VtonSettings { consent: boolean; token?: string }
export interface Look { id: string; imageId: string; itemIds: string[]; createdAt: string; source?: 'chatgpt' | 'ki'; faceKept?: boolean }

export const PERSON_IMAGE = 'vton-person'

export const vtonDb = {
  getSettings: async (): Promise<VtonSettings> => (await get<VtonSettings>('settings', store)) ?? { consent: false },
  putSettings: (s: VtonSettings) => set('settings', s, store),
  getLooks: async (): Promise<Look[]> => (await get<Look[]>('looks', store)) ?? [],
  putLooks: (l: Look[]) => set('looks', l, store),
  async wipe() { await del('settings', store); await del('looks', store) },
}

export type Kind = 'upper' | 'lower' | 'dress'

/** Welche Teile die KI-Anprobe kann. Schuhe, Taschen und Accessoires nicht. */
export function kindOf(item: Item): Kind | null {
  const slot = CAT[item.category].slot
  if (slot === 'top' || slot === 'outer') return 'upper'
  if (slot === 'bottom') return 'lower'
  if (slot === 'onepiece') return 'dress'
  return null
}

/** Reihenfolge wie beim Anziehen: erst unten, dann Kleid, dann Oberteil, Jacke zuletzt */
export function plan(items: Item[]): Item[] {
  const by = (k: Kind) => items.filter((i) => kindOf(i) === k)
  const dress = by('dress')[0]
  const tops = by('upper').sort((a, b) => (CAT[a.category].slot === 'outer' ? 1 : 0) - (CAT[b.category].slot === 'outer' ? 1 : 0))
  return dress ? [dress, ...tops.filter((t) => CAT[t.category].slot === 'outer')] : [...by('lower').slice(0, 1), ...tops]
}

export class VtonError extends Error {}

/** Bild auf weißen Grund im Format 3:4 setzen (so erwarten es die Modelle) */
export async function onWhite(blob: Blob, w = 768, h = 1024): Promise<Blob> {
  const bmp = await createImageBitmap(blob)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h)
  const s = Math.min(w / bmp.width, h / bmp.height) * 0.92
  const dw = bmp.width * s, dh = bmp.height * s
  g.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh)
  bmp.close()
  return await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.92))
}

/** Personenfoto: auf 3:4 bringen, ohne die Person zu verzerren (Ränder hell auffüllen) */
async function personFrame(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob)
  const w = 768, h = 1024
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = '#f2f0ec'; g.fillRect(0, 0, w, h)
  const s = Math.min(w / bmp.width, h / bmp.height)
  const dw = bmp.width * s, dh = bmp.height * s
  g.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh)
  bmp.close()
  return await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.92))
}

function explain(e: unknown): VtonError {
  const msg = String((e as any)?.message ?? (e as any)?.title ?? e ?? '')
  if (/quota/i.test(msg)) {
    const t = /in (\d+):(\d+):(\d+)/.exec(msg)
    const h = t ? +t[1] : 0, m = t ? +t[2] : 0
    const when = !t ? '' : h > 0 ? ` Wieder frei in ca. ${h} Std.` : m > 0 ? ` Wieder frei in ca. ${m} Min.` : ' Versuch es in ein paar Minuten noch einmal.'
    return new VtonError(`Das kostenlose Tageskontingent für die KI ist aufgebraucht.${when} Mit einem eigenen kostenlosen Hugging-Face-Schlüssel (Profil → KI-Anprobe) gibt es mehr.`)
  }
  if (/too many|queue|busy|overloaded/i.test(msg)) return new VtonError('Der KI-Dienst ist gerade voll. Probier es in ein paar Minuten noch einmal.')
  if (/token|unauthor|401|403/i.test(msg)) return new VtonError('Der Hugging-Face-Schlüssel wird nicht angenommen. Prüf ihn im Profil.')
  if (/fetch|network|load failed|connect/i.test(msg)) return new VtonError('Der KI-Dienst ist gerade nicht erreichbar. Prüf die Verbindung oder versuch es später.')
  return new VtonError('Die KI-Anprobe hat nicht geklappt' + (msg ? `: ${msg.slice(0, 140)}` : '.'))
}

async function connect(space: string, token?: string) {
  const { Client } = await import('@gradio/client')
  return Client.connect(space, token ? { token: token as `hf_${string}` } : undefined)
}

async function fetchResult(data: any): Promise<Blob> {
  const f = Array.isArray(data) ? data[0] : data
  const url = f?.url ?? f?.path
  if (!url) throw new VtonError('Der KI-Dienst hat kein Bild zurückgegeben.')
  const r = await fetch(url)
  if (!r.ok) throw new VtonError('Das Ergebnisbild konnte nicht geladen werden.')
  return r.blob()
}

async function step(person: Blob, garment: Blob, item: Item, kind: Kind, token?: string): Promise<Blob> {
  const { handle_file } = await import('@gradio/client')
  if (kind === 'upper') {
    const c = await connect('yisol/IDM-VTON', token)
    const r = await c.predict('/tryon', [
      { background: handle_file(person), layers: [], composite: null },
      handle_file(garment), item.name || CAT[item.category].label, true, true, 30, 42,
    ])
    return fetchResult(r.data)
  }
  // Hosen, Röcke, Kleider: zuerst OOTDiffusion (fordert 90 s GPU an, passt ins Kontingent ohne Konto),
  // bei anderem Fehler als dem Kontingent Leffa (fordert mehr an, braucht meist einen Schlüssel)
  try {
    const c = await connect('levihsu/OOTDiffusion', token)
    const r = await c.predict('/process_dc', [handle_file(person), handle_file(garment), kind === 'lower' ? 'Lower-body' : 'Dress', 1, 20, 2, 42])
    const g = r.data as any
    return await fetchResult(g?.[0]?.[0]?.image ?? g?.[0]?.[0] ?? g?.[0])
  } catch (e) {
    if (/quota/i.test(String((e as any)?.message ?? e))) throw e
    const c = await connect('franciszzj/Leffa', token)
    const r = await c.predict('/leffa_predict_vt', [
      handle_file(person), handle_file(garment), false, 30, 2.5, 42, 'dress_code', kind === 'lower' ? 'lower_body' : 'dresses', false,
    ])
    return fetchResult(r.data)
  }
}

/**
 * Zieht die Teile nacheinander an. Jedes Ergebnis ist das Personenbild für den nächsten Schritt.
 * onStep meldet Fortschritt für die Anzeige.
 */
export async function tryOnPhoto(items: Item[], onStep: (text: string) => void): Promise<{ blob: Blob; used: Item[]; skipped: Item[]; note?: string }> {
  const settings = await vtonDb.getSettings()
  if (!settings.consent) throw new VtonError('Bitte zuerst im Profil der KI-Anprobe zustimmen.')
  const photo = await db.getImage(PERSON_IMAGE)
  if (!photo) throw new VtonError('Bitte zuerst im Profil ein Ganzkörperfoto für die KI-Anprobe hinterlegen.')
  const order = plan(items)
  const skipped = items.filter((i) => !order.includes(i))
  if (!order.length) throw new VtonError('Die KI-Anprobe kann Oberteile, Jacken, Hosen, Röcke und Kleider. Zieh mindestens eins davon an.')
  let person = await personFrame(photo)
  const used: Item[] = []
  let firstError: VtonError | null = null
  for (const [n, item] of order.entries()) {
    const kind = kindOf(item)!
    onStep(`${n + 1}/${order.length}: ${item.name} wird angezogen … (ca. 30 s)`)
    const img = item.imageId ? await db.getImage(item.imageId) : undefined
    if (!img) { skipped.push(item); continue }
    try {
      person = await step(person, await onWhite(img), item, kind, settings.token?.trim() || undefined)
      used.push(item)
    } catch (e) {
      // Ein Teil scheitert (z. B. Kontingent für Hosen): die übrigen trotzdem anziehen
      firstError ??= e instanceof VtonError ? e : explain(e)
      skipped.push(item)
    }
  }
  if (!used.length) throw firstError ?? new VtonError('Für diese Teile fehlen Fotos.')
  return { blob: person, used, skipped, note: firstError?.message }
}

export async function saveLook(blob: Blob, itemIds: string[], extra: Partial<Look> = {}): Promise<Look> {
  const look: Look = { id: uid(), imageId: 'look-' + uid(), itemIds, createdAt: new Date().toISOString(), ...extra }
  await db.putImage(look.imageId, blob)
  await vtonDb.putLooks([look, ...(await vtonDb.getLooks())])
  return look
}

export async function deleteLook(id: string) {
  const looks = await vtonDb.getLooks()
  const l = looks.find((x) => x.id === id)
  if (l) await db.delImage(l.imageId)
  await vtonDb.putLooks(looks.filter((x) => x.id !== id))
}
