(()=>{'use strict';
// Mail owns the session, conversations and drafts. The visual Gem shell is reused, not any other app business runtime.
const ROUTES={gem:'mail-gem.html',inbox:'index.html?view=inbox',sent:'index.html?view=sent',compose:'index.html?view=compose',favorites:'index.html?view=favorites',attachments:'index.html?view=attachments',home:'index.html?view=me'};
const shell=document.querySelector('.gem-shell'),dialog=document.getElementById('mail-gem-settings'),body=document.getElementById('eg-settings-body');if(!shell||!dialog||!window.GoldyGem)return;
const KEY='goldy.mail.interface-language',GUESTKEY='goldy.mail.gem.guest.v1';
let session=null,version=0,mode='autonomous',busy=false,settingDestroy=null,settingsKind='overview',acquire=null;
let bfcacheRestore=false,bfcacheGeneration=0;
function read(key,store=localStorage){try{return store.getItem(key)}catch{return null}}
function write(key,value,store=localStorage){try{store.setItem(key,value);return true}catch{return false}}
const uid=()=>window.GoldyAccount?.state?.()?.emailVerified===true?window.GoldyAccount.state().uid||null:null;
const user=()=>window.GoldyAccount?.state?.()||null;
const ready=()=>window.GoldyAccount?.diagnostics?.().ready===true;
let guest=read(GUESTKEY,sessionStorage);if(!guest){guest='guest:'+(crypto.randomUUID?.()||Date.now()+'-'+Math.random());write(GUESTKEY,guest,sessionStorage)}
const language=()=>document.documentElement.lang.startsWith('en')?'en':'zh';
const t=(z,e)=>language()==='en'?e:z;
const node=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a};
const btn=(label,fn,cls)=>{const a=node('button',cls,label);a.type='button';a.addEventListener('click',fn);return a};
function guard(ctx){if(!ctx||session!==ctx||ctx.cancel.signal.aborted||!ready()||uid()!==ctx.account)throw Error('Mail account changed')}
function valid(frame){return frame===window&&!!session&&ready()&&uid()===session.account&&!session.cancel.signal.aborted}
function modelNotice(){window.GoldyGem.notify(t('Gemini 尚未绑定或暂不可用，请先验证原 Goldy Account。','Gemini is not connected or currently unavailable. Verify your Goldy Account first.'))}
// The Mail cache must belong to a verified Goldy account. Local Gem returns
// excerpts and generic draft suggestions; it never sends, deletes or modifies mail.
const bounded=(promise,timeout=2000)=>new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),timeout);Promise.resolve(promise).then(x=>{clearTimeout(timer);resolve(x)},()=>{clearTimeout(timer);resolve(null)})});
async function getInbox(ctx){
 guard(ctx);if(!ctx.account||!user()?.emailVerified||!window.GoldyMailCache)return [];
 const c=window.GoldyMailCache,uid=ctx.account;
 const directory=await bounded(c.getDirectory?.(uid)),active=await bounded(c.getBinding(uid));guard(ctx);
 const entries=Array.isArray(directory)?directory.slice():[];
 if(active&&!entries.some(e=>e.provider===active.provider))entries.push(active);
 const joined=await Promise.all(entries.filter(e=>['gmail','qq','ali'].includes(e?.provider)&&typeof e.email==='string'&&/^[^\s@]+@[^\s@]+$/.test(e.email)).map(async e=>{
  const scope=c.key(uid,e.provider,e.email),k=JSON.stringify(['unified-inbox',scope]);
  const [native,unified]=await Promise.all([bounded(c.getList(scope)),bounded(c.getList(k))]);
  const list=(Number(native?.savedAt)||0)>(Number(unified?.savedAt)||0)?native:unified||native;
  return (Array.isArray(list?.rows)?list.rows:[]).filter(m=>m&&m.labelIds?.includes('INBOX')&&!m.labelIds.includes('TRASH')).map(m=>({...m,mailbox:e.email,provider:e.provider,scope}))
 }));guard(ctx);
 let meta={};try{meta=JSON.parse(localStorage.getItem('goldy.mail.candidate.v1')||'{}').meta||{}}catch{}
 const result=[],seen=new Set();for(const m of joined.flat()){
  const key=JSON.stringify([uid,m.provider,String(m.mailbox).trim().toLowerCase(),String(m.id||'')]);
  if(!m.id||seen.has(key)||meta[key]?.localTrash)continue;seen.add(key);result.push(m)
 }
 return result.sort((a,b)=>Number(b.internalDate||0)-Number(a.internalDate||0)).slice(0,500);
}
async function send(req){
 const ctx=session;guard(ctx);if(req.uid!==ctx.owner||req.sessionVersion!==ctx.version||req.signal?.aborted||busy)throw Error('Invalid Mail session');
 const selected=mode,text=String(req.text||'').trim(),ai=window.GoldyMailAI;busy=true;
 try{
  const inbox=await getInbox(ctx);guard(ctx);if(req.signal?.aborted)throw Error('Cancelled');
  if(selected==='autonomous'){
   if(ai?.isMailIntent?.(text))return {ok:true,text:ai.localReply(text,inbox,language()==='zh')};
   if(/^(?:hi|hello|hey|你好|嗨|早上好|good morning)[！!。,. ]*$/i.test(text))return {ok:true,text:t('你好！我是 Gem，可以在本机帮你查找、归纳邮件和拟写回复草稿。','Hi! I’m Gem. I can search and summarize cached mail and draft replies on this device.')};
   return {ok:true,text:t('我是本机邮箱助手。你可以让我搜索、归纳或分类邮件，也可以让我拟写回复。其他公开通用问题可以主动选择已绑定的 Gemini。','I’m your local mailbox assistant. Ask me to search, summarize, categorize mail or draft a reply. For other public generic questions, explicitly select your connected Gemini.')};
  }
  // Existing Mail privacy policy is stricter than general chat. Never send email, history,
  // user account information or cached excerpts into Gemini, even if already bound.
  if(!ctx.account||!user()?.emailVerified||ai?.isMailIntent?.(text)||ai?.looksPrivate?.(text,inbox))return {ok:false,text:t('保护邮箱隐私：此内容未发给 Gemini。涉及邮箱或私人资料，请手动选择 Gem 在本机处理。','Mailbox privacy: nothing was sent to Gemini. Explicitly choose Gem for local mail or private content.')};
  const ok=await req.confirm(t('仅当前公开、非个人、非保密文字可发送给 Google Gemini。确认你年满18岁、处于获支持地区（不含欧洲经济区、英国及瑞士），且符合 Gemini 专业/商业使用条款；免费服务可能用于模型改进，既有项目可能计费。邮件和历史不会发送。','Only the current public, non-personal, non-confidential text may be sent to Google Gemini. Confirm you are 18+, outside EEA/UK/Switzerland in a supported region, and eligible for professional/business use; free services may improve models and existing projects may charge. Mail and history are not sent.'));
  if(!ok||req.signal?.aborted)return {ok:false,text:t('未发送。','Nothing sent.')};guard(ctx);
  let reply;if(ctx.engine==='legacy')reply=await ai.sendGeneric({uid:ctx.account,text,confirmed:true,messages:inbox,signal:req.signal,isCurrent:()=>session===ctx&&uid()===ctx.account&&!ctx.cancel.signal.aborted});
  else if(ctx.engine==='shared'){
   const adapter=await window.GoldyGeminiAuth?.getAdapter?.(ctx.account);guard(ctx);if(!adapter||req.signal?.aborted)return {ok:false,text:t('Gemini 授权暂不可用，未发送。','Gemini authorization unavailable; nothing sent.')};
   const result=await adapter.send({text,uid:ctx.account,signal:req.signal});reply=result?.text;
  }
  guard(ctx);if(req.signal?.aborted)throw Error('Cancelled');if(typeof reply!=='string'||!reply.trim())return {ok:false,text:t('Gemini 未返回有效回复。','Gemini returned no confirmed reply.')};return {ok:true,text:reply};
 }catch(e){guard(ctx);if(req.signal?.aborted)throw e;return {ok:false,text:t('Gemini 请求未得到确认；没有自动切换或重新发送。','No confirmed Gemini response; no automatic switch or resend.')}}
 finally{busy=false}
}
function sync(){if(bfcacheRestore)return;if(!ready()){if(session&&!session.cancel.signal.aborted){session.cancel.abort();window.GoldyGem.unbindProvider()}shell.dataset.mailAccount='restoring';return}const account=uid(),owner=account?'uid:'+account:guest,sameOwner=session?.owner===owner;if(sameOwner&&!session.cancel.signal.aborted)return;if(session){session.cancel.abort();window.GoldyGem.unbindProvider()}const engine=sameOwner?session?.engine:null;if(!sameOwner)mode='autonomous';session={account,owner,engine,version:++version,cancel:new AbortController()};shell.dataset.mailAccount=account?'signed-in':'guest';window.GoldyGem.bindProvider({send},{uid:owner,version},['text']);}
function clearSettings(){settingDestroy?.();settingDestroy=null;window.GoldyAccount?.clear?.();body.replaceChildren()}
function layoutDiagnostic(){
 const d=document.documentElement, v=window.visualViewport, nav=document.querySelector('.english-main-nav');
 const probe=document.createElement('div');
 probe.style.cssText='position:absolute;top:0;left:0;width:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);height:100lvh;box-sizing:border-box;';
 document.body.append(probe);
 const c=getComputedStyle(probe), round=n=>Number.isFinite(n)?Math.round(n):null;
 const lines=[
 'Version: '+shell.dataset.version,
 'Standalone: '+(navigator.standalone===true||matchMedia('(display-mode: standalone)').matches),
 'Screen: '+round(screen.width)+' × '+round(screen.height),
 'Inner: '+round(innerWidth)+' × '+round(innerHeight),
 'Visual: '+round(v?.width)+' × '+round(v?.height)+'; offset '+round(v?.offsetTop),
 'Document: '+round(d.clientHeight)+'; scroll '+round(d.scrollHeight),
 'Large viewport: '+round(probe.getBoundingClientRect().height),
 'Safe top/bottom: '+c.paddingTop+' / '+c.paddingBottom,
 'Shell bottom: '+round(shell.getBoundingClientRect().bottom),
 'Navigation bottom: '+round(nav?.getBoundingClientRect()?.bottom),
 'Keyboard: '+d.hasAttribute('data-eg-keyboard')
 ];
 probe.remove();return lines.join('\n');
}
function openDialog(kind='overview'){settingsKind=kind;renderSettings(kind);if(!dialog.open){if(document.documentElement.dataset.egInlineSettings==='1')dialog.show();else dialog.showModal()}}
function renderSettings(kind='overview'){
 clearSettings();settingsKind=kind;
 dialog.querySelector('[data-eg-title]').textContent=t('Gem 设置','Gem settings');dialog.querySelector('[data-eg-close]').textContent=t('关闭','Close');
 if(kind==='gemini'){
  body.append(node('p','',t('仅主动选择 Gemini 并发送的文字会交给 Google；邮箱、对话历史和其他应用数据不会发送。','Only explicitly confirmed public text goes to Google Gemini; mail, history and other apps’ data are never sent.')));
  if(typeof window.GoldyGeminiAuth?.mount==='function'){const host=node('section');body.append(host);settingDestroy=window.GoldyGeminiAuth.mount(host,{language,onLogin:()=>renderSettings('account')})}
  else body.append(node('p','',t('统一授权接口暂不可用。','Shared authorization unavailable.')));
  if(uid()&&user()?.emailVerified&&window.GoldyMailAI?.hasKey?.(uid())){
   body.append(node('p','',t('已保留原邮箱本机 Gemini Key。选择 Gemini 时沿用此 Key。','Your existing Mail Gemini key is retained and used when selecting Gemini.')));
   body.append(btn(t('清除原邮箱 Key','Remove former Mail key'),()=>{const account=uid(),cfg=window.GoldyMailAI.loadCfg(account);if(!account||!user()?.emailVerified)return;window.GoldyMailAI.abortAll();window.GoldyMailAI.saveCfg(account,{...cfg,apiKey:'',consentAccepted:false});mode='autonomous';window.GoldyGem.setEngineMode(mode);renderSettings('gemini')}));
  }
  body.append(btn(t('返回设置','Back to settings'),()=>renderSettings()));return;
 }
 if(kind==='voice'){
 const info=node('p','',t('点话筒录音，点输入框右侧箭头转写并发送文字，点 × 取消。语音经现有 Microsoft Azure 即时转写，不下载41MB模型、不保存音频附件。沿用已选识别语言，未设置时跟随界面语言。每次最长45秒，试点个人每天10分钟、总计每月4小时，现有免费额度不足时暂停，不自动升级收费。系统麦克风权限由设备控制。取消、静默、失败、超时不会发送。','Tap to record, tap Send to transcribe and send text, or × to cancel. Existing Microsoft Azure transcribes without a 41 MB model download or audio attachment. Uses your saved language or the interface language. 45 seconds per clip; pilot allowance 10 minutes per person daily and 4 total hours monthly. Existing free quota may run out sooner; no automatic paid upgrade. System permissions remain device-controlled. Cancel, silence, error or timeout sends nothing.'));const state=node('p','',t('正在核对语音授权…','Checking voice authorization…'));const revoke=btn(t('撤销云语音授权','Revoke cloud voice consent'),async()=>{revoke.disabled=true;const ok=await window.GoldyGemInput?.revokeCloud?.();if(ok)state.textContent=t('已撤销。下次录音结束发送时可重新授权。','Revoked. Consent again when finishing the next recording.');else state.textContent=t('未确认撤销，请重试。','Revocation unconfirmed; retry.');revoke.disabled=!!ok});revoke.hidden=true;body.append(info,state,revoke,btn(t('返回设置','Back to settings'),()=>renderSettings()));const display=()=>{if(!state.isConnected)return;const v=window.GoldyGemInput?.getVoiceStatus?.();state.textContent=v?.consent?t('云语音已授权。','Cloud voice authorized.'):v?.serverConsent?t('本机已停止，服务器撤销待确认。','Stopped on this device; server revocation unconfirmed.'):t('未确认云语音授权；首次点发送时可授权。','Cloud voice consent unconfirmed; consent when finishing the first recording.');revoke.hidden=!(v?.consent||v?.serverConsent)};void window.GoldyGemInput?.refreshVoice?.().then(display,display);display();return;
 }
 if(['account','register','reset','verify'].includes(kind)){
  if(typeof window.GoldyAccount?.mount!=='function'){body.append(node('p','',t('账号暂不可用，请返回“我的”登录。','Account unavailable. Sign in from Me.')));return}
  const field=(label,password)=>{const v=node('label','',label),i=node('input');i.type=password?'password':'text';v.append(i);return v};
  const rendered=window.GoldyAccount.mount({mode:kind,lang:language(),tr:t,node,link:btn,field,go:next=>renderSettings(next==='back'?'account':next),finish:()=>{sync();renderSettings('overview')},localNoticeZh:'使用原有统一 Goldy Account；邮箱Gem对话及草稿按账号仅保存在本机。',localNoticeEn:'Use your existing Goldy Account. Mail Gem chat and drafts stay on this device, account-scoped.'});
  body.append(rendered,btn(t('返回设置','Back to settings'),()=>renderSettings()));return
 }
 body.append(node('p','',ready()?(uid()?t('已登录原 Goldy Account。','Signed in to Goldy Account.'):t('访客：本次浏览器会话内的对话，仅本机。','Guest: chats stay in this browser session.')):t('账号恢复尚未完成，请联网后重试。','Account restoration pending. Reconnect and retry.')));
 body.append(node('p','',t('Gem 是本地邮箱助手；Gemini 仅能处理经你确认的公开通用文字。','Gem is a local Mail assistant; Gemini accepts only expressly confirmed generic public text.')));
 body.append(btn(t('Goldy Account','Goldy Account'),()=>renderSettings('account')),btn(t('Gemini 授权','Gemini authorization'),()=>renderSettings('gemini')),btn(t('语音设置','Voice settings'),()=>renderSettings('voice')));
 body.append(btn(t('中文 / English','English / 中文'),()=>{const value=language()==='zh'?'en':'zh';setLanguage(value);renderSettings()}));
 body.append(btn(t('我的','Me'),()=>navigate('home')));
 const details=node('details','eg-layout-diagnostic'),summary=node('summary','',t('全屏诊断','Fullscreen diagnostic')),pre=node('pre');
 pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.45;';
 details.append(summary,pre);details.addEventListener('toggle',()=>{if(details.open)pre.textContent=layoutDiagnostic()});body.append(details);

}
function setLanguage(value){if(!['zh','en'].includes(value)||!write(KEY,value))return false;write(KEY+'.explicit-choice','1');window.GoldyGem.setLanguage(value);document.documentElement.lang=value==='en'?'en':'zh-CN';return true}
async function navigate(route){
 if(!ROUTES[route]||route==='gem'||window.GoldyGemInput?.canLeave?.()===false)return;
 if(route==='compose'){
  const ctx=session;try{sessionStorage.removeItem('goldy.mail.gem-route.v1');if(ctx?.account&&user()?.emailVerified&&valid(window)){
   const b=await bounded(window.GoldyMailCache?.getBinding(ctx.account));guard(ctx);
   if(b&&['gmail','qq','ali'].includes(b.provider)&&typeof b.email==='string')sessionStorage.setItem('goldy.mail.gem-route.v1',JSON.stringify({view:'compose',uid:ctx.account,scope:window.GoldyMailCache.key(ctx.account,b.provider,b.email),at:Date.now()}));
  }}catch{}
 }
 location.href=ROUTES[route]
}
window.GoldyMailGemHost=Object.freeze({
 getMode:()=>mode,
 async selectMode(frame,selected){
  if(!valid(frame)||busy)return 'unavailable';
  if(selected==='autonomous'){mode=selected;session.engine=null;return 'selected'}
  if(selected!=='gemini-collab')return 'unavailable';const ctx=session;
  if(!ctx.account||!user()?.emailVerified){openDialog('gemini');return 'binding'}
  try{if(window.GoldyMailAI?.hasKey?.(ctx.account)){guard(ctx);ctx.engine='legacy';mode=selected;return 'selected'}const adapter=await window.GoldyGeminiAuth?.getAdapter?.(ctx.account);guard(ctx);if(!adapter){openDialog('gemini');return 'binding'}ctx.engine='shared';mode=selected;return 'selected'}catch{if(session===ctx){modelNotice();return 'unavailable-notified'}return 'unavailable'}
 },
 requestMicrophone(frame){if(!valid(frame)||acquire)throw new DOMException('Mail voice session unavailable','InvalidStateError');const ctx=session;const request=navigator.mediaDevices.getUserMedia({audio:true});acquire=request;return request.then(stream=>{try{guard(ctx);return stream}catch(e){stream.getTracks().forEach(t=>t.stop());throw e}}).finally(()=>{if(acquire===request)acquire=null})},
 voiceAccount(frame){const ctx=session,u=user();if(!valid(frame)||!ctx?.account||!u?.emailVerified)return null;return {uid:u.uid,emailVerified:true,getIdToken:async()=>{guard(ctx);const token=await u.getIdToken();guard(ctx);return token}}},
 composerFocus(){syncViewport()},
 setLanguage(frame,value){return frame===window&&setLanguage(value)},
 openSettings(frame){if(frame!==window||window.GoldyGemInput?.canLeave?.()===false)return false;location.assign('/mail/index.html?profile=1&from=gem');return true},
 navigate(frame,route){if(frame===window)navigate(route)}
});
dialog.querySelector('[data-eg-close]').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',clearSettings);
document.addEventListener('click',e=>{const b=e.target.closest('[data-mail-nav]');if(b){e.preventDefault();navigate(b.dataset.mailNav)}});
window.addEventListener('goldy:account-state',sync);window.addEventListener('goldy:account-settled',sync);window.GoldyAccount?.whenReady?.().then(sync).catch(()=>{});sync();
if(read(KEY)==='en')window.GoldyGem.setLanguage('en');else window.GoldyGem.setLanguage('zh');
function syncViewport(){window.GoldyMailGemViewport?.()}
function syncPalette(){
 const palettes={classic:['#333333','#BDBDBD','#F5F6F7','#E5E7EB'],gold:['#79521E','#D8C08A','#FFF7DF','#ECD29A'],pink:['#934C6C','#E6B8CD','#FFF4F6','#F3CBDC'],green:['#286745','#9CC8A5','#F3FFF2','#C5E5C5'],blue:['#33568D','#B0C8E3','#F2F7FF','#C6DDF5'],purple:['#654280','#CBB1E2','#FAF4FF','#DCC5EF'],sapphire:['#264D89','#8DAED9','#EDF6FF','#A8BDE8']};
 const raw=read('goldy.mail.theme')||'gold';let key=raw;try{const x=JSON.parse(raw);key=typeof x==='string'?x:(x?.key||x?.id||'gold')}catch{}
 let colors=palettes[key]||palettes.gold,fill=colors[0],foreground='#ffffff';
 const rgb=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));
 const hex=x=>'#'+x.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
 const luminance=x=>rgb(x).map(v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}).reduce((t,v,i)=>t+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 try{
  const p=JSON.parse(read('goldy_mail_palette')||'null');
  if(p&&[p.primary,p.secondary,p.grad2].every(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))){
   fill=p.primary;foreground=ratio(fill,'#ffffff')>=ratio(fill,'#000000')?'#ffffff':'#000000';
   // Match the chosen hue while keeping chat labels readable on both white and the chosen secondary surface.
   const bg=luminance(p.secondary)<.35?'#ffffff':p.secondary;
   let ink=fill;const original=rgb(fill);
   for(let i=1;i<=20&&(ratio(ink,'#ffffff')<4.5||ratio(ink,bg)<4.5);i++)ink=hex(original.map(v=>v*(1-i/20)));
   colors=[ink,p.primary,bg,p.grad2];
  }
 }catch{}
 for(const [name,v] of [['--ga-ink',colors[0]],['--ga-edge',colors[1]],['--goldy-shell-theme-light',colors[2]],['--jm-theme',colors[0]],['--jm-edge',colors[1]],['--jm-soft',colors[2]],['--jm-mid',colors[3]],['--mail-gem-action-fill',fill],['--mail-gem-action-fg',foreground]])document.documentElement.style.setProperty(name,v)
}
syncPalette();window.addEventListener('storage',syncPalette);window.addEventListener('pageshow',syncPalette);
const deep=new URL(location.href).searchParams.get('settings');if(['1','gemini','voice','account'].includes(deep))openDialog(deep==='1'?'overview':deep);
syncViewport();
window.addEventListener('pageshow',async event=>{if(!event.persisted)return;const generation=++bfcacheGeneration;bfcacheRestore=true;shell.dataset.mailAccount='restoring';session?.cancel.abort();window.GoldyGem.unbindProvider();try{await window.GoldyAccount?.whenReady?.();await new Promise(resolve=>requestAnimationFrame(resolve))}catch{}if(generation!==bfcacheGeneration)return;bfcacheRestore=false;sync()});window.addEventListener('pagehide',()=>{bfcacheGeneration++;bfcacheRestore=false;session?.cancel.abort();window.GoldyMailAI?.abortAll?.();settingDestroy?.();settingDestroy=null});
})();
