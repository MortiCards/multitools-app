import { candidates, type Equipment, type Exercise, type Pattern, type Zone } from './exercises'

export type Goal = 'strength' | 'muscle' | 'fatloss' | 'health'
export type Level = 'beginner' | 'intermediate' | 'advanced'

export interface GymProfile {
  id: 1
  goal: Goal
  level: Level
  days: number // días por semana pedidos
  minutes: number // minutos por sesión
  equipment: Equipment
  avoid: Zone[]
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
interface DayTemplate { name: string; slots: Slot[] }

const S = (pattern: Pattern, role: Role): Slot => ({ pattern, role })

const DAYS: Record<string, DayTemplate> = {
  fullA: { name: 'Cuerpo completo A', slots: [S('squat', 'main'), S('hpush', 'secondary'), S('hpull', 'secondary'), S('hinge', 'accessory'), S('lateral', 'accessory'), S('core', 'accessory')] },
  fullB: { name: 'Cuerpo completo B', slots: [S('hinge', 'main'), S('vpush', 'secondary'), S('vpull', 'secondary'), S('lunge', 'accessory'), S('biceps', 'accessory'), S('triceps', 'accessory')] },
  fullC: { name: 'Cuerpo completo C', slots: [S('squat', 'main'), S('hpush', 'secondary'), S('vpull', 'secondary'), S('ham', 'accessory'), S('rear', 'accessory'), S('core', 'accessory')] },
  upper: { name: 'Torso', slots: [S('hpush', 'main'), S('hpull', 'secondary'), S('vpush', 'secondary'), S('vpull', 'secondary'), S('lateral', 'accessory'), S('biceps', 'accessory'), S('triceps', 'accessory')] },
  lower: { name: 'Pierna', slots: [S('squat', 'main'), S('hinge', 'secondary'), S('lunge', 'secondary'), S('quad', 'accessory'), S('ham', 'accessory'), S('calf', 'accessory'), S('core', 'accessory')] },
  push: { name: 'Empuje', slots: [S('hpush', 'main'), S('vpush', 'secondary'), S('hpush', 'secondary'), S('lateral', 'accessory'), S('triceps', 'accessory'), S('chest', 'accessory')] },
  pull: { name: 'Tirón', slots: [S('vpull', 'main'), S('hpull', 'secondary'), S('hpull', 'secondary'), S('rear', 'accessory'), S('biceps', 'accessory'), S('core', 'accessory')] },
  legs: { name: 'Pierna', slots: [S('squat', 'main'), S('hinge', 'secondary'), S('lunge', 'secondary'), S('quad', 'accessory'), S('ham', 'accessory'), S('calf', 'accessory')] },
}

// Reparto según días por semana (la "viabilidad")
const SPLITS: Record<number, string[]> = {
  2: ['fullA', 'fullB'],
  3: ['fullA', 'fullB', 'fullC'],
  4: ['upper', 'lower', 'upper', 'lower'],
  5: ['upper', 'lower', 'push', 'pull', 'legs'],
  6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'],
}

export function effectiveDays(p: Pick<GymProfile, 'days' | 'level'>) {
  const max = p.level === 'beginner' ? 4 : 6
  return Math.min(Math.max(p.days, 2), max)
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
  index: number // posición dentro de la semana
  week: number // 1..4 dentro del ciclo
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

export function buildSession(p: GymProfile, index: number, week: number): PlannedSession {
  const split = SPLITS[effectiveDays(p)]
  const dayKey = split[index % split.length]
  const tpl = DAYS[dayKey]
  const deload = week === 4

  // Para variar entre días con el mismo patrón, cuenta cuántas veces apareció antes en la semana
  // Los principales rotan solo entre principales; el resto empieza en la segunda variante
  const seenBefore: Partial<Record<Pattern, number>> = {}
  const mainBefore: Partial<Record<Pattern, number>> = {}
  for (const k of split.slice(0, index % split.length))
    for (const s of DAYS[k].slots) {
      seenBefore[s.pattern] = (seenBefore[s.pattern] ?? 0) + 1
      if (s.role === 'main') mainBefore[s.pattern] = (mainBefore[s.pattern] ?? 0) + 1
    }

  const usedIds = new Set<string>()
  const usedInSession: Partial<Record<Pattern, number>> = {}
  const exercises: PlannedExercise[] = []
  for (const slot of tpl.slots) {
    const list = candidates(slot.pattern, p.equipment, p.avoid).filter((e) => !usedIds.has(e.id))
    if (list.length === 0) continue
    const offset =
      slot.role === 'main'
        ? (mainBefore[slot.pattern] ?? 0)
        : (seenBefore[slot.pattern] ?? 0) + (usedInSession[slot.pattern] ?? 0) + (list.length > 1 ? 1 : 0)
    usedInSession[slot.pattern] = (usedInSession[slot.pattern] ?? 0) + 1
    const ex = list[offset % list.length]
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

  return { index, week, name: tpl.name, warmup, cooldown, cardio, exercises, totalMinutes: Math.round(total()), deload }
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

export function nextSessionPosition(p: GymProfile, logs: GymLog[]) {
  const perWeek = effectiveDays(p)
  const done = logs.length
  return { index: done % perWeek, week: (Math.floor(done / perWeek) % 4) + 1, cycle: Math.floor(done / (perWeek * 4)) + 1 }
}
