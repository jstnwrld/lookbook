import { useEffect, useState } from 'react'
import { CalendarDays, Compass, Home, Images, Shirt, Sparkles, User, PersonStanding } from 'lucide-react'
import { useStore } from './lib/store'
import { askPersist } from './lib/db'
import { useRoute } from './ui/kit'
import Guard from './ui/Guard'
import HomeScreen from './screens/Home'
import Closet from './screens/Closet'
import AddItem from './screens/AddItem'
import TryOn from './screens/TryOn'
import Stylist from './screens/Stylist'
import Explore from './screens/Explore'
import Calendar from './screens/Calendar'
import ProfileScreen from './screens/Profile'
import Looks from './screens/Looks'

const NAV = [
  { to: '/looks', label: 'Looks', icon: Images },
  { to: '/schrank', label: 'Schrank', icon: Shirt },
  { to: '/anprobe', label: 'Anprobe', icon: PersonStanding },
  { to: '/stylist', label: 'Stylist', icon: Sparkles },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays },
]
const MORE = [
  { to: '/start', label: 'Heute', icon: Home },
  { to: '/entdecken', label: 'Entdecken', icon: Compass },
  { to: '/profil', label: 'Profil', icon: User },
]

export default function App() {
  const { loaded, load, toast } = useStore()
  const { parts } = useRoute()
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    // Hängt der Speicher (z. B. privates Surfen, voller Speicher), nicht ewig auf dem Startbild stehen bleiben
    const t = setTimeout(() => setStuck(true), 10000)
    load().then(() => clearTimeout(t), () => { clearTimeout(t); setStuck(true) })
    askPersist()
    return () => clearTimeout(t)
  }, [load])
  const root = '/' + (parts[0] ?? 'looks')
  if (!loaded) return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100%', padding: 24, textAlign: 'center' }}>
      <div>
        <span className="brand">Lookbook</span>
        {stuck && <p className="small muted" style={{ marginTop: 16, maxWidth: 300 }}>Lookbook kommt nicht an seinen Speicher. Bitte alle Lookbook-Tabs schließen und neu öffnen. Hilft das nicht, Safari einmal ganz beenden.</p>}
      </div>
    </div>
  )
  let screen
  switch (parts[0]) {
    case 'schrank': screen = <Closet id={parts[1]} />; break
    case 'neu': screen = <AddItem key={location.hash} />; break
    case 'anprobe': screen = <TryOn />; break
    case 'stylist': screen = <Stylist />; break
    case 'entdecken': screen = <Explore />; break
    case 'kalender': screen = <Calendar />; break
    case 'profil': screen = <ProfileScreen />; break
    case 'start': screen = <HomeScreen />; break
    default: screen = <Looks />
  }
  return (
    <div className="app">
      <nav className="nav" aria-label="Hauptnavigation">
        <span className="brand">Lookbook</span>
        {NAV.map(({ to, label, icon: I }) => (
          <a key={to} href={'#' + to} aria-current={root === to ? 'page' : undefined}><I size={21} strokeWidth={1.6} />{label}</a>
        ))}
        {MORE.map(({ to, label, icon: I }) => (
          <a key={to} className="more" href={'#' + to} aria-current={root === to ? 'page' : undefined}><I size={21} strokeWidth={1.6} />{label}</a>
        ))}
      </nav>
      <main className="main">
        <header className="top">
          <a href="#/looks" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>Lookbook</a>
          <div className="top-actions">
            {MORE.map(({ to, label, icon: I }) => (
              <a key={to} href={'#' + to} className={'icon-btn' + (root === to ? ' on' : '')} aria-label={label}><I size={20} strokeWidth={1.6} /></a>
            ))}
          </div>
        </header>
        <Guard key={root}>{screen}</Guard>
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
