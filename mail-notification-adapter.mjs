import {createDeviceClient} from '/common-code/notifications/releases/20261225-1924/goldy-notification-device.mjs';
// Candidate only: exact notification backend origin is supplied by approved
// release configuration; no fallback to Render or arbitrary URL input.
const approvedOrigin="https://goldy-notifications-374148900270.asia-southeast1.run.app"; // SET ONLY AFTER AUTHORIZED NOTIFICATION BACKEND TEST
const user=async()=>{const a=await window.GoldyAccount?.whenReady?.();return a?.ready&&a.user?.emailVerified?a.user:null};
const lang=()=>document.documentElement.lang.startsWith('en')?'en':'zh';let configured=!!approvedOrigin;
async function request(path,token,method='GET',body){if(!approvedOrigin||!configured)return{status:503,error:'notification_not_live'};const r=await fetch(approvedOrigin+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});const d=await r.json();return{...d,status:r.status};}
const transport={get:t=>request('/notifications/preferences',t),config:(t,app)=>request('/notifications/config?app='+app,t),register:(t,b)=>request('/notifications/devices',t,'POST',b)};
// Stable non-credential device instance identifier within this app/UID,
// no use of browser keys or storage of auth token / push subscription in LS.
const makeDeviceId=async(app,uid)=>{const k='goldy.notification.device.v1.'+app+'.'+uid;let id=localStorage.getItem(k);if(!id){id=crypto.randomUUID();localStorage.setItem(k,id)}return id};
const device=createDeviceClient({app:'mail',getUser:user,transport,getRegistration:()=>navigator.serviceWorker.getRegistration('/mail/'),lang,deviceId:makeDeviceId});
// No custom authorization dialog or repeated prompts. System permission is
// requested only on a direct tap of the existing Remind control. Startup
// only reuses the prior binding and checks the verified account.
let refreshing=null,currentUid=null,eligible=false,accountGeneration=0,enabling=false,recheck=false;
async function refreshEnrollment(){
 if(enabling){recheck=true;return null}if(refreshing){recheck=true;return refreshing}eligible=false;const g=accountGeneration;
 refreshing=(async()=>{
  const settled=await window.GoldyAccount?.whenReady?.();
  if(g!==accountGeneration||settled?.ready!==true)return;
  const u=settled.user?.emailVerified?settled.user:null;currentUid=u?.uid||null;
  // Do not erase the existing device state during transient startup.
  await device.reconcile();if(!u||g!==accountGeneration)return;
  const cfg=await device.prepare();
  if(g!==accountGeneration||currentUid!==u.uid||cfg?.ready!==true||!Array.isArray(cfg.categories)||!cfg.categories.some(c=>c.startsWith('mail.')))return;
  const reg=await navigator.serviceWorker?.getRegistration('/mail/');if(!reg?.active||new URL(reg.scope).pathname!=='/mail/'||!reg.pushManager)return;
  const sub=await reg.pushManager.getSubscription();if(sub){const a=sub.options?.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);const b=Uint8Array.from(atob(cfg.publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-cfg.publicKey.length%4)%4)),x=>x.charCodeAt(0));if(!a||a.length!==b.length||a.some((x,i)=>x!==b[i]))return}
  const prefs=await transport.get(await u.getIdToken());if(prefs.status!==200||g!==accountGeneration||currentUid!==u.uid||(await user())?.uid!==u.uid)return;eligible=true;
 })().catch(()=>{}).finally(()=>{refreshing=null;if(recheck&&!enabling){recheck=false;void refreshEnrollment()}});return refreshing;
}
function enableFromRemind(){
 const s=device.status();if(!eligible||!currentUid||!s.available||s.permission==='denied'||enabling)return Promise.reject(Error('notification_unavailable'));
 // Existing working subscription: no extra prompt or registration.
 if(s.registered)return Promise.resolve(true);
 // Call synchronously from user's Remind tap to preserve iOS gesture.
 enabling=true;let result;try{result=device.enable()}catch(e){enabling=false;return Promise.reject(e)}
 return Promise.resolve(result).finally(()=>{enabling=false;if(recheck){recheck=false;void refreshEnrollment()}});
}
window.addEventListener('goldy:account-settled',()=>{accountGeneration++;eligible=false;void refreshEnrollment()});
document.addEventListener('goldy:chrome-ready',()=>{void refreshEnrollment()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!enabling)void refreshEnrollment()});
navigator.serviceWorker?.addEventListener?.('controllerchange',()=>{void refreshEnrollment()});
window.GoldyMailNotificationAdapter={open:enableFromRemind};
void refreshEnrollment();
