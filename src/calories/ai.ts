// Análisis de una foto de comida con Gemini (Google), usando el nivel GRATUITO de Google AI Studio.
// Cada persona pone su propia clave gratis; se guarda solo en su móvil (IndexedDB) y la foto va
// directamente del móvil a Google: no pasa por ningún servidor nuestro.
// Ojo: en el nivel gratuito Google puede usar las fotos para mejorar sus productos.

const API = 'https://generativelanguage.googleapis.com/v1beta'

export type CalModel = string

// Preferencia si el modelo existe en la cuenta (los nombres cambian con el tiempo;
// la lista real se pide a Google con la clave, ver listModels).
export const PREFERRED_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
export const DEFAULT_MODEL: CalModel = PREFERRED_MODELS[0]

export interface FoodItem {
  name: string
  grams: number
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export interface MealAnalysis {
  dish: string
  items: FoodItem[]
  confidence: 'alta' | 'media' | 'baja'
  notes: string
}

const NUM = { type: 'NUMBER' }
const SCHEMA = {
  type: 'OBJECT',
  required: ['dish', 'items', 'confidence', 'notes'],
  propertyOrdering: ['dish', 'items', 'confidence', 'notes'],
  properties: {
    dish: { type: 'STRING', description: 'Nombre corto del plato en español' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['name', 'grams', 'kcal', 'protein', 'carbs', 'fat'],
        propertyOrdering: ['name', 'grams', 'kcal', 'protein', 'carbs', 'fat'],
        properties: { name: { type: 'STRING' }, grams: NUM, kcal: NUM, protein: NUM, carbs: NUM, fat: NUM },
      },
    },
    confidence: { type: 'STRING', enum: ['alta', 'media', 'baja'] },
    notes: { type: 'STRING', description: 'Una frase: supuestos importantes (aceite, salsa, tamaño)' },
  },
}

const SYSTEM = `Eres un nutricionista que estima calorías a partir de fotos de comidas.
Identifica el plato y separa sus ingredientes principales (incluye aceite, salsas y bebidas visibles).
Estima el peso en gramos de cada ingrediente usando referencias de la foto (plato ~26 cm, cubiertos, manos, envases).
Calcula kcal, proteínas, hidratos y grasas (en gramos) con valores de tablas nutricionales estándar (BEDCA/USDA).
Si el usuario añade una nota (p. ej. "solo me comí la mitad"), tenla en cuenta.
Responde en español. Si la foto no muestra comida, devuelve items vacío y explícalo en notes.`

// Reduce la foto a ~1024 px en JPEG: menos datos y respuesta más rápida.
export async function shrinkImage(file: Blob, max = 1024, quality = 0.82): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return canvas.toDataURL('image/jpeg', quality)
}

async function googleError(res: Response): Promise<Error> {
  let msg = ''
  try {
    msg = (await res.json())?.error?.message ?? ''
  } catch {
    /* sin cuerpo */
  }
  if (res.status === 400 && /api key/i.test(msg)) return new Error('La clave no es válida. Revísala en ⚙️.')
  if (res.status === 403) return new Error('La clave no tiene permiso. Crea una nueva en Google AI Studio.')
  if (res.status === 404) return new Error('Ese modelo ya no existe. Elige otro en ⚙️.')
  if (res.status === 429)
    return new Error('Has llegado al límite gratuito de este modelo por hoy (o por minuto). Espera un poco o elige otro modelo en ⚙️.')
  if (res.status >= 500) return new Error('Google está saturado ahora mismo. Inténtalo en un momento.')
  return new Error(`Error de la IA (${res.status}). ${msg}`)
}

// Modelos "flash" disponibles para esta clave, con los preferidos primero.
export async function listModels(apiKey: string): Promise<string[]> {
  const res = await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } })
  if (!res.ok) throw await googleError(res)
  const data = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] }
  const ids = (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((id) => /^gemini-.*flash/.test(id) && !/(image|tts|audio|live|embedding)/.test(id))
  const rank = (id: string) => {
    const i = PREFERRED_MODELS.indexOf(id)
    return i === -1 ? 100 : i
  }
  return ids.sort((a, b) => rank(a) - rank(b) || b.localeCompare(a))
}

export async function analyzeMeal(opts: {
  apiKey: string
  model: CalModel
  imageDataUrl: string
  note?: string
}): Promise<MealAnalysis> {
  const data = opts.imageDataUrl.split(',')[1]
  const text = opts.note?.trim()
    ? `Nota del usuario: ${opts.note.trim()}\nEstima la comida de la foto.`
    : 'Estima la comida de la foto.'

  let res: Response
  try {
    res = await fetch(`${API}/models/${encodeURIComponent(opts.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data } }, { text }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.2 },
      }),
    })
  } catch {
    throw new Error('Sin conexión. Inténtalo de nuevo.')
  }
  if (!res.ok) throw await googleError(res)

  const out = await res.json()
  const cand = out?.candidates?.[0]
  const raw: string | undefined = cand?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
  if (!raw) {
    if (out?.promptFeedback?.blockReason || cand?.finishReason === 'SAFETY')
      throw new Error('La IA no ha podido analizar esta foto.')
    throw new Error('La IA no devolvió resultado. Inténtalo de nuevo.')
  }
  let parsed: MealAnalysis
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('La respuesta de la IA vino incompleta. Inténtalo de nuevo.')
  }
  parsed.items = (parsed.items ?? []).map((i) => ({
    name: i.name,
    grams: Math.round(i.grams || 0),
    kcal: Math.round(i.kcal || 0),
    protein: Math.round(i.protein || 0),
    carbs: Math.round(i.carbs || 0),
    fat: Math.round(i.fat || 0),
  }))
  return parsed
}
