// Cifrado de extremo a extremo con AES-GCM de 256 bits (Web Crypto del navegador).
// La clave solo vive en los móviles de los miembros y viaja dentro del código de invitación;
// el servidor solo guarda datos cifrados que no puede leer.

const b64u = {
  enc: (buf: ArrayBuffer | Uint8Array) =>
    btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s: string) => {
    const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
    return Uint8Array.from(b, (c) => c.charCodeAt(0))
  },
}

export async function newKey(): Promise<string> {
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
  return b64u.enc(await crypto.subtle.exportKey('raw', k))
}

const importKey = (k: string) => crypto.subtle.importKey('raw', b64u.dec(k), 'AES-GCM', false, ['encrypt', 'decrypt'])

export interface Sealed {
  iv: string
  ct: string
}

export async function seal(key: string, data: unknown): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(key), new TextEncoder().encode(JSON.stringify(data)))
  return { iv: b64u.enc(iv), ct: b64u.enc(ct) }
}

export async function open<T>(key: string, s: Sealed): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u.dec(s.iv) }, await importKey(key), b64u.dec(s.ct))
  return JSON.parse(new TextDecoder().decode(pt))
}

// Código de invitación: MT1.<grupo>.<clave>
export const makeInvite = (groupId: string, key: string) => `MT1.${groupId}.${key}`
export function parseInvite(code: string): { groupId: string; key: string } | null {
  const m = code.trim().match(/^MT1\.([A-Za-z0-9]{10,40})\.([A-Za-z0-9_-]{40,50})$/)
  return m ? { groupId: m[1], key: m[2] } : null
}
