import { useEffect, useMemo, useState } from 'react'
import { CalendarPlus, CloudSun, Heart, Info, PersonStanding, RefreshCw, Send, Sparkles, X } from 'lucide-react'
import { CAT, LOOKS, currentSeason } from '../lib/categories'
import { uid } from '../lib/db'
import { daysSinceWorn, isoDate, useStore } from '../lib/store'
import { generate, learn, missingForOutfit, parseTweak, type StyleRequest, type Suggestion } from '../lib/stylist'
import type { Occasion, Slot, StyleTag } from '../lib/types'
import { forecast, type Weather } from '../lib/weather'
import { Chip, Field, OutfitBoard, Sheet, Toggle, go, useRoute } from '../ui/kit'

const TWEAKS = ['Tausche nur die Schuhe', 'Mach es eleganter', 'Andere Jacke', 'Wärmer', 'Sportlicher', 'Dezenter', 'Farbiger']

export function useWeather(dayOffset = 0) {
  const { profile } = useStore()
  const [w, setW] = useState<Weather | null>(null)
  useEffect(() => {
    if (profile.lat == null || profile.lon == null) { setW(null); return }
    forecast(profile.lat, profile.lon, dayOffset).then((x) => setW({ ...x, place: profile.city })).catch(() => setW(null))
  }, [profile.lat, profile.lon, dayOffset])
  return w
}

