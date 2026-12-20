// FCM data-only messages; never show sender, subject, content or address on lock screen.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let data;try{data=event.data.json().data}catch{return}
 if(data?.kind!=='goldy-mail'||!['gmail','qq'].includes(data.provider)||!(/^[a-f0-9]{24}$/.test(data.tag||'')))return;
 const zh=data.lang!=='en';
 event.waitUntil(self.registration.showNotification(zh?'金耀魔法邮箱':'Goldy Magic Mail',{body:zh?'有新邮件':'You have new mail',tag:'goldy-mail-'+data.tag,icon:'/mail/goldy-mail-brand-20261220-0036-144.png',data:{provider:data.provider}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();const path=event.notification.data?.provider==='qq'?'/mail/qq-test/':'/mail/';
 event.waitUntil((async()=>{const url=new URL(path,self.location.origin).href;const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});const hit=clients.find(c=>c.url===url);if(hit){await hit.focus();return}await self.clients.openWindow(url)})());
});
