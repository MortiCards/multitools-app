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
  kind: CmKind
  order: string | null
  amount: string | null
  seen: 0 | 1
}

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me'

interface ListResp { messages?: { id: string; threadId: string }[] }
interface MsgResp {
  id: string
  threadId: string
  internalDate: string
  snippet: string
  payload: { headers: { name: string; value: string }[] }
}

const decode = (s: string) => {
  const t = document.createElement('textarea')
  t.innerHTML = s
  return t.value
}

// Trae los avisos de los últimos `days` días que aún no estén guardados
export async function fetchCardmarket(knownIds: Set<string>, days = 60): Promise<CmEvent[]> {
  const q = encodeURIComponent(`${CARDMARKET_QUERY} newer_than:${days}d`)
  const list = await googleFetch<ListResp>('gmail', `${GMAIL}/messages?q=${q}&maxResults=100`)
  const fresh = (list.messages ?? []).filter((m) => !knownIds.has(m.id))
  const out: CmEvent[] = []
  // De 10 en 10 para no saturar
  for (let i = 0; i < fresh.length; i += 10) {
    const batch = await Promise.all(
      fresh.slice(i, i + 10).map((m) =>
        googleFetch<MsgResp>('gmail', `${GMAIL}/messages/${m.id}?format=metadata&metadataHeaders=Subject`),
      ),
    )
    for (const m of batch) {
      const subject = m.payload.headers.find((h) => h.name.toLowerCase() === 'subject')?.value ?? '(sin asunto)'
      const snippet = decode(m.snippet ?? '')
      out.push({
        id: m.id,
        threadId: m.threadId,
        date: Number(m.internalDate),
        subject,
        snippet,
        kind: classify(subject, snippet),
        order: orderNumber(`${subject} ${snippet}`),
        amount: amount(`${subject} ${snippet}`),
        seen: 0,
      })
    }
  }
  return out
}

export const gmailLink = (threadId: string) => `https://mail.google.com/mail/u/0/#all/${threadId}`
