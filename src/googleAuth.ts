import { GOOGLE_CLIENT_ID } from './config'

// Inicio de sesión con Google desde el propio móvil (sin servidor).
// Cada función de la app pide solo los permisos que necesita y guarda su propio permiso (~1 hora).

export type GoogleFeature = 'calendar' | 'gmail' | 'identity'

const SCOPES: Record<GoogleFeature, string> = {
  calendar: [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  ].join(' '),
  gmail: 'https://www.googleapis.com/auth/gmail.readonly',
  identity: 'openid email profile', // para entrar en Firebase (compartir)
}

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    google?: any
  }
}

interface StoredToken {
  access_token: string
  expires_at: number
}

const key = (f: GoogleFeature) => (f === 'calendar' ? 'google.token' : `google.token.${f}`)

export const googleConfigured = () => GOOGLE_CLIENT_ID.length > 0

export function getToken(f: GoogleFeature): string | null {
  try {
    const t = JSON.parse(localStorage.getItem(key(f)) ?? 'null') as StoredToken | null
    if (t && t.expires_at > Date.now() + 60_000) return t.access_token
  } catch {
    /* ignorar */
  }
  return null
}

export const isConnected = (f: GoogleFeature) => getToken(f) !== null
export const wasLinked = (f: GoogleFeature) => localStorage.getItem(key(f)) !== null

export function invalidate(f: GoogleFeature) {
  const raw = localStorage.getItem(key(f))
  if (raw) localStorage.setItem(key(f), JSON.stringify({ ...JSON.parse(raw), expires_at: 0 }))
}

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

export async function connect(f: GoogleFeature): Promise<void> {
  if (!googleConfigured()) throw new Error('Falta configurar el acceso de Google')
  await loadScript()
  await new Promise<void>((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPES[f],
      callback: (resp: any) => {
        if (resp.error) return reject(new Error(resp.error_description || resp.error))
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(resp, ...SCOPES[f].split(' ')))
          return reject(new Error('Faltan permisos: marca todas las casillas al conectar'))
        localStorage.setItem(
          key(f),
          JSON.stringify({ access_token: resp.access_token, expires_at: Date.now() + Number(resp.expires_in) * 1000 }),
        )
        resolve()
      },
      error_callback: (err: any) => reject(new Error(err?.message ?? 'Conexión cancelada')),
    })
    client.requestAccessToken({ prompt: wasLinked(f) ? '' : 'consent' })
  })
}

export function disconnect(f: GoogleFeature) {
  const t = getToken(f)
  if (t && window.google) window.google.accounts.oauth2.revoke(t, () => {})
  localStorage.removeItem(key(f))
}

export async function googleFetch<T>(f: GoogleFeature, url: string, init?: RequestInit): Promise<T> {
  const token = getToken(f)
  if (!token) throw new Error('Sesión de Google caducada')
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init?.headers },
  })
  if (res.status === 401) {
    invalidate(f)
    throw new Error('Sesión de Google caducada')
  }
  if (!res.ok) throw new Error(`Google respondió ${res.status}`)
  return res.status === 204 ? (undefined as T) : res.json()
}
