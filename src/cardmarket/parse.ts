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
  const m =
    text.match(/(?:valor total de la venta|total)\D{0,20}?(\d{1,5}[.,]\d{2})\s?(?:€|EUR)/i) ??
    text.match(/(\d{1,5}[.,]\d{2})\s?(?:€|EUR)|€\s?(\d{1,5}[.,]\d{2})/)
  return m ? `${(m[1] ?? m[2]).replace('.', ',')} €` : null
}

// ---- Ficha de pedido (reglas provisionales hasta calibrar con correos reales) ----

export interface OrderItem {
  qty: number
  name: string
  meta: string | null // edición, idioma, estado… (" - ART - Japonés - NM")
  price: string | null
}

export interface OrderDetails {
  buyer: string | null
  cards: number | null
  total: string | null
  shipping: string | null
  fee: string | null
  net: string | null
  items: OrderItem[]
}

const money = (s: string) => `${s.replace('.', ',')} €`
const PRICE = String.raw`(\d{1,5}[.,]\d{2})\s*(?:€|EUR)`
const moneyAfter = (text: string, label: string) => {
  const m = text.match(new RegExp(String.raw`(?:${label})[^\d\n]{0,30}` + PRICE, 'i'))
  return m ? money(m[1]) : null
}

// Calibrado con un correo real de Cardmarket (es):
//   Comprador: usuario · Valor total de la venta: 3,65 EUR · Comisión · Valor neto
//   1x Nombre (Edición) - Rareza - Idioma - Estado 2,20 EUR · Costos de envío 1,45 EUR
export function parseOrder(text: string): OrderDetails {
  const buyer =
    text.match(/^\s*(?:comprador|compradora|buyer|käufer)\s*:\s*([^\s].{1,40}?)\s*$/im)?.[1] ??
    text.match(/^\s*([A-Za-z0-9_.-]{3,30}) (?:ha pagado|ha comprado|ha recibido|has paid|has bought)/im)?.[1] ??
    null

  const items: OrderItem[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const m = line.match(new RegExp(String.raw`^(\d{1,3})\s*[x×]\s+(.+?)\s+[-–]?\s*` + PRICE + '$', 'i')) ?? line.match(/^(\d{1,3})\s*[x×]\s+(.+)$/i)
    if (!m) continue
    const full = m[2].replace(/\s+/g, ' ').trim()
    const cut = full.indexOf(' - ')
    items.push({
      qty: Number(m[1]),
      name: cut > 0 ? full.slice(0, cut) : full,
      meta: cut > 0 ? full.slice(cut + 3).replace(/ - /g, ' · ') : null,
      price: m[3] ? money(m[3]) : null,
    })
  }

  const countMatch = text.match(/(\d{1,4})\s*(?:art[ií]culos?|cartas?|items?|articles?|artikel)\b/i)
  const cards = items.length ? items.reduce((a, i) => a + i.qty, 0) : countMatch ? Number(countMatch[1]) : null

  return {
    buyer,
    cards,
    total: moneyAfter(text, 'valor total de la venta|precio total|importe total|total value|gesamtwert') ?? moneyAfter(text, String.raw`^\s*total|\btotal\b`),
    shipping: moneyAfter(text, 'costos de envío|gastos de envío|shipping costs?|versandkosten'),
    fee: moneyAfter(text, 'comisión|commission|provision'),
    net: moneyAfter(text, 'valor neto de la venta|net value|nettowert'),
    items,
  }
}

export const isOrderKind = (k: CmKind) => ['sold', 'paid', 'shipped', 'arrived', 'cancelled'].includes(k)

export const STATUS_LABEL: Partial<Record<CmKind, string>> = {
  sold: 'Pendiente de pago',
  paid: 'Pagado · por enviar',
  shipped: 'Enviado',
  arrived: 'Entregado',
  cancelled: 'Cancelado',
}
