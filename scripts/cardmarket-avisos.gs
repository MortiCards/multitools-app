/**
 * Avisos de Cardmarket al móvil (Multitools)
 * ------------------------------------------
 * Se instala en script.google.com con el Gmail donde llegan los correos de Cardmarket.
 * Cada 5 minutos busca correos nuevos de Cardmarket y manda una notificación a los móviles
 * que la hayan activado en la app (Cardmarket → 🔔 Notificaciones). Es gratis.
 *
 * Instalación (una vez):
 *  1. script.google.com → Nuevo proyecto → borra lo que haya y pega este archivo entero.
 *  2. Engranaje (Configuración del proyecto) → Propiedades de la secuencia de comandos → añade:
 *       SERVICE_ACCOUNT  → el contenido entero del archivo .json de la cuenta de servicio de Firebase
 *                          (Firebase → Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada).
 *                          Es una clave privada: no la compartas con nadie más.
 *  3. En el desplegable de arriba (junto a Ejecutar) elige "instalar" y pulsa Ejecutar. Acepta los permisos (leer Gmail y conectarse a Firebase).
 *  Listo. Para probar sin esperar un pedido, ejecuta "probar": llega un aviso de prueba a todos los móviles activados.
 */

// Qué avisos se mandan (quita los que no quieras): sold = pedido nuevo, paid = pagado, message = mensaje
const AVISAR = ['sold', 'paid', 'message'];

const PROJECT_ID = 'multitools-eef2c';
const QUERY = 'from:(cardmarket.com OR carmarket.com) newer_than:2d';

const TITULOS = {
  sold: '🛒 Nuevo pedido',
  paid: '💶 Pedido pagado: toca enviarlo',
  message: '💬 Mensaje nuevo en Cardmarket',
};

// Reglas por palabras clave. "Pago" va antes que "llegada": un correo de "pago recibido"
// o "payment received" es un pago, no una llegada (antes se clasificaba mal y no se avisaba).
const REGLAS = [
  ['cancelled', /cancelad|cancelled|storniert|annul/i],
  ['message', /mensaje|message|nachricht/i],
  ['paid', /pagad|paid|pago|payment|bezahlt/i],
  ['arrived', /recibid|lleg(ó|o|ada)|arrived|received|confirm.*(recepción|llegada)|angekommen/i],
  ['shipped', /enviad|shipped|sent|versandt|verschickt/i],
  ['sold', /vendid|nuevo pedido|new order|sold|compra|purchase|verkauft|bestellung/i],
];

function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('revisar').timeBased().everyMinutes(5).create();
  // Lo que ya está en el correo no se avisa: solo lo que llegue a partir de ahora
  const ids = buscar().map((m) => m.getId());
  PropertiesService.getScriptProperties().setProperty('VISTOS', JSON.stringify(ids));
  Logger.log('Instalado. Móviles con avisos activados: ' + dispositivos().length);
}

function buscar() {
  const out = [];
  GmailApp.search(QUERY, 0, 50).forEach((hilo) => hilo.getMessages().forEach((m) => out.push(m)));
  return out.filter((m) => /cardmarket\.com|carmarket\.com/i.test(m.getFrom()));
}

function revisar() {
  const props = PropertiesService.getScriptProperties();
  const vistos = JSON.parse(props.getProperty('VISTOS') || '[]');
  const nuevos = buscar().filter((m) => vistos.indexOf(m.getId()) < 0);
  if (!nuevos.length) return;

  const avisos = [];
  nuevos.forEach((m) => {
    const asunto = m.getSubject();
    // Primero el asunto; el cuerpo solo si el asunto no dice nada (el cuerpo trae palabras
    // como "enviar", "recibido" o "mensaje" que confundían el tipo del aviso)
    let tipo = clasificar(asunto);
    if (tipo === 'other') tipo = clasificar(m.getPlainBody().slice(0, 300));
    Logger.log('Correo nuevo: "' + asunto + '" → tipo ' + tipo + (AVISAR.indexOf(tipo) < 0 ? ' (no se avisa)' : ''));
    if (AVISAR.indexOf(tipo) < 0) return;
    const pedido = (asunto.match(/(\d{7,11})/) || m.getPlainBody().match(/(?:pedido|order|bestellung)\D{0,15}(\d{7,11})/i) || [])[1];
    const texto = m.getPlainBody();
    const comprador = (texto.match(/^\s*Comprador\s*:\s*(.+?)\s*$/im) || [])[1];
    const total = (texto.match(/Valor total de la venta\D{0,30}(\d+[.,]\d{2})/i) || [])[1];
    const resumen = [comprador, total && total + ' €'].filter(Boolean).join(' · ');
    avisos.push({
      title: TITULOS[tipo] + (pedido ? ' #' + pedido : ''),
      body: resumen || asunto,
      cm: m.getId(),
      tag: m.getId(),
    });
  });

  if (avisos.length) enviar(avisos);
  props.setProperty('VISTOS', JSON.stringify(vistos.concat(nuevos.map((m) => m.getId())).slice(-300)));
}

