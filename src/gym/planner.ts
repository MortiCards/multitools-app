import { candidates, type Equipment, type Exercise, type Pattern, type Zone } from './exercises'

export type Goal = 'strength' | 'muscle' | 'fatloss' | 'health'
export type Level = 'beginner' | 'intermediate' | 'advanced'

export interface GymProfile {
  id: 1
  goal: Goal
  level: Level
  days: number // días que suele ir a la semana (orientativo)
  minutes: number // minutos por sesión
  equipment: Equipment
  avoid: Zone[]
  chain?: Group[] // orden de grupos musculares que se van rotando
  createdAt: number
}

export const GOAL_LABEL: Record<Goal, string> = {
  strength: 'Fuerza',
  muscle: 'Ganar músculo',
  fatloss: 'Perder grasa',
  health: 'Salud general',
}
export const LEVEL_LABEL: Record<Level, string> = {
  beginner: 'Principiante',
  intermediate: 'Intermedio',
  advanced: 'Avanzado',
}
export const EQUIP_LABEL: Record<Equipment, string> = {
  gym: 'Gimnasio completo',
  dumbbells: 'Mancuernas',
  bodyweight: 'En casa, sin material',
}
export const ZONE_LABEL: Record<Zone, string> = { knee: 'Rodilla', shoulder: 'Hombro', lowback: 'Lumbar' }

type Role = 'main' | 'secondary' | 'accessory'
interface Slot { pattern: Pattern; role: Role }
interface DayTemplate { name: string; emoji: string; slots: Slot[] }

const S = (pattern: Pattern, role: Role): Slot => ({ pattern, role })

// Grupos musculares: cada entreno se centra en uno
export type Group = 'back' | 'chest' | 'legs' | 'glutes' | 'shoulders' | 'arms' | 'core' | 'full'

export const GROUPS: Record<Group, DayTemplate> = {
  back: { name: 'Espalda', emoji: '🦅', slots: [S('vpull', 'main'), S('hpull', 'secondary'), S('vpull', 'secondary'), S('hpull', 'accessory'), S('lats', 'accessory'), S('rear', 'accessory')] },
  chest: { name: 'Pecho', emoji: '🛡️', slots: [S('hpush', 'main'), S('hpush', 'secondary'), S('hpush', 'secondary'), S('chest', 'accessory'), S('chest', 'accessory')] },
  legs: { name: 'Pierna', emoji: '🦵', slots: [S('squat', 'main'), S('squat', 'secondary'), S('lunge', 'secondary'), S('quad', 'accessory'), S('ham', 'accessory'), S('calf', 'accessory')] },
  glutes: { name: 'Glúteo y femoral', emoji: '🍑', slots: [S('hinge', 'main'), S('hinge', 'secondary'), S('lunge', 'secondary'), S('ham', 'accessory'), S('glute', 'accessory'), S('calf', 'accessory')] },
  shoulders: { name: 'Hombro', emoji: '🏔️', slots: [S('vpush', 'main'), S('vpush', 'secondary'), S('lateral', 'secondary'), S('lateral', 'accessory'), S('rear', 'accessory'), S('traps', 'accessory')] },
  arms: { name: 'Brazos', emoji: '💪', slots: [S('triceps', 'secondary'), S('biceps', 'secondary'), S('triceps', 'accessory'), S('biceps', 'accessory'), S('triceps', 'accessory'), S('biceps', 'accessory')] },
  core: { name: 'Abdomen', emoji: '🎯', slots: [S('core', 'secondary'), S('core', 'secondary'), S('core', 'accessory'), S('core', 'accessory')] },
  full: { name: 'Cuerpo completo', emoji: '🔥', slots: [S('squat', 'main'), S('hpush', 'secondary'), S('hpull', 'secondary'), S('hinge', 'accessory'), S('lateral', 'accessory'), S('core', 'accessory')] },
}

export const ALL_GROUPS = Object.keys(GROUPS) as Group[]

// Cadena por defecto: un grupo por entreno, repartiendo empuje, tirón y pierna
export const DEFAULT_CHAIN: Group[] = ['back', 'chest', 'legs', 'shoulders', 'arms', 'glutes']

export function chainOf(p: GymProfile): Group[] {
  const c = (p.chain ?? []).filter((g) => g in GROUPS)
  return c.length ? c : DEFAULT_CHAIN
}

interface Prescription { sets: number; reps: string; rest: number } // rest en segundos
const RX: Record<Goal, Record<Role, Prescription>> = {
  strength: { main: { sets: 5, reps: '5', rest: 180 }, secondary: { sets: 3, reps: '8', rest: 120 }, accessory: { sets: 3, reps: '10', rest: 75 } },
  muscle: { main: { sets: 4, reps: '8', rest: 120 }, secondary: { sets: 3, reps: '10', rest: 90 }, accessory: { sets: 3, reps: '12', rest: 60 } },
  fatloss: { main: { sets: 3, reps: '10', rest: 75 }, secondary: { sets: 3, reps: '12', rest: 60 }, accessory: { sets: 3, reps: '15', rest: 45 } },
  health: { main: { sets: 3, reps: '10', rest: 90 }, secondary: { sets: 3, reps: '12', rest: 60 }, accessory: { sets: 2, reps: '12', rest: 60 } },
}

export interface PlannedExercise {
  exercise: Exercise
  role: Role
  sets: number
  reps: string
  rest: number
  seconds: number
}

export interface PlannedSession {
  group: Group
  index: number // posición del grupo en la cadena (-1 si no está)
  week: number // vuelta 1..4 dentro del ciclo
  name: string
  warmup: number // minutos
  cooldown: number
  cardio: number
  exercises: PlannedExercise[]
  totalMinutes: number
  deload: boolean
}

