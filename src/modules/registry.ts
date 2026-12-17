// Cada herramienta es un módulo: tiene su pantalla y, opcionalmente, su tarjeta en el panel.
// Para añadir una herramienta nueva basta con registrarla aquí.

export type ModuleId = 'reminders' | 'calendar' | 'gym' | 'body' | 'calories' | 'cardmarket'

export interface ToolModule {
  id: ModuleId
  name: string
  emoji: string
  ready: boolean // false = "Próximamente"
  description: string
  private?: boolean // solo visible con código de acceso
}

export const MODULES: ToolModule[] = [
  { id: 'reminders', name: 'Recordatorios', emoji: '⏰', ready: true, description: 'Tus pendientes y fechas' },
  { id: 'calendar', name: 'Calendario', emoji: '📅', ready: true, description: 'Eventos de la semana y del mes' },
  { id: 'gym', name: 'Gimnasio', emoji: '🏋️', ready: true, description: 'Tu plan y la sesión de hoy' },
  { id: 'body', name: 'Medidas', emoji: '📏', ready: true, description: 'Peso, IMC y calorías diarias' },
  { id: 'calories', name: 'Calorías', emoji: '🍽️', ready: true, description: 'Foto de tu comida y balance del día' },
  { id: 'cardmarket', name: 'Cardmarket', emoji: '🃏', ready: true, description: 'Pedidos y mensajes nuevos', private: true },
]

// Apps que esta persona puede ver (las privadas solo si ha desbloqueado)
export function availableModules(p: { unlocked?: boolean }) {
  return MODULES.filter((m) => !m.private || p.unlocked)
}

// Apps activadas por esta persona. Por defecto, todas las públicas.
export function enabledModules(p: { unlocked?: boolean; enabledApps?: ModuleId[] }) {
  const avail = availableModules(p)
  if (!p.enabledApps) return avail.filter((m) => !m.private)
  return avail.filter((m) => p.enabledApps!.includes(m.id))
}
