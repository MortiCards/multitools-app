import { connect, disconnect, googleConfigured, googleFetch, isConnected, wasLinked } from './googleAuth'

// Google Calendar. La autenticación está en googleAuth.ts.
const SELECTED_KEY = 'google.calendars'

export { googleConfigured }
export const isGoogleConnected = () => isConnected('calendar')
export const wasGoogleLinked = () => wasLinked('calendar')
export const connectGoogle = () => connect('calendar')
export function disconnectGoogle() {
  disconnect('calendar')
  localStorage.removeItem(SELECTED_KEY)
}

const api = <T,>(path: string, init?: RequestInit) =>
  googleFetch<T>('calendar', `https://www.googleapis.com/calendar/v3${path}`, init)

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
