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
// No category-setting screen or repeated per-notification consent. The
// server initializes relevant categories; iOS system permission remains a
// one-time explicit action. Previously authorized compatible devices are reused.
let shownUid=null,prompt=null,refreshing=null,currentUid=null,eligible=false,accountGeneration=0,enabling=false,recheck=false;
const tr=(z,e)=>lang()==='en'?e:z;
function closePrompt(){if(prompt?.open)prompt.close();}
function showDevicePrompt(uid,manual=false){
 const dstatus=device.status();
 if(!eligible||uid!==currentUid||!dstatus.available||dstatus.permission==='denied')return;
 if(dstatus.registered){if(!manual)return;return}
 if(prompt||(!manual&&shownUid===uid))return;
 shownUid=uid;const d=document.createElement('dialog');prompt=d;d.setAttribute('aria-label',tr('允许新邮件通知','Allow new mail notifications'));
 d.style.cssText='max-width:min(360px,88vw);width:100%;border:1px solid var(--gh-border,#c9bfa7);border-radius:12px;padding:16px;background:var(--surface,#fff);color:var(--text,#222)';
 const title=document.createElement('h2');title.textContent=tr('允许新邮件通知','Allow new mail notifications');
 const explanation=document.createElement('p');explanation.textContent=tr('新邮件默认提醒。只需首次授权一次，以后由手机系统控制显示、声音和免打扰。','New mail notifications are enabled by default. Authorize this device once; your phone controls display, sound and Focus.');
 const status=document.createElement('p');status.setAttribute('role','status');
 const yes=document.createElement('button'),later=document.createElement('button');yes.type=later.type='button';yes.textContent=tr('允许通知','Allow notifications');later.textContent=tr('暂时不要','Not now');for(const b of [yes,later])b.style.cssText='display:block;width:100%;min-height:44px;margin:6px 0;border-radius:8px';
 yes.onclick=()=>{if(!eligible||uid!==currentUid)return;yes.disabled=true;enabling=true;status.textContent=tr('正在连接本机通知…','Connecting device notifications…');void device.enable().then(()=>{status.textContent=tr('通知已启用。','Notifications enabled.');d.close()}).catch(()=>{status.textContent=tr('未能确认本机通知，请检查系统权限后重试。','Device notification not confirmed. Check system permission and retry.');yes.disabled=false;}).finally(()=>{enabling=false;if(recheck){recheck=false;void refreshEnrollment()}})};
 later.onclick=()=>d.close();d.append(title,explanation,yes,later,status);document.body.append(d);d.addEventListener('close',()=>{d.remove();if(prompt===d)prompt=null},{once:true});d.showModal();
}
async function refreshEnrollment(manual=false){
 if(enabling){recheck=true;return null}if(refreshing){recheck=true;return refreshing}eligible=false;const g=accountGeneration;refreshing=(async()=>{const u=await user();if(g!==accountGeneration)return;if(currentUid&&u?.uid!==currentUid){closePrompt();shownUid=null;eligible=false;}currentUid=u?.uid||null;await device.reconcile();if(!u)return;
 const cfg=await device.prepare();if(g!==accountGeneration||currentUid!==u.uid||cfg?.ready!==true||!Array.isArray(cfg.categories)||!cfg.categories.some(c=>c.startsWith('mail.')))return;
 const reg=await navigator.serviceWorker?.getRegistration('/mail/');if(!reg?.active||new URL(reg.scope).pathname!=='/mail/'||!reg.pushManager)return;
 const sub=await reg.pushManager.getSubscription();if(sub){const a=sub.options?.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);const b=Uint8Array.from(atob(cfg.publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-cfg.publicKey.length%4)%4)),x=>x.charCodeAt(0));if(!a||a.length!==b.length||a.some((x,i)=>x!==b[i]))return}
 const prefs=await transport.get(await u.getIdToken());if(prefs.status!==200||g!==accountGeneration||currentUid!==u.uid||(await user())?.uid!==u.uid)return;eligible=true;showDevicePrompt(u.uid,manual);
 })().catch(()=>{}).finally(()=>{refreshing=null;if(recheck&&!enabling){recheck=false;void refreshEnrollment()}});return refreshing;
}
window.addEventListener('goldy:account-settled',()=>{accountGeneration++;eligible=false;void refreshEnrollment()});
document.addEventListener('goldy:chrome-ready',()=>{void refreshEnrollment()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!enabling)void refreshEnrollment()});
window.GoldyMailNotificationAdapter={open:()=>refreshEnrollment(true)};
void refreshEnrollment();
