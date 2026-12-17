import { useState } from 'react'
import { db } from '../db'

export const ACCENTS = ['#7c5cff', '#22d3ee', '#f472b6', '#34d399', '#fb923c', '#facc15']

export default function Onboarding() {
  const [name, setName] = useState('')
  const [accent, setAccent] = useState(ACCENTS[0])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    await db.profile.put({ id: 1, name: name.trim(), accent, createdAt: Date.now() })
  }

  return (
    <div className="app onboarding" style={{ '--accent': accent } as React.CSSProperties}>
      <form className="onboarding-card" onSubmit={save}>
        <div className="logo-blob" />
        <h1>Bienvenido a Multitools</h1>
        <p className="muted">Tu perfil y tus datos se guardan solo en este móvil.</p>
        <label className="field">
          <span>¿Cómo te llamas?</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" />
        </label>
        <div className="field">
          <span>Elige tu color</span>
          <div className="swatches">
            {ACCENTS.map((c) => (
              <button
                type="button"
                key={c}
                className={c === accent ? 'swatch selected' : 'swatch'}
                style={{ background: c }}
                onClick={() => setAccent(c)}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </div>
        <button className="primary" disabled={!name.trim()}>
          Empezar
        </button>
      </form>
    </div>
  )
}
