import Dexie, { type EntityTable } from 'dexie'

// Todos los datos viven en el propio dispositivo (IndexedDB). Nada sale del móvil.

export interface Profile {
  id: 1
  name: string
  accent: string
  createdAt: number
}

export interface Reminder {
  id?: number
  title: string
  due: number | null // timestamp ms, o null si no tiene fecha
  done: 0 | 1
  createdAt: number
}

export interface DashboardWidget {
  id: string // id del widget, p. ej. 'today'
  order: number
  visible: 0 | 1
}

export const db = new Dexie('multitools') as Dexie & {
  profile: EntityTable<Profile, 'id'>
  reminders: EntityTable<Reminder, 'id'>
  widgets: EntityTable<DashboardWidget, 'id'>
}

db.version(1).stores({
  profile: 'id',
  reminders: '++id, due, done',
  widgets: 'id, order',
})

// ---- Copia de seguridad ----

export async function exportBackup(): Promise<Blob> {
  const data = {
    app: 'multitools',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: await db.profile.toArray(),
    reminders: await db.reminders.toArray(),
    widgets: await db.widgets.toArray(),
  }
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
}

export async function importBackup(file: File): Promise<void> {
  const data = JSON.parse(await file.text())
  if (data?.app !== 'multitools') throw new Error('El archivo no es una copia de Multitools')
  await db.transaction('rw', db.profile, db.reminders, db.widgets, async () => {
    await Promise.all([db.profile.clear(), db.reminders.clear(), db.widgets.clear()])
    await db.profile.bulkAdd(data.profile ?? [])
    await db.reminders.bulkAdd(data.reminders ?? [])
    await db.widgets.bulkAdd(data.widgets ?? [])
  })
}

// Pide al navegador que no borre los datos aunque falte espacio.
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    /* no soportado: no pasa nada */
  }
}
