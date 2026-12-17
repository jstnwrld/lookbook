import { useEffect, useState } from 'react'
import { CalendarDays, Compass, Home, Shirt, Sparkles, User, PersonStanding } from 'lucide-react'
import { useStore } from './lib/store'
import { askPersist } from './lib/db'
import { useRoute } from './ui/kit'
import HomeScreen from './screens/Home'
import Closet from './screens/Closet'
import AddItem from './screens/AddItem'
import TryOn from './screens/TryOn'
import Stylist from './screens/Stylist'
import Explore from './screens/Explore'
import Calendar from './screens/Calendar'
import ProfileScreen from './screens/Profile'

const NAV = [
  { to: '/start', label: 'Start', icon: Home },
  { to: '/schrank', label: 'Schrank', icon: Shirt },
  { to: '/anprobe', label: 'Anprobe', icon: PersonStanding },
  { to: '/stylist', label: 'Stylist', icon: Sparkles },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays },
]
const MORE = [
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
  const root = '/' + (parts[0] ?? 'start')
  if (!loaded) return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100%', padding: 24, textAlign: 'center' }}>
      <div>
        <span className="brand">Alma</span>
        {stuck && <p className="small muted" style={{ marginTop: 16, maxWidth: 300 }}>Alma kommt nicht an ihren Speicher. Bitte alle Alma-Tabs schließen und neu öffnen. Im privaten Surfmodus funktioniert Alma nicht.</p>}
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
    default: screen = <HomeScreen />
  }
  return (
    <div className="app">
      <nav className="nav" aria-label="Hauptnavigation">
        <span className="brand">Alma</span>
        {NAV.map(({ to, label, icon: I }) => (
          <a key={to} href={'#' + to} aria-current={root === to ? 'page' : undefined}><I size={21} strokeWidth={1.6} />{label}</a>
        ))}
        {MORE.map(({ to, label, icon: I }) => (
          <a key={to} className="more" href={'#' + to} aria-current={root === to ? 'page' : undefined}><I size={21} strokeWidth={1.6} />{label}</a>
        ))}
      </nav>
      <main className="main">
        <header className="top">
          <a href="#/start" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>Alma</a>
          <div className="top-actions">
            {MORE.map(({ to, label, icon: I }) => (
              <a key={to} href={'#' + to} className={'icon-btn' + (root === to ? ' on' : '')} aria-label={label}><I size={20} strokeWidth={1.6} /></a>
            ))}
          </div>
        </header>
        {screen}
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
