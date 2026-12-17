import { useCallback, useEffect, useState } from 'react'
import {
  connectGoogle,
  getSelectedCalendars,
  googleConfigured,
  isGoogleConnected,
  listCalendars,
  listEvents,
  setSelectedCalendars,
  wasGoogleLinked,
  type GCalendar,
  type GEvent,
} from '../google'

export type GoogleStatus = 'unconfigured' | 'disconnected' | 'expired' | 'loading' | 'ready' | 'error'

// Carga calendarios y eventos de Google para el rango visible.
export function useGoogleCalendar(from: string, to: string) {
  const [calendars, setCalendars] = useState<GCalendar[]>([])
  const [selected, setSelected] = useState<string[]>(() => getSelectedCalendars() ?? [])
  const [events, setEvents] = useState<GEvent[]>([])
  const [status, setStatus] = useState<GoogleStatus>(() =>
    !googleConfigured() ? 'unconfigured' : isGoogleConnected() ? 'loading' : wasGoogleLinked() ? 'expired' : 'disconnected',
  )
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  const refresh = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!googleConfigured() || !isGoogleConnected()) return
    let cancelled = false
    setStatus('loading')
    ;(async () => {
      try {
        const cals = await listCalendars()
        let sel = getSelectedCalendars()
        if (!sel) {
          sel = cals.filter((c) => c.primary || c.accessRole !== 'freeBusyReader').map((c) => c.id)
          setSelectedCalendars(sel)
        }
        const visible = cals.filter((c) => sel!.includes(c.id))
        const lists = await Promise.all(visible.map((c) => listEvents(c, from, to)))
        if (cancelled) return
        setCalendars(cals)
        setSelected(sel)
        setEvents(lists.flat())
        setStatus('ready')
      } catch (e) {
        if (cancelled) return
        const msg = (e as Error).message
        setError(msg)
        setStatus(msg.includes('caducada') ? 'expired' : 'error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [from, to, tick])

  async function connect() {
    setError('')
    try {
      await connectGoogle()
      refresh()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  function toggleCalendar(id: string) {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
    setSelectedCalendars(next)
    setSelected(next)
    refresh()
  }

  const writable = calendars.filter((c) => selected.includes(c.id) && (c.accessRole === 'owner' || c.accessRole === 'writer'))

  return { status, error, calendars, selected, events, writable, connect, refresh, toggleCalendar }
}
