// Biblioteca de ejercicios. Cada uno cubre un "patrón" (hueco de la sesión),
// necesita un material mínimo y puede cargar una zona sensible.

export type Pattern =
  | 'squat' | 'hinge' | 'lunge' | 'quad' | 'ham' | 'calf'
  | 'hpush' | 'vpush' | 'chest' | 'lateral'
  | 'hpull' | 'vpull' | 'lats' | 'rear' | 'traps' | 'biceps' | 'triceps' | 'core' | 'glute'

export type Equipment = 'gym' | 'dumbbells' | 'bodyweight'
export type Zone = 'knee' | 'shoulder' | 'lowback'

export interface Exercise {
  id: string
  name: string
  pattern: Pattern
  equipment: Equipment // material mínimo
  zones: Zone[] // zonas que carga
  lower: boolean // para la progresión (+5 kg pierna, +2,5 kg resto)
  weighted: boolean // false = peso corporal
  compound: boolean
}

const E = (
  id: string, name: string, pattern: Pattern, equipment: Equipment,
  zones: Zone[] = [], opts: Partial<Pick<Exercise, 'lower' | 'weighted' | 'compound'>> = {},
): Exercise => ({
  id, name, pattern, equipment, zones,
  lower: opts.lower ?? ['squat', 'hinge', 'lunge', 'quad', 'ham', 'calf', 'glute'].includes(pattern),
  weighted: opts.weighted ?? equipment !== 'bodyweight',
  compound: opts.compound ?? ['squat', 'hinge', 'lunge', 'hpush', 'vpush', 'hpull', 'vpull'].includes(pattern),
})

