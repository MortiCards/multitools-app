// Se añade al service worker de la app: muestra los avisos de Cardmarket y abre la ficha al tocarlos.
self.addEventListener('push', (event) => {
  let p = {}
  try {
    p = event.data ? event.data.json() : {}
  } catch (e) {
    p = { data: { body: event.data ? event.data.text() : '' } }
  }
  const n = p.notification || {}
  const d = p.data || {}
  const base = self.registration.scope
  event.waitUntil(
    self.registration.showNotification(n.title || d.title || 'Cardmarket', {
      body: n.body || d.body || '',
      icon: base + 'icon-192.png',
      badge: base + 'icon-192.png',
      tag: d.tag || undefined,
      data: { url: base + (d.cm ? '?cm=' + encodeURIComponent(d.cm) : '?app=cardmarket') },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('navigate' in c) return c.navigate(url).then((w) => (w || c).focus())
      }
      return self.clients.openWindow(url)
    }),
  )
})
