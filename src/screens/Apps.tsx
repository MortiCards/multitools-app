import { useState } from 'react'
import { db, type Profile } from '../db'
import { UNLOCK_CODE_SHA256 } from '../config'
import { availableModules, enabledModules, MODULES, type ModuleId } from '../modules/registry'
import type { Route } from '../App'

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.trim().toLowerCase()))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export default function Apps({ profile, go }: { profile: Profile; go: (r: Route) => void }) {
  const enabled = enabledModules(profile).map((m) => m.id)
  const available = availableModules(profile)
  const hasPrivate = MODULES.some((m) => m.private)
  const [code, setCode] = useState('')
  const [askCode, setAskCode] = useState(false)
  const [msg, setMsg] = useState('')

  async function toggle(id: ModuleId) {
    const next = enabled.includes(id) ? enabled.filter((x) => x !== id) : [...enabled, id]
    await db.profile.update(1, { enabledApps: next })
  }

  async function unlock(e: React.FormEvent) {
    e.preventDefault()
    if (!UNLOCK_CODE_SHA256) return setMsg('Las apps privadas aún no tienen código configurado.')
    if ((await sha256(code)) !== UNLOCK_CODE_SHA256) return setMsg('Código incorrecto.')
    const privIds = MODULES.filter((m) => m.private).map((m) => m.id)
    await db.profile.update(1, { unlocked: true, enabledApps: [...new Set([...enabled, ...privIds])] })
    setAskCode(false)
    setCode('')
    setMsg('')
  }

  async function lock() {
    await db.profile.update(1, {
      unlocked: false,
      enabledApps: enabled.filter((id) => !MODULES.find((m) => m.id === id)?.private),
    })
  }

  const Card = ({ id }: { id: ModuleId }) => {
    const m = MODULES.find((x) => x.id === id)!
    const on = enabled.includes(id)
    return (
      <div className={on ? 'card app-card on' : 'card app-card'}>
        <button className="app-open" onClick={() => go({ name: 'module', id })}>
          <span className="tile-emoji">{m.emoji}</span>
          <span className="tile-name">
            {m.name} {m.private && <span className="lock">🔒</span>}
          </span>
          <span className="muted small">{m.ready ? m.description : 'Próximamente'}</span>
        </button>
        <button className={on ? 'switch on' : 'switch'} onClick={() => toggle(id)} aria-label={on ? 'Desactivar' : 'Activar'}>
          <i />
        </button>
      </div>
    )
  }

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Aplicaciones</h1>
        <button className="chip" onClick={() => go({ name: 'settings' })}>⚙️ Ajustes</button>
      </header>
      <p className="muted small" style={{ marginTop: -8 }}>
        Activa las que uses: aparecerán en tu panel y en la barra de abajo.
      </p>

      <div className="app-grid">
        {available.map((m) => (
          <Card key={m.id} id={m.id} />
        ))}
      </div>

      {hasPrivate && (
        <section className="card stack private-box">
          {profile.unlocked ? (
            <div className="row">
              <span className="grow small">🔓 Tienes acceso a las apps privadas.</span>
              <button className="ghost small" onClick={lock}>Volver a ocultar</button>
            </div>
          ) : askCode ? (
            <form className="stack" style={{ margin: 0 }} onSubmit={unlock}>
              <input autoFocus type="password" placeholder="Código de acceso" value={code} onChange={(e) => setCode(e.target.value)} />
              <div className="row">
                <button className="primary grow" disabled={!code.trim()}>Desbloquear</button>
                <button type="button" className="secondary" onClick={() => setAskCode(false)}>Cancelar</button>
              </div>
              {msg && <p className="small danger" style={{ margin: 0 }}>{msg}</p>}
            </form>
          ) : (
            <button className="row private-btn" onClick={() => setAskCode(true)}>
              <span className="grow">🔒 Apps privadas</span>
              <span className="small muted">Tengo un código →</span>
            </button>
          )}
        </section>
      )}
    </div>
  )
}
