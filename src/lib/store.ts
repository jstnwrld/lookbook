import { create } from 'zustand'
import { useEffect, useState } from 'react'
import { db } from './db'
import { emptyTaste } from './stylist'
import type { Avatar, CalendarEntry, Item, Outfit, Profile, Taste } from './types'

export const defaultAvatar: Avatar = {
  sex: 'weiblich', height: 168, shoulders: 1, bust: 1, waist: 1, hips: 1, legs: 1, weight: 1,
  skin: '#d9a98a', hair: 'lang', hairColor: '#3b2a20', eyes: '#5a4632',
}
export const defaultProfile: Profile = { name: '', favoriteColors: [], avoidColors: [], favoriteBrands: [], styles: [], onboarded: false }

interface State {
  loaded: boolean
  items: Item[]
  outfits: Outfit[]
  calendar: CalendarEntry[]
  profile: Profile
  avatar: Avatar
  taste: Taste
  toast: string | null
  wearing: string[]
  setWearing(ids: string[]): void
  load(): Promise<void>
  saveItem(i: Item): Promise<void>
  removeItem(id: string): Promise<void>
  saveOutfit(o: Outfit): Promise<void>
  removeOutfit(id: string): Promise<void>
  setDay(c: CalendarEntry): Promise<void>
  removeDay(date: string): Promise<void>
  setProfile(p: Profile): Promise<void>
  setAvatar(a: Avatar): Promise<void>
  setTaste(t: Taste): Promise<void>
  say(msg: string): void
}

export const useStore = create<State>((set, get) => ({
  loaded: false, items: [], outfits: [], calendar: [], profile: defaultProfile, avatar: defaultAvatar, taste: emptyTaste(), toast: null, wearing: [],
  setWearing(ids) { set({ wearing: ids }); try { localStorage.setItem('alma-wearing', JSON.stringify(ids)) } catch { /* egal */ } },
  async load() {
    const [items, outfits, calendar, profile, avatar, taste] = await Promise.all([
      db.allItems(), db.allOutfits(), db.allCalendar(), db.getProfile(), db.getAvatar(), db.getTaste(),
    ])
    set({
      loaded: true, items: items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), outfits: outfits.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      wearing: JSON.parse(localStorage.getItem('alma-wearing') ?? '[]').filter((id: string) => items.some((i) => i.id === id)),
      calendar, profile: { ...defaultProfile, ...profile }, avatar: { ...defaultAvatar, ...avatar }, taste: taste ?? emptyTaste(),
    })
  },
  async saveItem(i) {
    i = { ...i, updatedAt: new Date().toISOString() }
    await db.putItem(i)
    const rest = get().items.filter((x) => x.id !== i.id)
    set({ items: [i, ...rest].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) })
  },
  async removeItem(id) {
    const it = get().items.find((x) => x.id === id)
    await db.delItem(id)
    if (it?.imageId) await db.delImage(it.imageId)
    if (it?.originalImageId) await db.delImage(it.originalImageId)
    set({ items: get().items.filter((x) => x.id !== id) })
  },
  async saveOutfit(o) { await db.putOutfit(o); set({ outfits: [o, ...get().outfits.filter((x) => x.id !== o.id)] }) },
  async removeOutfit(id) { await db.delOutfit(id); set({ outfits: get().outfits.filter((x) => x.id !== id) }) },
  async setDay(c) { await db.putDay(c); set({ calendar: [...get().calendar.filter((x) => x.date !== c.date), c] }) },
  async removeDay(date) { await db.delDay(date); set({ calendar: get().calendar.filter((x) => x.date !== date) }) },
  async setProfile(p) { await db.putProfile(p); set({ profile: p }) },
  async setAvatar(a) { await db.putAvatar(a); set({ avatar: a }) },
  async setTaste(t) { await db.putTaste(t); set({ taste: t }) },
  say(msg) { set({ toast: msg }); setTimeout(() => get().toast === msg && set({ toast: null }), 2600) },
}))

const urls = new Map<string, string>()
/** Zwischengespeicherte Bild-URL verwerfen, wenn das Bild unter derselben ID ersetzt wurde */
export function forgetImage(id: string) { const u = urls.get(id); if (u) URL.revokeObjectURL(u); urls.delete(id) }
export async function imageUrl(id?: string) {
  if (!id) return undefined
  if (urls.has(id)) return urls.get(id)
  const b = await db.getImage(id)
  if (!b) return undefined
  const u = URL.createObjectURL(b)
  urls.set(id, u)
  return u
}
export function useImage(id?: string) {
  const [u, setU] = useState<string | undefined>(id ? urls.get(id) : undefined)
  useEffect(() => { let on = true; imageUrl(id).then((x) => on && setU(x)); return () => { on = false } }, [id])
  return u
}

export const isoDate = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}
export function daysSinceWorn(calendar: CalendarEntry[], today = isoDate()) {
  const res: Record<string, number> = {}
  const t = new Date(today).getTime()
  for (const c of calendar) if (c.worn) for (const id of c.itemIds) {
    const d = Math.round((t - new Date(c.date).getTime()) / 86400000)
    if (d >= 0 && (res[id] == null || d < res[id])) res[id] = d
  }
  return res
}
