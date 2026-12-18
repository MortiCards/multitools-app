import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { connect, disconnect, googleConfigured, isConnected, wasLinked } from '../googleAuth'
import { fetchCardmarket, fillBodies, gmailLink, type CmEvent } from '../cardmarket/gmail'
import { KIND_EMOJI, KIND_LABEL, STATUS_LABEL, isOrderKind, parseOrder, type CmKind } from '../cardmarket/parse'
import { parseInvite } from '../sync/crypto'
import { disablePush, enablePush, isIOS, isStandalone, pushConfigured, pushEnabled, pushSupported, refreshPush } from '../sync/push'
import {
  createGroup,
  deleteShared,
  getGroup,
  hashId,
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
  const all = useLiveQuery(() => db.cmEvents.orderBy('date').reverse().toArray(), []) ?? []
  const events = all.filter((e) => !e.deleted)
  const [connected, setConnected] = useState(isConnected('gmail'))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(location.search).get('cm'))
  useEffect(() => {
    if (location.search) history.replaceState(null, '', location.pathname)
  }, [])
  const reconciled = useRef(false)

  // Dueño: sube lo que falte (nuevos o con texto completado), solo tras comprobar qué borró el socio
  async function pushPending() {
    if (getGroup()?.role !== 'owner' || !reconciled.current) return
    const pending = (await db.cmEvents.toArray()).filter((e) => !e.deleted && (!e.pushedAt || e.dirty))
    const ids = await pushEvents(pending)
    const now = Date.now()
    await db.cmEvents.bulkUpdate(ids.map((id) => ({ key: id, changes: { pushedAt: now, dirty: 0 as const } })))
  }

  async function sync() {
    setLoading(true)
    setError('')
    try {
      const known = new Set((await db.cmEvents.toCollection().primaryKeys()) as string[])
      const fresh = await fetchCardmarket(known)
      if (fresh.length) await db.cmEvents.bulkPut(fresh)
      // Avisos guardados antes de leer el correo completo: se completa su texto
      const noBody = (await db.cmEvents.toArray()).filter((e) => !e.deleted && e.body === undefined)
      if (noBody.length) await db.cmEvents.bulkPut(await fillBodies(noBody))
      await pushPending()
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

  async function remove(id: string) {
    setOpenId(null)
    await db.cmEvents.update(id, { deleted: 1, seen: 1 })
    if (getGroup()) await deleteShared([id]).catch((e) => setError(`No se pudo borrar para tu socio: ${(e as Error).message}`))
  }

  const [group, setGroupState] = useState(getGroup())
  useEffect(() => {
    if (connected && group?.role !== 'member') sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // En directo con el grupo: el socio recibe los avisos; los dos ven los borrados del otro
  useEffect(() => {
    reconciled.current = false
    if (!group) return
    let stop = () => {}
    const byHash = async () => {
      const m = new Map<string, CmEvent>()
      for (const e of await db.cmEvents.toArray()) m.set(await hashId(e.id), e)
      return m
    }
    listen({
      onUpsert: async (incoming) => {
        if (group.role !== 'member') return
        const local = new Map((await db.cmEvents.toArray()).map((e) => [e.id, e]))
        const rows = incoming
          .filter((e) => !local.get(e.id)?.deleted)
          .map((e) => ({ ...e, seen: local.get(e.id)?.seen ?? (0 as const) }))
        if (rows.length) await db.cmEvents.bulkPut(rows)
      },
      onPresent: async (present) => {
        const gone: string[] = []
        for (const [h, e] of await byHash()) {
          if (e.deleted || present.has(h)) continue
          // Socio: todo lo que ya no está, se borró. Dueño: solo lo que ya había subido.
          if (group.role === 'member' || e.pushedAt) gone.push(e.id)
        }
        if (gone.length) await db.cmEvents.bulkUpdate(gone.map((id) => ({ key: id, changes: { deleted: 1 as const } })))
        reconciled.current = true
        await pushPending()
      },
      onRemoved: async (hashes) => {
        const map = await byHash()
        const ids = hashes.map((h) => map.get(h)?.id).filter((x): x is string => !!x)
        if (ids.length) await db.cmEvents.bulkUpdate(ids.map((id) => ({ key: id, changes: { deleted: 1 as const } })))
      },
    })
      .then((s) => (stop = s))
      .catch((e) => setError((e as Error).message))
    return () => stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group])

  const isMember = group?.role === 'member'
  const opened = openId ? events.find((e) => e.id === openId) ?? null : null

  function open(e: CmEvent) {
    setOpenId(e.id)
    if (!e.seen) db.cmEvents.update(e.id, { seen: 1 })
  }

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
                <button className="grow cm-body" onClick={() => open(e)}>
                  <div className="row" style={{ gap: 6 }}>
                    <b className="small">{KIND_LABEL[e.kind]}</b>
                    {e.order && <span className="small muted">#{e.order}</span>}
                    {e.amount && <span className="small">{e.amount}</span>}
                    <span className="grow" />
                    <span className="small muted">{when(e.date)}</span>
                  </div>
                  <div className="cm-subject">{e.subject}</div>
                  <div className="small muted cm-snippet">{e.snippet}</div>
                </button>
              </li>
            ))}
          </ul>

          {opened &&
            createPortal(
              <EventSheet
                event={opened}
                related={events}
                canOpenGmail={!isMember}
                onClose={() => setOpenId(null)}
                onDelete={() => remove(opened.id)}
              />,
              document.querySelector('.app') ?? document.body,
            )}

          {group && <NotifyBox />}

          {isMember ? (
            <section className="card stack share-box">
              <p className="small" style={{ margin: 0 }}>🔐 Ves los avisos que comparte tu socio, cifrados de extremo a extremo.</p>
              <button
                className="ghost small"
                onClick={async () => {
                  await disablePush()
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
                  // Grupo nuevo o cerrado: nada está subido todavía
                  await db.cmEvents.toCollection().modify((e) => {
                    delete e.pushedAt
                  })
                  setGroupState(getGroup())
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

// ---------- Ficha del aviso ----------

function EventSheet({
  event,
  related,
  canOpenGmail,
  onClose,
  onDelete,
}: {
  event: CmEvent
  related: CmEvent[]
  canOpenGmail: boolean
  onClose: () => void
  onDelete: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const order = event.order && isOrderKind(event.kind) ? event.order : null
  const sameOrder = order ? related.filter((e) => e.order === order).sort((a, b) => a.date - b.date) : []
  const status = sameOrder.filter((e) => isOrderKind(e.kind)).at(-1)?.kind
  // El correo de "nuevo pedido" suele traer la lista de artículos; si no, el de este aviso
  const sources = [...sameOrder.filter((e) => e.kind === 'sold'), event, ...sameOrder]
  const details = sources.map((e) => parseOrder(e.body ?? e.snippet))
  const pick = <K extends 'buyer' | 'cards' | 'total' | 'shipping' | 'fee' | 'net'>(k: K) => details.find((d) => d[k] != null)?.[k] ?? null
  const items = details.find((d) => d.items.length)?.items ?? []
  const buyer = pick('buyer')
  const cards = pick('cards')
  const total = pick('total') ?? event.amount
  const money = { shipping: pick('shipping'), fee: pick('fee'), net: pick('net') }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
          <span className="cm-emoji">{KIND_EMOJI[event.kind]}</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <b>{KIND_LABEL[event.kind]}</b>
            <div className="small muted">
              {new Date(event.date).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}
            </div>
          </div>
          <button className="ghost small" onClick={onClose}>Cerrar</button>
        </div>

        {order && (
          <section className="card stack cm-order">
            <div className="row">
              <h2 className="grow" style={{ margin: 0 }}>Pedido #{order}</h2>
              {status && <span className={`cm-status cm-status-${status}`}>{STATUS_LABEL[status]}</span>}
            </div>
            <div className="cm-order-grid">
              <div><span className="small muted">Comprador</span><b>{buyer ?? '—'}</b></div>
              <div><span className="small muted">Cartas</span><b>{cards ?? '—'}</b></div>
              <div><span className="small muted">Importe</span><b>{total ?? '—'}</b></div>
            </div>
            {items.length > 0 && (
              <ul className="cm-items">
                {items.map((it, i) => (
                  <li key={i} className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className="cm-qty">{it.qty}×</span>
                    <span className="grow">
                      {it.name}
                      {it.meta && <span className="small muted cm-meta">{it.meta}</span>}
                    </span>
                    {it.price && <span className="small muted">{it.price}</span>}
                  </li>
                ))}
              </ul>
            )}
            {(money.shipping || money.fee || money.net) && (
              <div className="cm-money small">
                {money.shipping && <div className="row"><span className="grow muted">Envío</span>{money.shipping}</div>}
                {money.fee && <div className="row"><span className="grow muted">Comisión</span>−{money.fee}</div>}
                {money.net && <div className="row"><b className="grow">Te queda</b><b>{money.net}</b></div>}
              </div>
            )}
          </section>
        )}

        <h2 style={{ margin: 0 }}>{event.subject}</h2>
        <div className="cm-mail">{event.body?.trim() || event.snippet}</div>

        <div className="row">
          {canOpenGmail && (
            <a className="secondary grow center" href={gmailLink(event.threadId)} target="_blank" rel="noreferrer">
              Abrir en Gmail
            </a>
          )}
          {confirm ? (
            <button className="secondary danger grow" onClick={onDelete}>Sí, borrar para los dos</button>
          ) : (
            <button className="secondary danger grow" onClick={() => setConfirm(true)}>🗑 Borrar aviso</button>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------- Notificaciones ----------

function NotifyBox() {
  const [on, setOn] = useState(pushSupported() && pushEnabled())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    refreshPush().catch(() => {})
  }, [])

  if (!pushConfigured()) return null

  async function toggle() {
    setBusy(true)
    setErr('')
    try {
      if (on) await disablePush()
      else await enablePush()
      setOn(!on)
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card stack share-box">
      <h2>🔔 Notificaciones</h2>
      {isIOS() && !isStandalone() ? (
        <p className="small muted" style={{ margin: 0 }}>
          En iPhone solo llegan si la app está en la pantalla de inicio: botón Compartir → "Añadir a pantalla de inicio",
          y ábrela desde ahí.
        </p>
      ) : !pushSupported() ? (
        <p className="small muted" style={{ margin: 0 }}>Este navegador no admite notificaciones.</p>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            {on
              ? 'Este móvil recibe un aviso con cada pedido nuevo, pago o mensaje de Cardmarket.'
              : 'Recibe un aviso en este móvil con cada pedido nuevo, pago o mensaje de Cardmarket, aunque la app esté cerrada.'}
          </p>
          <button className={on ? 'secondary' : 'primary'} onClick={toggle} disabled={busy}>
            {busy ? 'Un momento…' : on ? 'Desactivar en este móvil' : 'Activar notificaciones'}
          </button>
        </>
      )}
      {err && <p className="small danger" style={{ margin: 0 }}>{err}</p>}
    </section>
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
                await disablePush()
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
