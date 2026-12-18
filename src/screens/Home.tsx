import { useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, Camera, CloudSun, Link2, PersonStanding, RefreshCw, Check } from 'lucide-react'
import { currentSeason } from '../lib/categories'
import { daysSinceWorn, isoDate, useStore } from '../lib/store'
import { generate, missingForOutfit } from '../lib/stylist'
import type { Item } from '../lib/types'
import { ItemCard, OutfitBoard, fmtDate, go } from '../ui/kit'
import { useWeather } from './Stylist'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Hallo' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend'
}

export default function HomeScreen() {
  const { items, outfits, calendar, profile, taste, setWearing, setDay, saveItem, say, avatar } = useStore()
  const weather = useWeather(0)
  const [seed, setSeed] = useState(0.42)
  const today = isoDate()
  const planned = calendar.find((c) => c.date === today)
  const owned = items.filter((i) => i.owned)
  const missing = missingForOutfit(items)
  const suggestion = useMemo(() => {
    if (planned?.itemIds.length || missing) return null
    return generate(items, { look: 'alltag', temp: weather?.temp, rain: weather?.rain, season: currentSeason(), recentlyWorn: daysSinceWorn(calendar), favoriteColors: profile.favoriteColors, avoidColors: profile.avoidColors }, taste, 1, seed)[0] ?? null
  }, [items, weather, seed, planned, missing, calendar, profile, taste])
  const todayItems: Item[] = planned?.itemIds.length ? (planned.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean) as Item[]) : suggestion?.items ?? []
  const neverWorn = owned.filter((i) => i.wearCount === 0).length

  async function wearIt() {
    await setDay({ date: today, itemIds: todayItems.map((i) => i.id), worn: true, outfitId: planned?.outfitId })
    for (const i of todayItems.filter((x) => x.owned)) await saveItem({ ...i, wearCount: i.wearCount + 1, lastWorn: today })
    say('Viel Spaß heute!')
  }

  return (
    <div>
      <section className="hero">
        <div className="stack" style={{ ['--gap' as any]: '8px' }}>
          <p className="small muted">{fmtDate(today)}</p>
          <h1 className="h1">{greeting()}{profile.name ? <>, <span className="em">{profile.name}</span></> : ''}</h1>
          {weather && <span className="weather"><CloudSun size={16} /><span className="num">{Math.round(weather.temp)} °C</span> · {weather.label} · <span className="num">{Math.round(weather.min)}–{Math.round(weather.max)} °C</span></span>}
        </div>

        {items.length === 0 ? (
          <div className="panel stack" style={{ ['--gap' as any]: '16px' }}>
            <p className="h2">Willkommen bei Lookbook</p>
            <p className="muted small">Dein Kleiderschrank, dein Avatar und ein Stylist, der nur mit deinen eigenen Teilen arbeitet. In drei Schritten startklar:</p>
            <ol className="stack small" style={{ margin: 0, paddingLeft: 20, ['--gap' as any]: '8px' }}>
              <li><button className="link" onClick={() => go('/profil')}>Avatar und Ort einstellen</button>{avatar !== undefined && profile.city ? ' ✓' : ''}</li>
              <li><button className="link" onClick={() => go('/neu')}>Erstes Teil fotografieren</button></li>
              <li>Stylist fragen, was du heute anziehst</li>
            </ol>
            <button className="btn accent" onClick={() => go('/neu')}><Camera size={18} />Los geht’s</button>
          </div>
        ) : missing && !planned ? (
          <div className="panel stack">
            <p className="h3">Fast startklar</p>
            <p className="small muted">{missing}</p>
            <button className="btn" onClick={() => go('/neu')}><Camera size={17} />Teil hinzufügen</button>
          </div>
        ) : todayItems.length > 0 && (
          <div className="suggest today">
            <OutfitBoard items={todayItems} />
            <div className="stack" style={{ ['--gap' as any]: '12px' }}>
              <p className="h2">{planned?.itemIds.length ? (planned.worn ? 'Heute getragen' : 'Dein Plan für heute') : 'Vorschlag für heute'}</p>
              {suggestion && <p className="small muted">{suggestion.reason}</p>}
              <div className="row wrap">
                <button className="btn small" onClick={() => { setWearing(todayItems.map((i) => i.id)); go('/anprobe') }}><PersonStanding size={16} />Anprobieren</button>
                {!planned?.worn && <button className="btn ghost small" onClick={wearIt}><Check size={16} />Trage ich</button>}
                {!planned?.itemIds.length && <button className="icon-btn line" onClick={() => setSeed(Math.random())} aria-label="Anderer Vorschlag"><RefreshCw size={17} /></button>}
              </div>
            </div>
          </div>
        )}

        <div className="actions">
          <button className="action" onClick={() => go('/neu')}><Camera size={20} strokeWidth={1.5} />Teil hinzufügen</button>
          <button className="action" onClick={() => go('/kalender')}><CalendarDays size={20} strokeWidth={1.5} />Outfit für morgen</button>
          <button className="action" onClick={() => go('/entdecken')}><Link2 size={20} strokeWidth={1.5} />Aus dem Shop</button>
        </div>
      </section>

      {items.length > 0 && (
        <>
          <div className="stats section">
            <div><b className="num">{owned.length}</b><span className="tiny">Teile im Schrank</span></div>
            <div><b className="num">{outfits.length}</b><span className="tiny">Outfits</span></div>
            <div><b className="num">{neverWorn}</b><span className="tiny">noch nie getragen</span></div>
          </div>
          <section className="section">
            <div className="section-head"><h2 className="h2">Zuletzt hinzugefügt</h2><button className="link" onClick={() => go('/schrank')}>Alle <ArrowRight size={13} style={{ verticalAlign: -2 }} /></button></div>
            <div className="scroller">{items.slice(0, 8).map((i) => <ItemCard key={i.id} item={i} onClick={() => go('/schrank/' + i.id)} />)}</div>
          </section>
        </>
      )}
    </div>
  )
}
