import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, toISODate, type CalendarEvent } from '../db'
import { createEvent, deleteEvent, disconnectGoogle, updateEvent } from '../google'
import { useGoogleCalendar } from './useGoogleCalendar'

const COLORS = ['#7c5cff', '#22d3ee', '#f472b6', '#34d399', '#fb923c', '#facc15']
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

// target: 'local' = solo en este móvil; si no, id del calendario de Google
type Draft = Omit<CalendarEvent, 'id' | 'uid' | 'createdAt'> & {
  id?: number
  uid?: string
  target: string
  googleId?: string
}

function emptyDraft(date: string, target = 'local'): Draft {
  return { title: '', date, start: null, end: null, color: COLORS[0], notes: '', target }
}

// Devuelve las 42 casillas (6 semanas) del mes, empezando en lunes
function monthCells(year: number, month: number) {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i))
}

export default function Calendar() {
  const today = toISODate(new Date())
  const [cursor, setCursor] = useState(() => {
    const d = new Date()
    return { y: d.getFullYear(), m: d.getMonth() }
  })
  const [selected, setSelected] = useState(today)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [showCals, setShowCals] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const cells = monthCells(cursor.y, cursor.m)
  const from = toISODate(cells[0])
  const to = toISODate(cells[41])

  const events = useLiveQuery(() => db.events.where('date').between(from, to, true, true).toArray(), [from, to]) ?? []
  const reminders = useLiveQuery(() => db.reminders.where('done').equals(0).toArray(), []) ?? []

  const g = useGoogleCalendar(from, to)

  const byDay = new Map<string, string[]>()
  for (const e of events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e.color])
  for (const e of g.events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e.color])
  for (const r of reminders) {
    if (!r.due) continue
    const k = toISODate(new Date(r.due))
    byDay.set(k, [...(byDay.get(k) ?? []), 'var(--muted)'])
  }

  const calName = (id: string) => g.calendars.find((c) => c.id === id)?.summary ?? 'Google'
  const dayEvents = [
    ...events.filter((e) => e.date === selected).map((e) => ({ ...e, key: `l${e.id}`, source: 'local' as const })),
    ...g.events
      .filter((e) => e.date === selected)
      .map((e) => ({ ...e, key: `g${e.calendarId}${e.id}`, source: 'google' as const })),
  ].sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))

  function openEvent(ev: (typeof dayEvents)[number]) {
    setSaveError('')
    if (ev.source === 'local') {
      const local = events.find((x) => x.id === ev.id)
      if (local) setDraft({ ...local, target: 'local' })
    } else {
      const cal = g.calendars.find((c) => c.id === ev.calendarId)
      const canEdit = cal && (cal.accessRole === 'owner' || cal.accessRole === 'writer')
      if (!canEdit) return window.open(ev.htmlLink, '_blank')
      setDraft({
        title: ev.title,
        date: ev.date,
        start: ev.start,
        end: ev.end,
        color: ev.color,
        notes: ev.notes,
        target: ev.calendarId,
        googleId: ev.id,
      })
    }
  }
  const dayReminders = reminders.filter((r) => r.due && toISODate(new Date(r.due)) === selected)

  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  const selectedLabel = new Date(selected + 'T00:00').toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  function shift(delta: number) {
    const d = new Date(cursor.y, cursor.m + delta, 1)
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
  }

  function goToday() {
    const d = new Date()
    setCursor({ y: d.getFullYear(), m: d.getMonth() })
    setSelected(today)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!draft || !draft.title.trim()) return
    setSaving(true)
    setSaveError('')
    try {
      const { target, googleId, ...rest } = draft
      const data = { ...rest, title: draft.title.trim() }
      if (target === 'local') {
        if (draft.id) await db.events.update(draft.id, data)
        else await db.events.add({ ...data, uid: crypto.randomUUID(), createdAt: Date.now() })
      } else {
        if (googleId) await updateEvent(target, googleId, data)
        else await createEvent(target, data)
        g.refresh()
      }
      setSelected(draft.date)
      setDraft(null)
    } catch (err) {
      setSaveError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!draft) return
    try {
      if (draft.target === 'local' && draft.id) await db.events.delete(draft.id)
      else if (draft.googleId) {
        await deleteEvent(draft.target, draft.googleId)
        g.refresh()
      }
      setDraft(null)
    } catch (err) {
      setSaveError((err as Error).message)
    }
  }

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Calendario</h1>
        <button className="chip" onClick={goToday}>Hoy</button>
      </header>

      {g.status !== 'unconfigured' && (
        <div className="gbar">
          {g.status === 'disconnected' && (
            <button className="secondary gbtn" onClick={g.connect}>Conectar Google Calendar</button>
          )}
          {g.status === 'expired' && (
            <button className="secondary gbtn" onClick={g.connect}>↻ Reconectar Google</button>
          )}
          {(g.status === 'ready' || g.status === 'loading' || g.status === 'error') && (
            <>
              <span className="small muted grow">
                {g.status === 'loading' ? 'Cargando Google…' : g.status === 'error' ? g.error : `Google · ${g.selected.length} calendarios`}
              </span>
              <button className="chip" onClick={() => setShowCals(true)}>Calendarios</button>
            </>
          )}
          {g.error && g.status !== 'error' && <span className="small danger">{g.error}</span>}
        </div>
      )}

      <section className="card calendar">
        <div className="cal-head">
          <button className="ghost" onClick={() => shift(-1)} aria-label="Mes anterior">‹</button>
          <span className="cal-month">{monthName}</span>
          <button className="ghost" onClick={() => shift(1)} aria-label="Mes siguiente">›</button>
        </div>
        <div className="cal-grid">
          {WEEKDAYS.map((w) => (
            <span key={w} className="cal-weekday">{w}</span>
          ))}
          {cells.map((d) => {
            const iso = toISODate(d)
            const dots = byDay.get(iso) ?? []
            const cls = [
              'cal-day',
              d.getMonth() !== cursor.m && 'other',
              iso === today && 'today',
              iso === selected && 'selected',
            ]
              .filter(Boolean)
              .join(' ')
            return (
              <button key={iso} className={cls} onClick={() => setSelected(iso)}>
                <span>{d.getDate()}</span>
                <span className="cal-dots">
                  {dots.slice(0, 3).map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <div className="day-head">
        <h2 className="capitalize">{selectedLabel}</h2>
        <button
          className="primary small-btn"
          onClick={() => {
            setSaveError('')
            setDraft(emptyDraft(selected))
          }}
        >
          + Evento
        </button>
      </div>

      <ul className="list">
        {dayEvents.length === 0 && dayReminders.length === 0 && <p className="muted center">Nada apuntado este día.</p>}
        {dayEvents.map((ev) => (
          <li key={ev.key} className="item event" onClick={() => openEvent(ev)}>
            <span className="event-bar" style={{ background: ev.color }} />
            <div className="grow">
              <div>{ev.title}</div>
              <div className="small muted">
                {ev.start ? `${ev.start}${ev.end ? ` – ${ev.end}` : ''}` : 'Todo el día'}
                {ev.source === 'google' && ` · ${calName(ev.calendarId)}`}
                {ev.notes && ` · ${ev.notes}`}
              </div>
            </div>
          </li>
        ))}
        {dayReminders.map((r) => (
          <li key={`r${r.id}`} className="item">
            <span className="event-bar" style={{ background: 'var(--muted)' }} />
            <div className="grow">
              <div>⏰ {r.title}</div>
              <div className="small muted">
                Recordatorio · {new Date(r.due!).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {draft && createPortal(
        <div className="sheet-backdrop" onClick={() => setDraft(null)}>
          <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="sheet-handle" />
            <h2>{draft.id ? 'Editar evento' : 'Nuevo evento'}</h2>
            <input
              autoFocus
              placeholder="Título"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            {g.writable.length > 0 && !draft.id && !draft.googleId && (
              <label className="field">
                <span>Guardar en</span>
                <select value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })}>
                  <option value="local">Solo en este móvil</option>
                  {g.writable.map((c) => (
                    <option key={c.id} value={c.id}>Google · {c.summary}</option>
                  ))}
                </select>
              </label>
            )}
            {draft.googleId && <p className="small muted" style={{ margin: 0 }}>En Google · {calName(draft.target)}</p>}
            <label className="field">
              <span>Día</span>
              <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={draft.start === null}
                onChange={(e) =>
                  setDraft({ ...draft, start: e.target.checked ? null : '09:00', end: e.target.checked ? null : '10:00' })
                }
              />
              <span>Todo el día</span>
            </label>
            {draft.start !== null && (
              <div className="row">
                <label className="field grow">
                  <span>Empieza</span>
                  <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
                </label>
                <label className="field grow">
                  <span>Termina</span>
                  <input type="time" value={draft.end ?? ''} onChange={(e) => setDraft({ ...draft, end: e.target.value || null })} />
                </label>
              </div>
            )}
            {draft.target === 'local' && (
              <div className="swatches">
                {COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    className={c === draft.color ? 'swatch selected' : 'swatch'}
                    style={{ background: c }}
                    onClick={() => setDraft({ ...draft, color: c })}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            )}
            <input placeholder="Notas (opcional)" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            <div className="row">
              <button className="primary grow" disabled={!draft.title.trim() || saving}>
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
              {(draft.id || draft.googleId) && (
                <button type="button" className="secondary danger" onClick={remove}>Borrar</button>
              )}
            </div>
            {saveError && <p className="small danger">{saveError}</p>}
          </form>
        </div>,
        document.querySelector('.app') ?? document.body,
      )}

      {showCals && createPortal(
        <div className="sheet-backdrop" onClick={() => setShowCals(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h2>Calendarios de Google</h2>
            <p className="small muted" style={{ margin: 0 }}>
              Elige cuáles ver. Para compartir uno con alguien, compártelo desde Google Calendar y aparecerá aquí.
            </p>
            {g.calendars.map((c) => (
              <label key={c.id} className="toggle">
                <input type="checkbox" checked={g.selected.includes(c.id)} onChange={() => g.toggleCalendar(c.id)} />
                <span className="dot" style={{ background: c.backgroundColor, boxShadow: 'none' }} />
                <span className="grow">{c.summary}</span>
                <span className="small muted">{c.accessRole === 'owner' || c.accessRole === 'writer' ? 'editar' : 'ver'}</span>
              </label>
            ))}
            <button
              className="secondary danger"
              onClick={() => {
                disconnectGoogle()
                location.reload()
              }}
            >
              Desconectar Google
            </button>
          </div>
        </div>,
        document.querySelector('.app') ?? document.body,
      )}
    </div>
  )
}
