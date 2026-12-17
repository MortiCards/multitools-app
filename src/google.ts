import { GOOGLE_CLIENT_ID } from './config'

// Conexión con Google desde el propio móvil (sin servidor).
// Se pide solo acceso a eventos y a la lista de calendarios.
const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
].join(' ')

const TOKEN_KEY = 'google.token'
const SELECTED_KEY = 'google.calendars'

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    google?: any
  }
}

export const googleConfigured = () => GOOGLE_CLIENT_ID.length > 0

interface StoredToken {
  access_token: string
  expires_at: number
}

function readToken(): StoredToken | null {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as StoredToken | null
    if (t && t.expires_at > Date.now() + 60_000) return t
  } catch {
    /* ignorar */
  }
  return null
}

export const isGoogleConnected = () => readToken() !== null
export const wasGoogleLinked = () => localStorage.getItem(TOKEN_KEY) !== null

let scriptPromise: Promise<void> | null = null
function loadScript() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('No se pudo cargar Google'))
    document.head.appendChild(s)
  })
  return scriptPromise
}

// Abre la ventana de Google y guarda un permiso de ~1 hora.
export async function connectGoogle(): Promise<void> {
  if (!googleConfigured()) throw new Error('Falta configurar el acceso de Google')
  await loadScript()
  await new Promise<void>((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPES,
      callback: (resp: any) => {
        if (resp.error) return reject(new Error(resp.error_description || resp.error))
        const t: StoredToken = {
          access_token: resp.access_token,
          expires_at: Date.now() + Number(resp.expires_in) * 1000,
        }
        localStorage.setItem(TOKEN_KEY, JSON.stringify(t))
        resolve()
      },
      error_callback: (err: any) => reject(new Error(err?.message ?? 'Conexión cancelada')),
    })
    client.requestAccessToken({ prompt: wasGoogleLinked() ? '' : 'consent' })
  })
}

export function disconnectGoogle() {
  const t = readToken()
  if (t && window.google) window.google.accounts.oauth2.revoke(t.access_token, () => {})
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(SELECTED_KEY)
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const t = readToken()
  if (!t) throw new Error('Sesión de Google caducada')
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${t.access_token}`, 'Content-Type': 'application/json', ...init?.headers },
  })
  if (res.status === 401) {
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ ...t, expires_at: 0 }))
    throw new Error('Sesión de Google caducada')
  }
  if (!res.ok) throw new Error(`Google respondió ${res.status}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

export interface GCalendar {
  id: string
  summary: string
  backgroundColor: string
  accessRole: 'owner' | 'writer' | 'reader' | 'freeBusyReader'
  primary?: boolean
}

export async function listCalendars(): Promise<GCalendar[]> {
  const r = await api<{ items: GCalendar[] }>('/users/me/calendarList?minAccessRole=reader')
  return r.items
}

export function getSelectedCalendars(): string[] | null {
  try {
    return JSON.parse(localStorage.getItem(SELECTED_KEY) ?? 'null')
  } catch {
    return null
  }
}
export function setSelectedCalendars(ids: string[]) {
  localStorage.setItem(SELECTED_KEY, JSON.stringify(ids))
}

export interface GEvent {
  id: string
  calendarId: string
  title: string
  date: string // YYYY-MM-DD
  start: string | null
  end: string | null
  color: string
  notes: string
  htmlLink: string
}

const hhmm = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const localDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function listEvents(cal: GCalendar, from: string, to: string): Promise<GEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date(from + 'T00:00').toISOString(),
    timeMax: new Date(to + 'T23:59:59').toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  })
  const r = await api<{ items: any[] }>(`/calendars/${encodeURIComponent(cal.id)}/events?${params}`)
  return r.items
    .filter((e) => e.status !== 'cancelled')
    .map((e) => {
      const allDay = !!e.start?.date
      return {
        id: e.id,
        calendarId: cal.id,
        title: e.summary ?? '(Sin título)',
        date: allDay ? e.start.date : localDate(e.start.dateTime),
        start: allDay ? null : hhmm(e.start.dateTime),
        end: allDay ? null : hhmm(e.end.dateTime),
        color: cal.backgroundColor,
        notes: e.description ?? '',
        htmlLink: e.htmlLink,
      }
    })
}

function nextDay(date: string) {
  const d = new Date(date + 'T00:00')
  d.setDate(d.getDate() + 1)
  return localDate(d.toISOString())
}

function toGoogleBody(e: { title: string; date: string; start: string | null; end: string | null; notes: string }) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (e.start === null) {
    return { summary: e.title, description: e.notes, start: { date: e.date }, end: { date: nextDay(e.date) } }
  }
  const end = e.end && e.end > e.start ? e.end : e.start
  return {
    summary: e.title,
    description: e.notes,
    start: { dateTime: `${e.date}T${e.start}:00`, timeZone: tz },
    end: { dateTime: `${e.date}T${end}:00`, timeZone: tz },
  }
}

type EventInput = Parameters<typeof toGoogleBody>[0]

export const createEvent = (calendarId: string, e: EventInput) =>
  api(`/calendars/${encodeURIComponent(calendarId)}/events`, { method: 'POST', body: JSON.stringify(toGoogleBody(e)) })

export const updateEvent = (calendarId: string, id: string, e: EventInput) =>
  api(`/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(toGoogleBody(e)),
  })

export const deleteEvent = (calendarId: string, id: string) =>
  api(`/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}`, { method: 'DELETE' })
