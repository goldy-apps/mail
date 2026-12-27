/* Public app shell ONLY. Mail bodies live in account-scoped IndexedDB. */
const RELEASE=new URL(self.location.href).searchParams.get('v');
if(!/^\d{8}-\d{4}$/.test(RELEASE||''))throw Error('Missing formal release metadata');
const VERSION='goldy-mail-shell-'+RELEASE;
// Exact script URLs from index.html. Precache on install, not post-load
// ResourceTiming (first visit may have loaded scripts before SW control).
const VOICE_CORE=[
 '/english/wm-microsoft-voice.js?v=20261214-0815',
 '/common-code/audio/releases/20261222-2012/ga-audio.js?v=20261222-2012',
 '/common-code/audio/ga-voice-config.js?v=20261223-1217',
 '/common-code/audio/releases/20261223-1217/ga-private-provider.js?v=20261223-1217',
 '/mail/mail-voice.js?v='+encodeURIComponent(RELEASE)
];
const SHARED_MANIFEST='/english/shared/chrome/current/manifest.json';
const SHARED_LOADER='/english/shared/chrome/current/goldy-loader.js?v='+encodeURIComponent(RELEASE);
const AUTH_STATIC=[
 '/english/shared/onboarding/20261215-1332/firebase-config.js',
 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js',
 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'
];
const DEVICE_CORE='/common-code/notifications/releases/20261225-1924/goldy-notification-device.mjs';
const GEM_CORE=['/mail/mail-gem.html',...['gem.css','mail-gem.css','gem-composer.js','gem.js','mail-host.js'].map(p=>'/mail/mail-gem/'+p+'?v='+encodeURIComponent(RELEASE))];
const CORE=['/mail/',...GEM_CORE,DEVICE_CORE,...VOICE_CORE,SHARED_LOADER,...AUTH_STATIC,...['mail-compact-preferences.js','mail-angel-original.webp','mail.css','mail-detail-ui.css','mail-reading.js','mail-extras.js','mail-detail-ui.js','mail-cache.js','mail-unified.js','mail-ai.js','mail-drive-cache.js','mail.js','shared-adapter.js','mail-notification-adapter.mjs'].map(p=>'/mail/'+p+'?v='+encodeURIComponent(RELEASE))];
async function sharedManifest(cache){
 // Cache a manifest only after its exact revision dependencies are available.
 // This keeps the existing authenticated account bootstrap available offline.
 const req=new Request(new URL(SHARED_MANIFEST,self.location.origin),{cache:'no-cache',credentials:'same-origin'});
 const response=await fetch(req);
 if(!response.ok||response.redirected)throw Error('Shared manifest unavailable');
 const manifest=await response.clone().json(),recipe=manifest.integration;
 const rev=String(manifest.dependencyRevision||manifest.version||'');
 if(!recipe?.authoritative||!rev||!Array.isArray(recipe.stylesInOrder)||!Array.isArray(recipe.deferredScriptsInOrder))throw Error('Invalid shared manifest');
 const paths=[...recipe.stylesInOrder,...recipe.deferredScriptsInOrder.map(x=>x.path).filter(Boolean)];
 if(paths.length>80)throw Error('Shared manifest exceeds limit');
 const exact=paths.map(path=>{const u=new URL(path,self.location.origin);if(u.origin!==self.location.origin||!publicAsset(u)||!/^\/(?:english\/shared\/|common-code\/)/.test(u.pathname))throw Error('Invalid shared dependency');u.searchParams.set('goldy-rev',rev);return u.href;});
 const missing=[];for(const url of new Set(exact))if(!await cache.match(url))missing.push(url);
 if(missing.length)await cache.addAll(missing);
 await cache.put(req,response.clone());return response;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(VERSION);await c.addAll(CORE);await sharedManifest(c);await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('goldy-mail-shell-')&&k!==VERSION)await caches.delete(k);await self.clients.claim()})()));
