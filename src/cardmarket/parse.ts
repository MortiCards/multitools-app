// Clasifica los avisos de Cardmarket a partir del asunto y el resumen del correo.
// Reglas por palabras clave en español, inglés y alemán; se afinarán con correos reales.

export type CmKind = 'sold' | 'paid' | 'shipped' | 'arrived' | 'message' | 'cancelled' | 'other'

export const KIND_LABEL: Record<CmKind, string> = {
  sold: 'Pedido nuevo',
  paid: 'Pedido pagado',
  shipped: 'Enviado',
  arrived: 'Llegada confirmada',
  message: 'Mensaje',
  cancelled: 'Cancelado',
  other: 'Aviso',
}

export const KIND_EMOJI: Record<CmKind, string> = {
  sold: '🛒',
  paid: '💶',
  shipped: '📦',
  arrived: '✅',
  message: '💬',
  cancelled: '❌',
  other: '🔔',
}

const RULES: [CmKind, RegExp][] = [
  ['cancelled', /cancel|storn/i],
  ['message', /mensaje|message|nachricht/i],
  ['arrived', /recibid|llegad|lleg[óo]|recepci[óo]n|arrived|received|erhalten|angekommen/i],
  ['paid', /pagad|pago|paid|payment|bezahlt/i],
  ['shipped', /enviad|shipped|sent|versandt|verschickt/i],
  ['sold', /vendid|nuevo pedido|has vendido|sold|new order|verkauft|bestellung/i],
]

export function classify(subject: string, snippet = ''): CmKind {
  for (const [kind, re] of RULES) if (re.test(subject)) return kind
  for (const [kind, re] of RULES) if (re.test(snippet)) return kind
  return 'other'
}

// Número de pedido: Cardmarket usa números largos (7-10 cifras), a veces con #
export function orderNumber(text: string): string | null {
  const m = text.match(/#\s?(\d{6,11})|\b(\d{7,11})\b/)
  return m ? (m[1] ?? m[2]) : null
}

export function amount(text: string): string | null {
  const m = text.match(/(\d{1,5}[.,]\d{2})\s?€|€\s?(\d{1,5}[.,]\d{2})/)
  return m ? `${(m[1] ?? m[2]).replace('.', ',')} €` : null
}
