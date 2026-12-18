import { createStore, get, set, del, entries, clear } from 'idb-keyval'
import type { Avatar, CalendarEntry, Item, Outfit, Profile, Taste } from './types'

// Alles liegt nur auf dem Gerät (IndexedDB). Ausnahme: die KI-Foto-Anprobe (lib/vton.ts) schickt
// nach Zustimmung Personen- und Kleidungsfoto an Hugging Face.
const items = createStore('alma-items', 'items')
const images = createStore('alma-images', 'images')
const outfits = createStore('alma-outfits', 'outfits')
const calendar = createStore('alma-calendar', 'calendar')
const meta = createStore('alma-meta', 'meta')
const vton = createStore('alma-vton', 'vton')  // Looks-Liste (siehe vton.ts)
// Bilder außerhalb der Teile: Abbild und seine zwei Ausgangsfotos (siehe looks.ts)
const EXTRA_IMAGES = ['abbild', 'abbild-gesicht', 'abbild-koerper', 'vton-person']

export const uid = () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))

export const db = {
  async allItems(): Promise<Item[]> { return (await entries<string, Item>(items)).map(([, v]) => v) },
  putItem: (i: Item) => set(i.id, i, items),
  delItem: (id: string) => del(id, items),

  putImage: (id: string, b: Blob) => set(id, b, images),
  getImage: (id: string) => get<Blob>(id, images),
  delImage: (id: string) => del(id, images),

  async allOutfits(): Promise<Outfit[]> { return (await entries<string, Outfit>(outfits)).map(([, v]) => v) },
  putOutfit: (o: Outfit) => set(o.id, o, outfits),
  delOutfit: (id: string) => del(id, outfits),

  async allCalendar(): Promise<CalendarEntry[]> { return (await entries<string, CalendarEntry>(calendar)).map(([, v]) => v) },
  putDay: (c: CalendarEntry) => set(c.date, c, calendar),
  delDay: (date: string) => del(date, calendar),

  getProfile: () => get<Profile>('profile', meta),
  putProfile: (p: Profile) => set('profile', p, meta),
  getAvatar: () => get<Avatar>('avatar', meta),
  putAvatar: (a: Avatar) => set('avatar', a, meta),
  getTaste: () => get<Taste>('taste', meta),
  putTaste: (t: Taste) => set('taste', t, meta),

  async wipe() { await Promise.all([items, images, outfits, calendar, meta].map((s) => clear(s))) },
}

/** Sicherung als eine JSON-Datei (Bilder als Data-URL) */
export async function exportAll(): Promise<Blob> {
  const its = await db.allItems()
  const imgs: Record<string, string> = {}
  for (const it of its) for (const id of [it.imageId, it.originalImageId]) {
    if (!id) continue
    const b = await db.getImage(id)
    if (b) imgs[id] = await blobToDataUrl(b)
  }
  const looks = (await get<{ imageId: string }[]>('looks', vton)) ?? []
  for (const id of [...EXTRA_IMAGES, ...looks.map((l) => l.imageId)]) {
    const b = await db.getImage(id)
    if (b) imgs[id] = await blobToDataUrl(b)
  }
  const data = {
    app: 'alma', name: 'Lookbook', version: 2, looks, exportedAt: new Date().toISOString(),
    items: its, images: imgs, outfits: await db.allOutfits(), calendar: await db.allCalendar(),
    profile: await db.getProfile(), avatar: await db.getAvatar(), taste: await db.getTaste(),
  }
  return new Blob([JSON.stringify(data)], { type: 'application/json' })
}

export async function importAll(file: File) {
  const data = JSON.parse(await file.text())
  if (data.app !== 'alma') throw new Error('Das ist keine Lookbook-Sicherung.')
  for (const [id, url] of Object.entries<string>(data.images ?? {})) await db.putImage(id, await (await fetch(url)).blob())
  for (const i of data.items ?? []) await db.putItem(i)
  for (const o of data.outfits ?? []) await db.putOutfit(o)
  for (const c of data.calendar ?? []) await db.putDay(c)
  if (data.profile) await db.putProfile(data.profile)
  if (data.avatar) await db.putAvatar(data.avatar)
  if (data.taste) await db.putTaste(data.taste)
  if (Array.isArray(data.looks) && data.looks.length) {
    const have = (await get<{ id: string }[]>('looks', vton)) ?? []
    await set('looks', [...data.looks.filter((l: { id: string }) => !have.some((h) => h.id === l.id)), ...have], vton)
  }
}

export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(b) })
}

/** Safari darf IndexedDB sonst nach 7 Tagen ohne Nutzung leeren */
export async function askPersist(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false } catch { return false }
}
