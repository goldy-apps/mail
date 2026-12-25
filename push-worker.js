// Retired legacy notification scope: no system banners. New notification listener belongs to the existing /mail/ worker after verified consent and backend enablement.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
// Prevent old unscoped subscriptions from issuing duplicate banners.
// Do not delete caches, data, credentials or unregister unrelated workers.
self.addEventListener('push',()=>{});
