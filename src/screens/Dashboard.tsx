import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, toISODate, type Profile } from '../db'
import { MODULES, enabledModules } from '../modules/registry'
import type { Route } from '../App'
import { formatDue } from './Reminders'
import { buildSession, nextFocus } from '../gym/planner'
import { pendingToShip } from './Cardmarket'
import { useCalorieTarget } from '../body'
import { useDailyTarget } from '../calories/target'

// Las tarjetas anchas van primero para que las pequeñas queden por parejas
const WIDE = ['today', 'calendar', 'gym']
const DEFAULT_ORDER = ['today', 'gym', 'calendar', ...MODULES.map((m) => m.id).filter((id) => !WIDE.includes(id))]

function greeting(h: number) {
  if (h < 6) return 'Buenas noches'
  if (h < 14) return 'Buenos días'
  if (h < 21) return 'Buenas tardes'
  return 'Buenas noches'
}

export default function Dashboard({ profile, go }: { profile: Profile; go: (r: Route) => void }) {
  const [now, setNow] = useState(new Date())
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])

  const stored = useLiveQuery(() => db.widgets.orderBy('order').toArray(), [])
  const order = stored && stored.length ? stored.map((w) => w.id) : DEFAULT_ORDER
  // Añade widgets nuevos que aún no estén guardados
  const enabledIds = enabledModules(profile).map((m) => m.id as string)
  const fullOrder = [...order, ...DEFAULT_ORDER.filter((id) => !order.includes(id))].filter(
    (id) => id === 'today' || enabledIds.includes(id),
  )

  const pending = useLiveQuery(
    () => db.reminders.where('done').equals(0).sortBy('due'),
    [],
  )
  const upcoming = (pending ?? [])
    .sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity))
    .slice(0, 3)

  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setDate(weekStart.getDate() + i)
    return d
  })
  const todayIso = toISODate(now)
  const weekEvents =
    useLiveQuery(
      () => db.events.where('date').between(toISODate(week[0]), toISODate(week[6]), true, true).toArray(),
      [toISODate(week[0])],
    ) ?? []
  const nextEvent = weekEvents
    .filter((e) => e.date >= todayIso)
    .sort((a, b) => (a.date + (a.start ?? '')).localeCompare(b.date + (b.start ?? '')))[0]

  const gymProfile = useLiveQuery(() => db.gymProfile.get(1), [])
  const kcalTarget = useCalorieTarget()
  const calTarget = useDailyTarget()
  const kcalToday = (useLiveQuery(() => db.foodLogs.where('date').equals(todayIso).toArray(), [todayIso]) ?? []).reduce(
    (a, l) => a + l.kcal,
    0,
  )
  const gymLogs = useLiveQuery(() => db.gymLogs.toArray(), []) ?? []
  const gymNext = gymProfile
    ? (() => {
        const nf = nextFocus(gymProfile, gymLogs)
        return buildSession(gymProfile, nf.group, nf.week)
      })()
    : null
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const gymThisMonth = gymLogs.filter((l) => l.date >= monthStart).length

  const cmEvents = (useLiveQuery(() => db.cmEvents.toArray(), []) ?? []).filter((e) => !e.deleted)
  const cmToShip = pendingToShip(cmEvents).length
  const cmMsgs = cmEvents.filter((e) => !e.seen && e.kind === 'message').length
  const cmNew = cmEvents.filter((e) => !e.seen).length

  async function move(id: string, dir: -1 | 1) {
    const list = [...fullOrder]
    const i = list.indexOf(id)
    const j = i + dir
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    await db.widgets.bulkPut(list.map((wid, idx) => ({ id: wid, order: idx, visible: 1 })))
  }

  const dateStr = now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

  function renderWidget(id: string) {
    if (id === 'today') {
      return (
        <section className="card hero">
          <p className="eyebrow">{dateStr}</p>
          <h1>
            {greeting(now.getHours())}, {profile.name}
          </h1>
          <div className="hero-list">
            {upcoming.length === 0 ? (
              <p className="muted">No tienes recordatorios pendientes. 🎉</p>
            ) : (
              upcoming.map((r) => (
                <div key={r.id} className="hero-item">
                  <span className="dot" />
                  <span className="grow">{r.title}</span>
                  {r.due && <span className="muted small">{formatDue(r.due)}</span>}
                </div>
              ))
            )}
          </div>
          <button className="link" onClick={() => go({ name: 'module', id: 'reminders' })}>
            Ver recordatorios →
          </button>
        </section>
      )
    }
    if (id === 'calendar') {
      return (
        <section className="card" onClick={() => go({ name: 'module', id: 'calendar' })}>
          <div className="row">
            <span className="tile-name grow">📅 Esta semana</span>
            <span className="muted small">{weekEvents.length} eventos</span>
          </div>
          <div className="week-strip">
            {week.map((d) => {
              const iso = toISODate(d)
              const evs = weekEvents.filter((e) => e.date === iso)
              return (
                <div key={iso} className={iso === todayIso ? 'week-day today' : 'week-day'}>
                  {d.toLocaleDateString('es-ES', { weekday: 'narrow' })}
                  <b>{d.getDate()}</b>
                  <span className="cal-dots">
                    {evs.slice(0, 3).map((e) => (
                      <i key={e.id} style={{ background: e.color }} />
                    ))}
                  </span>
                </div>
              )
            })}
          </div>
          {nextEvent ? (
            <div className="next-event small">
              <span className="dot" style={{ background: nextEvent.color, boxShadow: 'none' }} />
              <span className="grow">{nextEvent.title}</span>
              <span className="muted">
                {nextEvent.date === todayIso
                  ? 'Hoy'
                  : new Date(nextEvent.date + 'T00:00').toLocaleDateString('es-ES', { weekday: 'short' })}
                {nextEvent.start ? ` ${nextEvent.start}` : ''}
              </span>
            </div>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>Nada más esta semana.</p>
          )}
        </section>
      )
    }
    if (id === 'gym') {
      return (
        <section className="card gym-card" onClick={() => go({ name: 'module', id: 'gym' })}>
          <div className="row">
            <span className="tile-name grow">🏋️ Gimnasio</span>
            <span className="muted small">{gymThisMonth} entrenos este mes</span>
          </div>
          {gymNext ? (
            <>
              <p style={{ margin: '10px 0 12px', fontSize: 20, fontWeight: 700 }}>Hoy toca: {gymNext.name}</p>
              <p className="muted small" style={{ margin: '-8px 0 12px' }}>
                {gymNext.exercises.length} ejercicios · unos {gymNext.totalMinutes} min
              </p>
              <button className="primary">💪 Voy a entrenar</button>
            </>
          ) : (
            <p className="muted" style={{ margin: '10px 0 0' }}>Crea tu plan en 30 segundos →</p>
          )}
        </section>
      )
    }
    if (id === 'cardmarket') {
      return (
        <button className="card tile cm-tile" onClick={() => go({ name: 'module', id: 'cardmarket' })}>
          <span className="tile-emoji">🃏</span>
          <span className="tile-name">Cardmarket</span>
          <span className="small">
            {cmToShip} por enviar · {cmMsgs} mensajes
          </span>
          {cmNew > 0 && <span className="cm-badge">{cmNew}</span>}
        </button>
      )
    }
    if (id === 'body') {
      return (
        <button className="card tile" onClick={() => go({ name: 'module', id: 'body' })}>
          <span className="tile-emoji">📏</span>
          <span className="tile-name">Medidas</span>
          <span className="muted small">
            {kcalTarget
              ? `${kcalTarget.weightKg.toLocaleString('es-ES')} kg · ${kcalTarget.kcal.toLocaleString('es-ES')} kcal/día`
              : 'Calcula tus calorías diarias'}
          </span>
        </button>
      )
    }
    if (id === 'calories') {
      const diff = calTarget ? Math.round(kcalToday - calTarget) : null
      return (
        <button className="card tile" onClick={() => go({ name: 'module', id: 'calories' })}>
          <span className="tile-emoji">🍽️</span>
          <span className="tile-name">Calorías</span>
          <span className="muted small">
            {kcalToday.toLocaleString('es-ES')} kcal hoy
            {diff != null && (diff > 0 ? ` · +${diff.toLocaleString('es-ES')}` : ` · quedan ${(-diff).toLocaleString('es-ES')}`)}
          </span>
        </button>
      )
    }
    const m = MODULES.find((x) => x.id === id)
    if (!m) return null
    return (
      <button
        className={m.ready ? 'card tile' : 'card tile soon'}
        onClick={() => go({ name: 'module', id: m.id })}
      >
        <span className="tile-emoji">{m.emoji}</span>
        <span className="tile-name">{m.name}</span>
        <span className="muted small">{m.ready ? m.description : 'Próximamente'}</span>
      </button>
    )
  }

  return (
    <div className="dashboard">
      <header className="topbar">
        <span className="brand">Multitools</span>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <button className="chip" onClick={() => setEditing((e) => !e)}>
            {editing ? 'Listo' : 'Ordenar'}
          </button>
          <button className="icon-btn" onClick={() => go({ name: 'settings' })} aria-label="Ajustes">⚙️</button>
        </div>
      </header>
      <div className="grid">
        {fullOrder.map((id, idx) => (
          <div
            key={id}
            className={WIDE.includes(id) ? 'cell wide' : 'cell'}
            style={{ animationDelay: `${idx * 50}ms` }}
          >
            {renderWidget(id)}
            {editing && (
              <div className="reorder">
                <button onClick={() => move(id, -1)} aria-label="Subir">↑</button>
                <button onClick={() => move(id, 1)} aria-label="Bajar">↓</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
