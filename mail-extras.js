/* Mail-only: translation + background settings.
 * v20261222-2150: Gemini remote translation strictly requires cloud translation consent
 * and aborts immediately when clear() / withdrawal is triggered. */
(function(root){
'use strict';
const cache=new Map(), engines=new Map(), flights=new Map();
const controllers=new Set();
let consentEpoch=0;

const protect=/(https?:\/\/[^\s<>"']+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\b[A-Z0-9]+(?:[-_/][A-Z0-9]+)+\b|(?:[$€£¥￥]|AUD\s*|USD\s*|CNY\s*)?\b\d[\d,.]*(?:%|\b)|\b(?:PO Box|[0-9]+\s+[^\n,]+?\s+(?:Street|Road|Avenue|Drive|Lane|Court|St|Rd|Ave))\b)/gi;
function pieces(s){return String(s).split(/(\r?\n)/).flatMap(line=>{
 if(/(?:^|\s)(?:address|地址|邮编|postcode|postal|shipping address)\s*[:：]/i.test(line)||/\b\d+\s+[^,]+\s+(?:street|road|avenue|drive|lane|court|st|rd|ave)\b/i.test(line))return [{text:line,keep:true}];
 let at=0,arr=[];for(const m of line.matchAll(protect)){if(m.index>at)arr.push({text:line.slice(at,m.index),keep:false});arr.push({text:m[0],keep:true});at=m.index+m[0].length}if(at<line.length)arr.push({text:line.slice(at),keep:false});return arr;
});}
function source(s){
 const str=String(s||'');
 const zhCount=(str.match(/[\u3400-\u9fff]/g)||[]).length;
 const enCount=(str.match(/[A-Za-z]/g)||[]).length;
 return zhCount>enCount?'zh':'en';
}

async function translate(text,target,{scope,remote,allowRemote=false,aiUid,checkConsent}={}){
 if(!text||!scope||!['zh','en'].includes(target))return {text,translated:false};
 const src=source(text);if(src===target)return {text,translated:false};
 const consentOk=()=>allowRemote===true&&(typeof checkConsent!=='function'||checkConsent());
 const k=JSON.stringify([scope,target,text]);
 if(cache.has(k))return {text:cache.get(k),translated:true};
 if(flights.has(k))return flights.get(k);
 const myEpoch=consentEpoch;
 const ctrl=new AbortController();
 controllers.add(ctrl);
 const task=(async()=>{
  let engine;try{
   if(root.Translator){
    const options={sourceLanguage:src,targetLanguage:target};
    const ek=src+'>'+target;
    if(await root.Translator.availability(options)!=='unavailable'){
     if(!engines.has(ek))engines.set(ek,root.Translator.create(options).catch(e=>{engines.delete(ek);throw e}));
     engine=await engines.get(ek);
    }
   }
  }catch{}
  const parts=pieces(text);
  const eligible=parts.filter(p=>!p.keep&&p.text.trim()&&/[A-Za-z\u3400-\u9fff]/.test(p.text));
  if(!eligible.length)return {text,translated:false};

  // Remote calls (both Gemini BYOK and backend /mail/translate) require explicit cloud consent.
  const canRemote=consentOk()&&myEpoch===consentEpoch&&!ctrl.signal.aborted;
  const aiKeyUid=aiUid||'local';
  const aiReady=canRemote&&Boolean(root.GoldyMailAI?.hasKey?.(aiKeyUid));
  if(!engine&&!aiReady&&(!canRemote||!remote)){
   const reason=!consentOk()?'consent_required':'no_service';
   return {text,translated:false,unavailable:true,reason};
  }

  let values;
  if(engine){
   values=[];for(const p of eligible)values.push(await engine.translate(p.text));
  } else if(aiReady){
   if(eligible.length>120||text.length>20000)return {text,translated:false,unavailable:true,reason:'too_long'};
   try{
    values=await root.GoldyMailAI.translateTexts(eligible.map(p=>p.text),src,target,aiKeyUid,{
     signal:ctrl.signal,
     allowRemote:true,
     checkConsent:()=>consentOk()&&myEpoch===consentEpoch
    });
   }catch(aiErr){
    if(aiErr?.code==='consent_required'||aiErr?.code==='consent_withdrawn'||aiErr?.name==='AbortError')throw aiErr;
    const canFallback=consentOk()&&myEpoch===consentEpoch&&!ctrl.signal.aborted;
    if(!canFallback)return {text,translated:false,unavailable:true,reason:'consent_withdrawn'};
    if(remote&&eligible.length<=100&&text.length<=16000){
     values=await remote(eligible.map(p=>p.text),src,target);
    }else{
     return {text,translated:false,unavailable:true,reason:aiErr?.message||'ai_failed'};
    }
   }
  } else {
   if(!consentOk()||myEpoch!==consentEpoch||ctrl.signal.aborted)return {text,translated:false,unavailable:true,reason:'consent_withdrawn'};
   if(eligible.length>100||text.length>16000)return {text,translated:false,unavailable:true,reason:'too_long'};
   values=await remote(eligible.map(p=>p.text),src,target);
  }
  if(myEpoch!==consentEpoch||ctrl.signal.aborted||(!engine&&!consentOk())){
   return {text,translated:false,unavailable:true};
  }
  if(!Array.isArray(values)||values.length!==eligible.length||values.some(v=>typeof v!=='string'||!v.trim()))throw Error('invalid_translation');
  eligible.forEach((p,i)=>{const prefix=p.text.match(/^\s*/)[0],suffix=p.text.match(/\s*$/)[0];p.text=prefix+values[i].trim()+suffix});
  const out=parts.map(p=>p.text).join('');
  if(cache.size>=250)cache.delete(cache.keys().next().value);
  cache.set(k,out);
  return {text:out,translated:true};
 })().catch(err=>{
  if(err?.code==='consent_required'||err?.code==='consent_withdrawn'||err?.name==='AbortError')return {text,translated:false,unavailable:true};
  throw err;
 }).finally(()=>{controllers.delete(ctrl);flights.delete(k)});
 flights.set(k,task);
 return task;
}

function clear(){
 consentEpoch++;
 for(const c of controllers){try{c.abort()}catch{}}
 controllers.clear();
 cache.clear();
 flights.clear();
}

const api={translate,pieces,clear,async clearDevicePush(){try{const r=await navigator.serviceWorker?.getRegistration('/mail/push/');if(r?.scope.endsWith('/mail/push/'))await (await r.pushManager.getSubscription())?.unsubscribe()}catch{}},async register(request,provider,lang,token){return request('/mail/sync/register','POST',{provider,lang,...(token?{token}:{})})},
 async enablePush(request,provider,lang){
  if(!('Notification' in root)||!navigator.serviceWorker)throw Error('unsupported');
  const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('permission_denied');
  const cfg=await request('/mail/sync/config');if(!cfg.push)throw Error('push_not_configured');
  const appSdk=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js');
  const msg=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js');
  if(!await msg.isSupported())throw Error('unsupported');
  const reg=await navigator.serviceWorker.register('/mail/push-worker.js',{scope:'/mail/push/'});
  if(!reg.active){const w=reg.installing||reg.waiting;if(w)await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('worker_timeout')),10000);const check=()=>{if(w.state==='activated'){clearTimeout(timeout);resolve()}else if(w.state==='redundant'){clearTimeout(timeout);reject(Error('worker_failed'))}};w.addEventListener('statechange',check);check()})}
  const app=appSdk.getApps().find(a=>a.name==='goldy-mail-push')||appSdk.initializeApp(cfg.push.firebase,'goldy-mail-push');
  const messaging=msg.getMessaging(app);const token=await msg.getToken(messaging,{vapidKey:cfg.push.vapidKey,serviceWorkerRegistration:reg});
  if(!token)throw Error('push_not_confirmed');
  await api.register(request,provider,lang,token);return true;
 }};
root.GoldyMailExtras=api;
if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
