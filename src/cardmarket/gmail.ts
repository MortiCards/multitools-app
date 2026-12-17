import { googleFetch } from '../googleAuth'
import { amount, classify, orderNumber, type CmKind } from './parse'

// Remitentes de los avisos de Cardmarket (se buscan ambos por si acaso)
export const CARDMARKET_QUERY = 'from:(cardmarket.com OR carmarket.com)'

export interface CmEvent {
  id: string // id del mensaje de Gmail
  threadId: string
  date: number
  subject: string
  snippet: string
  body?: string // texto del correo (máx. 20.000 caracteres)
  kind: CmKind
  order: string | null
  amount: string | null
  seen: 0 | 1
  deleted?: 0 | 1 // borrado por ti o tu socio: no se vuelve a mostrar
  pushedAt?: number // cuándo se subió al grupo compartido
  dirty?: 0 | 1 // cambió (p. ej. se completó el texto) y hay que volver a subirlo
}

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me'
const MAX_BODY = 20_000

interface ListResp { messages?: { id: string; threadId: string }[] }
interface Part {
  mimeType: string
  body?: { data?: string }
  parts?: Part[]
  headers?: { name: string; value: string }[]
}
interface MsgResp {
  id: string
  threadId: string
  internalDate: string
  snippet: string
  payload: Part
}

const decodeEntities = (s: string) => {
  const t = document.createElement('textarea')
  t.innerHTML = s
  return t.value
}

function b64urlToText(data: string) {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

function findPart(p: Part, mime: string): Part | null {
  if (p.mimeType === mime && p.body?.data) return p
  for (const c of p.parts ?? []) {
    const f = findPart(c, mime)
    if (f) return f
  }
  return null
}

// HTML → texto legible conservando saltos de línea de párrafos, filas y listas
export function htmlToText(html: string) {
  const doc = new DOMParser().parseFromString(
    html
      .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, '$&\n')
      .replace(/<\/t[dh]>/gi, '$& \t'),
    'text/html',
  )
  doc.querySelectorAll('style,script,head').forEach((n) => n.remove())
  return (doc.body.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function extractBody(payload: Part): string {
  const plain = findPart(payload, 'text/plain')
  if (plain) return b64urlToText(plain.body!.data!).replace(/\r/g, '').trim().slice(0, MAX_BODY)
  const html = findPart(payload, 'text/html')
  if (html) return htmlToText(b64urlToText(html.body!.data!)).slice(0, MAX_BODY)
  return ''
}

function toEvent(m: MsgResp): CmEvent {
  const subject = m.payload.headers?.find((h) => h.name.toLowerCase() === 'subject')?.value ?? '(sin asunto)'
  const snippet = decodeEntities(m.snippet ?? '')
  const body = extractBody(m.payload)
  const text = `${subject}\n${body || snippet}`
  return {
    id: m.id,
    threadId: m.threadId,
    date: Number(m.internalDate),
    subject,
    snippet,
    body,
    kind: classify(subject, snippet),
    order: orderNumber(text),
    amount: amount(text),
    seen: 0,
  }
}

const getFull = (id: string) => googleFetch<MsgResp>('gmail', `${GMAIL}/messages/${id}?format=full`)

// Trae los avisos de los últimos `days` días que aún no estén guardados
export async function fetchCardmarket(knownIds: Set<string>, days = 60): Promise<CmEvent[]> {
  const q = encodeURIComponent(`${CARDMARKET_QUERY} newer_than:${days}d`)
  const list = await googleFetch<ListResp>('gmail', `${GMAIL}/messages?q=${q}&maxResults=100`)
  const fresh = (list.messages ?? []).filter((m) => !knownIds.has(m.id))
  const out: CmEvent[] = []
  for (let i = 0; i < fresh.length; i += 10) {
    const batch = await Promise.all(fresh.slice(i, i + 10).map((m) => getFull(m.id)))
    out.push(...batch.map(toEvent))
  }
  return out
}

// Completa el texto de avisos guardados antes de que la app leyera el correo entero
export async function fillBodies(events: CmEvent[]): Promise<CmEvent[]> {
  const out: CmEvent[] = []
  for (let i = 0; i < events.length; i += 10) {
    const batch = await Promise.all(events.slice(i, i + 10).map((e) => getFull(e.id)))
    batch.forEach((m, j) => {
      const fresh = toEvent(m)
      const old = events[i + j]
      out.push({ ...old, body: fresh.body, order: fresh.order ?? old.order, amount: fresh.amount ?? old.amount, dirty: 1 })
    })
  }
  return out
}

export const gmailLink = (threadId: string) => `https://mail.google.com/mail/u/0/#all/${threadId}`
