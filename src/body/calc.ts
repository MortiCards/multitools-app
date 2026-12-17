// Medidas corporales y objetivo calórico diario.
// La fórmula es Mifflin-St Jeor (la más fiable para población general):
//   hombre: 10·kg + 6,25·cm − 5·edad + 5
//   mujer:  10·kg + 6,25·cm − 5·edad − 161
// El gasto diario (TDEE) es esa cifra por el factor de actividad, y el objetivo
// suma o resta según lo que se quiera conseguir.

export type Sex = 'male' | 'female'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'high' | 'athlete'
export type BodyGoal = 'lose' | 'loseSlow' | 'maintain' | 'gain'

export interface BodyProfile {
  id: 1
  heightCm: number // fija
  birthDate: string // 'YYYY-MM-DD'
  sex: Sex
  activity: Activity
  goal: BodyGoal
  targetKg?: number // peso objetivo (opcional)
  createdAt: number
}

export interface WeightLog {
  id?: number
  date: string // 'YYYY-MM-DD' (uno por día; si se repite, se sobrescribe)
  kg: number
  createdAt: number
}

export const SEX_LABEL: Record<Sex, string> = { male: 'Hombre', female: 'Mujer' }

export const ACTIVITY: Record<Activity, { label: string; hint: string; factor: number }> = {
  sedentary: { label: 'Sedentario', hint: 'Trabajo sentado, casi sin ejercicio', factor: 1.2 },
  light: { label: 'Ligero', hint: 'Ejercicio 1-3 días por semana', factor: 1.375 },
  moderate: { label: 'Moderado', hint: 'Ejercicio 3-5 días por semana', factor: 1.55 },
  high: { label: 'Alto', hint: 'Ejercicio intenso 6-7 días', factor: 1.725 },
  athlete: { label: 'Muy alto', hint: 'Dos sesiones al día o trabajo físico', factor: 1.9 },
}

export const GOALS: Record<BodyGoal, { label: string; hint: string; delta: number }> = {
  lose: { label: 'Perder grasa', hint: '−500 kcal · unos 0,5 kg por semana', delta: -500 },
  loseSlow: { label: 'Perder suave', hint: '−250 kcal · unos 0,25 kg por semana', delta: -250 },
  maintain: { label: 'Mantener', hint: 'Comer lo que gastas', delta: 0 },
  gain: { label: 'Ganar músculo', hint: '+300 kcal · superávit ligero', delta: 300 },
}

export function ageFrom(birthDate: string, today = new Date()): number {
  const b = new Date(birthDate + 'T00:00:00')
  let age = today.getFullYear() - b.getFullYear()
  const m = today.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--
  return age
}

export function bmi(kg: number, heightCm: number): number {
  const m = heightCm / 100
  return kg / (m * m)
}

export function bmiCategory(v: number): { label: string; color: string } {
  if (v < 18.5) return { label: 'Bajo peso', color: '#60a5fa' }
  if (v < 25) return { label: 'Normal', color: '#34d399' }
  if (v < 30) return { label: 'Sobrepeso', color: '#facc15' }
  return { label: 'Obesidad', color: '#fb7185' }
}

// Rango de peso con IMC normal (18,5 - 24,9) para esa altura
export function healthyRange(heightCm: number): [number, number] {
  const m2 = (heightCm / 100) ** 2
  return [18.5 * m2, 24.9 * m2]
}

export function bmr(p: Pick<BodyProfile, 'sex' | 'heightCm' | 'birthDate'>, kg: number): number {
  const base = 10 * kg + 6.25 * p.heightCm - 5 * ageFrom(p.birthDate)
  return p.sex === 'male' ? base + 5 : base - 161
}

export interface CalorieTarget {
  kcal: number // lo que hay que comer al día (objetivo)
  tdee: number // gasto diario estimado (mantenimiento)
  bmr: number // metabolismo basal
  delta: number // diferencia aplicada por el objetivo
  weightKg: number // peso usado para el cálculo
  proteinG: number // proteína recomendada (g/día)
}

// Objetivo calórico del día. Lo usa también el contador de calorías.
export function calorieTarget(p: BodyProfile, kg: number): CalorieTarget {
  const b = bmr(p, kg)
  const tdee = b * ACTIVITY[p.activity].factor
  const floor = p.sex === 'male' ? 1500 : 1200 // nunca recomendar menos de esto
  const delta = GOALS[p.goal].delta
  const kcal = Math.max(floor, tdee + delta)
  const proteinPerKg = p.goal === 'maintain' ? 1.6 : 2
  return {
    kcal: Math.round(kcal / 10) * 10,
    tdee: Math.round(tdee),
    bmr: Math.round(b),
    delta: Math.round(kcal - tdee),
    weightKg: kg,
    proteinG: Math.round(kg * proteinPerKg),
  }
}
