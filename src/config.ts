// ID de cliente OAuth de Google (tipo "Aplicación web"). No es secreto: es público por diseño.
// Se crea en https://console.cloud.google.com/apis/credentials con el origen https://morticards.github.io
export const GOOGLE_CLIENT_ID = '257945307886-6jeu2m9ikp0qgu38ghugplo8t06prtu4.apps.googleusercontent.com'

// Huella SHA-256 del código que desbloquea las apps privadas (p. ej. Cardmarket).
// Ojo: el código de la app es público, así que esto solo OCULTA esas apps; no es una medida de seguridad.
// Los datos privados de verdad (correo, calendario) los protege el inicio de sesión de Google de cada uno.
export const UNLOCK_CODE_SHA256 = '87a416673a7480b7c053f58c78ed885064116676619bee38397ab9e06804e643'

// Configuración web de Firebase (Consola de Firebase → Configuración del proyecto → Tus apps → Web).
// Es pública por diseño; la seguridad la ponen las reglas de Firestore (firestore.rules) y el cifrado.
// null = compartir desactivado.
export const FIREBASE_CONFIG: {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
  messagingSenderId: string
} | null = {
  apiKey: 'AIzaSyBELjYzO9tpbWuItLENDCGYEIDxKydYx0Q',
  authDomain: 'multitools-eef2c.firebaseapp.com',
  projectId: 'multitools-eef2c',
  appId: '1:257945307886:web:b4770c34ef1fd2acbcc1ff',
  messagingSenderId: '257945307886',
}

// Clave pública para notificaciones (Firebase → Configuración del proyecto → Cloud Messaging →
// Certificados push web → Generar par de claves). Es pública por diseño. null = notificaciones desactivadas.
export const FCM_VAPID_KEY: string | null = 'BOsMvPOiWmSlUw55rKb1uaoub3QWTkCURyfwT1kbzboMInT9qaPcFyGiMSqEQo8kVRsWsbe05pWkrH8cPQmBxzM'