function probar() {
  Logger.log('Móviles con avisos activados: ' + dispositivos().length);
  enviar([{ title: '🔔 Prueba de Multitools', body: 'Si ves esto, los avisos de Cardmarket funcionan.', cm: '', tag: 'prueba' }]);
}

// ---------- Firebase ----------

function enviar(avisos) {
  const token = tokenServicio();
  const lista = dispositivos(token);
  if (!lista.length) Logger.log('Ningún móvil tiene los avisos activados (botón 🔔 en Cardmarket).');
  lista.forEach((d) => {
    avisos.forEach((a) => {
      const r = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + PROJECT_ID + '/messages:send', {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + token },
        muteHttpExceptions: true,
        payload: JSON.stringify({
          message: {
            token: d.token,
            data: { title: a.title, body: a.body, cm: a.cm, tag: a.tag },
            webpush: { headers: { Urgency: 'high', TTL: '86400' } },
          },
        }),
      });
      const code = r.getResponseCode();
      Logger.log('Aviso "' + a.title + '" → ' + code + (code >= 300 ? ' ' + r.getContentText() : ' enviado'));
      if (code === 404 || code === 410 || /UNREGISTERED/.test(r.getContentText())) {
        // El móvil desactivó los avisos o borró la app. Si sigue activado, la app lo vuelve a apuntar al abrirla.
        Logger.log('Móvil dado de baja: ' + d.name);
        borrarDispositivo(token, d.name);
      } else if (code >= 300) {
        Logger.log('Error al avisar (' + code + '): ' + r.getContentText());
      }
    });
  });
}

// Todos los móviles con avisos activados (de cualquier grupo de este proyecto de Firebase)
function dispositivos(token) {
  token = token || tokenServicio();
  const url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents:runQuery';
  const r = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
    payload: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'devices', allDescendants: true }] } }),
  });
  if (r.getResponseCode() >= 300) throw new Error('No se pudo leer Firebase: ' + r.getContentText());
  return JSON.parse(r.getContentText())
    .filter((x) => x.document)
    .map((x) => {
      const f = x.document.fields;
      Logger.log('Móvil: ' + (f.device ? f.device.stringValue : '?') + ' de ' + (f.email ? f.email.stringValue.replace(/^(.{3}).*@/, '$1…@') : '?'));
      return { name: x.document.name, token: f.token.stringValue };
    });
}

function borrarDispositivo(token, name) {
  UrlFetchApp.fetch('https://firestore.googleapis.com/v1/' + name, {
    method: 'delete',
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
  });
}

// Token de acceso con la cuenta de servicio de Firebase (JWT firmado con RS256)
function tokenServicio() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('fb_token');
  if (hit) return hit;
  const raw = PropertiesService.getScriptProperties().getProperty('SERVICE_ACCOUNT');
  if (!raw) throw new Error('Falta la propiedad SERVICE_ACCOUNT');
  const sa = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Utilities.base64EncodeWebSafe(typeof o === 'string' ? o : JSON.stringify(o)).replace(/=+$/, '');
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const claim = b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(head + '.' + claim, sa.private_key)).replace(/=+$/, '');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + sig },
  });
  const tok = JSON.parse(r.getContentText()).access_token;
  cache.put('fb_token', tok, 3000);
  return tok;
}

function clasificar(texto) {
  for (const [tipo, re] of REGLAS) if (re.test(texto)) return tipo;
  return 'other';
}
