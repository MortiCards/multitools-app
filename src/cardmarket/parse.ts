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

// ---- Ficha de pedido (reglas provisionales hasta calibrar con correos reales) ----

export interface OrderItem {
  qty: number
  name: string
  price: string | null
}

export interface OrderDetails {
  buyer: string | null
  cards: number | null
  total: string | null
  items: OrderItem[]
}

const money = (s: string) => `${s.replace('.', ',')} €`

export function parseOrder(text: string): OrderDetails {
  const buyer =
    text.match(/(?:comprador|compradora|usuario|buyer|käufer)\s*:?\s*([A-Za-z0-9_.-]{3,30})/i)?.[1] ??
    text.match(/(?:vendido|sold)\s+(?:\d+\s+)?(?:art[ií]culos?|cartas?|items?|articles?)?\s*(?:a|to)\s+([A-Za-z0-9_.-]{3,30})/i)?.[1] ??
    null
  const buyerClean = buyer?.replace(/[.\-_]+$/, '') || null

  const items: OrderItem[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const m =
      line.match(/^(\d{1,3})\s*[x×]\s+(.+?)\s+[-–]?\s*(\d{1,5}[.,]\d{2})\s*(?:€|EUR)/i) ??
      line.match(/^(\d{1,3})\s*[x×]\s+(.+)$/i)
    if (m) items.push({ qty: Number(m[1]), name: m[2].replace(/\s+/g, ' ').trim(), price: m[3] ? money(m[3]) : null })
  }

  const countMatch = text.match(/(\d{1,4})\s*(?:art[ií]culos?|cartas?|items?|articles?|artikel)/i)
  const cards = items.length ? items.reduce((a, i) => a + i.qty, 0) : countMatch ? Number(countMatch[1]) : null

  const totalMatch =
    text.match(/(?:total|importe|precio total|valor del pedido|gesamt)[^\d\n]{0,30}(\d{1,5}[.,]\d{2})\s*(?:€|EUR)?/i) ??
    text.match(/(?:€|EUR)\s?(\d{1,5}[.,]\d{2})[^\n]{0,10}$/im)
  const total = totalMatch ? money(totalMatch[1]) : null

  return { buyer: buyerClean, cards, total, items }
}

export const isOrderKind = (k: CmKind) => ['sold', 'paid', 'shipped', 'arrived', 'cancelled'].includes(k)

export const STATUS_LABEL: Partial<Record<CmKind, string>> = {
  sold: 'Pendiente de pago',
  paid: 'Pagado · por enviar',
  shipped: 'Enviado',
  arrived: 'Entregado',
  cancelled: 'Cancelado',
}