export default function Stylist() {
  const { items, taste, setTaste, profile, saveOutfit, setWearing, calendar, setDay, say } = useStore()
  const [look, setLook] = useState<Occasion | StyleTag>('alltag')
  const [day, setDayOffset] = useState(0)
  const weather = useWeather(day)
  const [useW, setUseW] = useState(true)
  const [manualTemp, setManualTemp] = useState(15)
  const [mood, setMood] = useState('')
  const { query } = useRoute()
  const [wish, setWish] = useState(query.get('wunsch') === '1')
  const [res, setRes] = useState<Suggestion[] | null>(null)
  const [tweakFor, setTweakFor] = useState<number | null>(null)
  const [tweak, setTweak] = useState('')
  const [planFor, setPlanFor] = useState<Suggestion | null>(null)
  const missing = missingForOutfit(items)
  const hasWish = items.some((i) => !i.owned)

  const req = useMemo<StyleRequest>(() => {
    const extra = mood ? parseTweak(mood, []) : {}
    const { keepExceptSlots: _k, note: _n, exclude: _e, ...rest } = extra as ReturnType<typeof parseTweak>
    void _k; void _n; void _e
    return {
      ...rest, look, season: currentSeason(), includeWishlist: wish,
      temp: useW ? (weather?.temp ?? manualTemp) : undefined, rain: weather?.rain,
      favoriteColors: profile.favoriteColors, avoidColors: profile.avoidColors, favoriteBrands: profile.favoriteBrands,
      recentlyWorn: daysSinceWorn(calendar), mood,
    }
  }, [look, wish, useW, weather, manualTemp, profile, calendar, mood])

  const run = () => {
    setRes(generate(items, req, taste, 4)); setTweakFor(null)
    requestAnimationFrame(() => document.getElementById('vorschlaege')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }))
  }

  async function like(s: Suggestion) {
    await setTaste(learn(taste, s.items, 1, String(look)))
    await saveOutfit({ id: uid(), name: `${LOOKS.find((l) => l.id === look)?.label} · ${new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`, itemIds: s.items.map((i) => i.id), createdAt: new Date().toISOString(), source: 'stylist', reason: s.reason, favorite: true, occasion: look as Occasion })
    say('Gespeichert – der Stylist merkt sich deinen Geschmack')
  }
  async function reject(idx: number) {
    const s = res![idx]
    await setTaste(learn(taste, s.items, -1, String(look)))
    const next = res!.filter((_, i) => i !== idx)
    const more = generate(items, req, learn(taste, s.items, -1), 6, Math.random()).find((x) => !next.some((n) => n.signature === x.signature))
    setRes(more ? [...next, more] : next)
    say('Verstanden, so etwas kommt seltener')
  }
  function applyTweak(idx: number, text: string) {
    const cur = res![idx]
    const p = parseTweak(text, cur.items)
    if (!p.note) { say('Das habe ich nicht verstanden. Probier z. B. „tausche nur die Schuhe“.'); return }
    const locked: Partial<Record<Slot, string>> = {}
    if (p.keepExceptSlots) for (const it of cur.items) { const sl = CAT[it.category].slot; if (!p.keepExceptSlots.includes(sl)) locked[sl] = it.id }
    const { keepExceptSlots: _k, note, ...rest } = p
    void _k
    // „Tausche X“: X muss im neuen Outfit wieder vorkommen, aber als anderes Teil – sonst gibt es keine echte Alternative
    const swapSlots = (p.keepExceptSlots ?? []).filter((sl) => cur.items.some((it) => CAT[it.category].slot === sl))
    const isSwap = (x: Suggestion) => swapSlots.every((sl) => {
      const before = cur.items.find((it) => CAT[it.category].slot === sl)
      const after = x.items.find((it) => CAT[it.category].slot === sl)
      return !!after && after.id !== before?.id
    })
    const out = generate(items, { ...req, ...rest, locked, exclude: [...(rest.exclude ?? [])] }, taste, 8, Math.random())
      .find((x) => x.signature !== cur.signature && isSwap(x))
    if (!out) { say(swapSlots.length ? 'Dafür gibt es im Schrank noch keine Alternative – das Outfit bleibt.' : 'Dafür fehlt im Schrank gerade eine Alternative'); return }
    const copy = [...res!]; copy[idx] = { ...out, reason: `${note.charAt(0).toUpperCase() + note.slice(1)}. ${out.reason}` }
    setRes(copy); setTweakFor(null); setTweak('')
  }

  return (
    <div className="stack" style={{ ['--gap' as any]: '22px' }}>
      <div className="stack" style={{ ['--gap' as any]: '6px' }}>
        <h1 className="h1">Dein <span className="em">Stylist</span></h1>
        <p className="muted">Stellt Outfits nur aus Teilen zusammen, die du wirklich hast, nach Farbe, Anlass, Wetter und deinem Geschmack.</p>
      </div>
      <div className="field"><span>Anlass oder Stil</span>
        <div className="chips">{LOOKS.map((l) => <Chip key={l.id} on={look === l.id} onClick={() => setLook(l.id)}>{l.label}</Chip>)}</div>
      </div>
      <div className="panel stack" style={{ ['--gap' as any]: '6px' }}>
        <div className="spread">
          <div className="seg"><button aria-pressed={day === 0} onClick={() => setDayOffset(0)}>Heute</button><button aria-pressed={day === 1} onClick={() => setDayOffset(1)}>Morgen</button></div>
          {weather ? <span className="weather"><CloudSun size={16} /> <span className="num">{Math.round(weather.temp)} °C</span> · {weather.label}{weather.rain > 40 ? ` · ${weather.rain} % Regen` : ''}</span>
            : <button className="link" onClick={() => go('/profil')}>Ort für Wetter eintragen</button>}
        </div>
        <Toggle label="Wetter berücksichtigen" checked={useW} onChange={setUseW} />
        {useW && !weather && (
          <Field label={`Temperatur · ${manualTemp} °C`}><input className="range" type="range" min={-10} max={35} value={manualTemp} onChange={(e) => setManualTemp(+e.target.value)} /></Field>
        )}
        {hasWish && <Toggle label="Wunschteile einbeziehen" hint="Kombiniert Shop-Teile mit deinem Schrank" checked={wish} onChange={setWish} />}
      </div>
      <Field label="Gewünschte Wirkung (optional)">
        <input className="input" value={mood} onChange={(e) => setMood(e.target.value)} placeholder="z. B. elegant, dezent, mit Rot, sportlich …" />
      </Field>
      {missing ? (
        <div className="panel flat note"><Info size={16} /><span>{missing} <button className="link" onClick={() => go('/neu')}>Teil hinzufügen</button></span></div>
      ) : (
        <button className="btn accent block" onClick={run}><Sparkles size={18} />{res ? 'Neue Vorschläge' : 'Outfits erstellen'}</button>
      )}

      {res && res.length === 0 && <div className="panel flat note"><Info size={16} />Mit diesen Vorgaben findet sich nichts. Probier einen anderen Anlass oder füge mehr Teile hinzu.</div>}
      {res && res.length > 0 && (
        <div className="stack" id="vorschlaege" style={{ ['--gap' as any]: '18px', scrollMarginTop: 16 }}>
          {res.map((s, idx) => (
            <article key={s.signature} className="suggest">
              <div className="today" style={{ gap: 14 }}>
                <OutfitBoard items={s.items} />
                <div className="stack" style={{ ['--gap' as any]: '12px' }}>
                  <div className="row wrap">
                    <span className="tag accent">{s.target.label}</span>
                    {s.items.some((i) => !i.owned) && <span className="tag wish">mit Wunschteil</span>}
                  </div>
                  <p className="small" style={{ lineHeight: 1.55 }}>{s.reason}</p>
                  <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                    {s.items.map((i) => <li key={i.id}>{i.name}{!i.owned ? ' (Wunsch)' : ''}</li>)}
                  </ul>
                  <div className="row wrap">
                    <button className="btn small" onClick={() => { setWearing(s.items.map((i) => i.id)); go('/anprobe') }}><PersonStanding size={16} />Anprobieren</button>
                    <button className="icon-btn line" onClick={() => like(s)} aria-label="Gefällt mir, speichern"><Heart size={18} /></button>
                    <button className="icon-btn line" onClick={() => setPlanFor(s)} aria-label="Im Kalender planen"><CalendarPlus size={18} /></button>
                    <button className="icon-btn line" onClick={() => reject(idx)} aria-label="Passt nicht"><X size={18} /></button>
                    <button className="icon-btn line" onClick={() => { setTweakFor(tweakFor === idx ? null : idx); setTweak('') }} aria-label="Ändern"><RefreshCw size={17} /></button>
                  </div>
                </div>
              </div>
              {tweakFor === idx && (
                <div className="stack" style={{ ['--gap' as any]: '10px' }}>
                  <div className="row">
                    <input className="input grow" autoFocus value={tweak} onChange={(e) => setTweak(e.target.value)} placeholder="Was soll anders sein?" onKeyDown={(e) => e.key === 'Enter' && applyTweak(idx, tweak)} />
                    <button className="icon-btn on" onClick={() => applyTweak(idx, tweak)} aria-label="Ändern"><Send size={17} /></button>
                  </div>
                  <div className="chips">{TWEAKS.map((t) => <Chip key={t} onClick={() => applyTweak(idx, t)}>{t}</Chip>)}</div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {planFor && <PlanSheet s={planFor} onClose={() => setPlanFor(null)} onPlan={async (date) => {
        const o = { id: uid(), name: `Geplant für ${new Date(date).toLocaleDateString('de-DE')}`, itemIds: planFor.items.map((i) => i.id), createdAt: new Date().toISOString(), source: 'stylist' as const, reason: planFor.reason }
        await saveOutfit(o)
        await setDay({ date, outfitId: o.id, itemIds: o.itemIds, worn: false })
        setPlanFor(null); say('Im Kalender eingeplant')
      }} />}
    </div>
  )
}

function PlanSheet({ s, onClose, onPlan }: { s: Suggestion; onClose: () => void; onPlan: (date: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return isoDate(d) })
  void s
  return (
    <Sheet title="Wann tragen?" onClose={onClose}>
      <div className="stack" style={{ ['--gap' as any]: '8px' }}>
        {days.map((d, i) => <button key={d} className="btn ghost block" onClick={() => onPlan(d)}>{i === 0 ? 'Heute' : i === 1 ? 'Morgen' : new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</button>)}
      </div>
    </Sheet>
  )
}
