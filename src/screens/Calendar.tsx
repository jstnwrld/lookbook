import { useMemo, useState } from 'react'
import { CalendarCheck, ChevronLeft, ChevronRight, Heart, PersonStanding, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { CAT, currentSeason } from '../lib/categories'
import { daysSinceWorn, isoDate, useStore } from '../lib/store'
import { generate, missingForOutfit } from '../lib/stylist'
import type { CalendarEntry, Item, Occasion } from '../lib/types'
import { forecast } from '../lib/weather'
import { Chip, Field, ItemImage, OutfitBoard, Sheet, fmtDate, go } from '../ui/kit'

const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return isoDate(d) }
const monday = (iso: string) => { const d = new Date(iso + 'T12:00'); const wd = (d.getDay() + 6) % 7; return addDays(iso, -wd) }

function Mini({ items }: { items: Item[] }) {
  const pick = items.filter((i) => ['top', 'onepiece', 'outer', 'bottom'].includes(CAT[i.category].slot)).slice(0, 2)
  return <div className="mini">{pick.map((i) => <ItemImage key={i.id} item={i} size={14} />)}</div>
}

export default function Calendar() {
  const { items, calendar, outfits, setDay, removeDay, profile, taste, saveItem, say } = useStore()
  const today = isoDate()
  const [start, setStart] = useState(monday(today))
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const byDate = useMemo(() => Object.fromEntries(calendar.map((c) => [c.date, c])), [calendar])
  const itemsOf = (c?: CalendarEntry) => (c?.itemIds ?? []).map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[]
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const history = calendar.filter((c) => c.worn && c.date <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14)
  const favs = outfits.filter((o) => o.favorite)

  async function planWeek() {
    if (missingForOutfit(items)) { say(missingForOutfit(items)!); return }
    setBusy(true)
    try {
      const used: string[] = []
      const sigs = new Set<string>()
      let planned = 0, repeats = 0
      for (let i = 0; i < 7; i++) {
        const date = addDays(today, i)
        if (byDate[date]?.itemIds.length) continue
        let temp: number | undefined
        if (profile.lat != null && profile.lon != null) temp = await forecast(profile.lat, profile.lon, i).then((w) => w.temp).catch(() => undefined)
        const wd = new Date(date + 'T12:00').getDay()
        const look: Occasion = wd === 0 || wd === 6 ? 'alltag' : 'businesscasual'
        const recent = daysSinceWorn(calendar, date)
        const s = generate(items, { look, temp, season: currentSeason(new Date(date)), recentlyWorn: recent, exclude: used, favoriteColors: profile.favoriteColors, avoidColors: profile.avoidColors }, taste, 1, Math.random())[0]
          ?? generate(items, { look, temp, recentlyWorn: recent }, taste, 1, Math.random())[0]
        if (!s) continue
        s.items.filter((x) => ['top', 'bottom', 'onepiece'].includes(CAT[x.category].slot)).forEach((x) => used.push(x.id))
        // nur im Kalender eintragen – gespeicherte Outfits bleiben für bewusst gemerkte Looks
        await setDay({ date, itemIds: s.items.map((x) => x.id), worn: false })
        planned++
        if (sigs.has(s.signature)) repeats++
        sigs.add(s.signature)
        if (used.length > items.filter((x) => x.owned).length * 0.6) used.splice(0, used.length - 4)
      }
      say(!planned ? 'Die Woche ist schon geplant' : `${planned} ${planned === 1 ? 'Tag' : 'Tage'} geplant` + (repeats ? ` – ${repeats}× dasselbe Outfit, mehr Teile bringen mehr Abwechslung` : ', jeder Tag anders'))
    } finally { setBusy(false) }
  }

  return (
    <div className="stack" style={{ ['--gap' as any]: '22px' }}>
      <div className="spread">
        <h1 className="h1">Kalender</h1>
        <button className="btn small" disabled={busy} onClick={planWeek}><Wand2 size={16} />{busy ? 'Plane …' : 'Woche planen'}</button>
      </div>
      <div className="spread">
        <button className="icon-btn line" onClick={() => setStart(addDays(start, -7))} aria-label="Vorige Woche"><ChevronLeft size={18} /></button>
        <p className="h3">{fmtDate(week[0], { day: 'numeric', month: 'long' })} – {fmtDate(week[6], { day: 'numeric', month: 'long' })}</p>
        <button className="icon-btn line" onClick={() => setStart(addDays(start, 7))} aria-label="Nächste Woche"><ChevronRight size={18} /></button>
      </div>
      <div className="week">
        {week.map((d) => {
          const e = byDate[d]
          return (
            <button key={d} className="day" aria-current={d === today ? 'date' : undefined} onClick={() => setOpen(d)} aria-label={fmtDate(d)}>
              <span className="dn">{fmtDate(d, { weekday: 'short' }).replace('.', '')}</span>
              <span className="dd num">{new Date(d + 'T12:00').getDate()}</span>
              {e?.itemIds.length ? <Mini items={itemsOf(e)} /> : <span className="tiny">—</span>}
              {e?.worn && <CalendarCheck size={13} color="var(--ok)" aria-label="getragen" />}
            </button>
          )
        })}
      </div>
      {<TomorrowHint date={addDays(today, 1)} has={!!byDate[addDays(today, 1)]?.itemIds.length} onOpen={() => setOpen(addDays(today, 1))} />}

      <section>
        <div className="section-head"><h2 className="h2">Gespeicherte Outfits</h2></div>
        {favs.length === 0 ? <p className="muted small">Mit ♥ im Stylisten oder „Outfit speichern“ in der Anprobe landen Outfits hier.</p> : (
          <div className="scroller">
            {favs.map((o) => {
              const its = o.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[]
              return <button key={o.id} style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => { useStore.getState().setWearing(its.map((i) => i.id)); go('/anprobe') }}>
                <OutfitBoard items={its} /><p className="small" style={{ marginTop: 6, fontVariationSettings: "'wght' 600" }}>{o.name}</p>
              </button>
            })}
          </div>
        )}
      </section>

      <section>
        <div className="section-head"><h2 className="h2">Zuletzt getragen</h2></div>
        {history.length === 0 ? <p className="muted small">Noch nichts eingetragen. Tipp im Tag auf „Getragen“.</p> : (
          <div className="stack" style={{ ['--gap' as any]: '8px' }}>
            {history.map((c) => (
              <button key={c.date} className="wear-row" style={{ textAlign: 'left' }} onClick={() => setOpen(c.date)}>
                <span className="small num" style={{ width: 92, flex: 'none' }}>{fmtDate(c.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span className="small muted grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{itemsOf(c).map((i) => i.name).join(', ')}</span>
              </button>
            ))}
          </div>
        )}
      </section>
      {open && <DaySheet date={open} entry={byDate[open]} onClose={() => setOpen(null)} itemsOf={itemsOf}
        onSave={async (e) => { await setDay(e) }} onRemove={async () => { await removeDay(open); setOpen(null) }}
        onWorn={async (e) => { await setDay({ ...e, worn: true }); for (const i of itemsOf(e).filter((x) => x.owned)) await saveItem({ ...i, wearCount: i.wearCount + 1, lastWorn: e.date }); say('Als getragen eingetragen') }} />}
    </div>
  )
}


function TomorrowHint({ date, has, onOpen }: { date: string; has: boolean; onOpen: () => void }) {
  return (
    <div className="panel spread">
      <div><p className="h3">Morgen, {fmtDate(date, { weekday: 'long' })}</p><p className="small muted">{has ? 'Outfit steht schon fest.' : 'Noch kein Outfit geplant.'}</p></div>
      <button className="btn small ghost" onClick={onOpen}>{has ? 'Ansehen' : 'Festlegen'}</button>
    </div>
  )
}

function DaySheet({ date, entry, onClose, onSave, onRemove, onWorn, itemsOf }: {
  date: string; entry?: CalendarEntry; onClose: () => void; onSave: (e: CalendarEntry) => Promise<void>; onRemove: () => Promise<void>; onWorn: (e: CalendarEntry) => Promise<void>; itemsOf: (c?: CalendarEntry) => Item[]
}) {
  const { items, outfits, wearing, setWearing, profile, taste, calendar, say } = useStore()
  const [e, setE] = useState<CalendarEntry>(entry ?? { date, itemIds: [], worn: false })
  const [look, setLook] = useState<Occasion>('alltag')
  const its = itemsOf(e)
  const offset = Math.round((new Date(date + 'T12:00').getTime() - new Date(isoDate() + 'T12:00').getTime()) / 86400000)

  async function suggest() {
    let temp: number | undefined
    if (offset >= 0 && offset < 8 && profile.lat != null && profile.lon != null) temp = await forecast(profile.lat, profile.lon, offset).then((w) => w.temp).catch(() => undefined)
    const s = generate(items, { look, temp, season: currentSeason(new Date(date)), recentlyWorn: daysSinceWorn(calendar, date), favoriteColors: profile.favoriteColors, avoidColors: profile.avoidColors }, taste, 3, Math.random())
      .find((x) => x.items.map((i) => i.id).sort().join() !== e.itemIds.slice().sort().join())
    if (!s) { say(missingForOutfit(items) ?? 'Keine passende Kombination gefunden'); return }
    const next = { ...e, itemIds: s.items.map((i) => i.id), note: s.reason }
    setE(next); await onSave(next)
  }
  const set = async (ids: string[], outfitId?: string) => { const n = { ...e, itemIds: ids, outfitId }; setE(n); await onSave(n) }

  return (
    <Sheet title={fmtDate(date)} onClose={onClose}>
      <div className="stack" style={{ ['--gap' as any]: '18px' }}>
        {its.length > 0 ? <OutfitBoard items={its} style={{ maxWidth: 320, margin: '0 auto', width: '100%' }} /> : <p className="muted small">Für diesen Tag ist noch nichts geplant.</p>}
        {e.note && <p className="small muted">{e.note}</p>}
        <div className="field"><span>Vorschlag für</span>
          <div className="chips">{(['alltag', 'buero', 'businesscasual', 'date', 'party', 'sport', 'elegant', 'urlaub'] as Occasion[]).map((o) => <Chip key={o} on={look === o} onClick={() => setLook(o)}>{{ alltag: 'Alltag', buero: 'Büro', businesscasual: 'Business Casual', date: 'Date', party: 'Party', sport: 'Sport', elegant: 'Elegant', urlaub: 'Urlaub' }[o as string]}</Chip>)}</div>
        </div>
        <div className="grid2">
          <button className="btn" onClick={suggest}><Sparkles size={17} />{its.length ? 'Anderer Vorschlag' : 'Vorschlagen'}</button>
          <button className="btn ghost" disabled={!wearing.length} onClick={() => set(wearing)}><PersonStanding size={17} />Aus Anprobe</button>
        </div>
        {outfits.length > 0 && (
          <Field label="Gespeichertes Outfit wählen">
            <select className="select" value={e.outfitId ?? ''} onChange={(ev) => { const o = outfits.find((x) => x.id === ev.target.value); if (o) set(o.itemIds, o.id) }}>
              <option value="">–</option>
              {outfits.map((o) => <option key={o.id} value={o.id}>{o.favorite ? '♥ ' : ''}{o.name}</option>)}
            </select>
          </Field>
        )}
        {its.length > 0 && (
          <div className="row wrap">
            <button className="btn ghost small" onClick={() => { setWearing(its.map((i) => i.id)); go('/anprobe') }}><PersonStanding size={16} />Anprobieren</button>
            {!e.worn && date <= isoDate() && <button className="btn ghost small" onClick={async () => { await onWorn(e); setE({ ...e, worn: true }) }}><CalendarCheck size={16} />Getragen</button>}
            {e.worn && <span className="tag" style={{ color: 'var(--ok)' }}><Heart size={12} style={{ marginRight: 4 }} />getragen</span>}
            <button className="btn danger small" onClick={onRemove}><Trash2 size={16} />Entfernen</button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
