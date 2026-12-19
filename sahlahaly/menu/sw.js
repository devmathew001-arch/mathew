/* Kitchen push worker.
   Rings the kitchen even when app.html is closed. Receives the push, shows a
   notification that stays until someone taps it, and records a delivery
   receipt in menu.push_log so the owner can see a ring actually landed. */
const CFG = {
  url: 'https://jnyyjbezwmmliosktxsa.supabase.co',
  key: 'sb_publishable_CmWy0qDoU250H_OjFwJJjw_uMQDqF6J'
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (err) { d = { body: event.data ? event.data.text() : '' }; }
  const title = d.title || 'أوردر جديد';
  const url = d.url || './app.html#/kitchen';
  event.waitUntil((async () => {
    let shown = 0, hidden = false;
    try {
      await self.registration.showNotification(title, {
        body: d.body || '',
        tag: d.tag || 'kitchen-order',
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [220, 120, 220, 120, 320],
        lang: 'ar',
        dir: 'rtl',
        icon: d.icon || 'https://sahlahaly.com/assets/logo.png',
        badge: d.icon || 'https://sahlahaly.com/assets/logo.png',
        data: { url },
        actions: [{ action: 'open', title: 'افتح المطبخ' }]
      });
      shown = (await self.registration.getNotifications()).length;
    } catch (err) { hidden = true; }
    try {
      await fetch(CFG.url + '/rest/v1/push_log', {
        method: 'POST',
        headers: {
          apikey: CFG.key,
          Authorization: 'Bearer ' + CFG.key,
          'Content-Type': 'application/json',
          'Content-Profile': 'menu',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          restaurant_id: d.restaurant_id || null,
          sub_id: d.sub_id || null,
          title,
          body: String(d.body || '').slice(0, 300),
          shown,
          hidden
        })
      });
    } catch (err) { /* receipt is best effort */ }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './app.html#/kitchen';
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.indexOf('app.html') > -1) {
        try { await c.focus(); return; } catch (e) { /* fall through */ }
      }
    }
    await clients.openWindow(target);
  })());
});
