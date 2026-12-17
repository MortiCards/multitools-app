// Cada herramienta es un módulo: tiene su pantalla y, opcionalmente, su tarjeta en el panel.
// Para añadir una herramienta nueva basta con registrarla aquí.

export type ModuleId = 'reminders' | 'calendar' | 'gym' | 'body' | 'cardmarket'

export interface ToolModule {
  id: ModuleId
  name: string
  emoji: string
  ready: boolean // false = "Próximamente"
  description: string
}

export const MODULES: ToolModule[] = [
  { id: 'reminders', name: 'Recordatorios', emoji: '⏰', ready: true, description: 'Tus pendientes y fechas' },
  { id: 'calendar', name: 'Calendario', emoji: '📅', ready: false, description: 'Eventos de la semana y del mes' },
  { id: 'gym', name: 'Gimnasio', emoji: '🏋️', ready: false, description: 'Tu plan y la sesión de hoy' },
  { id: 'body', name: 'Medidas', emoji: '📏', ready: false, description: 'Peso, IMC y evolución' },
  { id: 'cardmarket', name: 'Cardmarket', emoji: '🃏', ready: false, description: 'Pedidos y mensajes nuevos' },
]
