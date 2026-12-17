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
import type { ModuleId } from './modules/registry'

export type Route = { name: 'home' } | { name: 'settings' } | { name: 'module'; id: ModuleId }

export default function App() {
  const profile = useLiveQuery(() => db.profile.get(1), [], null)
  const [route, setRoute] = useState<Route>({ name: 'home' })

  if (profile === null) return <div className="splash" />
  if (!profile) return <Onboarding />

  const accentStyle = { '--accent': profile.accent } as React.CSSProperties

  let screen
  if (route.name === 'home') screen = <Dashboard profile={profile} go={setRoute} />
  else if (route.name === 'settings') screen = <Settings profile={profile} />
  else if (route.id === 'reminders') screen = <Reminders />
  else if (route.id === 'calendar') screen = <Calendar />
  else if (route.id === 'gym') screen = <Gym />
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
            [{ name: 'module', id: 'calendar' }, '📅', 'Calendario'],
            [{ name: 'module', id: 'gym' }, '🏋️', 'Gimnasio'],
            [{ name: 'module', id: 'reminders' }, '⏰', 'Recordatorios'],
            [{ name: 'settings' }, '⚙️', 'Ajustes'],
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
