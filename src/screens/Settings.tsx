import { useRef, useState } from 'react'
import { db, exportBackup, importBackup, type Profile } from '../db'
import { ACCENTS } from './Onboarding'

export default function Settings({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.name)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function download() {
    const blob = await exportBackup()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `multitools-copia-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMsg('Copia descargada. Guárdala en Archivos o iCloud.')
  }

  async function restore(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    if (!confirm('Esto sustituye todos los datos de este móvil por los de la copia. ¿Seguir?')) return
    try {
      await importBackup(f)
      setMsg('Copia restaurada.')
    } catch (err) {
      setMsg((err as Error).message)
    }
    e.target.value = ''
  }

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Ajustes</h1>
      </header>

      <section className="card stack">
        <h2>Perfil</h2>
        <label className="field">
          <span>Nombre</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && db.profile.update(1, { name: name.trim() })}
          />
        </label>
        <div className="field">
          <span>Color</span>
          <div className="swatches">
            {ACCENTS.map((c) => (
              <button
                key={c}
                className={c === profile.accent ? 'swatch selected' : 'swatch'}
                style={{ background: c }}
                onClick={() => db.profile.update(1, { accent: c })}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="card stack">
        <h2>Copia de seguridad</h2>
        <p className="muted small">
          Tus datos solo están en este móvil. Si borras la app, se pierden: descarga una copia de vez en cuando.
        </p>
        <div className="row">
          <button className="primary" onClick={download}>Descargar copia</button>
          <button className="secondary" onClick={() => fileRef.current?.click()}>Restaurar</button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={restore} />
        </div>
        {msg && <p className="small">{msg}</p>}
      </section>

      <p className="muted small center">Multitools v{__APP_VERSION__}</p>
    </div>
  )
}
