// Notificaciones al móvil de pedidos y mensajes nuevos de Cardmarket.
// Cada móvil que las activa guarda su "dirección de aviso" (token de Firebase Cloud Messaging) en el grupo.
// El script de Google del Gmail de Dani (scripts/cardmarket-avisos.gs) las usa para avisar.
import { FCM_VAPID_KEY } from '../config'
import { getToken } from '../googleAuth'
import { getGroup, hashId, init } from './firebase'

const PUSH_KEY = 'cm.push'

export const pushConfigured = () => FCM_VAPID_KEY !== null

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export const pushEnabled = () => !!localStorage.getItem(PUSH_KEY) && Notification.permission === 'granted'

export async function enablePush() {
  const g = getGroup()
  if (!g) throw new Error('Primero hay que compartir Cardmarket con tu socio')
  if (!FCM_VAPID_KEY) throw new Error('Falta configurar las notificaciones')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('No has dado permiso para las notificaciones. Actívalo en Ajustes del móvil.')
  await register(g.groupId)
}

// La dirección de aviso de un móvil puede cambiar (el navegador la renueva) o el script la borra
// si un envío falla. Al abrir la app se vuelve a apuntar, para que los avisos no se corten sin avisar.
export async function refreshPush() {
  const g = getGroup()
  // Solo si ya hay sesión de Google: nunca abrir una ventana de inicio de sesión por esto
  if (!g || !FCM_VAPID_KEY || !pushSupported() || !pushEnabled() || !getToken('identity')) return
  await register(g.groupId)
}

async function register(groupId: string) {
  const { app, fs, db, email } = await init()
  const m = await import('firebase/messaging')
  if (!(await m.isSupported())) throw new Error('Este navegador no admite notificaciones')
  const reg = await navigator.serviceWorker.ready
  const token = await m.getToken(m.getMessaging(app), { vapidKey: FCM_VAPID_KEY!, serviceWorkerRegistration: reg })
  const old = localStorage.getItem(PUSH_KEY)
  if (old && old !== token) await fs.deleteDoc(fs.doc(db, 'groups', groupId, 'devices', await hashId(old))).catch(() => {})
  await fs.setDoc(fs.doc(db, 'groups', groupId, 'devices', await hashId(token)), {
    email,
    token,
    device: isIOS() ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Otro',
    at: fs.serverTimestamp(),
  })
  localStorage.setItem(PUSH_KEY, token)
}

export async function disablePush() {
  const token = localStorage.getItem(PUSH_KEY)
  localStorage.removeItem(PUSH_KEY)
  const g = getGroup()
  if (!token || !g) return
  try {
    const { app, fs, db } = await init()
    await fs.deleteDoc(fs.doc(db, 'groups', g.groupId, 'devices', await hashId(token)))
    const m = await import('firebase/messaging')
    await m.deleteToken(m.getMessaging(app))
  } catch {
    /* si falla, el script lo limpia cuando el token deje de valer */
  }
}
