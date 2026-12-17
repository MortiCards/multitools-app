import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, toISODate, type CalendarEvent } from '../db'

const COLORS = ['#7c5cff', '#22d3ee', '#f472b6', '#34d399', '#fb923c', '#facc15']
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

type Draft = Omit<CalendarEvent, 'id' | 'uid' | 'createdAt'> & { id?: number; uid?: string }

function emptyDraft(date: string): Draft {
  return { title: '', date, start: null, end: null, color: COLORS[0], notes: '' }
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

  const cells = monthCells(cursor.y, cursor.m)
  const from = toISODate(cells[0])
  const to = toISODate(cells[41])

  const events = useLiveQuery(() => db.events.where('date').between(from, to, true, true).toArray(), [from, to]) ?? []
  const reminders = useLiveQuery(() => db.reminders.where('done').equals(0).toArray(), []) ?? []

  const byDay = new Map<string, string[]>()
  for (const e of events) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e.color])
  for (const r of reminders) {
    if (!r.due) continue
    const k = toISODate(new Date(r.due))
    byDay.set(k, [...(byDay.get(k) ?? []), 'var(--muted)'])
  }

  const dayEvents = events
    .filter((e) => e.date === selected)
    .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))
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
    const data = { ...draft, title: draft.title.trim() }
    if (draft.id) {
      await db.events.update(draft.id, data)
    } else {
      await db.events.add({ ...data, uid: crypto.randomUUID(), createdAt: Date.now() })
    }
    setSelected(draft.date)
    setDraft(null)
  }

  async function remove() {
    if (draft?.id) await db.events.delete(draft.id)
    setDraft(null)
  }

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Calendario</h1>
        <button className="chip" onClick={goToday}>Hoy</button>
      </header>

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
        <button className="primary small-btn" onClick={() => setDraft(emptyDraft(selected))}>+ Evento</button>
      </div>

      <ul className="list">
        {dayEvents.length === 0 && dayReminders.length === 0 && <p className="muted center">Nada apuntado este día.</p>}
        {dayEvents.map((ev) => (
          <li key={ev.id} className="item event" onClick={() => setDraft(ev)}>
            <span className="event-bar" style={{ background: ev.color }} />
            <div className="grow">
              <div>{ev.title}</div>
              <div className="small muted">
                {ev.start ? `${ev.start}${ev.end ? ` – ${ev.end}` : ''}` : 'Todo el día'}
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
            <input placeholder="Notas (opcional)" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            <div className="row">
              <button className="primary grow" disabled={!draft.title.trim()}>Guardar</button>
              {draft.id && (
                <button type="button" className="secondary danger" onClick={remove}>Borrar</button>
              )}
            </div>
          </form>
        </div>,
        document.querySelector('.app') ?? document.body,
      )}
    </div>
  )
}
