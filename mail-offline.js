/* Public app shell ONLY. Mail bodies live in account-scoped IndexedDB. */
const RELEASE=new URL(self.location.href).searchParams.get('v');
if(!/^\d{8}-\d{4}$/.test(RELEASE||''))throw Error('Missing formal release metadata');
const VERSION='goldy-mail-shell-'+RELEASE;
const CORE=['/mail/',...['mail.css','mail-detail-ui.css','mail-reading.js','mail-extras.js','mail-detail-ui.js','mail-cache.js','mail.js','shared-adapter.js'].map(p=>'/mail/'+p+'?v='+encodeURIComponent(RELEASE))];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('goldy-mail-shell-')&&k!==VERSION)await caches.delete(k);await self.clients.claim()})()));
function publicAsset(u){
 if(u.origin===self.location.origin)return /^\/(?:mail\/[\w.-]+\.(?:js|css|png|webmanifest)|english\/shared\/(?:chrome|onboarding)\/[\w./-]+\.(?:js|css|json)|common-code\/[\w./-]+\.(?:js|css))$/.test(u.pathname);
 return u.origin==='https://www.gstatic.com'&&/^\/firebasejs\/11\.10\.0\/[\w.-]+\.js$/.test(u.pathname);
}
async function fresh(req,key=req){
 const c=await caches.open(VERSION);
 try{const r=await fetch(req);if(r.ok&&!r.redirected)await c.put(key,r.clone());return r}catch(e){const old=await c.match(key);if(old)return old;throw e}
}
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||r.headers.has('Authorization'))return;
 if(r.mode==='navigate'&&u.origin===self.location.origin&&['/mail/','/mail/index.html'].includes(u.pathname)){
  // Do not cache OAuth callback query strings or navigations with private data.
  if(u.search)return;
  const update=fresh(r,'/mail/');e.waitUntil(update.then(()=>{},()=>{}));
  e.respondWith(caches.open(VERSION).then(async c=>{
   const cached=await c.match('/mail/');if(!cached)return update;
   // Check the online shell without blocking a usable local copy on a slow link.
   let timer;try{return await Promise.race([update.then(r=>r.ok?r:cached,()=>cached),new Promise(resolve=>timer=setTimeout(()=>resolve(cached),500))])}finally{clearTimeout(timer)}
  }));return;
 }
 if(publicAsset(u)){
  // Versioned static assets render immediately from disk; manifest always checks network.
  if(u.search&& !u.pathname.endsWith('.json'))e.respondWith(caches.open(VERSION).then(c=>c.match(r)).then(cached=>cached||fresh(r)));
  else e.respondWith(fresh(r));
 }
});
// First visit may finish loading shared scripts before the worker takes control.
self.addEventListener('message',e=>{
 if(e.data?.type!=='warm-public'||!Array.isArray(e.data.urls))return;
 e.waitUntil(Promise.allSettled(e.data.urls.slice(0,100).map(s=>{const u=new URL(s);if(publicAsset(u))return fresh(new Request(u.href,{credentials:'omit',mode:'cors'}))})));
});
