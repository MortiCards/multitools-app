// Sincronización cifrada de los avisos de Cardmarket entre socios, con Firebase (plan gratuito).
// Firebase se carga solo cuando se usa, para no hacer más pesada la app.
import { FIREBASE_CONFIG } from '../config'
import { connect, getToken } from '../googleAuth'
import { newKey, open, seal, makeInvite, type Sealed } from './crypto'
import type { CmEvent } from '../cardmarket/gmail'

export const syncConfigured = () => FIREBASE_CONFIG !== null

const GROUP_KEY = 'cm.group'
export interface GroupInfo {
  groupId: string
  key: string
  role: 'owner' | 'member'
  email: string
}
export const getGroup = (): GroupInfo | null => JSON.parse(localStorage.getItem(GROUP_KEY) ?? 'null')
const setGroup = (g: GroupInfo | null) =>
  g ? localStorage.setItem(GROUP_KEY, JSON.stringify(g)) : localStorage.removeItem(GROUP_KEY)

let ready: Promise<{
  app: import('firebase/app').FirebaseApp
  fs: typeof import('firebase/firestore')
  db: import('firebase/firestore').Firestore
  email: string
}> | null = null

// Entra en Firebase con la cuenta de Google del móvil
export async function init() {
  ready ??= (async () => {
    const [{ initializeApp }, auth, fs] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ])
    const app = initializeApp(FIREBASE_CONFIG!)
    const a = auth.getAuth(app)
    if (!getToken('identity')) await connect('identity')
    const cred = auth.GoogleAuthProvider.credential(null, getToken('identity')!)
    const user = (await auth.signInWithCredential(a, cred)).user
    return { app, fs, db: fs.getFirestore(app), email: user.email!.toLowerCase() }
  })()
  try {
    return await ready
  } catch (e) {
    ready = null
    throw e
  }
}

// Dani: crea el grupo, invita al socio por su Gmail y devuelve el código de invitación
export async function createGroup(partnerEmail: string): Promise<string> {
  const { fs, db, email } = await init()
  const ref = fs.doc(fs.collection(db, 'groups'))
  await fs.setDoc(ref, {
    owner: email,
    members: [email, partnerEmail.trim().toLowerCase()],
    createdAt: fs.serverTimestamp(),
  })
  const key = await newKey()
  setGroup({ groupId: ref.id, key, role: 'owner', email })
  return makeInvite(ref.id, key)
}

export function inviteCode() {
  const g = getGroup()
  return g ? makeInvite(g.groupId, g.key) : null
}

// Sube (o actualiza) avisos, cifrados. Devuelve los ids subidos.
export async function pushEvents(events: CmEvent[]): Promise<string[]> {
  const g = getGroup()
  const live = events.filter((e) => !e.deleted)
  if (!g || g.role !== 'owner' || live.length === 0) return []
  const { fs, db } = await init()
  for (let i = 0; i < live.length; i += 400) {
    const batch = fs.writeBatch(db)
    for (const e of live.slice(i, i + 400)) {
      const { seen: _s, deleted: _d, pushedAt: _p, dirty: _y, ...data } = e
      void _s, void _d, void _p, void _y
      batch.set(fs.doc(db, 'groups', g.groupId, 'events', await hashId(e.id)), {
        ...(await seal(g.key, data)),
        at: fs.serverTimestamp(),
      })
    }
    await batch.commit()
  }
  return live.map((e) => e.id)
}

// Borra avisos del grupo: desaparecen también para el socio
export async function deleteShared(ids: string[]) {
  const g = getGroup()
  if (!g || ids.length === 0) return
  const { fs, db } = await init()
  const batch = fs.writeBatch(db)
  for (const id of ids) batch.delete(fs.doc(db, 'groups', g.groupId, 'events', await hashId(id)))
  await batch.commit()
}

export async function hashId(id: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id))
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Socio: se une con el código y recibe los avisos en directo
export async function joinGroup(groupId: string, key: string) {
  const { fs, db, email } = await init()
  const snap = await fs.getDoc(fs.doc(db, 'groups', groupId)).catch(() => null)
  if (!snap?.exists()) throw new Error(`Esta cuenta (${email}) no está invitada a ese grupo`)
  setGroup({ groupId, key, role: 'member', email })
}

type Shared = Omit<CmEvent, 'seen' | 'deleted' | 'pushedAt' | 'dirty'>

// Escucha el grupo en directo. `onUpsert`: avisos nuevos o actualizados.
// `onPresent`: en la primera carga, los ids (hash) que siguen existiendo, para detectar borrados hechos sin conexión.
// `onRemoved`: hashes de avisos borrados ahora.
export async function listen(handlers: {
  onUpsert: (events: Shared[]) => void
  onPresent: (hashes: Set<string>) => void
  onRemoved: (hashes: string[]) => void
}): Promise<() => void> {
  const g = getGroup()
  if (!g) return () => {}
  const { fs, db } = await init()
  let first = true
  return fs.onSnapshot(fs.collection(db, 'groups', g.groupId, 'events'), async (snap) => {
    if (first) {
      first = false
      handlers.onPresent(new Set(snap.docs.map((d) => d.id)))
    }
    const up: Shared[] = []
    const removed: string[] = []
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') {
        removed.push(ch.doc.id)
        continue
      }
      try {
        up.push(await open<Shared>(g.key, ch.doc.data() as Sealed))
      } catch {
        /* clave incorrecta: se ignora */
      }
    }
    if (up.length) handlers.onUpsert(up)
    if (removed.length) handlers.onRemoved(removed)
  })
}

export async function leaveGroup() {
  const g = getGroup()
  if (g?.role === 'owner') {
    const { fs, db } = await init()
    const evs = await fs.getDocs(fs.collection(db, 'groups', g.groupId, 'events'))
    for (const d of evs.docs) await fs.deleteDoc(d.ref)
    await fs.deleteDoc(fs.doc(db, 'groups', g.groupId))
  }
  setGroup(null)
}
