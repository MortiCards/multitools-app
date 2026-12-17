import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import Onboarding from './screens/Onboarding'
import Dashboard from './screens/Dashboard'
import Reminders from './screens/Reminders'
import Settings from './screens/Settings'
import ComingSoon from './screens/ComingSoon'
import Calendar from './screens/Calendar'
import Gym from './screens/Gym'
import Apps from './screens/Apps'
import Cardmarket from './screens/Cardmarket'
import Body from './screens/Body'
import Calories from './screens/Calories'
import { enabledModules, type ModuleId } from './modules/registry'

export type Route = { name: 'home' } | { name: 'settings' } | { name: 'apps' } | { name: 'module'; id: ModuleId }

export default function App() {
  const profile = useLiveQuery(() => db.profile.get(1), [], null)
  // Al tocar una notificación de Cardmarket se abre directamente esa app
  const [route, setRoute] = useState<Route>(() => {
    const q = new URLSearchParams(location.search)
    return q.has('cm') || q.get('app') === 'cardmarket' ? { name: 'module', id: 'cardmarket' } : { name: 'home' }
  })

  if (profile === null) return <div className="splash" />
  if (!profile) return <Onboarding />

  const accentStyle = { '--accent': profile.accent } as React.CSSProperties

  let screen
  if (route.name === 'home') screen = <Dashboard profile={profile} go={setRoute} />
  else if (route.name === 'settings') screen = <Settings profile={profile} />
  else if (route.name === 'apps') screen = <Apps profile={profile} go={setRoute} />
  else if (route.id === 'reminders') screen = <Reminders />
  else if (route.id === 'calendar') screen = <Calendar />
  else if (route.id === 'gym') screen = <Gym />
  else if (route.id === 'cardmarket') screen = <Cardmarket />
  else if (route.id === 'body') screen = <Body />
  else if (route.id === 'calories') screen = <Calories />
  else screen = <ComingSoon id={route.id} />

  const isActive = (r: Route) =>
    r.name === route.name && (r.name !== 'module' || (route.name === 'module' && route.id === r.id))

  return (
    <div className="app" style={accentStyle}>
      <main className="screen" key={JSON.stringify(route)}>
        {screen}
      </main>
      <nav className="tabbar">
        {(
          [
            [{ name: 'home' }, '🏠', 'Panel'],
            // Las 3 primeras apps activas y listas van en la barra; el resto, en Aplicaciones
            ...enabledModules(profile)
              .filter((m) => m.ready)
              .slice(0, 3)
              .map((m) => [{ name: 'module', id: m.id }, m.emoji, m.name]),
            [{ name: 'apps' }, '🧩', 'Apps'],
          ] as [Route, string, string][]
        ).map(([r, icon, label]) => (
          <button key={label} className={isActive(r) ? 'tab active' : 'tab'} onClick={() => setRoute(r)}>
            <span className="tab-icon">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
