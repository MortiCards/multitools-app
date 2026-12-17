import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { getCalorieTarget } from '../body'

// Objetivo diario de kcal: el que ponga la persona a mano en Calorías o, si no, el que calcula Medidas.
export async function dailyTarget(opts: { ignoreManual?: boolean } = {}): Promise<number | null> {
  if (!opts.ignoreManual) {
    const s = await db.calSettings.get(1)
    if (s?.manualTarget) return s.manualTarget
  }
  return (await getCalorieTarget())?.kcal ?? null
}

// null = sin objetivo, undefined = cargando
export function useDailyTarget(opts: { ignoreManual?: boolean } = {}): number | null | undefined {
  return useLiveQuery(() => dailyTarget(opts), [opts.ignoreManual])
}
