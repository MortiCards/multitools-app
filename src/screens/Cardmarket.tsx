import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { connect, disconnect, googleConfigured, isConnected, wasLinked } from '../googleAuth'
import { fetchCardmarket, gmailLink, type CmEvent } from '../cardmarket/gmail'
import { KIND_EMOJI, KIND_LABEL, type CmKind } from '../cardmarket/parse'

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

  useEffect(() => {
    if (connected) sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

      {!connected ? (
        <section className="card stack">
          <h2>{wasLinked('gmail') ? 'Vuelve a conectar Gmail' : 'Conecta tu Gmail'}</h2>
          <p className="muted small" style={{ margin: 0 }}>
            La app lee <b>solo</b> los avisos de Cardmarket, con permiso de solo lectura. Los correos no pasan por ningún
            servidor: se leen y se guardan en este móvil.
          </p>
          <button className="primary" onClick={doConnect}>Conectar Gmail</button>
          {error && <p className="small danger" style={{ margin: 0 }}>{error}</p>}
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
        </>
      )}
    </div>
  )
}
