// Reçoit les notifications de tour. Le message push est vide : le détail est relu auprès du serveur avec la session.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let n = { title: 'LASTOMBÉ', body: 'Un tour est joué. Viens voir la résolution.', url: '/', tag: 'esur' };
  try { const r = await fetch('/api/inbox'); if (r.ok) n = { ...n, ...(await r.json()) }; } catch { /* texte par défaut */ }
  await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: n.url } });
})()));
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => {
  const url = new URL(e.notification.data?.url ?? '/', self.location.origin).href, all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of all) if (new URL(c.url).origin === self.location.origin) { await c.focus(); return c.navigate(url); }
  return self.clients.openWindow(url);
})()); });