export const EXERCISES: Exercise[] = [
  // Pierna
  E('back-squat', 'Sentadilla con barra', 'squat', 'gym', ['knee', 'lowback']),
  E('leg-press', 'Prensa de piernas', 'squat', 'gym', ['knee']),
  E('hack-squat', 'Sentadilla hack', 'squat', 'gym', ['knee']),
  E('goblet-squat', 'Sentadilla goblet', 'squat', 'dumbbells', ['knee']),
  E('bw-squat', 'Sentadilla con peso corporal', 'squat', 'bodyweight', ['knee']),
  E('box-squat', 'Sentadilla a banco', 'squat', 'bodyweight', []),
  E('deadlift', 'Peso muerto', 'hinge', 'gym', ['lowback']),
  E('hip-thrust', 'Hip thrust', 'hinge', 'gym', []),
  E('rdl', 'Peso muerto rumano', 'hinge', 'gym', ['lowback']),
  E('back-ext', 'Hiperextensiones', 'hinge', 'gym', ['lowback'], { weighted: false, compound: false }),
  E('db-rdl', 'Peso muerto rumano con mancuernas', 'hinge', 'dumbbells', ['lowback']),
  E('glute-bridge', 'Puente de glúteo', 'hinge', 'bodyweight', []),
  E('lunges', 'Zancadas con mancuernas', 'lunge', 'dumbbells', ['knee']),
  E('bulgarian', 'Sentadilla búlgara', 'lunge', 'dumbbells', ['knee']),
  E('bw-lunge', 'Zancadas', 'lunge', 'bodyweight', ['knee']),
  E('step-up', 'Subidas al banco', 'lunge', 'bodyweight', []),
  E('leg-ext', 'Extensión de cuádriceps', 'quad', 'gym', ['knee']),
  E('wall-sit', 'Sentadilla isométrica en pared', 'quad', 'bodyweight', ['knee']),
  E('leg-curl', 'Curl femoral', 'ham', 'gym', []),
  E('nordic', 'Curl nórdico asistido', 'ham', 'bodyweight', []),
  E('abductor', 'Abductores en máquina', 'glute', 'gym', []),
  E('cable-kickback', 'Patada de glúteo en polea', 'glute', 'gym', []),
  E('glute-kickback', 'Patada de glúteo a cuatro patas', 'glute', 'bodyweight', [], { weighted: false }),
  E('calf-raise', 'Elevación de gemelos', 'calf', 'bodyweight', [], { weighted: false }),
  E('calf-machine', 'Gemelos en máquina', 'calf', 'gym', []),
  // Empuje
  E('bench', 'Press banca', 'hpush', 'gym', ['shoulder']),
  E('incline-bench', 'Press inclinado con barra', 'hpush', 'gym', ['shoulder']),
  E('db-bench', 'Press con mancuernas', 'hpush', 'dumbbells', ['shoulder']),
  E('incline-db', 'Press inclinado con mancuernas', 'hpush', 'dumbbells', ['shoulder']),
  E('pushup', 'Flexiones', 'hpush', 'bodyweight', ['shoulder']),
  E('incline-pushup', 'Flexiones inclinadas', 'hpush', 'bodyweight', []),
  E('ohp', 'Press militar', 'vpush', 'gym', ['shoulder', 'lowback']),
  E('arnold', 'Press Arnold', 'vpush', 'dumbbells', ['shoulder']),
  E('db-ohp', 'Press de hombro con mancuernas', 'vpush', 'dumbbells', ['shoulder']),
  E('pike-pushup', 'Flexiones pica', 'vpush', 'bodyweight', ['shoulder']),
  E('landmine', 'Press landmine', 'vpush', 'gym', []),
  E('pec-deck', 'Contractora (pec deck)', 'chest', 'gym', []),
  E('cable-fly', 'Aperturas en polea', 'chest', 'gym', ['shoulder']),
  E('db-fly', 'Aperturas con mancuernas', 'chest', 'dumbbells', ['shoulder']),
  E('lateral-raise', 'Elevaciones laterales', 'lateral', 'dumbbells', []),
  E('cable-lateral', 'Elevación lateral en polea', 'lateral', 'gym', []),
  // Tirón
  E('barbell-row', 'Remo con barra', 'hpull', 'gym', ['lowback']),
  E('t-bar-row', 'Remo en T', 'hpull', 'gym', ['lowback']),
  E('cable-row', 'Remo en polea baja', 'hpull', 'gym', []),
  E('db-row', 'Remo con mancuerna', 'hpull', 'dumbbells', []),
  E('inverted-row', 'Remo invertido', 'hpull', 'bodyweight', []),
  E('lat-pulldown', 'Jalón al pecho', 'vpull', 'gym', []),
  E('pullup', 'Dominadas', 'vpull', 'gym', ['shoulder'], { weighted: false }),
  E('band-pulldown', 'Jalón con banda', 'vpull', 'bodyweight', []),
  E('straight-arm', 'Pullover en polea (brazos rectos)', 'lats', 'gym', []),
  E('db-pullover', 'Pullover con mancuerna', 'lats', 'dumbbells', ['shoulder']),
  E('face-pull', 'Face pull', 'rear', 'gym', []),
  E('reverse-fly', 'Pájaros con mancuernas', 'rear', 'dumbbells', []),
  E('shrug', 'Encogimientos con mancuernas', 'traps', 'dumbbells', []),
  E('barbell-curl', 'Curl con barra', 'biceps', 'gym', []),
  E('preacher-curl', 'Curl predicador', 'biceps', 'gym', []),
  E('curl', 'Curl de bíceps', 'biceps', 'dumbbells', []),
  E('hammer-curl', 'Curl martillo', 'biceps', 'dumbbells', []),
  E('incline-curl', 'Curl inclinado con mancuernas', 'biceps', 'dumbbells', []),
  E('chinup-neg', 'Dominada supina negativa', 'biceps', 'bodyweight', ['shoulder']),
  E('close-grip-bench', 'Press banca agarre cerrado', 'triceps', 'gym', ['shoulder'], { compound: true }),
  E('pushdown', 'Extensión de tríceps en polea', 'triceps', 'gym', []),
  E('skullcrusher', 'Press francés', 'triceps', 'gym', []),
  E('dips', 'Fondos en paralelas', 'triceps', 'gym', ['shoulder'], { weighted: false, compound: true }),
  E('overhead-ext', 'Extensión de tríceps sobre la cabeza', 'triceps', 'dumbbells', ['shoulder']),
  E('tri-kickback', 'Patada de tríceps', 'triceps', 'dumbbells', []),
  E('bench-dip', 'Fondos en banco', 'triceps', 'bodyweight', ['shoulder']),
  E('diamond', 'Flexiones diamante', 'triceps', 'bodyweight', []),
  // Core
  E('plank', 'Plancha', 'core', 'bodyweight', [], { weighted: false }),
  E('crunch', 'Crunch abdominal', 'core', 'bodyweight', [], { weighted: false }),
  E('dead-bug', 'Dead bug', 'core', 'bodyweight', [], { weighted: false }),
  E('pallof', 'Press Pallof', 'core', 'gym', []),
  E('cable-crunch', 'Crunch en polea', 'core', 'gym', []),
  E('hanging-knee', 'Elevación de rodillas colgado', 'core', 'gym', [], { weighted: false }),
]

// Alternativas que solo se usan si no hay otra opción mejor (p. ej. por cuidar el hombro)
const LAST_RESORT = ['landmine']

const EQUIP_RANK: Record<Equipment, number> = { bodyweight: 0, dumbbells: 1, gym: 2 }

// Ejercicios válidos para un patrón según el material disponible y las zonas a evitar.
// Se prefieren los que usan el material más completo disponible.
export function candidates(pattern: Pattern, equipment: Equipment, avoid: Zone[]): Exercise[] {
  const all = EXERCISES.filter(
    (e) => e.pattern === pattern && EQUIP_RANK[e.equipment] <= EQUIP_RANK[equipment] && !e.zones.some((z) => avoid.includes(z)),
  ).sort((a, b) => Number(LAST_RESORT.includes(a.id)) - Number(LAST_RESORT.includes(b.id)) || EQUIP_RANK[b.equipment] - EQUIP_RANK[a.equipment])
  // Con material, evita bajar más de un nivel (en el gimnasio no tiene sentido el jalón con banda)
  const near = all.filter((e) => EQUIP_RANK[e.equipment] >= EQUIP_RANK[equipment] - 1)
  return near.length ? near : all
}

export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id)