function publicAsset(u){
 if(u.origin===self.location.origin)return u.href===new URL(DEVICE_CORE,self.location.origin).href||VOICE_CORE.some(p=>new URL(p,self.location.origin).href===u.href)||/^\/(?:mail\/[\w.-]+\.(?:mjs|js|css|png|webmanifest)|mail\/mail-gem\/[\w.-]+\.(?:mjs|js|css|png|webp|svg)|english\/shared\/(?:chrome|onboarding)\/[\w./-]+\.(?:mjs|js|css|json)|common-code\/[\w./-]+\.(?:js|css)|me\/website-profile(?:-adapter\.js|\.css))$/.test(u.pathname);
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
  // A notification URL contains only the opaque 64-hex handoff reference.
  // Serve the same public shell offline; leave all other query routes alone.
  const notice=u.searchParams.get('notification'),isNotice=notice&&/^[a-f0-9]{64}$/.test(notice)&&[...u.searchParams.keys()].length===1;
  const view=u.searchParams.get('view'),isView=['inbox','sent','compose','favorites','attachments','me'].includes(view)&&[...u.searchParams.keys()].length===1;
  if(u.search&&!isNotice&&!isView)return;
  const shellRequest=isNotice||isView?new Request(new URL('/mail/',self.location.origin),{cache:'no-cache',credentials:'same-origin'}):r;
  const update=fresh(shellRequest,'/mail/');e.waitUntil(update.then(()=>{},()=>{}));
  e.respondWith(caches.open(VERSION).then(async c=>{
   const cached=await c.match('/mail/');if(!cached)return update;
   let timer;try{return await Promise.race([update.then(r=>r.ok?r:cached,()=>cached),new Promise(resolve=>timer=setTimeout(()=>resolve(cached),500))])}finally{clearTimeout(timer)}
  }));return;
 }
 if(r.mode==='navigate'&&u.origin===self.location.origin&&u.pathname==='/mail/mail-gem.html'&&!u.search){e.respondWith(caches.open(VERSION).then(c=>c.match('/mail/mail-gem.html')).then(hit=>hit||fresh(r)));return}
 if(u.origin===self.location.origin&&u.pathname===SHARED_MANIFEST&&!u.search){
  const cache=caches.open(VERSION),update=cache.then(c=>sharedManifest(c));
  e.waitUntil(update.then(()=>{},()=>{}));
  e.respondWith(cache.then(async c=>{const hit=await c.match(r);if(!hit)return update;let timer;try{return await Promise.race([update.catch(()=>hit),new Promise(resolve=>timer=setTimeout(()=>resolve(hit),500))])}finally{clearTimeout(timer)}}));return;
 }
 if(publicAsset(u)){
  if(u.search&& !u.pathname.endsWith('.json'))e.respondWith(caches.open(VERSION).then(c=>c.match(r)).then(cached=>cached||fresh(r)));
  else e.respondWith(fresh(r));
 }
});
self.addEventListener('message',e=>{
 if(e.data?.type!=='warm-public'||!Array.isArray(e.data.urls))return;
 e.waitUntil(Promise.allSettled(e.data.urls.slice(0,100).map(s=>{const u=new URL(s);if(publicAsset(u))return caches.open(VERSION).then(async c=>{const req=new Request(u.href,{credentials:'omit',mode:'cors'});if(await c.match(req))return;return fresh(req)})})));
});
// Shared notification support is additive: preserve the existing offline
// service worker, its cache names and all account-specific data.
try{importScripts('/english/shared/chrome/current/goldy-brand-registry.js','/common-code/notifications/releases/20261225-2040/goldy-notification-worker.js');self.GoldyNotificationWorker.install({app:'mail',home:'/mail/',brand:self.GoldyBrandRegistry.apps.mail,categories:['mail.gmail.new','mail.qq.new','mail.ali.new']});}catch{console.warn('Goldy notification module unavailable');}
