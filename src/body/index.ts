// API pública de Medidas para otras apps (p. ej. el contador de calorías).
//
//   const target = useCalorieTarget()      // en un componente React
//   target?.kcal                            // kcal que hay que comer hoy
//
//   const t = await getCalorieTarget()      // fuera de React
//
// Devuelve null si aún no se ha configurado Medidas (sin perfil o sin ningún peso).
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { calorieTarget, type CalorieTarget } from './calc'

export type { CalorieTarget } from './calc'
export { calorieTarget } from './calc'

export async function latestWeight(): Promise<number | null> {
  const last = await db.weights.orderBy('date').last()
  return last?.kg ?? null
}

export async function getCalorieTarget(): Promise<CalorieTarget | null> {
  const p = await db.bodyProfile.get(1)
  const kg = await latestWeight()
  if (!p || kg == null) return null
  return calorieTarget(p, kg)
}

// undefined = cargando, null = sin configurar
export function useCalorieTarget(): CalorieTarget | null | undefined {
  return useLiveQuery(getCalorieTarget, [])
}

// Atajo: solo las kcal del día (null si Medidas no está configurado)
export async function dailyKcalTarget(): Promise<number | null> {
  return (await getCalorieTarget())?.kcal ?? null
}
