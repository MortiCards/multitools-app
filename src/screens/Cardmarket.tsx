import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { connect, disconnect, googleConfigured, isConnected, wasLinked } from '../googleAuth'
import { fetchCardmarket, gmailLink, type CmEvent } from '../cardmarket/gmail'
import { KIND_EMOJI, KIND_LABEL, type CmKind } from '../cardmarket/parse'
import { parseInvite } from '../sync/crypto'
import {
  createGroup,
  getGroup,
  inviteCode,
  joinGroup,
  leaveGroup,
  listen,
  pushEvents,
  syncConfigured,
} from '../sync/firebase'

type Filter = 'all' | 'orders' | 'messages'
const ORDER_KINDS: CmKind[] = ['sold', 'paid', 'shipped', 'arrived', 'cancelled']

function when(ts: number) {
  const d = new Date(ts)
  const today = new Date()
  if (d.toDateString() === today.toDateString())
    return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

// Pedidos cuyo último aviso es "nuevo" o "pagado": aún hay que enviarlos
export function pendingToShip(events: CmEvent[]) {
  const last = new Map<string, CmEvent>()
  for (const e of [...events].sort((a, b) => a.date - b.date)) {
    if (e.order && ORDER_KINDS.includes(e.kind)) last.set(e.order, e)
  }
  return [...last.values()].filter((e) => e.kind === 'sold' || e.kind === 'paid')
}

export default function Cardmarket() {
  const events = useLiveQuery(() => db.cmEvents.orderBy('date').reverse().toArray(), []) ?? []
  const [connected, setConnected] = useState(isConnected('gmail'))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  async function sync() {
    setLoading(true)
    setError('')
    try {
      const known = new Set((await db.cmEvents.toCollection().primaryKeys()) as string[])
      const fresh = await fetchCardmarket(known)
      if (fresh.length) await db.cmEvents.bulkPut(fresh)
      if (getGroup()?.role === 'owner') await pushEvents(fresh)
    } catch (e) {
      const msg = (e as Error).message
      setError(msg)
      if (msg.includes('caducada')) setConnected(false)
    } finally {
      setLoading(false)
    }
  }

  async function doConnect() {
    setError('')
    try {
      await connect('gmail')
      setConnected(true)
      await sync()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const [group, setGroupState] = useState(getGroup())
  useEffect(() => {
    if (connected) sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Socio: recibe en directo los avisos cifrados que sube Dani
  useEffect(() => {
    if (group?.role !== 'member') return
    let stop = () => {}
    listen(async (incoming) => {
      const known = new Set((await db.cmEvents.toCollection().primaryKeys()) as string[])
      const fresh = incoming.filter((e) => !known.has(e.id)).map((e) => ({ ...e, seen: 0 as const }))
      if (fresh.length) await db.cmEvents.bulkPut(fresh)
    })
      .then((s) => (stop = s))
      .catch((e) => setError((e as Error).message))
    return () => stop()
  }, [group])

  const isMember = group?.role === 'member'

  const unseen = events.filter((e) => !e.seen)
  const toShip = pendingToShip(events)
  const unreadMsgs = unseen.filter((e) => e.kind === 'message').length
  const shown = events.filter((e) =>
    filter === 'all' ? true : filter === 'messages' ? e.kind === 'message' : ORDER_KINDS.includes(e.kind),
  )

  if (!googleConfigured())
    return (
      <div>
        <header className="topbar"><h1 className="title">Cardmarket</h1></header>
        <section className="card stack">
          <h2>Falta un paso</h2>
          <p className="muted" style={{ margin: 0 }}>
            Para leer tus avisos de Gmail hace falta configurar el acceso de Google de la app. En cuanto esté, aquí aparecerá
            el botón "Conectar Gmail".
          </p>
        </section>
      </div>
    )

  return (
    <div>
      <header className="topbar">
        <h1 className="title">Cardmarket</h1>
        {connected && (
          <button className="chip" onClick={sync} disabled={loading}>
            {loading ? 'Actualizando…' : '↻ Actualizar'}
          </button>
        )}
      </header>

      {!connected && !isMember ? (
        <section className="card stack">
          <h2>{wasLinked('gmail') ? 'Vuelve a conectar Gmail' : 'Conecta tu Gmail'}</h2>
          <p className="muted small" style={{ margin: 0 }}>
            La app lee <b>solo</b> los avisos de Cardmarket, con permiso de solo lectura. Los correos no pasan por ningún
            servidor: se leen y se guardan en este móvil.
          </p>
          <button className="primary" onClick={doConnect}>Conectar Gmail</button>
          {error && <p className="small danger" style={{ margin: 0 }}>{error}</p>}
          {syncConfigured() && <JoinBox onJoined={() => setGroupState(getGroup())} />}
        </section>
      ) : (
        <>
          <div className="cm-stats">
            <div className="card cm-stat">
              <b>{toShip.length}</b>
              <span>por enviar</span>
            </div>
            <div className="card cm-stat">
              <b>{unreadMsgs}</b>
              <span>mensajes nuevos</span>
            </div>
            <div className="card cm-stat">
              <b>{unseen.length}</b>
              <span>novedades</span>
            </div>
          </div>
          {error && <p className="small danger">{error}</p>}

          {toShip.length > 0 && (
            <section className="card stack cm-ship">
              <h2>📦 Pendientes de enviar</h2>
              {toShip.map((e) => (
                <a key={e.id} className="row cm-ship-row" href={gmailLink(e.threadId)} target="_blank" rel="noreferrer">
                  <span className="grow">Pedido #{e.order}</span>
                  <span className="small muted">{KIND_LABEL[e.kind]} · {when(e.date)}</span>
                </a>
              ))}
            </section>
          )}

          <div className="row cm-filters">
            {(
              [
                ['all', 'Todo'],
                ['orders', 'Pedidos'],
                ['messages', 'Mensajes'],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button key={f} className={f === filter ? 'choice selected' : 'choice'} onClick={() => setFilter(f)}>
                {label}
              </button>
            ))}
            <span className="grow" />
            {unseen.length > 0 && (
              <button className="ghost small" onClick={() => db.cmEvents.where('seen').equals(0).modify({ seen: 1 })}>
                Marcar vistas
              </button>
            )}
          </div>

          <ul className="list">
            {shown.length === 0 && (
              <p className="muted center">{loading ? 'Buscando avisos…' : 'No hay avisos de Cardmarket en los últimos 60 días.'}</p>
            )}
            {shown.map((e) => (
              <li key={e.id} className={e.seen ? 'item cm-item' : 'item cm-item new'}>
                <span className="cm-emoji">{KIND_EMOJI[e.kind]}</span>
                <a
                  className="grow cm-body"
                  href={gmailLink(e.threadId)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => db.cmEvents.update(e.id, { seen: 1 })}
                >
                  <div className="row" style={{ gap: 6 }}>
                    <b className="small">{KIND_LABEL[e.kind]}</b>
                    {e.order && <span className="small muted">#{e.order}</span>}
                    {e.amount && <span className="small">{e.amount}</span>}
                    <span className="grow" />
                    <span className="small muted">{when(e.date)}</span>
                  </div>
                  <div className="cm-subject">{e.subject}</div>
                  <div className="small muted cm-snippet">{e.snippet}</div>
                </a>
              </li>
            ))}
          </ul>

          {isMember ? (
            <section className="card stack share-box">
              <p className="small" style={{ margin: 0 }}>🔐 Ves los avisos que comparte tu socio, cifrados de extremo a extremo.</p>
              <button
                className="ghost small"
                onClick={async () => {
                  await leaveGroup()
                  await db.cmEvents.clear()
                  setGroupState(null)
                }}
              >
                Dejar de recibir y borrar avisos de este móvil
              </button>
            </section>
          ) : (
            syncConfigured() && (
              <ShareBox
                onChange={async () => {
                  setGroupState(getGroup())
                  if (getGroup()?.role === 'owner') await pushEvents(await db.cmEvents.toArray())
                }}
              />
            )
          )}

          {connected && (
            <button
              className="ghost small"
              onClick={async () => {
                disconnect('gmail')
                await db.cmEvents.clear()
                setConnected(false)
              }}
            >
              Desconectar Gmail y borrar avisos de este móvil
            </button>
          )}
        </>
      )}
    </div>
  )
}

// ---------- Compartir (Dani) ----------

function ShareBox({ onChange }: { onChange: () => Promise<void> }) {
  const [partner, setPartner] = useState('')
  const [code, setCode] = useState(inviteCode())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      setCode(await createGroup(partner))
      await onChange()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    if (!code) return
    if (navigator.share) await navigator.share({ text: code }).catch(() => {})
    else {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    }
  }

  return (
    <section className="card stack share-box">
      <h2>🔐 Compartir con tu socio</h2>
      {code ? (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            Pásale este código por un canal privado. Lo pega en su app, en Cardmarket → "Tengo un código", y entra con el Gmail
            que invitaste. Todo va cifrado de extremo a extremo.
          </p>
          <code className="invite">{code}</code>
          <div className="row">
            <button className="primary grow" onClick={share}>{copied ? 'Copiado ✓' : 'Compartir código'}</button>
            <button
              className="secondary danger"
              onClick={async () => {
                await leaveGroup()
                setCode(null)
                await onChange()
              }}
            >
              Dejar de compartir
            </button>
          </div>
        </>
      ) : (
        <form className="stack" style={{ margin: 0 }} onSubmit={create}>
          <p className="small muted" style={{ margin: 0 }}>
            Tu socio verá en su app los mismos avisos, en directo. Solo su Gmail podrá acceder y el servidor no puede leer nada.
          </p>
          <input type="email" placeholder="Gmail de tu socio" value={partner} onChange={(e) => setPartner(e.target.value)} />
          <button className="primary" disabled={busy || !/@/.test(partner)}>{busy ? 'Creando…' : 'Crear invitación'}</button>
        </form>
      )}
      {err && <p className="small danger" style={{ margin: 0 }}>{err}</p>}
    </section>
  )
}

// ---------- Unirse (socio) ----------

function JoinBox({ onJoined }: { onJoined: () => void }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function join(e: React.FormEvent) {
    e.preventDefault()
    const inv = parseInvite(code)
    if (!inv) return setErr('El código no es válido')
    setBusy(true)
    setErr('')
    try {
      await joinGroup(inv.groupId, inv.key)
      onJoined()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!open)
    return (
      <button className="ghost small" onClick={() => setOpen(true)}>
        ¿Te lo comparte tu socio? Tengo un código →
      </button>
    )
  return (
    <form className="stack" style={{ margin: 0 }} onSubmit={join}>
      <input placeholder="Pega aquí el código (MT1…)" value={code} onChange={(e) => setCode(e.target.value)} />
      <button className="primary" disabled={busy || !code.trim()}>{busy ? 'Entrando…' : 'Entrar con Google y unirme'}</button>
      {err && <p className="small danger" style={{ margin: 0 }}>{err}</p>}
    </form>
  )
}
