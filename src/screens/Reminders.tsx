import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'

export function formatDue(ts: number) {
  const d = new Date(ts)
  const today = new Date()
  const tomorrow = new Date()
  tomorrow.setDate(today.getDate() + 1)
  const time = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return `Hoy ${time}`
  if (d.toDateString() === tomorrow.toDateString()) return `Mañana ${time}`
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ` ${time}`
}

export default function Reminders() {
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [showDone, setShowDone] = useState(false)
  const all = useLiveQuery(() => db.reminders.toArray(), []) ?? []

  const pending = all
    .filter((r) => !r.done)
    .sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity))
  const done = all.filter((r) => r.done).sort((a, b) => b.createdAt - a.createdAt)
  const now = Date.now()

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    await db.reminders.add({
      title: title.trim(),
      due: due ? new Date(due).getTime() : null,
      done: 0,
      createdAt: Date.now(),
    })
    setTitle('')
    setDue('')
  }

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Recordatorios</h1>
      </header>

      <form className="card add-form" onSubmit={add}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="¿Qué tienes que recordar?" />
        <div className="row">
          <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          <button className="primary" disabled={!title.trim()}>
            Añadir
          </button>
        </div>
      </form>

      <ul className="list">
        {pending.length === 0 && <p className="muted center">Todo al día.</p>}
        {pending.map((r) => (
          <li key={r.id} className={r.due && r.due < now ? 'item overdue' : 'item'}>
            <button className="check" onClick={() => db.reminders.update(r.id!, { done: 1 })} aria-label="Hecho" />
            <div className="grow">
              <div>{r.title}</div>
              {r.due && <div className="small muted">{formatDue(r.due)}</div>}
            </div>
            <button className="ghost" onClick={() => db.reminders.delete(r.id!)} aria-label="Borrar">
              ✕
            </button>
          </li>
        ))}
      </ul>

      {done.length > 0 && (
        <>
          <button className="link" onClick={() => setShowDone((s) => !s)}>
            {showDone ? 'Ocultar' : 'Ver'} hechos ({done.length})
          </button>
          {showDone && (
            <ul className="list">
              {done.map((r) => (
                <li key={r.id} className="item done">
                  <button className="check checked" onClick={() => db.reminders.update(r.id!, { done: 0 })} aria-label="Deshacer" />
                  <div className="grow">{r.title}</div>
                  <button className="ghost" onClick={() => db.reminders.delete(r.id!)} aria-label="Borrar">
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
