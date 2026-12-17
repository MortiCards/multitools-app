import Dexie, { type EntityTable } from 'dexie'
import type { GymLog, GymProfile } from './gym/planner'
import type { ModuleId } from './modules/registry'
import type { CmEvent } from './cardmarket/gmail'
import type { BodyProfile, WeightLog } from './body/calc'
import type { FoodItem } from './calories/ai'

// Todos los datos viven en el propio dispositivo (IndexedDB). Nada sale del móvil.

export interface Profile {
  id: 1
  name: string
  accent: string
  createdAt: number
  enabledApps?: ModuleId[] // apps activadas; sin valor = todas las públicas
  unlocked?: boolean // ha introducido el código de apps privadas
}

export interface Reminder {
  id?: number
  title: string
  due: number | null // timestamp ms, o null si no tiene fecha
  done: 0 | 1
  createdAt: number
}

export interface CalendarEvent {
  id?: number
  uid: string // id global, servirá para compartir calendarios más adelante
  title: string
  date: string // 'YYYY-MM-DD'
  start: string | null // 'HH:MM' o null si es de todo el día
  end: string | null
  color: string
  notes: string
  createdAt: number
}

// ---- Contador de calorías ----
export interface FoodLog {
  id?: number
  date: string // 'YYYY-MM-DD'
  time: number // timestamp ms
  name: string
  items: FoodItem[]
  kcal: number
  protein: number
  carbs: number
  fat: number
  photo?: string // miniatura JPEG en data URL
  source: 'ai' | 'manual'
  notes?: string
}

export interface CalSettings {
  id: 1
  apiKey?: string // clave de Anthropic de esta persona; solo vive en este móvil
  model?: string // modelo de Gemini
  manualTarget?: number // objetivo de kcal si no se usa el de Medidas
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
  events: EntityTable<CalendarEvent, 'id'>
  gymProfile: EntityTable<GymProfile, 'id'>
  gymLogs: EntityTable<GymLog, 'id'>
  cmEvents: EntityTable<CmEvent, 'id'>
  bodyProfile: EntityTable<BodyProfile, 'id'>
  weights: EntityTable<WeightLog, 'id'>
  foodLogs: EntityTable<FoodLog, 'id'>
  calSettings: EntityTable<CalSettings, 'id'>
}

db.version(1).stores({
  profile: 'id',
  reminders: '++id, due, done',
  widgets: 'id, order',
})

db.version(2).stores({
  events: '++id, &uid, date',
})

db.version(3).stores({
  gymProfile: 'id',
  gymLogs: '++id, date',
})

db.version(4).stores({
  cmEvents: 'id, date, kind, order, seen',
})

// Medidas: perfil corporal (altura fija, edad, sexo, actividad, objetivo) y pesos
db.version(5).stores({
  bodyProfile: 'id',
  weights: '++id, &date',
})

// Contador de calorías: comidas y ajustes (clave de IA, objetivo manual)
db.version(6).stores({
  foodLogs: '++id, date',
  calSettings: 'id',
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
    events: await db.events.toArray(),
    gymProfile: await db.gymProfile.toArray(),
    gymLogs: await db.gymLogs.toArray(),
    bodyProfile: await db.bodyProfile.toArray(),
    weights: await db.weights.toArray(),
    foodLogs: await db.foodLogs.toArray(),
  }
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
}

export async function importBackup(file: File): Promise<void> {
  const data = JSON.parse(await file.text())
  if (data?.app !== 'multitools') throw new Error('El archivo no es una copia de Multitools')
  const tables = [db.profile, db.reminders, db.widgets, db.events, db.gymProfile, db.gymLogs, db.bodyProfile, db.weights, db.foodLogs]
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()))
    await db.profile.bulkAdd(data.profile ?? [])
    await db.reminders.bulkAdd(data.reminders ?? [])
    await db.widgets.bulkAdd(data.widgets ?? [])
    await db.events.bulkAdd(data.events ?? [])
    await db.gymProfile.bulkAdd(data.gymProfile ?? [])
    await db.gymLogs.bulkAdd(data.gymLogs ?? [])
    await db.bodyProfile.bulkAdd(data.bodyProfile ?? [])
    await db.weights.bulkAdd(data.weights ?? [])
    await db.foodLogs.bulkAdd(data.foodLogs ?? [])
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

// ---- Utilidades de fecha ----

export function toISODate(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}