const WORK_SECONDS = 40 // duración media de una serie
const TRANSITION = 60 // cambiar de ejercicio y preparar

function exerciseSeconds(sets: number, rest: number) {
  return sets * WORK_SECONDS + (sets - 1) * rest + TRANSITION
}

export function buildSession(p: GymProfile, group: Group, week: number): PlannedSession {
  const tpl = GROUPS[group]
  const deload = week === 4

  // Dentro del entreno, cada hueco coge el siguiente ejercicio de su patrón que no se haya usado.
  // Así se repiten los mismos ejercicios cada vuelta y la progresión de pesos funciona.
  const usedIds = new Set<string>()
  const exercises: PlannedExercise[] = []
  for (const slot of tpl.slots) {
    const list = candidates(slot.pattern, p.equipment, p.avoid).filter((e) => !usedIds.has(e.id))
    if (list.length === 0) continue
    const ex = list[0]
    usedIds.add(ex.id)
    const rx = RX[p.goal][slot.role]
    let sets = rx.sets
    if (p.level === 'beginner' && slot.role === 'main') sets = Math.max(3, sets - 1)
    if (p.level === 'advanced' && slot.role !== 'accessory') sets += 1
    if (deload) sets = Math.max(2, sets - 1)
    const reps = ex.id === 'plank' || ex.id === 'wall-sit' ? '30 s' : rx.reps
    exercises.push({ exercise: ex, role: slot.role, sets, reps, rest: rx.rest, seconds: exerciseSeconds(sets, rx.rest) })
  }

  const warmup = p.goal === 'health' ? 10 : 8
  const cooldown = 5
  let cardio = p.goal === 'fatloss' ? 12 : 0

  const total = () => warmup + cooldown + cardio + exercises.reduce((a, e) => a + e.seconds, 0) / 60

  // Ajustar al tiempo disponible: primero accesorios, luego cardio, luego series; nunca el principal
  let guard = 50
  while (total() > p.minutes && guard-- > 0) {
    const lastAcc = [...exercises].reverse().find((e) => e.role === 'accessory')
    const accCount = exercises.filter((e) => e.role === 'accessory').length
    if (lastAcc && accCount > 1) {
      exercises.splice(exercises.indexOf(lastAcc), 1)
      continue
    }
    if (cardio > 6) {
      cardio = 6
      continue
    }
    const reducible = exercises.filter((e) => e.role !== 'main' && e.sets > 2).pop()
    if (reducible) {
      reducible.sets -= 1
      reducible.seconds = exerciseSeconds(reducible.sets, reducible.rest)
      continue
    }
    if (lastAcc) {
      exercises.splice(exercises.indexOf(lastAcc), 1)
      continue
    }
    const sec = exercises.filter((e) => e.role === 'secondary')
    if (sec.length > 1) {
      exercises.splice(exercises.indexOf(sec[sec.length - 1]), 1)
      continue
    }
    break
  }

  return { group, index: chainOf(p).indexOf(group), week, name: tpl.name, warmup, cooldown, cardio, exercises, totalMinutes: Math.round(total()), deload }
}

// ---- Progresión ----

export interface LoggedEntry {
  exerciseId: string
  sets: number
  reps: string
  weight: number | null
  done: boolean // completó todas las series y repeticiones
}

export interface GymLog {
  id?: number
  date: number
  week: number
  index: number
  focus?: Group // grupo muscular trabajado
  name: string
  entries: LoggedEntry[]
}

export interface WeightHint {
  weight: number | null
  note: string
}

// Propone el peso de hoy a partir de las dos últimas veces que se hizo el ejercicio
export function suggestWeight(ex: Exercise, history: GymLog[], longBreak: boolean, deload: boolean): WeightHint {
  if (!ex.weighted) return { weight: null, note: '' }
  const past = history
    .flatMap((l) => l.entries.filter((e) => e.exerciseId === ex.id && e.weight !== null).map((e) => ({ ...e, date: l.date })))
    .sort((a, b) => b.date - a.date)
  if (past.length === 0) return { weight: null, note: 'Primera vez: elige un peso cómodo' }
  const last = past[0]
  let w = last.weight!
  let note = `Último: ${w} kg`
  const inc = ex.lower ? 5 : 2.5
  if (last.done) {
    w += inc
    note += ` → +${inc}`
  } else if (past[1] && !past[1].done && past[1].weight === last.weight) {
    w = w * 0.9
    note += ' → -10 % (dos fallos)'
  }
  if (longBreak) {
    w = w * 0.9
    note += ' · -10 % por descanso largo'
  }
  if (deload) {
    w = w * 0.9
    note += ' · descarga'
  }
  return { weight: Math.round(w / 2.5) * 2.5, note }
}

// Último día en que se entrenó cada grupo
export function lastTrained(logs: GymLog[]): Partial<Record<Group, number>> {
  const out: Partial<Record<Group, number>> = {}
  for (const l of logs) if (l.focus && (out[l.focus] ?? 0) < l.date) out[l.focus] = l.date
  return out
}

// Siguiente entreno: el grupo de la cadena que hace más tiempo que no se trabaja
// (los que nunca se han hecho van primero, en el orden de la cadena).
// Si un día se cambia de grupo, el que se saltó sigue esperando su turno.
export function nextFocus(p: GymProfile, logs: GymLog[]) {
  const chain = chainOf(p)
  const last = lastTrained(logs)
  let group = chain[0]
  for (const g of chain) if ((last[g] ?? -1) < (last[group] ?? -1)) group = g
  const done = logs.filter((l) => l.focus && chain.includes(l.focus)).length
  const round = Math.floor(done / chain.length)
  const week = (round % 4) + 1
  return { group, week, round: round + 1, cycle: Math.floor(round / 4) + 1, last }
}
