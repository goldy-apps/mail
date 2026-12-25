/* Mail-only: translation + background settings.
 * Private mail translation is local browser Translator only; no cloud fallback. */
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

async function translate(text,target,{scope}={}){
 if(!text||!scope||!['zh','en'].includes(target))return {text,translated:false};
 const src=source(text);if(src===target)return {text,translated:false};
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

  // Private text must never leave the device through an unknown translation/model provider.
  if(!engine)return {text,translated:false,unavailable:true,reason:'private_translation_local_unavailable'};
  if(myEpoch!==consentEpoch||ctrl.signal.aborted)return {text,translated:false,unavailable:true};
  const values=[];
  for(const p of eligible){
   if(myEpoch!==consentEpoch||ctrl.signal.aborted)return {text,translated:false,unavailable:true};
   values.push(await engine.translate(p.text));
  }
  if(myEpoch!==consentEpoch||ctrl.signal.aborted)return {text,translated:false,unavailable:true};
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

// Goldy account gateway, existing independently verified Google Cloud NMT contract.
const CLOUD_CONSENT='google-cloud-translation-no-training-v1';
function detectLanguage(text){return source(text)}
function needsTranslation(text,target){return !!text&&['zh','en'].includes(target)&&source(text)!==target&&pieces(text).some(p=>!p.keep&&/[A-Za-z\u3400-\u9fff]/.test(p.text))}
async function translateApproved(text,target,{scope,request,approved,isCurrent}={}){
 const original=String(text||'');
 if(!needsTranslation(original,target))return {text:original,translated:false};
 if(!scope||approved!==true||typeof request!=='function'||typeof isCurrent!=='function'||!isCurrent())return {text:original,translated:false,unavailable:true,reason:'consent_required'};
 const src=source(original),myEpoch=consentEpoch,parts=pieces(original);
 const eligible=parts.filter(p=>!p.keep&&p.text.trim()&&/[A-Za-z\u3400-\u9fff]/.test(p.text));
 const check=()=>{if(myEpoch!==consentEpoch||!isCurrent())throw Object.assign(Error('account_or_message_changed'),{name:'AbortError'})};
 const units=[];
 for(const part of eligible){
  const prefix=part.text.match(/^\s*/)[0],suffix=part.text.match(/\s*$/)[0],body=part.text.trim();
  const segments=[];let current='';
  for(const cp of body){if(current.length+cp.length>7500){segments.push(current);current=''}current+=cp}
  if(current)segments.push(current);
  const results=[];
  for(let i=0;i<segments.length;i++)units.push({text:segments[i],accept:v=>{results[i]=v;if(results.filter(x=>typeof x==='string').length===segments.length)part.text=prefix+results.join('')+suffix}});
 }
 try{
  let i=0;
  while(i<units.length){
   check();const batch=[];let len=0;
   while(i<units.length&&batch.length<100&&len+units[i].text.length<=15000){batch.push(units[i]);len+=units[i].text.length;i++}
   if(!batch.length)throw Error('invalid_translation_request');
   const response=await request('/mail/translate','POST',{consent:true,clicked:true,privateDataConsent:CLOUD_CONSENT,source:src,target,texts:batch.map(u=>u.text)});
   check();
   const values=response?.texts;
   if(!Array.isArray(values)||values.length!==batch.length||values.some(v=>typeof v!=='string'||!v.trim()))throw Error('invalid_translation_response');
   batch.forEach((u,k)=>u.accept(values[k]));
  }
  check();const out=parts.map(p=>p.text).join('');
  if(out===original)return {text:original,translated:false,unavailable:true,reason:'translation_unchanged'};
  return {text:out,translated:true};
 }catch(e){if(e?.name==='AbortError')return {text:original,translated:false,unavailable:true,reason:'stale'};throw e}
}

function clear(){
 consentEpoch++;
 for(const c of controllers){try{c.abort()}catch{}}
 controllers.clear();
 cache.clear();
 flights.clear();
}

const api={translate,translateApproved,detectLanguage,needsTranslation,pieces,clear,async clearDevicePush(){try{const r=await navigator.serviceWorker?.getRegistration('/mail/push/');if(r?.scope.endsWith('/mail/push/'))await (await r.pushManager.getSubscription())?.unsubscribe()}catch{}},async register(request,provider,lang,token){return request('/mail/sync/register','POST',{provider,lang,...(token?{token}:{})})},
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
