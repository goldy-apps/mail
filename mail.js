'use strict';

const AVATAR_PALETTE=['#3b63d9','#b68b43','#2f8f5b','#c84b4b','#7a52c7','#d97b29','#2a8ca3','#5b6b82'];
// No email address is sent to avatar services. Only trusted fixed brand icon URLs
// or provider/contact supplied raster data are used; a logo does not authenticate a sender.
const BRAND_AVATARS=[
 [/^(?:[^.]+\.)*google\.com$/,'https://www.google.com/favicon.ico'],
 [/^(?:[^.]+\.)*openai\.com$/,'https://openai.com/favicon.ico'],
 [/^(?:[^.]+\.)*(?:cba\.com\.au|commbank\.com\.au)$/,'https://www.commbank.com.au/favicon.ico']
];
const avatarRequests=new Map(),avatarMisses=new Map();
function senderAvatar(from){
 const item=typeof from==='object'?from:{from};
 const clean=String(item.from||'').replace(/^["'\s]+/,'').trim();
 const ch=(clean[0]||'?').toUpperCase();
 let h=0;for(let i=0;i<clean.length;i++)h=(h*31+clean.charCodeAt(i))>>>0;
 const av=el('span',ch,'mail-avatar');av.style.background=AVATAR_PALETTE[h%AVATAR_PALETTE.length];
 av.setAttribute('aria-hidden','true');
 const scope=mailRowScope(item),address=(clean.match(/<([^>]+)>/)?.[1]||clean).trim().toLowerCase();
 if(!scope||!/^[-+._a-z0-9]+@[-.a-z0-9]+$/i.test(address))return av;
 const k='goldy.mail.sender-avatar.'+JSON.stringify([scope,address]);
 const raster=x=>/^data:image\/(?:png|jpeg|webp|x-icon|vnd.microsoft.icon);base64,[a-z0-9+/=]+$/i.test(x||'')&&x.length<150000;
 const paint=src=>{if(!mailRowCurrent(item)||scope!==mailRowScope(item)||!raster(src))return;const im=el('img');im.alt='';im.onload=()=>{if(mailRowCurrent(item)&&scope===mailRowScope(item))av.replaceChildren(im)};im.src=src;try{localStorage.setItem(k,src)}catch{}};
 let src=item.senderAvatar||item.contactAvatar||item.avatarUrl||item.fromAvatar||'';
 try{if(!raster(src))src=localStorage.getItem(k)||''}catch{}
 if(raster(src)){paint(src);return av}
 const domain=address.split('@')[1],brand=BRAND_AVATARS.find(([rx])=>rx.test(domain));
 if(!brand||navigator.onLine===false||(avatarMisses.get(k)||0)>Date.now())return av;
 if(!avatarRequests.has(k)){
  const req=(async()=>{
   // CORS may not be enabled by the official site. Fall back to an initial;
   // never use an untrusted sender-specified remote image or an email hash lookup.
   try{
    const response=await fetch(brand[1],{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'force-cache',signal:AbortSignal.timeout(4000)});
    if(!response.ok)throw Error('avatar response');
    const blob=await response.blob();if(blob.size>100000||!/^image\/(png|jpeg|webp|x-icon|vnd.microsoft.icon)$/i.test(blob.type))throw Error('avatar type');
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)});
    if(!raster(data))throw Error('avatar data');return data;
   }catch{avatarMisses.set(k,Date.now()+86400000);return ''}
  })().finally(()=>avatarRequests.delete(k));
  avatarRequests.set(k,req);
 }
 avatarRequests.get(k).then(paint);
 return av;
}
// Local, reversible deletion. Each receipt belongs to the exact current mailbox
// and operation epoch; the provider's original message is never mutated.
let trashUndo=null,trashUndoTimer=0,lastTrashTime=0;
let activeSwipeClose=null;
function clearTrashUndo(){clearTimeout(trashUndoTimer);trashUndoTimer=0;trashUndo?.node.remove();trashUndo=null;}
function trashOwnerStill(e,u){return e===epoch&&u&&u===mailOwner&&window.GoldyAccount?.state?.()?.uid===u}
function guardTrashUndo(){if(trashUndo&&!trashOwnerStill(trashUndo.epoch,trashUndo.owner))clearTrashUndo();}
function offerTrashUndo(op){
 guardTrashUndo();
 if(!trashUndo){
  const node=el('div',undefined,'mail-undo mail-trash-undo'),label=el('span');
  label.setAttribute('role','status');
  const receipt={epoch:op.epoch,owner:op.owner,items:[],node,label};
  node.append(label,btn(lang==='zh'?'撤销':'Undo',()=>{
   if(trashUndo!==receipt||!trashOwnerStill(receipt.epoch,receipt.owner)){clearTrashUndo();return}
   const saved=[];
   for(const item of receipt.items){
    const old=state.meta[item.key];
    if(!old?.localTrash||old.trashedAt!==item.at)continue;
    const n={...old};delete n.localTrash;delete n.trashedAt;state.meta[item.key]=n;saved.push([item.key,old]);
   }
   if(saved.length&&!persist()){for(const [key,old] of saved)state.meta[key]=old;return}
   clearTrashUndo();render();
  },'flat'));
  trashUndo=receipt;document.body.append(node);
 }
 trashUndo.items.push(op);
 const n=trashUndo.items.length;
 trashUndo.label.textContent=lang==='zh'?(n===1?'已删除':`已删除 ${n} 封邮件`):(n===1?'Deleted':`${n} messages deleted`);
 clearTimeout(trashUndoTimer);trashUndoTimer=setTimeout(clearTrashUndo,5000);
}
function trashMailLocal(m,originEpoch=epoch,originScope=mailRowScope(m),wrap=null){
 const owner=mailOwner;if(!originScope||!trashOwnerStill(originEpoch,owner)||originScope!==mailRowScope(m)||!mailRowCurrent(m)||(wrap&&!wrap.isConnected)||filter==='trash'||!mailRowPresent(m)||meta(m).localTrash||(m.labelIds||[]).includes('TRASH'))return false;
 const key=mk(m),old=state.meta[key],at=lastTrashTime=Math.max(Date.now(),lastTrashTime+1);
 state.meta[key]={...meta(m),...mailRowStamp(m),localTrash:true,trashedAt:at};
 if(!persist()){if(old)state.meta[key]=old;else delete state.meta[key];return false}
 // Commit first; animation is cosmetic. A competing sync, navigation or
 // notification may redraw without affecting the already persisted deletion.
 if(wrap?.isConnected){
  wrap.classList.add('mail-swipe-removing');
  const row=wrap.querySelector('.mail-row');row.classList.remove('swiping');row.style.transform='translateX(-100%)';
  wrap.querySelector('.mail-swipe-del').disabled=true;
  const remaining=currentRows().length;$('count').textContent=remaining;renderCategoryStrip();
  setTimeout(()=>{if(!wrap.isConnected||!trashOwnerStill(originEpoch,owner))return;wrap.remove();if(!$('list').querySelector('.mail-row-wrap'))render()},180);
 }else render();
 syncAppBadge();offerTrashUndo({epoch:originEpoch,owner,scope:originScope,key,at});return true;
}
function restoreMailLocal(m){
 if(!mailRowCurrent(m))return;const k=mk(m),old=state.meta[k],nextMeta={...(old||{})};
 delete nextMeta.localTrash;delete nextMeta.trashedAt;
 state.meta[k]=nextMeta;
 if(!persist()){if(old)state.meta[k]=old;else delete state.meta[k];return}
 if(trashUndo){trashUndo.items=trashUndo.items.filter(x=>x.key!==k);if(!trashUndo.items.length)clearTrashUndo();else{const n=trashUndo.items.length;trashUndo.label.textContent=lang==='zh'?(n===1?'已删除':`已删除 ${n} 封邮件`):(n===1?'Deleted':`${n} messages deleted`)}}
 render();say('已从本地回收站恢复到收件箱。','Restored from local trash.');
}
function attachSwipeDelete(wrap,row,m){
 const originEpoch=epoch,originScope=mailRowScope(m),owner=mailOwner,del=wrap.querySelector('.mail-swipe-del');
 let sx=0,sy=0,dx=0,mode='',opened=false,tracked=null;
 const closeOther=()=>{if(activeSwipeClose&&activeSwipeClose!==closeRow)activeSwipeClose();activeSwipeClose=closeRow};
 const settle=()=>{row.style.transform=opened?'translateX(-96px)':'';wrap.classList.toggle('swipe-open',opened);wrap.classList.remove('swipe-armed');del.disabled=!opened;del.tabIndex=opened?0:-1};
 function closeRow(){opened=false;settle();if(activeSwipeClose===closeRow)activeSwipeClose=null}
 const threshold=()=>Math.max(110,wrap.clientWidth*.52);
 function remove(){if(trashMailLocal(m,originEpoch,originScope,wrap)){if(activeSwipeClose===closeRow)activeSwipeClose=null;return true}closeRow();return false}
 del.onclick=remove;settle();
 row.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||e.target.closest('.star,.heart,.flat')){mode='';tracked=null;return}
  if(!trashOwnerStill(originEpoch,owner)||originScope!==mailRowScope(m)||!mailRowCurrent(m)||wrap.classList.contains('mail-swipe-removing'))return;
  const t=e.touches[0];tracked=t.identifier;sx=t.clientX;sy=t.clientY;dx=0;mode='pending';
 },{passive:true});
 row.addEventListener('touchmove',e=>{
  if(tracked===null||!mode||mode==='vertical')return;
  if(e.touches.length!==1||row.querySelector('.mail-dragging')){mode='vertical';row.classList.remove('swiping');settle();return}
  const t=Array.from(e.touches).find(x=>x.identifier===tracked);if(!t)return;
  const mx=t.clientX-sx,my=t.clientY-sy;
  if(mode==='pending'){
   if(Math.hypot(mx,my)<10)return;
   if(Math.abs(my)*1.25>=Math.abs(mx)||(!opened&&mx>=0)){mode='vertical';return}
   mode='horizontal';closeOther();row.classList.add('swiping');
  }
  if(e.cancelable)e.preventDefault();
  dx=mx;const distance=Math.min(wrap.clientWidth,Math.max(0,(opened?96:0)-mx));
  row.style.transform='translateX('+(-distance)+'px)';
  wrap.classList.toggle('swipe-armed',distance>=threshold()&&dx<-35);
 },{passive:false});
 row.addEventListener('touchend',e=>{
  if(tracked===null||!Array.from(e.changedTouches).some(x=>x.identifier===tracked))return;
  tracked=null;
  if(mode!=='horizontal'){mode='';return}
  if(e.cancelable)e.preventDefault();
  row.classList.remove('swiping');mode='';
  const distance=(opened?96:0)-dx;
  if(distance>=threshold()&&dx<-35&&remove())return;
  opened=dx<-35||(opened&&dx<=35);settle();
  if(!opened&&activeSwipeClose===closeRow)activeSwipeClose=null;
 },{passive:false});
 row.addEventListener('touchcancel',()=>{tracked=null;mode='';row.classList.remove('swiping');settle()},{passive:true});
 row.addEventListener('click',e=>{if(opened||wrap.classList.contains('mail-swipe-removing')){e.preventDefault();e.stopImmediatePropagation();if(opened)closeRow()}},true);
}
const MAIL_RELEASE=document.body.dataset.version||'';
var mailProvider='gmail',qqAvailable=false,aliAvailable=false,qqUid='';
const smtpProvider=p=>p==='qq'||p==='ali';
const smtpPath=(p,op)=>{if(!smtpProvider(p))throw Error('Unsupported mailbox provider');return '/mail/'+p+'/'+op};
const $=id=>document.getElementById(id),key='goldy.mail.candidate.v1';
const I={compose:['写邮件','Compose'],translate:['翻译','Translate'],bindTitle:['绑定邮箱','Connect mailbox'],bindIntro:['绑定你的邮箱，开启邮件收发与管理功能。','Connect your mailbox to manage and send email.'],gmailTitle:['Gmail 邮箱','Gmail'],gmailInfo:['使用 Google 账号授权绑定','Connect with Google'],outlookTitle:['Outlook 邮箱','Outlook'],outlookInfo:['使用 Microsoft 账号授权绑定','Connect with Microsoft'],otherTitle:['其他邮箱','Other mailbox'],otherInfo:['手动配置邮箱账户','Set up an email account manually'],bindSecurity:['安全授权 · 独立账户 · 隐私保护','Secure authorization · Private accounts · Privacy'],gmailSetup:['Gmail 授权配置','Gmail OAuth setup'],accounts:['我的邮箱','My accounts'],connect:['绑定邮箱','Connect mailbox'],disconnect:['断开','Disconnect'],refresh:['刷新','Refresh'],config:['Gmail 授权设置','Gmail authorization'],configNote:['仅填写 Google Cloud 的网页客户端 ID，不要填写密码或密钥。需先启用 Gmail API 并配置授权来源。','Enter only your Google Cloud web client ID, never passwords or secrets.'],save:['保存','Save'],pending:['Outlook、QQ 邮箱：待接入，当前不能连接。','Outlook and QQ: not connected yet.'],search:['搜索邮件','Search mail'],searchTool:['搜索','Search'],newFolderTool:['新建分类','New category'],newFolder:['＋ 新建分类','＋ New category'],quickOrganize:['极速整理','Quick organize'],autoOrganize:['自动整理','Auto organize'],home:['‹ 首页','‹ Home'],sortTime:['按时间','By time'],sortFolder:['按文件','By file'],allMail:['全部邮件','All mail'],star:['重要','Important'],fav:['收藏','Favorites'],inbox:['收件箱','Inbox'],sent:['已发送','Sent'],attachments:['附件','Attachments'],attachmentsShort:['附件','Attachments'],favShort:['收藏夹','Favorites'],settings:['我的','Me'],aiTab:['AI','AI'],all:['全部','All'],draft:['草稿箱','Drafts'],empty:['暂无邮件','No messages'],unconnected:['尚未连接真实邮箱','No mailbox connected'],cancel:['取消','Cancel'],close:['关闭','Close'],to:['收件人','To'],subject:['主题','Subject'],body:['正文','Body'],send:['发送','Send'],more:['加载更多','Load more'],move:['归入分类','Assign category'],none:['未分类','Unfiled'],rename:['重命名','Rename'],remove:['删除分类','Delete category'],reply:['回复（新草稿）','Reply (new draft)'],forward:['转发（纯文本）','Forward (plain text)'],deleteDraft:['删除草稿','Delete draft'],clearAttachments:['清空附件记录','Clear attachment records'],draftTop:['草稿箱','Drafts']};
let state;try{state=JSON.parse(localStorage.getItem(key)||'{}')}catch{state={}}state={folders:[],meta:{},drafts:[],attachments:[],clientId:'',lang:'zh',...state};let listFailureCode='',listFailed=false, savedScroll=0, mailOwner='', detailVersion=0, detailActive=null, detailCache=new Map(), syncRunning=false;let lang=state.lang==='en'?'en':'zh',filter='inbox',messages=[],token='',profile='',next='',busy=false,epoch=0,sort='time',ascending=false,mailMark='';
const goldyMailApi='https://goldy-mail-gateway-374148900270.asia-southeast1.run.app';
const mailboxEnabled=true; const gmailClientId=()=>String(window.GoldyMailConfig?.gmailClientId||window.GOLDY_MAIL_OAUTH_CLIENT_ID||'').trim();const t=k=>I[k]?.[lang==='en'?1:0]||k;const say=(zh,en)=>{const msg=lang==='zh'?zh:en;$('status').textContent=msg;if($('bindHint'))$('bindHint').textContent=msg;if(!bindingView&&msg&&!/状态检查|读取失败|正在检查/.test(msg)){const n=el('div',msg,'mail-undo');n.setAttribute('role','status');document.body.append(n);setTimeout(()=>n.remove(),4000)}};function persist(){try{localStorage.setItem(key,JSON.stringify(state));return true}catch{say('本地保存失败，请检查储存权限。','Local save failed.');return false}}function el(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}function btn(txt,fn,cls){const b=el('button',txt,cls);b.type='button';b.addEventListener('click',fn);return b}function dialog(...nodes){const x=btn('×',close,'dialog-close');x.setAttribute('aria-label',t('close'));$('dialogBody').replaceChildren(x,...nodes);if(!$('dialog').open)$('dialog').showModal()}function close(){$('dialog').close()}function language(v,explicit=false){const titleAction=titleClickIntent&&titleClickIntent.uid===mailOwner&&titleClickIntent.lang===v&&Date.now()-titleClickIntent.at<2000;titleClickIntent=null;titleRenderIntent=titleAction?{uid:mailOwner,lang:v}:null;if(explicit&&detailActive)readerCloudIntent={scope:currentScope(),id:detailActive.id};lang=v;state.lang=v;persist();document.documentElement.lang=v==='zh'?'zh-CN':'en';document.querySelectorAll('[data-t]').forEach(n=>n.textContent=t(n.dataset.t));$('search').placeholder=t('search');$('language').textContent=v==='zh'?'English':'简体中文';$('version').textContent=(v==='zh'?'版本号：':'Version: ')+'GoldyAi Mail '+MAIL_RELEASE;if(detailActive)void openMail(detailActive);else render();titleRenderIntent=null}window.GoldyMail={language,settings(){mailSurface('settings')}};const mk=m=>{const src=unifiedDirectory.source(m);const sc=src?.scope||nativeRowScopes.get(m);if(sc){try{return JSON.stringify([...JSON.parse(sc),String(m.id||'')])}catch{}}return JSON.stringify([mailOwner||'',mailExtrasProvider(),String(profile||'').trim().toLowerCase(),String(m.id||'')])};
function legacyKeyFor(m,addr){return String(addr||profile||'')+'|'+String(m?.id||'');}
function ensureClaimOwners(){
 state.legacyClaimOwners=state.legacyClaimOwners||{};
 state.legacyClaimOwners.meta=state.legacyClaimOwners.meta||{};
 state.legacyClaimOwners.folders=state.legacyClaimOwners.folders||{};
 return state.legacyClaimOwners;
}
function isLegacyClaimed(sc){return Boolean(sc&&state.legacyClaims&&state.legacyClaims[sc]===true);}
function isFolderOwnedBy(f,sc){
 if(!f||!sc)return false;
 if(f.ownerScope)return f.ownerScope===sc;
 return Boolean(state.legacyClaimOwners?.folders?.[f.id]===sc);
}
function countLegacyMetaForEmail(addr){
 if(!addr||!state.meta)return 0;
 const owners=ensureClaimOwners().meta;
 const prefix=String(addr)+'|', prefixLow=String(addr).toLowerCase()+'|';
 let n=0;for(const k of Object.keys(state.meta)){if((k.startsWith(prefix)||k.startsWith(prefixLow))&&!owners[k])n++;}return n;
}
function visibleFolders(sc=currentScope()){
 return (state.folders||[]).filter(f=>isFolderOwnedBy(f,sc));
}
function mergeScopedFolders(existing,incoming,sc){
 const kept=(Array.isArray(existing)?existing:[]).filter(f=>f&&f.ownerScope!==sc);
 const validIncoming=(Array.isArray(incoming)?incoming:[]).filter(f=>f&&typeof f==='object'&&f.id&&f.ownerScope===sc);
 const seen=new Set();const merged=[...kept];
 for(const f of validIncoming){if(seen.has(f.id))continue;seen.add(f.id);merged.push(f);}
 return merged;
}
function claimLegacyDataForScope(sc=currentScope(),addr=profile){
 if(!sc||!addr)return {migratedMeta:0,claimedFolders:0,rejectedMeta:0,rejectedFolders:0};
 state.legacyClaims=state.legacyClaims||{};
 const owners=ensureClaimOwners();
 let migratedMeta=0, rejectedMeta=0, claimedFolders=0, rejectedFolders=0;
 const prefix=String(addr)+'|', prefixLow=String(addr).toLowerCase()+'|';
 for(const k of Object.keys(state.meta||{})){
  const match=k.startsWith(prefix)?prefix:k.startsWith(prefixLow)?prefixLow:'';
  if(!match)continue;
  const existingOwner=owners.meta[k];
  if(existingOwner&&existingOwner!==sc){rejectedMeta++;continue;}
  owners.meta[k]=sc;
  const id=k.slice(match.length);
  if(!id)continue;
  const scopedKey=JSON.stringify([mailOwner||'',mailExtrasProvider(),String(addr).trim().toLowerCase(),String(id)]);
  if(!state.meta[scopedKey]){state.meta[scopedKey]={...state.meta[k]};migratedMeta++;}
 }
 for(const f of state.folders||[]){
  if(!f||f.ownerScope)continue;
  const existingOwner=owners.folders[f.id];
  if(existingOwner&&existingOwner!==sc){rejectedFolders++;continue;}
  if(!existingOwner){owners.folders[f.id]=sc;claimedFolders++;}
 }
 state.legacyClaims[sc]=true;
 persist();
 return {migratedMeta,claimedFolders,rejectedMeta,rejectedFolders};
}
function mailRowStamp(m){const p=unifiedDirectory.source(m)?.provider||mailProvider;if(!smtpProvider(p))return {};const v=messageReadValidity(m),date=Number(m.internalDate||0);return {...(v?{localRowValidity:v}:{}),...(date>0?{localRowDate:date}:{})}}
function meta(m){const sc=mailRowScope(m),v=state.meta[mk(m)];if(v){const st=mailRowStamp(m);if(v.localRowValidity&&st.localRowValidity?v.localRowValidity!==st.localRowValidity:v.localRowDate&&st.localRowDate&&Number(v.localRowDate)!==Number(st.localRowDate))return {};return v}const owners=state.legacyClaimOwners?.meta||{},addr=unifiedDirectory.source(m)?.email||profile;const k1=legacyKeyFor(m,addr),k2=legacyKeyFor(m,String(addr||'').toLowerCase());if(owners[k1]===sc&&state.meta[k1])return state.meta[k1];if(owners[k2]===sc&&state.meta[k2])return state.meta[k2];return {}}function update(m,patch){if(!mailRowCurrent(m))return;state.meta[mk(m)]={...meta(m),...mailRowStamp(m),...patch};persist();render()}
const folderGlyph='<svg class="drive-empty-cover-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5h7l3 3h8v12H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function hiddenFolders(){return []}
function toggleFolderVisibility(id){const scope=currentScope();if(!scope)return;const hidden=new Set(hiddenFolders());if(hidden.has(id))hidden.delete(id);else hidden.add(id);state.folderHidden=state.folderHidden||{};state.folderHidden[scope]=[...hidden];persist()}
function renderSharedHomeBars(){
 const mw=$('mailWorkspace');if(!mw)return;
 // The list has its own sort/translation row; never mount the reader's top bar.
 $('homeSharedTopBar')?.remove();
 let util=$('homeSharedUtilBar');
 if(!util){util=el('div',undefined,'gmd-util-bar goldy-shared-utilbar');util.id='homeSharedUtilBar';mw.append(util);}
 const handlers=sharedBarHandlers({});
 window.GoldyMailDetailUI?.renderUtilBar?.(util,{...handlers,onAction:(id,card)=>id==='format'?window.GoldyMailDetailUI?.openPalette?.(lang==='zh'):handlers.onAction(id,card)});
}
function renderCategoryStrip(){
 renderSharedHomeBars();
 window.GoldyMailDetailUI.renderFolderBar($('categoryStrip'),{lang,messages,folders:visibleFolders(),getMeta:unreadMeta,active:filter,hiddenFolders,countOverride:unifiedMode?(id=>id==='inbox'||id==='unread'?allInboxRows().filter(m=>{const l=m.labelIds||[],x=meta(m);return l.includes('INBOX')&&!l.includes('TRASH')&&!x.localTrash&&(id==='inbox'||mailIsUnread(m,x))}).length:undefined):undefined,
 select:id=>{mailNavigation++;filter=id;mailMark='';render()},manage:()=>folderDialog(),drop:(id,mailId)=>{const m=messages.find(x=>x.id===mailId);if(m)moveMail(m,id)}});
}
function renderSortBar(){
 for(const [id,active] of [['sortTime',sort==='time'&&!mailMark]]){
  const b=$(id);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
 }
 $('sortTime').setAttribute('aria-label',lang==='zh'?(ascending?'按时间：从旧到新':'按时间：从新到旧'):(ascending?'By time: oldest first':'By time: newest first'));
}
function formatMailListTime(ms){
 const t=Number(ms||0);if(!t||!Number.isFinite(t))return '';
 const d=new Date(t),now=new Date();
 const hh=String(d.getHours()).padStart(2,'0'),mm=String(d.getMinutes()).padStart(2,'0');
 const startOfDay=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();
 const diffDays=Math.round((startOfDay(now)-startOfDay(d))/86400000);
 if(lang==='zh'){
  if(diffDays===0)return `${hh}:${mm}`;
  if(diffDays===1)return `昨天 ${hh}:${mm}`;
  if(diffDays===2)return `前天 ${hh}:${mm}`;
  if(d.getFullYear()===now.getFullYear())return `${d.getMonth()+1}月${d.getDate()}日 ${hh}:${mm}`;
  return `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`;
 }
 if(diffDays===0)return `${hh}:${mm}`;
 if(diffDays===1)return `Yesterday ${hh}:${mm}`;
 return d.toLocaleDateString('en-AU',{month:'short',day:'numeric'})+` ${hh}:${mm}`;
}
function currentRows(){
 const q=$('search').value.toLowerCase(), f=visibleFolders().find(x=>'f:'+x.id===filter);
 const rows=(unifiedListView()?allInboxRows():messages).filter(m=>{
  const labels=m.labelIds||[], x=meta(m), trash=labels.includes('TRASH')||Boolean(x.localTrash);
  const isUnread=mailIsUnread(m,x);
  const inView=filter==='trash'?trash:!trash&&(filter==='all'||filter==='inbox'&&labels.includes('INBOX')||filter==='unread'&&isUnread||filter==='sent'&&labels.includes('SENT')||filter==='fav'&&x.fav||filter==='star'&&x.star||f&&x.folder===f.id);
  return inView&&(!unifiedListView()||labels.includes('INBOX'))&&(!mailMark||x[mailMark])&&((m.subject||'')+' '+(m.from||'')+' '+(m.snippet||'')+' '+(unifiedDirectory.source(m)?.email||'')).toLowerCase().includes(q);
 });
 const byTime=(a,b)=>(ascending?1:-1)*(Number(a.internalDate||0)-Number(b.internalDate||0));
 return rows.sort(sort==='folder'?(a,b)=>String(a.subject||'').localeCompare(String(b.subject||''),lang==='zh'?'zh-CN':'en')||byTime(a,b):byTime);
}
let fmSource='local', fmSort='time', fmView='list';
function collectMailAttachments(){
 const out=[];
 for(const m of messages){
  if(m.attachmentMetadataVersion===1&&Array.isArray(m.attachments)&&m.attachments.length){
   for(const a of m.attachments){
    out.push({id:m.id+'_'+a.name,name:a.name||'附件',size:a.size||0,type:a.type||'文件',date:Number(m.internalDate||0),subject:m.subject||'',from:m.from||'',origin:'mail'});
   }
  }
 }
 return out;
}
function openMailNotificationSettings(){if(window.GoldyMailNotificationAdapter?.open)void window.GoldyMailNotificationAdapter.open().catch(()=>say('通知暂不可用或未授权。','Notifications unavailable or not permitted.'));else say('通知功能尚未接通。','Notifications are not connected yet.');}
function sharedBarHandlers(ctx={}){
 return {
  lang,
  langOn:localTranslationEnabled(),
  onBack:ctx.onBack||(()=>{filter='inbox';render();}),
  onTranslate:()=>{const nextOn=!localTranslationEnabled();setLocalTranslationEnabled(nextOn);listTranslation=nextOn;say(nextOn?'已开启本地翻译':'已关闭本地翻译',nextOn?'Local Trans ON':'Local Trans OFF');ctx.onAfter?.();render();},
  onSpeak:()=>say('请先打开一封邮件进行朗读。','Open an email to read aloud.'),
  onFolders:()=>{},
  onShare:async()=>{try{if(navigator.share)await navigator.share({title:'GoldyAi Mail',url:location.href});else say('已复制页面链接','Link ready');}catch{}},
  onReply:()=>compose({}),
  onCompose:()=>compose({}),
  onForward:()=>compose({}),
  onAll:()=>{filter='all';mailMark='';ctx.onLeave?.();render();},
  onAdd:()=>folderDialog(),
  onAction:id=>{
   if(id==='attach'){ctx.onLeave?.();filter='attachments';render();}
   else if(id==='translate'){const nextOn=!localTranslationEnabled();setLocalTranslationEnabled(nextOn);listTranslation=nextOn;say(nextOn?'已开启本地翻译':'已关闭本地翻译',nextOn?'Local Trans ON':'Local Trans OFF');render();}
   else if(id==='cloud'){ctx.onLeave?.();filter='attachments';fmSource='drive';render();}
   else if(id==='save'){localCache.requestPersist?.();say('已请求本地持久化保存。','Persistence requested.');}
   else if(id==='format'){window.GoldyMailDetailUI?.syncTheme?.();say('请点右上角调色板调整主题与格式。','Use the palette icon at top to adjust theme.');}
   else if(id==='remind'){openMailNotificationSettings();}
   else if(id==='print'){window.print?.();}
   else if(id==='note'){compose({});}
   else if(id==='delete'){ctx.onLeave?.();filter='trash';render();}
  }
 };
}
function renderAttachments(){
 const ws=$('attachmentWorkspace');
 if(!ws)return;
 const zh=lang==='zh', L=(a,b)=>zh?a:b;
 ws.classList.add('gfm-shell');
 ws.replaceChildren();

 // Fixed Top Row 1: Title + Source tabs (本地 / 邮箱附件 / Google 网盘) + Upload
 const top1=el('div',undefined,'gfm-top1');
 top1.append(el('strong',L('文件 / 附件','Files'),'gfm-title'));
 const srcTabs=el('div',undefined,'gfm-tabs');
 for(const [id,label] of [['local',L('本地','Local')],['mail',L('邮箱附件','Mail')],['drive',L('网盘','Drive')]]){
  const b=btn(label,()=>{fmSource=id;renderAttachments();},'gfm-tab'+(fmSource===id?' is-active':''));
  srcTabs.append(b);
 }
 const pickInput=el('input');pickInput.type='file';pickInput.multiple=true;pickInput.hidden=true;
 pickInput.onchange=e=>{
  const uploadScope=currentScope();
  for(const f of e.target.files||[]){
   const reader=new FileReader();
   reader.onload=()=>{
    const b64=typeof reader.result==='string'?reader.result.split(',')[1]||'':'';
    state.attachments=(state.attachments||[]).concat({id:crypto.randomUUID(),ownerScope:uploadScope,name:f.name,size:f.size,type:f.type||'文件',date:Date.now(),origin:'local',contentBase64:b64});
    persist();
    if(currentScope()===uploadScope)renderAttachments();
   };
   reader.readAsDataURL(f);
  }
  e.target.value='';
 };
 const upBtn=btn(L('＋ 上传','＋ Upload'),()=>pickInput.click(),'gfm-upload-btn');
 top1.append(srcTabs,upBtn,pickInput);

 // Fixed Top Row 2: Sort (按时间 / 按大小 / 按名称) + View Density (列表 / 多列 / 大卡片 / 单页)
 const top2=el('div',undefined,'gfm-top2');
 const sortWrap=el('div',undefined,'gfm-pill-group');
 for(const [id,label] of [['time',L('按时间','Time')],['size',L('按大小','Size')],['name',L('按名称','Name')]]){
  sortWrap.append(btn(label,()=>{fmSort=id;renderAttachments();},'gfm-pill'+(fmSort===id?' is-active':'')));
 }
 const viewWrap=el('div',undefined,'gfm-pill-group');
 for(const [id,label] of [['list',L('列表','List')],['grid',L('多列','Grid')],['large2',L('大双列','2-Up')],['single',L('单页','1-Up')]]){
  viewWrap.append(btn(label,()=>{fmView=id;renderAttachments();},'gfm-pill'+(fmView===id?' is-active':'')));
 }
 top2.append(sortWrap,viewWrap);

 // Middle Scrollable File Area
 const scroll=el('div',undefined,'gfm-scroll view-'+fmView);
 let items=[];
 if(fmSource==='local')items=(state.attachments||[]).filter(x=>x.ownerScope===currentScope()||(!x.ownerScope&&!mailOwner)).map(x=>({...x,origin:'local'}));
 else if(fmSource==='mail')items=collectMailAttachments();
 else items=[];

 items.sort((a,b)=>{
  if(fmSort==='size')return (b.size||0)-(a.size||0);
  if(fmSort==='name')return String(a.name||'').localeCompare(String(b.name||''),zh?'zh-CN':'en');
  return Number(b.date||0)-Number(a.date||0);
 });

 if(fmSource==='drive'&&!items.length){
  const card=el('div',undefined,'gfm-empty');
  card.append(el('strong',L('Google 网盘附件空间','Google Drive Files')),el('small',L('点击下方「网盘备份」或「网盘恢复」即可同步你云盘里的备份文件。','Use Drive Backup / Restore in the bottom bar below.')));
  scroll.append(card);
 }else if(!items.length){
  scroll.append(el('div',fmSource==='mail'?L('当前已缓存邮件中暂无附件。','No attachments in cached emails yet.'):L('暂无本地文件，点右上角「＋ 上传」添加。','No local files yet.'),'gfm-empty'));
 }else{
  for(const a of items){
   const card=el('div',undefined,'gfm-card');
   const icon=el('div',/^image\//i.test(a.type||'')?'🖼️':/pdf/i.test(a.type||a.name||'')?'📕':'📄','gfm-card-icon');
   const meta=el('div',undefined,'gfm-card-meta');
   meta.append(el('strong',a.name||'未命名文件','gfm-card-name'),el('small',`${a.type||'文件'} · ${Math.max(1,Math.ceil((a.size||0)/1024))} KB`+(a.subject?` · ${a.subject}`:''),'gfm-card-sub'));
   const acts=el('div',undefined,'gfm-card-acts');
   if(fmSource==='mail'){
    acts.append(btn(L('存到本地','Save Local'),()=>{
     state.attachments=(state.attachments||[]).concat({id:crypto.randomUUID(),name:a.name,size:a.size,type:a.type,date:Date.now(),origin:'local'});
     persist();say('已保存到本地文件记录。','Saved to Local files.');
    },'gfm-act-btn'));
   }else{
    acts.append(btn(L('删除','Delete'),()=>{
     state.attachments=(state.attachments||[]).filter(x=>x.id!==a.id);
     persist();renderAttachments();
    },'gfm-act-btn is-danger'));
   }
   card.append(icon,meta,acts);
   scroll.append(card);
  }
 }

 // Fixed Bottom Scrollable Action Strip (houses ALL settings buttons cleanly, flush above #nav)
 const bot=el('div',undefined,'gfm-botbar');
 bot.append(
  btn(L('上传文件','Upload'),()=>pickInput.click(),'gfm-bot-chip'),
  btn(L('防清理','Keep Local'),async()=>{const ok=await localCache.requestPersist?.();say(ok?'已申请浏览器持久化保存。':'浏览器暂未授予持久化权限。','Persistence updated.');},'gfm-bot-chip'),
  btn(L('操作教学','Guide'),()=>{if(typeof showMailGuide==='function')showMailGuide();},'gfm-bot-chip'),
  btn(L('清空记录','Clear Local'),()=>{if(confirm(L('清空本地附件记录？','Clear local attachment records?'))){state.attachments=(state.attachments||[]).filter(x=>!x.ownerScope||x.ownerScope!==currentScope());persist();renderAttachments();}},'gfm-bot-chip is-danger')
 );

 const attFolders=el('section',undefined,'gmd-folder-bar goldy-shared-folders mail-sync-folders');
 window.GoldyMailDetailUI?.renderFolderBar?.(attFolders,{lang,messages,folders:visibleFolders(),getMeta:unreadMeta,active:filter,hiddenFolders:()=>[],
  select:id=>{filter=id;mailMark='';render();},manage:()=>folderDialog(),drop:(id,mailId)=>{const m=messages.find(x=>x.id===mailId);if(m)moveMail(m,id);}});
 const attTop=el('div',undefined,'gmd-top-bar goldy-shared-topbar');
 window.GoldyMailDetailUI?.renderTopBar?.(attTop,sharedBarHandlers({onBack:()=>{filter='inbox';render();}}));
 const attUtil=el('div',undefined,'gmd-util-bar goldy-shared-utilbar');
 window.GoldyMailDetailUI?.renderUtilBar?.(attUtil,sharedBarHandlers({onAfter:()=>renderAttachments()}));
 ws.append(attTop,attFolders,top1,top2,scroll,attUtil);
}
// The mailbox itself must always remain reachable.  Binding is an optional page,
// not a gate in front of the existing mailbox home.
let listTranslation=false,titleClickIntent=null,titleRenderIntent=null;let bindingView=false,manualBindingView=false; 
// Read receipts are local to the existing verified Goldy UID/provider/mailbox/message
// key. Gmail readonly and direct IMAP PEEK remain unchanged; no remote read mutation.
function messageReadValidity(m){
 const src=unifiedDirectory.source(m),p=src?.provider||mailProvider;if(!smtpProvider(p))return '';
 const id=String(m?.id||''),folder=id.startsWith('sent-')?'sent':id.startsWith('inbox-')?'inbox':'';
 const v=String(m?.mailboxValidity||(src?unifiedDirectory.entry(src.provider,src.email)?.cursor:historyCursor)?.[folder]?.validity||'');
 return /^[0-9]{1,32}$/.test(v)?v:'';
}
function locallyRead(m,x=meta(m)){
 if(!x.localRead)return false;
 if(!smtpProvider(unifiedDirectory.source(m)?.provider||mailProvider))return true;
 const validity=messageReadValidity(m),date=Number(m?.internalDate||0);
 // Never transfer a read receipt onto a reused IMAP UID after UIDVALIDITY reset.
 if(x.localReadValidity&&validity&&x.localReadValidity!==validity)return false;
 if(!(x.localReadValidity&&validity)&&Number(x.localReadDate)>0&&date>0&&Number(x.localReadDate)!==date)return false;
 return true;
}
function unreadMeta(m){const x=meta(m);return x.localRead&&!locallyRead(m,x)?{...x,localRead:false}:x}
function mailIsUnread(m,x=meta(m)){return Boolean(((m.labelIds||[]).includes('UNREAD')||m.unread===true||m.read===false)&&!locallyRead(m,x))}
function markOpenedRead(m,stamp,scope,request){
 if(!m?.id||!scope||!still(stamp,scope)||request!==detailVersion||detailActive?.id!==m.id||locallyRead(m))return false;
 const prev=meta(m),validity=messageReadValidity(m),date=Number(m.internalDate||0);
 state.meta[mk(m)]={...prev,...mailRowStamp(m),localRead:true,...(smtpProvider(mailProvider)?{localReadValidity:validity,localReadDate:Number.isFinite(date)?date:0}:{})};
 persist();syncAppBadge();return true;
}
function syncAppBadge(){
 try{
  const unreadCount=(unifiedMode?allInboxRows():messages).filter(m=>{
   const labels=m.labelIds||[], x=meta(m), trash=labels.includes('TRASH')||Boolean(x.localTrash);
   return !trash&&(!unifiedMode||labels.includes('INBOX'))&&mailIsUnread(m,x);
  }).length;
  if(navigator.setAppBadge){
   if(unreadCount>0)void navigator.setAppBadge(unreadCount).catch(()=>{});
   else if(navigator.clearAppBadge)void navigator.clearAppBadge().catch(()=>{});
  }
 }catch{}
}
// The trusted shared transport is the sole system-notification sender.
// The foreground reader may update unread counts but must never create a
// second lock-screen banner or reveal mailbox sender/subject.
function notifyNewUnread(){}

let composeActive=false;
// Read only provider metadata and already-cached full messages; no attachment download or extra API call.
const attachmentEvidence=new WeakMap(), attachmentViews=new WeakMap();
function hasMailAttachment(m){
 if(m?.attachmentMetadataVersion===1)return m.hasAttachments===true;
 // Legacy QQ rows only retain index/name/size; ambiguous pictures must wait for provider metadata.
 const explicit=a=>{const d=String(a?.disposition||a?.contentDisposition||'').toLowerCase();
  if(d.startsWith('attachment'))return true;
  if(a?.inline===true||d.startsWith('inline')||a?.cid||a?.related)return false;
  if(a?.inline===false)return true;
  const name=String(a?.name||a?.filename||'');return !!name&&/\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|txt|csv|eml|ics|odt|ods|mp3|mp4)$/i.test(name);
 };
 if(Array.isArray(m?.attachments)&&m.attachments.some(explicit))return true;
 function walk(p,related=false,depth=0){if(!p||depth>14)return false;
  const hdr=k=>String(p.headers?.find(h=>String(h.name).toLowerCase()===k)?.value||'');
  const disp=hdr('content-disposition').toLowerCase(),type=String(p.mimeType||'').toLowerCase();
  if(disp.startsWith('attachment'))return true;
  if(!disp.startsWith('inline')&&!hdr('content-id')&&!related&&p.filename&&!type.startsWith('image/'))return true;
  return Array.isArray(p.parts)&&p.parts.some(c=>walk(c,related||type==='multipart/related',depth+1));
 }
 return walk(m?.payload);
}
function appendAttachmentClip(button){
 if(!button||button.querySelector('.mail-row-attach'))return;
 const clip=el('span',undefined,'mail-row-attach');
 const label=lang==='zh'?'包含附件':'Has attachment';
 clip.title=label;clip.setAttribute('role','img');clip.setAttribute('aria-label',label);
 clip.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 11-9 9a5 5 0 0 1-7-7l10-10a3 3 0 0 1 4 4l-9 9a1.5 1.5 0 0 1-2-2l8-8"/></svg>';
 button.append(clip);
}
function rememberAttachment(m,full,e,scope){
 if(!scope||!still(e,scope)||!full||m.attachmentMetadataVersion===1)return;
 const view=attachmentViews.get(m);
 attachmentEvidence.set(m,hasMailAttachment(full));
 if(hasMailAttachment(full)&&view?.isConnected)appendAttachmentClip(view);
}
function renderAttachmentClip(button,m){
 attachmentViews.set(m,button);
 if(hasMailAttachment(m)||(m.attachmentMetadataVersion!==1&&attachmentEvidence.get(m)===true))appendAttachmentClip(button);
 else if(m.attachmentMetadataVersion!==1&&!attachmentEvidence.has(m)&&mailRowScope(m)){const e=epoch,scope=mailRowScope(m);void safeCache(localCache.getBody(scope,m.id)).then(full=>{if(!mailRowCurrent(m)||scope!==mailRowScope(m)||!full)return;if(scope===currentScope())rememberAttachment(m,full,e,scope);else if(hasMailAttachment(full)&&button.isConnected)appendAttachmentClip(button)});}
}
function render(){ guardTrashUndo();activeSwipeClose=null;syncHeader();paintNotificationStatus();if(detailActive||composeActive)return;if(mailProfileActive){$('mailProfilePage').hidden=false;$('mailWorkspace').hidden=true;$('bindMailboxPage').hidden=true;$('attachmentWorkspace').hidden=true;if($('aiWorkspace'))$('aiWorkspace').hidden=true;$('nav').hidden=false;paintMailProfileTools();return}delete document.body.dataset.mailAngelOverview;$('mailProfilePage').hidden=true; if($('mailGuideSettings'))$('mailGuideSettings').hidden=true; const unbound=bindingView; $('reopenBinding').hidden=!!profile; $('bindMailboxPage').hidden=!unbound; $('nav').hidden=unbound; $('mailWorkspace').hidden=unbound; $('attachmentWorkspace').hidden=unbound; if(unbound){$('bindGmail').disabled=busy; return;} $('accountState').textContent=!mailboxEnabled?(lang==='zh'?'Gmail 待接入。本站未开启真实邮箱绑定、收信或发送。请勿输入私人邮件，仅用非敏感内容体验本地草稿。':'Gmail integration pending. This site cannot link a real mailbox, read or send mail.'):profile||t('unconnected');$('config').hidden=!mailboxEnabled;$('connect').disabled=!mailboxEnabled||busy||!!token;if(!mailboxEnabled)$('connect').textContent=lang==='zh'?'Gmail 待接入':'Gmail: pending';$('disconnect').hidden=!token;$('refresh').disabled=unifiedListView()?unifiedDirectory.getError().running||!mailOwner||navigator.onLine===false:busy||!token;$('more').hidden=unifiedListView()?!unifiedDirectory.snapshots().some(e=>e.next):!next||!token;$('more').disabled=busy||unifiedListView()&&unifiedDirectory.getError().running;$('attachmentWorkspace').hidden=filter!=='attachments';$('mailWorkspace').hidden=filter==='attachments';if(filter==='attachments'){renderAttachments();return}if($('composeWorkspace'))$('composeWorkspace').hidden=true;if($('aiWorkspace'))$('aiWorkspace').hidden=filter!=='ai';if(filter==='ai'){$('mailWorkspace').hidden=true;window.GoldyMailAI?.render?.($('aiWorkspace'),{uid:mailOwner,lang,messages,onCompose:compose});return}if(filter==='settings'){filter='inbox';}syncAppBadge();notifyNewUnread();paintUnifiedStatus();listTranslation=localTranslationEnabled();renderCategoryStrip();renderSortBar();if($('homeTranslate')){const on=localTranslationEnabled();$('homeTranslate').textContent=lang==='zh'?(on?'本地翻译: 开':'本地翻译: 关'):(on?'Trans: ON':'Trans: OFF');$('homeTranslate').classList.toggle('active',on);$('homeTranslate').setAttribute('aria-pressed',String(on));}$('listTitle').textContent=filter==='inbox'?t('inbox'):filter==='sent'?t('sent'):filter==='draft'?t('draft'):filter==='fav'?t('fav'):filter==='star'?t('star'):filter==='unread'?(lang==='zh'?'未读':'Unread'):filter==='trash'?(lang==='zh'?'已删除':'Trash'):filter==='all'?t('allMail'):visibleFolders().find(f=>'f:'+f.id===filter)?.name||t(filter);const curScope=currentScope();const scopedDrafts=(state.drafts||[]).filter(x=>x.ownerScope===curScope||(!x.ownerScope&&!mailOwner));const draft=$('draftBanner');draft.hidden=filter!=='sent'||!scopedDrafts.length;draft.replaceChildren();if(filter==='sent'&&scopedDrafts.length){const b=btn('✎ '+t('draftTop')+'（'+scopedDrafts.length+'）',()=>{const d=scopedDrafts[0];compose(d)});draft.append(b)}const list=$('list');list.replaceChildren();const rows=filter==='draft'?[]:currentRows();$('count').textContent=filter==='draft'?scopedDrafts.length:rows.length;if(filter==='draft'){for(const d of scopedDrafts){const row=el('div',undefined,'mail-row');row.append(btn(d.subject||'(无主题)',()=>compose(d),'mail-open'),btn('×',()=>{if(!confirm(lang==='zh'?'删除这份草稿？':'Delete this draft?'))return;state.drafts=(state.drafts||[]).filter(x=>x.id!==d.id);persist();render()},'heart'));list.append(row)}if(!scopedDrafts.length)list.append(el('div',t('empty'),'empty'));return}for(const m of rows){if(!unifiedDirectory.source(m))nativeRowScopes.set(m,currentScope());const wrap=el('div',undefined,'mail-row-wrap');const delBg=btn(lang==='zh'?'删除':'Delete',()=>{},'mail-swipe-del');const isUnread=mailIsUnread(m);const row=el('div',undefined,'mail-row'+(isUnread?' is-unread':''));const b=btn('',()=>void openMailboxRow(m),'mail-open');if(isUnread)b.append(el('span','','mail-unread-dot'));b.append(el('span',m.subject||'(无主题)','mail-row-subject'));renderAttachmentClip(b,m);if(mailRowScope(m)===currentScope()){attachTouchDrag(b,m);b.draggable=true;b.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',m.id));}const copy=el('div',undefined,'mail-row-copy'),foot=el('div',undefined,'mail-row-foot');const addr=el('small',m.from||'');addr.onclick=()=>void openMailboxRow(m);const tmStr=formatMailListTime(m.internalDate);const tmEl=tmStr?el('span',tmStr,'mail-row-time'):null;if(tmEl)tmEl.onclick=()=>void openMailboxRow(m);foot.append(addr,...(tmEl?[tmEl]:[]));copy.append(b);if(unifiedListView()){const src=unifiedDirectory.source(m),p=src?.provider||mailProvider,origin=el('small',({gmail:'Gmail',qq:'QQ',ali:'Goldy'})[p]+' · '+(src?.email||profile),'mail-row-origin');origin.title=origin.textContent;origin.setAttribute('aria-label',origin.textContent);origin.onclick=()=>void openMailboxRow(m);copy.append(origin);row.classList.add('mail-unified-row')}copy.append(foot);row.append(senderAvatar(m),copy);if(filter==='trash'){foot.append(btn(lang==='zh'?'恢复':'Restore',()=>restoreMailLocal(m),'flat'));wrap.append(row)}else{foot.append(btn(meta(m).star?'★':'☆',()=>update(m,{star:!meta(m).star}),'star'),btn(meta(m).fav?'♥':'♡',()=>update(m,{fav:!meta(m).fav}),'heart'));wrap.append(delBg,row);attachSwipeDelete(wrap,row,m)}list.append(wrap);translateTitle(b,m)}if(!rows.length&&unifiedListView()&&(unifiedDirectory.getError().pending||unifiedDirectory.getError().running||unifiedDirectory.getError().failed||busy)){const info=unifiedDirectory.getError(),failed=info.failed&&!info.running&&!info.pending;list.append(failed?btn(lang==='zh'?'部分邮箱未能读取，点击重试':'Some mailboxes unavailable. Retry',()=>void refreshUnified(true),'empty'):el('div',navigator.onLine===false?(lang==='zh'?'离线，暂无缓存邮件':'Offline — no cached messages'):(lang==='zh'?'正在同步收件箱…':'Syncing inbox…'),'empty'));}else if(!rows.length)list.append(listFailed?btn(['revoked','qq_auth_failed'].includes(listFailureCode)?(lang==='zh'?'邮箱授权失效，请管理绑定':'Mailbox authorization expired. Manage connection'):(lang==='zh'?'暂时无法加载，点击重试':'Unable to load. Retry'),()=>{if(['revoked','qq_auth_failed'].includes(listFailureCode)){bindingView=true;render()}else load(true)},'empty'):el('div',t('empty'),'empty'));}
try{localStorage.removeItem('goldy_mail_folder_hidden_v1');localStorage.removeItem('goldy.mail.detail.folderBarOpen');}catch{}
const FOLDER_ICONS=['📁','⭐','💼','🧾','🏦','🛒','✈️','📚','🏠','💬','🔔','🎁'];
const FOLDER_COLORS=['#b68b43','#3b63d9','#2f8f5b','#c84b4b','#7a52c7','#d97b29','#2a8ca3','#556070','#c24c8a','#8a6d3b'];
function folderDialog(f,mode='new',onSaved){
 const zh=lang==='zh',L=(a,b)=>zh?a:b,scope=currentScope();
 const tabs=el('div',undefined,'folder-manager-tabs');
 tabs.append(btn(L('新建','New'),()=>folderDialog(undefined,'new',onSaved),mode==='new'?'primary':'flat'),btn(L('编辑','Edit'),()=>folderDialog(undefined,'edit',onSaved),mode==='edit'?'primary':'flat'));
 const rail=el('div',undefined,'folder-manager-rail');
 if(mode==='edit'){for(const [id,label,icon] of [['inbox',t('inbox'),'📥'],['sent',t('sent'),'📤'],['fav',t('fav'),'♡'],['star',t('star'),'☆']]){const card=btn('',()=>{toggleFolderVisibility(id);render();onSaved?.();folderDialog(undefined,'edit',onSaved)},'gmd-strip-card');card.append(el('span',icon),el('span',label,'gmd-card-label'),el('small',hiddenFolders().includes(id)?L('隐藏','Hidden'):L('显示','Shown')));rail.append(card)}
for(const x of visibleFolders()){
  const card=btn('',()=>folderDialog(x,'edit',onSaved),'gmd-strip-card');card.append(el('span',x.icon||'📁'),el('span',x.name,'gmd-card-label'));card.style.borderColor=x.color||'var(--line)';if(x.id===f?.id)card.classList.add('is-active');rail.append(card);
 }}
 if(mode==='edit'&&!f){dialog(el('h2',L('文件夹管理','Manage folders')),tabs,rail,el('p',L('选择文件夹进行编辑','Select a folder to edit')));return}
 let chosenIcon=f?.icon||'📁',chosenColor=f?.color||'#b68b43';
 const n=el('input');n.maxLength=40;n.value=f?.name||'';n.placeholder=L('文件夹名称','Folder name');
 const icons=el('div',undefined,'folder-icon-grid'),colors=el('div',undefined,'folder-color-row');
 const paint=()=>{for(const b of icons.children)b.classList.toggle('selected',b.textContent===chosenIcon);for(const b of colors.children)b.classList.toggle('selected',b.dataset.color===chosenColor)};
 for(const ic of FOLDER_ICONS)icons.append(btn(ic,()=>{chosenIcon=ic;paint()},'folder-icon-btn'));
 for(const c of FOLDER_COLORS){const b=btn('',()=>{chosenColor=c;paint()},'folder-color-dot');b.dataset.color=c;b.style.background=c;colors.append(b)}paint();
 const save=btn(t('save'),()=>{if(!scope||scope!==currentScope())return;const name=n.value.trim();if(!name||visibleFolders().some(x=>x.name===name&&x.id!==f?.id))return;
 if(f){if(!isFolderOwnedBy(f,scope))return;Object.assign(f,{name,icon:chosenIcon,color:chosenColor})}else state.folders.push({id:crypto.randomUUID(),name,icon:chosenIcon,color:chosenColor,ownerScope:scope});
 persist();close();render();onSaved?.()},'primary');
 const nodes=[el('h2',L('文件夹管理','Manage folders')),tabs];if(mode==='edit')nodes.push(rail);
 nodes.push(n,el('small',L('选择图标','Choose icon')),icons,el('small',L('选择颜色','Choose color')),colors,save);
 if(f)nodes.push(btn(hiddenFolders().includes('f:'+f.id)?L('显示文件夹','Show folder'):L('隐藏文件夹','Hide folder'),()=>{toggleFolderVisibility('f:'+f.id);close();render();onSaved?.()},'flat'));
 if(f)nodes.push(btn(t('remove'),()=>{if(scope!==currentScope()||!confirm(L('删除分类？不会删除邮件。','Delete folder? Messages are retained.')))return;state.folders=state.folders.filter(x=>x.id!==f.id||!isFolderOwnedBy(x,scope));for(const k of Object.keys(state.meta)){if(k.startsWith(scope.slice(0,-1)+',')&&state.meta[k]?.folder===f.id)delete state.meta[k].folder}if(filter==='f:'+f.id)filter='all';persist();close();render();onSaved?.()},'flat'));
 dialog(...nodes);
}
function quickOrganize(){const by={};for(const m of messages){const k=(m.from||'').split('@')[1]||'未分类';by[k]=(by[k]||0)+1}say(lang==='zh'?`已完成快速整理：识别 ${Object.keys(by).length} 个发件来源。`:`Quick organize found ${Object.keys(by).length} sender groups.`)}function autoOrganize(){say(lang==='zh'?'自动整理已就绪，当前仅整理本地分类，不会删除邮件。':'Auto organize is ready; it only changes local categories and never deletes mail.')}
function header(m,k){return m.payload?.headers?.find(h=>h.name.toLowerCase()===k)?.value||''}
const ATTACH_LIMIT=10*1024*1024;
function validDraftAttachment(a){
 if(!a||!Number.isSafeInteger(a.size)||a.size<0||typeof a.contentBase64!=='string')return false;
 try{return atob(a.contentBase64).length===a.size}catch{return false}
}
function draftAttachmentRef(a){const {contentBase64,...ref}=a;return ref;}
async function storeDraftAttachment(scope,a){
 if(!scope||!a.id||!validDraftAttachment(a))throw Error('Invalid draft attachment');
 await localCache.putDraftAttachment(scope,a.id,a.contentBase64);
 return {...draftAttachmentRef(a),stored:true};
}
async function migrateDraftAttachments(scope){
 for(const collection of [state.drafts.filter(d=>d.ownerScope===scope).flatMap(d=>d.attachments||[]),state.attachments.filter(a=>a.ownerScope===scope)]){
  for(const a of collection){if(!validDraftAttachment(a))continue;
   try{a.id ||= crypto.randomUUID();await localCache.putDraftAttachment(scope,a.id,a.contentBase64);a.stored=true;delete a.contentBase64;persist();}catch{}
  }
 }
}
async function sendViaGoldy({to,cc,bcc,subject,text,attachments,expectedScope,expectedUid,expectedFrom,sendId,onProgress}){
 const provider=mailProvider, root=provider==='gmail'?'/mail':'/mail/'+provider;
 const check=()=>{if(!expectedScope||currentScope()!==expectedScope||mailOwner!==expectedUid||profile.toLowerCase()!==expectedFrom.toLowerCase()||mailProvider!==provider||!bindingVerified)throw Error('Account changed; draft retained.');};
 check();
 if(!['gmail','qq','ali'].includes(provider))throw Error('当前邮箱不支持真实发送。');
 if(attachments.some(a=>a.readState!=='ready'||!validDraftAttachment(a)))throw Error('附件尚未读取成功。');
 const caps=await mailRequest(root+'/send-capabilities','GET',undefined,expectedUid);check();
 if(caps.authorizationRequired&&provider==='gmail')throw Object.assign(Error('Gmail 需要追加发送授权，草稿已保留。'),{code:'send_scope_required'});
 if(caps.protocol!==2||!caps.enabled||!caps.cc||!caps.bcc||!caps.attachments||String(caps.email).toLowerCase()!==expectedFrom.toLowerCase())throw Error('当前发件账号尚未接通完整发送接口。');
 if(attachments.reduce((n,a)=>n+a.size,0)>caps.maxAttachmentBytes)throw Error('附件超出服务端大小限制。');
 const account=await window.GoldyAccount?.whenReady?.(),user=account?.ready?account.user:null;
 if(!user?.emailVerified||user.uid!==expectedUid)throw Error('Account changed or sign-in required.');
 const idToken=await user.getIdToken();check();
 const payload={provider,expectedFrom,sendId,to,cc,bcc,subject,text,attachments:attachments.map(({name,type,size,contentBase64})=>({name,type,size,contentBase64}))};
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open('POST',goldyMailApi+root+(provider==='gmail'?'/send':'/send-v2'));
  xhr.setRequestHeader('Authorization','Bearer '+idToken);xhr.setRequestHeader('Content-Type','application/json');xhr.timeout=120000;
  const uncertain=()=>reject(Object.assign(Error('发送结果未确认，草稿保留。请先检查已发送邮件，不要直接重试。'),{code:'send_uncertain'}));
  xhr.onerror=xhr.ontimeout=xhr.onabort=uncertain;
  xhr.upload.onprogress=e=>onProgress?.(e.lengthComputable?Math.round(e.loaded/e.total*100):null);
  xhr.upload.onload=()=>onProgress?.(100);
  xhr.onload=()=>{
   let d;try{d=JSON.parse(xhr.responseText)}catch{return uncertain()}
   if(d.error==='send_scope_required'||d.reason==='send_scope_required')return reject(Object.assign(Error('Gmail 需要发送授权。'),{code:'send_scope_required'}));
   if(['qq','ali'].includes(provider)&&xhr.status===503&&d.error==='attachment_stage_retryable'&&d.retryable===true&&d.keepDraft===true&&d.sendId===sendId)return reject(Object.assign(Error('附件暂存暂不可用，尚未发送。请稍后使用同一草稿重试。'),{code:'attachment_stage_retryable'}));
   if(xhr.status===400||xhr.status===413)return reject(Error('发送请求未通过校验，草稿已保留：'+(d.error||xhr.status)));
   if(xhr.status!==200||d.protocol!==2||d.status!=='accepted'||d.provider!==(provider==='gmail'?'gmail':provider+'-smtp')||String(d.from).toLowerCase()!==expectedFrom.toLowerCase()||d.messageId!==('<'+sendId.toLowerCase()+'@'+expectedFrom.split('@')[1].toLowerCase()+'>')||!d.toAccepted||!d.ccAccepted||!d.bccAccepted||!d.attachmentsAccepted||!Number.isFinite(Date.parse(d.submittedAt)))return uncertain();
   resolve(d);
  };
  check();onProgress?.(0);xhr.send(JSON.stringify(payload));
 });
}
async function mailRequest(path,method='GET',body,expectedUid){
 const account=await window.GoldyAccount?.whenReady?.();
 const user=account?.ready?account.user:null;
 if(!user?.emailVerified||expectedUid&&user.uid!==expectedUid)throw Object.assign(Error('Sign in required or account changed'),{status:401});
 const read=method==='GET'||path==='/mail/oauth/status'||/^\/mail\/(?:qq|ali)\/changes\?/.test(path)||path==='/mail/reconcile';
 const detailRead=method==='GET'&&(/^\/mail\/messages\//.test(path)||/^\/mail\/(?:qq|ali)\/message\?/.test(path));
 const maxAttempts=detailRead?2:2;
 let idToken=await user.getIdToken();
 for(let i=0;i<(read?maxAttempts:1);i++){
  if(window.GoldyAccount?.state?.()?.uid!==user.uid)throw Error('Account changed');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),detailRead?30000:read?30000:30000);
  try{
   const response=await fetch(goldyMailApi+path,{method,headers:{Authorization:'Bearer '+idToken,...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),cache:'no-store',credentials:'omit',signal:ctrl.signal});
   const data=await response.json().catch(()=>({}));
   if(window.GoldyAccount?.state?.()?.uid!==user.uid)throw Error('Account changed');
   if(response.ok)return data;
   if(response.status===401&&read&&i===0){idToken=await user.getIdToken(true);continue}
   const err=Object.assign(Error('Mail HTTP '+response.status),{status:response.status,code:data.category||data.reason||data.error});
   throw err;
  } catch(err){
   if(!read||detailRead||i===maxAttempts-1||err.status&&![429,500,502,503,504].includes(err.status))throw err;
   await new Promise(r=>setTimeout(r,800*(i+1)+Math.random()*300));
  } finally{clearTimeout(timer)}
 }
 throw Error('Mail unavailable');
}
const localCache=window.GoldyMailCache, inFlightBodies=new Map();
let bindingVerified=false,prefetchRun=0,cacheRestoredUid='',lastListRefresh=0,historyCursor='',syncAgain=false;
let pendingNotificationRef='',notificationOpening=false,lastNotificationRef='',pendingNotificationOwner='',notificationRetryTimer=0,notificationRetryCount=0,notificationNextRetry=0,notificationPaused=false,notificationFeedback='',notificationRouteMisses=0,notificationRunAbort=null;
const currentScope=()=>mailOwner&&profile?localCache.key(mailOwner,mailProvider,profile):'';
const still=(e,scope)=>e===epoch&&scope===currentScope()&&window.GoldyAccount?.state?.()?.uid===mailOwner;
async function safeCache(p){try{return await p}catch(err){console.warn('Mail local cache unavailable',err?.name||'storage');return null}}
// The default view is all connected inboxes. Only the active mailbox is used
// for sending, drafts, folders and provider-specific operations. Never treat
// an aggregate row ID as a native ID without its authenticated owner scope.
let unifiedMode=true,mailNavigation=0,mailPickerOwner='',mailPickerError='',mailProfileActive=false,mailProfileInstance=null,mailProfileLoad=null,mailProfileObserver=null,mailProfileFirstRoute='me';
const nativeRowScopes=new WeakMap();
const unifiedDirectory=window.GoldyMailUnified.create({
 request:mailRequest,cache:localCache,
 activeUid:()=>window.GoldyAccount?.state?.()?.uid===mailOwner?mailOwner:'',
 online:()=>navigator.onLine!==false,
 onChange:()=>{if(notificationOpening)return;render();if(mailPickerOwner===mailOwner&&$('dialog').open&&$('dialogBody').querySelector('.mail-account-picker'))paintMailboxPicker();syncAppBadge()}
});
function unifiedListView(){return unifiedMode&&(filter==='inbox'||filter==='unread')}
function paintUnifiedStatus(){const panel=$('mailBindStatus'),info=unifiedDirectory.getError();if(!panel||pendingNotificationRef||!unifiedListView()||!info.failed||info.running||info.pending)return;panel.hidden=false;panel.replaceChildren(el('span',lang==='zh'?'部分邮箱暂未同步':'Some mailboxes could not sync'),btn(lang==='zh'?'重试':'Retry',()=>void refreshUnified(true),'mail-notification-link'))}
function allInboxRows(){
 const rows=unifiedDirectory.rows(),sc=currentScope();
 // Preserve the existing immediate active-account cache on cold start;
 // once a directory snapshot exists it owns that provider's aggregate rows.
 const activeEntry=unifiedDirectory.snapshots().find(e=>e.provider===mailProvider),activeHas=Boolean(activeEntry&&(activeEntry.scope!==sc||activeEntry.loaded));
 return [...rows,...(!activeHas&&sc&&!unifiedDirectory.isUnlinked(mailProvider)&&window.GoldyAccount?.state?.()?.uid===mailOwner?messages:[])];
}
function mailRowScope(m){return unifiedDirectory.source(m)?.scope||nativeRowScopes.get(m)||currentScope()}
function mailRowCurrent(m){return unifiedDirectory.source(m)?unifiedDirectory.has(m):Boolean(currentScope()&&mailRowScope(m)===currentScope()&&window.GoldyAccount?.state?.()?.uid===mailOwner)}
function mailRowPresent(m){return unifiedDirectory.source(m)?unifiedDirectory.has(m):messages.some(x=>x.id===m.id&&messageReadValidity(x)===messageReadValidity(m)&&Number(x.internalDate||0)===Number(m.internalDate||0))}
async function refreshUnified(force=false,more=false){
 const uid=mailOwner;if(!uid||window.GoldyAccount?.state?.()?.uid!==uid)return;
 await unifiedDirectory.hydrate(uid);
 if(window.GoldyAccount?.state?.()?.uid!==uid||mailOwner!==uid)return;
 if(navigator.onLine===false){render();return}
 // Do not double-fetch the selected mailbox during routine active sync.
 await unifiedDirectory.refresh(uid,{force,more,skipScope:!force&&!more&&profile?currentScope():''});
}
function markInboxRoute(){filter='inbox';mailMark='';document.querySelectorAll('#nav button[data-route]').forEach(b=>{if(b.dataset.route==='inbox')b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}
async function mailboxPicker(){
 const serial=++mailNavigation;mailPickerError='';if(!mailOwner||window.GoldyAccount?.state?.()?.uid!==mailOwner){const a=await notificationBounded(window.GoldyAccount?.whenReady?.(),4000,null);if(serial!==mailNavigation)return;if(!a?.ready){say('账户暂未准备好，请稍后重试。','Account is not ready yet. Try again.');return}if(!a.user?.emailVerified||window.GoldyAccount?.state?.()?.uid!==a.user.uid){window.GoldyOnboarding?.openAccount?.();return}if(mailOwner&&mailOwner!==a.user.uid)resetMailbox();mailOwner=a.user.uid;}
 mailPickerOwner=mailOwner;const panel=el('div',undefined,'mail-account-picker');dialog(el('h2',lang==='zh'?'切换邮箱':'Switch mailbox'),panel);paintMailboxPicker();void refreshUnified()
}
function paintMailboxPicker(){
 const panel=$('dialogBody').querySelector('.mail-account-picker');if(!panel||mailPickerOwner!==mailOwner||window.GoldyAccount?.state?.()?.uid!==mailOwner)return;
 const zh=lang==='zh',entries=unifiedDirectory.snapshots(),scope=currentScope();
 if(profile&&!unifiedDirectory.isUnlinked(mailProvider)&&!entries.some(e=>e.scope===scope))entries.unshift({provider:mailProvider,email:profile,scope});
 panel.replaceChildren(btn(zh?'更换头像':'Change avatar',chooseAvatar,'mail-account-manage'),el('small',zh?'收件箱始终显示全部邮箱 · 选择当前邮箱':'All inboxes combined · Choose active mailbox'));
 if(approvedMail())panel.append(btn(zh?'撤销云端翻译授权':'Revoke cloud translation',()=>{mailTranslations.clear();localStorage.removeItem(mailConsentKey());window.GoldyMailExtras?.clear?.();paintMailboxPicker();render()}));
 const names={gmail:'Gmail',qq:zh?'QQ 邮箱':'QQ Mail',ali:zh?'Goldy 域名邮箱':'Goldy Domain Mail'};
 for(const e of entries){const b=btn('',()=>void selectMailbox(e),'mail-account-choice');b.append(el('strong',names[e.provider]),el('small',e.email));b.setAttribute('aria-pressed',String(scope===e.scope));panel.append(b)}
 const info=unifiedDirectory.getError();
 if(info.pending||info.running||info.failed)panel.append(el('small',navigator.onLine===false?(zh?'离线，显示已缓存的邮箱':'Offline — cached mailboxes'):info.running||info.pending?(zh?'正在核对绑定…':'Checking connections…'):(zh?'部分邮箱暂时无法核对':'Some connections could not be checked'),'mail-account-status'));
 if(mailPickerError)panel.append(el('small',mailPickerError,'mail-account-status'));
 panel.append(btn(zh?'绑定或管理邮箱':'Connect or manage mailboxes',()=>{mailNavigation++;mailProfileActive=false;close();$('reopenBinding').click()},'mail-account-manage'));
}
async function selectMailbox(e){
 const uid=mailOwner,serial=++mailNavigation,guard=()=>serial===mailNavigation&&$('dialog').open&&uid===mailOwner&&window.GoldyAccount?.state?.()?.uid===uid&&!notificationOpening&&!composeActive;
 if(!guard())return;mailPickerError='';
 const status=$('dialogBody').querySelector('.mail-account-status');
 try{
  if(navigator.onLine!==false){
   // Cached active fallback is validated by the exact same status endpoint
   // even if a first-time directory discovery hasn't finished.
   if(!unifiedDirectory.entry(e.provider,e.email)&&e.scope===currentScope()&&bindingVerified)await unifiedDirectory.noteActive(uid,e.provider,e.email);
   if(!await unifiedDirectory.verify(uid,e.provider,e.email))throw Error('binding_changed');
  }else if(!unifiedDirectory.entry(e.provider,e.email)&&e.scope!==currentScope())throw Error('no_cache');
  if(!guard())return;
  if(!await activateNotificationBinding(uid,e.provider,e.email,guard)){if(guard())throw Error('busy');return}if(!guard())return;
  if(navigator.onLine===false)bindingVerified=false;
  mailProfileActive=false;unifiedMode=true;markInboxRoute();close();render();if(navigator.onLine!==false)void load(true)
 }catch{if(guard()){const p=status?.isConnected?status:el('small',undefined,'mail-account-status');p.textContent=mailPickerError=lang==='zh'?'此邮箱暂时无法打开，请稍后重试。':'This mailbox is unavailable. Try again.';if(!p.isConnected)$('dialogBody').querySelector('.mail-account-picker')?.append(p)}}
}
async function openMailboxRow(m){
 const src=unifiedDirectory.source(m);
 const serial=++mailNavigation;if(!src)return mailRowCurrent(m)?openMail(m):false;
 if(!unifiedDirectory.has(m))return;
 const native=messages.find(x=>x.id===m.id&&String(x.mailboxValidity||'')===String(m.mailboxValidity||'')&&Number(x.internalDate||0)===Number(m.internalDate||0));
 if(src.scope===currentScope()&&native)return openMail(native);
 const uid=mailOwner,detailFilter=filter;
 const guard=()=>serial===mailNavigation&&uid===mailOwner&&window.GoldyAccount?.state?.()?.uid===uid&&!notificationOpening&&!composeActive&&unifiedDirectory.has(m);
 try{
  if(!guard())return;
  const selected=await window.GoldyAccount?.whenReady?.(),user=selected?.ready&&selected.user?.emailVerified?selected.user:null;
  if(!guard()||user?.uid!==uid)return;
  let full=await safeCache(localCache.getBody(src.scope,m.id));
  if(!guard())return;
  // A cached IMAP body may carry a reused UID. Only trust an identifiable
  // cached body with the exact original timestamp, or fetch the verified UID.
  const validity=messageReadValidity(m);const matches=body=>src.provider==='gmail'?body?.id===m.id:String(body?.uid)===m.id.split('-')[1];
  if(!matches(full)||!full||!readableBody(full)||src.provider!=='gmail'&&(!validity||full.mailboxValidity!==validity))full=null;
  if(navigator.onLine!==false){
   if(!await unifiedDirectory.verify(uid,src.provider,src.email)||!guard())throw Error('binding_changed');
   if(!full){
    if(src.provider==='gmail')full=await mailRequest('/mail/messages/'+encodeURIComponent(m.id),'GET',undefined,uid);
    else {
     const [folder,nativeId]=m.id.split('-');
     if(folder!=='inbox'||!validity)throw Error('message_validity_unconfirmed');
     full=await notificationRouteRead('/mail/'+src.provider+'/message?'+new URLSearchParams({folder,uid:nativeId,validity}),'GET',undefined,user);
     if(matches(full))full={...full,mailboxValidity:validity};
    }
    if(!matches(full)||!readableBody(full))throw Error('body_unavailable');
    if(!await unifiedDirectory.verify(uid,src.provider,src.email)||!guard())throw Error('binding_changed');
   }
  }else if(!full)throw Error('offline_body');
  if(!guard())return;
  if(!await activateNotificationBinding(uid,src.provider,src.email,guard)){if(guard())throw Error('busy');return}if(!guard()||currentScope()!==src.scope)return;
  if(navigator.onLine===false)bindingVerified=false;
  const row={...m};messages=mergeRows(messages.filter(x=>x.id!==row.id),[row]);
  detailCache.set(JSON.stringify([src.scope,row.id]),full);
  void safeCache(localCache.setBody(src.scope,row.id,full));
  return openMail(row,detailFilter,full);
 }catch{if(guard())say(lang==='zh'?'此邮件暂时无法读取，请稍后重试。':'This message is temporarily unavailable.', 'This message is temporarily unavailable.')}
}

async function hydrateBinding(uid){
 if(cacheRestoredUid===uid||bindingVerified&&mailOwner===uid)return;
 cacheRestoredUid=uid;
 const e=epoch,b=await safeCache(localCache.getBinding(uid));
 if(e!==epoch||mailOwner!==uid||window.GoldyAccount?.state?.()?.uid!==uid||!b||!['gmail','qq','ali'].includes(b.provider)||!b.email)return;
 if(notificationOpening){cacheRestoredUid='';return}
 mailProvider=b.provider;profile=b.email;qqUid=smtpProvider(mailProvider)?uid:'';
 const scope=currentScope(),list=await safeCache(localCache.getList(scope));
 if(!still(e,scope))return;
 messages=Array.isArray(list?.rows)?list.rows:[];next=list?.next||'';historyCursor=list?.cursor||'';render();void migrateDraftAttachments(scope);void unifiedDirectory.hydrate(uid);
}
// The notification route has already authenticated the exact target body.
 // Prepare cache before the visible commit; don't invoke the ordinary activate
 // path, which renders a different provider's inbox as an intermediate page.
async function activateNotificationBinding(uid,provider,email,isCurrent){
 if(!isCurrent()||composeActive||window.GoldyAccount?.state?.()?.uid!==uid)return null;
 const fromEpoch=epoch,newScope=localCache.key(uid,provider,email),same=currentScope()===newScope;
 let list=null;
 if(!same||!messages.length){
  // IndexedDB can be blocked on startup. Do not let it stall the actual reader.
  list=await notificationBounded(safeCache(localCache.getList(newScope)),1200,null);
 }
 if(!isCurrent()||composeActive||busy&&(!syncRunning||manualBindingView)||epoch!==fromEpoch||window.GoldyAccount?.state?.()?.uid!==uid)return null;
 if(!same||syncRunning){epoch++;prefetchRun++;qqDeltaRetryAt=0;busy=false;listFailed=false;listFailureCode=''}
 if(!same){detailCache.clear();savedScroll=0;lastListRefresh=0}
 mailOwner=uid;mailProvider=provider;profile=email;qqUid=smtpProvider(provider)?uid:'';token='server-linked';bindingVerified=true;bindingView=false;manualBindingView=false;cacheRestoredUid=uid;guardTrashUndo();
 if(!same||!messages.length){messages=Array.isArray(list?.rows)?list.rows:[];next=list?.next||'';historyCursor=list?.cursor||''}
 // No closeDetail(), render(), or intermediate mailbox selection. Caller opens
 // the verified exact body on the same task; ordinary render is unchanged.
 const canPersistList=same&&messages.length>0||Array.isArray(list?.rows);
 void safeCache(localCache.setBinding(uid,provider,email));void unifiedDirectory.noteActive(uid,provider,email,messages,next,historyCursor,0);
 return {epoch,scope:newScope,canPersistList}
}
async function activateBinding(uid,provider,email){
 if(window.GoldyAccount?.state?.()?.uid!==uid)return false;
 const newScope=localCache.key(uid,provider,email),same=currentScope()===newScope;
 if(!same){if(composeActive){try{window.__goldySaveComposeDraft?.()}catch{}closeCompose()}epoch++;prefetchRun++;qqDeltaRetryAt=0;detailCache.clear();messages=[];next='';historyCursor='';busy=false;if(detailActive)closeDetail()}
 mailOwner=uid;mailProvider=provider;profile=email;qqUid=smtpProvider(provider)?uid:'';token='server-linked';bindingVerified=true;bindingView=false;manualBindingView=false;
 const e=epoch;
 if(!same||!messages.length){const list=await safeCache(localCache.getList(newScope));if(!still(e,newScope))return false;messages=Array.isArray(list?.rows)?list.rows:[];next=list?.next||'';historyCursor=list?.cursor||''}
 await safeCache(localCache.setBinding(uid,provider,email));
 if(!still(e,newScope))return false;
 render();void migrateDraftAttachments(newScope);void unifiedDirectory.noteActive(uid,provider,email);return true;
}
function resetMailbox(){mailTranslations.clear();mailProfileActive=false;mailProfileInstance?.refresh?.();readerCloudIntent=null;mailConsentPending?.settle(false);document.getElementById('mailPermission')?.remove();mailNavigation++;unifiedMode=true;if(mailPickerOwner&&$('dialog').open&&$('dialogBody').querySelector('.mail-account-picker'))close();mailPickerOwner='';unifiedDirectory.reset();manualBindingView=false;qqAvailable=false;aliAvailable=false;$('bindQQ').hidden=true;$('bindAli').hidden=true;window.GoldyMailAI?.abortAll?.();
 epoch++;prefetchRun++;qqDeltaRetryAt=0;token='';profile='';qqUid='';mailProvider='gmail';messages=[];next='';busy=false;bindingVerified=false;listFailed=false;listFailureCode='';lastListRefresh=0;historyCursor='';cacheRestoredUid='';detailCache.clear();if(detailActive)closeDetail();if(composeActive){composeActive=false;if($('composeWorkspace')){$('composeWorkspace').hidden=true;$('composeWorkspace').replaceChildren();}document.body.classList.remove('compose-active');}render();
}
function readableBody(full){const b=window.GoldyMailReading.bodies(full),node=renderMailBody(b,b.text);return Boolean(node.textContent.trim()||node.querySelector('img,[data-mail-remote-image]'))}
async function getFull(m,e,scope){
 if(!still(e,scope))throw Error('Account changed');
 const k=JSON.stringify([scope,m.id]);
 const memory=detailCache.get(k);if(memory){rememberAttachment(m,memory,e,scope);return memory;}
 const saved=await safeCache(localCache.getBody(scope,m.id));
 if(!still(e,scope))throw Error('Account changed');
 if(saved&&readableBody(saved)){rememberAttachment(m,saved,e,scope);return saved;}
 if(!bindingVerified||!token||navigator.onLine===false)throw Error('Message not yet cached');
 if(inFlightBodies.has(k))return inFlightBodies.get(k);
 const pending=(async()=>{
  const full=await api('messages/'+encodeURIComponent(m.id)+'?format=full');
  if(!still(e,scope))throw Error('Account changed');
  rememberAttachment(m,full,e,scope);
  const b=window.GoldyMailReading.bodies(full), node=renderMailBody(b,b.text);
  if(node.textContent.trim()||node.querySelector('img,[data-mail-remote-image]')){
   // Only save actual readable content; never overwrite a valid body with an empty/error result.
   await safeCache(localCache.setBody(scope,m.id,full));
   if(still(e,scope)){if(detailCache.size>=30)detailCache.delete(detailCache.keys().next().value);detailCache.set(k,full)}
  }
  return full;
 })();
 inFlightBodies.set(k,pending);try{return await pending}finally{if(inFlightBodies.get(k)===pending)inFlightBodies.delete(k)}
}
let prefetchBusy=false;const bodyFailures=new Map();
async function prefetchBodies(rows,e,scope){
 if(prefetchBusy)return;
 prefetchBusy=true;const job=++prefetchRun;
 try{for(const m of [...rows,...messages].filter((m,i,a)=>a.findIndex(x=>x.id===m.id)===i).slice(0,12)){
  if(job!==prefetchRun||!still(e,scope)||!bindingVerified||document.visibilityState==='hidden'||navigator.onLine===false||detailActive)break;
  const k=JSON.stringify([scope,m.id]);if((bodyFailures.get(k)||0)>Date.now())continue;
  try{const full=await getFull(m,e,scope);if(!readableBody(full))bodyFailures.set(k,Date.now()+300000);else bodyFailures.delete(k)}catch{bodyFailures.set(k,Date.now()+300000)}
  await new Promise(r=>setTimeout(r,250));
 }}finally{prefetchBusy=false}
}
const metadataRetry=new Map();
async function fillMissingAttachmentMetadata(e,scope){
 if(!still(e,scope)||Date.now()<(metadataRetry.get(scope)||0))return;
 const provider=mailProvider,uid=mailOwner,missing=messages.filter(m=>m.attachmentMetadataVersion!==1).slice(0,40);
 if(!missing.length)return;
 try{
  let rows=[];
  if(provider==='gmail'){const d=await mailRequest('/mail/reconcile','POST',{ids:missing.map(m=>m.id)},uid);rows=d.messages||[];}
  else if(smtpProvider(provider)){
   for(const folder of ['inbox','sent']){
    const ids=missing.filter(m=>m.id.startsWith(folder+'-')).map(m=>Number(m.id.split('-')[1]));
    if(ids.length){const d=await mailRequest(smtpPath(provider,'metadata')+'?folder='+folder,'POST',{ids},uid);rows.push(...(d.messages||[]));}
   }
  }
  if(!still(e,scope))return;
  const map=new Map(rows.filter(m=>m.attachmentMetadataVersion===1).map(m=>[m.id,m]));
  messages=messages.map(m=>{const x=map.get(m.id);return x?{...m,attachmentMetadataVersion:1,hasAttachments:x.hasAttachments,attachments:x.attachments||[],inlineAttachments:x.inlineAttachments||[]}:m;});
  if(map.size<missing.length)metadataRetry.set(scope,Date.now()+600000);
 }catch{metadataRetry.set(scope,Date.now()+600000);}
}
let qqDeltaRetryAt=0;
async function load(reset){
 if(busy||!token||!bindingVerified||navigator.onLine===false)return;
 busy=true;lastListRefresh=Date.now();const e=epoch,scope=currentScope();let completed=false;render();
 try{
   let cursor=historyCursor;
  if(reset&&smtpProvider(mailProvider)&&Date.now()>=qqDeltaRetryAt){
   const deltaProvider=mailProvider,deltaUid=mailOwner;
   const cursors=(cursor&&typeof cursor==='object')?cursor:{};
   const updated={...cursors};let rows=[],removed=[],success=false;
   for(const folder of ['inbox','sent']){
    const old=messages.filter(m=>m.id.startsWith(folder+'-'));
    try{
     if(!still(e,scope))return;const d=await mailRequest(smtpPath(deltaProvider,'changes')+'?folder='+folder,'POST',{cursor:cursors[folder]||null,known:old.slice(0,500).map(m=>Number(m.id.split('-')[1]))},deltaUid);
     if(!still(e,scope))return;
     if(!d.cursor)continue;
     success=true;updated[folder]=d.cursor;rows.push(...(d.messages||[]));removed.push(...(d.gap?old.map(m=>m.id):d.removed||[]));
    }catch(err){qqDeltaRetryAt=Date.now()+600000;console.warn('QQ delta unavailable',err.status||'network')}
   }
   if(success){
    const gone=new Set(removed);messages=mergeRows(messages.filter(m=>!gone.has(m.id)),rows);
    for(const id of gone){detailCache.delete(JSON.stringify([scope,id]));await safeCache(localCache.deleteBody(scope,id))}
    if(!still(e,scope))return;
    await fillMissingAttachmentMetadata(e,scope);if(!still(e,scope))return;await safeCache(localCache.setList(scope,messages,'',updated));historyCursor=updated;lastListRefresh=Date.now();listFailed=false;listFailureCode='';completed=true;void prefetchBodies(rows,e,scope);return;
   }
   // Older Lambda: fall back to bounded read-only list; preserve cached rows.
  }
  if(reset&&mailProvider==='gmail'&&cursor){
   try{
    const d=await mailRequest('/mail/changes?cursor='+encodeURIComponent(cursor));
    if(!still(e,scope))return;
    if(!d.gap&&d.cursor){
     const removed=new Set(d.removed||[]), rows=d.messages||[];
     messages=mergeRows(messages.filter(m=>!removed.has(m.id)),rows);
     for(const id of removed){detailCache.delete(JSON.stringify([scope,id]));await safeCache(localCache.deleteBody(scope,id))}
     if(!still(e,scope))return;
     await fillMissingAttachmentMetadata(e,scope);if(!still(e,scope))return;await safeCache(localCache.setList(scope,messages,next,d.cursor));historyCursor=d.cursor;
     lastListRefresh=Date.now();listFailed=false;listFailureCode='';completed=true;void prefetchBodies(rows,e,scope);return;
    }
    const baseline=await mailRequest('/mail/changes');cursor=baseline.cursor||'';
    const known=messages.map(m=>m.id);
    for(let i=0;i<known.length;i+=40){
     const d=await mailRequest('/mail/reconcile','POST',{ids:known.slice(i,i+40)});
     if(!still(e,scope))return;
     const gone=new Set(d.removed||[]);
     messages=mergeRows(messages.filter(m=>!gone.has(m.id)),d.messages||[]);
     for(const id of gone){detailCache.delete(JSON.stringify([scope,id]));await safeCache(localCache.deleteBody(scope,id))}
    }
   }catch(err){console.warn('Gmail delta fallback to full list',err?.status||'network');cursor=''}
  }
  if(reset&&mailProvider==='gmail'&&!cursor){
   try{const d=await mailRequest('/mail/changes');cursor=d.cursor||''}catch(err){if(err.status!==404)throw err}
  }
 const data=await api('messages?maxResults=25&includeSpamTrash=true'+(!reset&&next?'&pageToken='+encodeURIComponent(next):''));
  if(!still(e,scope))return;
  const rows=(data.messages||[]).map(m=>({...m,from:m.from||'',subject:m.subject||''}));
  const merged=mergeRows(messages,rows), oldNext=next;
  const changed=JSON.stringify(merged)!==JSON.stringify(messages);
  messages=merged;listFailed=false;listFailureCode='';next=data.nextPageToken||'';
  const beforeMeta=messages;await fillMissingAttachmentMetadata(e,scope);if(!still(e,scope))return;
  if(changed||oldNext!==next||historyCursor!==cursor||beforeMeta!==messages)await safeCache(localCache.setList(scope,messages,next,cursor));
  historyCursor=cursor;
  if(!still(e,scope))return;
  lastListRefresh=Date.now();completed=true;
  void prefetchBodies(rows,e,scope);
  
 }catch(err){if(e===epoch){console.warn('Mail list unavailable',err.status||'network');listFailureCode=err.code||'';if(!messages.length)listFailed=true}}
 finally{if(e===epoch){busy=false;if(still(e,scope)&&completed&&!listFailed&&token&&profile){const u=mailOwner,p=mailProvider,a=profile,rows=[...messages],n=next,c=historyCursor,at=lastListRefresh;void unifiedDirectory.verify(u,p,a).then(ok=>{if(ok&&still(e,scope))return unifiedDirectory.noteActive(u,p,a,rows,n,c,at)}).catch(()=>{})}render();if(token&&profile)void registerBackground();if(pendingNotificationRef)void openPendingNotification()}}
}
function textPart(p){if(!p)return null;if(p.mimeType==='text/plain'&&p.body?.data&&!p.filename)return new TextDecoder().decode(Uint8Array.from(atob(p.body.data.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0)));for(const c of p.parts||[]){const s=textPart(c);if(s!==null)return s}return null}async function openMail(m, detailFilter=filter, notificationFull=null, notificationEmpty=false){
 const request=++detailVersion, owner=mailOwner, stamp=epoch;
 const scope=currentScope(),cacheKey=JSON.stringify([scope,m.id]),explicitCloudIntent=Boolean(readerCloudIntent?.scope===scope&&readerCloudIntent?.id===m.id);readerCloudIntent=null;
 if(!scope||window.GoldyAccount?.state?.()?.uid!==owner)return false;
 mailProfileActive=false;$('mailProfilePage').hidden=true;detailActive=m;
 const area=$('mailDetail'), listScroll=$('mailListScroll');
 if(!document.body.classList.contains('mail-reading'))savedScroll=listScroll.scrollTop; document.body.classList.add('mail-reading');
 area.hidden=false; $('mailWorkspace').hidden=true; $('nav').hidden=false;
 const back=btn(lang==='zh'?'‹ 返回':'‹ Back',closeDetail,'mail-detail-back');
 const renderFull=(full,loading=false,error=false)=>{
  const bodies=window.GoldyMailReading.bodies(full);
  const pre=renderMailBody(bodies,bodies.text);
  const hasBody=Boolean(pre.textContent.trim()||pre.querySelector('img,[data-mail-remote-image]'));
  const content=hasBody?(bodies.text||pre.textContent):'';
  const verifiedEmpty=notificationEmpty&&full===notificationFull&&!hasBody&&!loading&&!error;
  if(verifiedEmpty){pre.replaceChildren(el('p',lang==='zh'?'此邮件无正文。':'This message has no body.','muted'))}
  else if(!hasBody||loading||error){
    const code=error?.code;const failure=code==='qq_message_limit'?(lang==='zh'?'邮件原件超过当前读取大小限制。':'Message exceeds the current size limit.'):code==='qq_message_missing'?(lang==='zh'?'邮箱服务器中未找到该邮件。':'Message not found on server.'):code==='qq_mime_failed'?(lang==='zh'?'邮件格式解析失败，可稍后重试。':'Message parsing failed.'): (lang==='zh'?'暂未读取到完整正文。':'Full body unavailable.');const notice=el('p',loading?(lang==='zh'?'正在同步正文…':'Syncing message…'):failure,'muted');
    pre.replaceChildren(notice);
    if(m.snippet)pre.append(el('p',m.snippet));
    if(!loading&&!['qq_message_limit','qq_message_missing'].includes(code))pre.append(btn(lang==='zh'?'重新读取正文':'Retry',()=>{if(still(stamp,scope))void openMail(m,detailFilter)}));
  }
  // Render sanitized content; normal images are displayed and explicit hidden tracking pixels are skipped.
  const select=el('select');const o=el('option',t('none'));o.value='';select.append(o);
  for(const f of visibleFolders()){const opt=el('option',f.name);opt.value=f.id;select.append(opt)}
  select.value=meta(m).folder||'';select.onchange=()=>{state.meta[mk(m)]={...meta(m),folder:select.value};persist()};
  const actions=el('div',undefined,'mail-reading-actions'),category=el('label',t('move'),'mail-reading-category'),pair=el('div',undefined,'mail-reading-pair');category.append(select);actions.append(category,pair);
  if(window.GoldyMailDetailUI?.render){
   window.GoldyMailDetailUI.render(area,{
    m,full,bodies,bodyNode:pre,contentText:content,profile,lang,loading:loading||error,
    messages,folders:visibleFolders(),getFolders:()=>visibleFolders(),manageFolders:cb=>folderDialog(undefined,'new',cb),hiddenFolders,onFolderSelect:id=>{filter=id;detailFilter=id},initialFilter:detailFilter,
    preferenceScope:owner&&profile?encodeURIComponent(JSON.stringify([owner,mailExtrasProvider(),profile.trim().toLowerCase()])):'',
    getMeta:unreadMeta,
    updateMeta:(item,patch)=>{state.meta[mk(item)]={...meta(item),...patch};persist()},
    moveMail:(item,folderId)=>{if(!visibleFolders().some(f=>f.id===folderId))return;state.meta[mk(item)]={...meta(item),folder:folderId};persist()},
    addFolder:(name)=>{const n=String(name||'').trim();if(!n||state.folders.some(x=>x.name===n))return;state.folders.push({id:crypto.randomUUID(),name:n,ownerScope:currentScope()});persist()},
    deleteFolder:(id)=>{const sc=currentScope();const i=state.folders.findIndex(x=>x.id===id&&isFolderOwnedBy(x,sc));if(i<0)return;state.folders.splice(i,1);if(filter==='f:'+id)filter='all';for(const k of Object.keys(state.meta)){if(k.startsWith('['+JSON.stringify(mailOwner||'')+',')&&state.meta[k]?.folder===id)delete state.meta[k].folder}persist()},
    compose,closeDetail,onSelectMail:(item,scope)=>void openMail(item,scope),
    autoMailText,changeLanguage:language,explicitCloudIntent,translateOptions,requestCloudTranslation:(path,method,body)=>mailRequest(path,method,body,owner),isTranslationCurrent:()=>still(stamp,scope)&&detailVersion===request,isLocalTranslationEnabled:localTranslationEnabled,setLocalTranslationEnabled,requestVersion:request,getCurrentVersion:()=>detailVersion
   });
   if((hasBody||verifiedEmpty)&&!loading&&!error)markOpenedRead(m,stamp,scope,request);
   return;
  }
  const heading=el('h2',m.subject||'(无主题)');const date=Number(m.internalDate)?new Date(Number(m.internalDate)).toLocaleString():String(full.date||'');
  area.replaceChildren(back,heading,el('p',full.from||m.from||''),el('small',date),pre,actions);
  pair.append(btn(t('reply'),()=>compose({to:full.from||m.from||'',subject:'Re: '+m.subject})),
  btn(t('forward'),()=>compose({subject:'Fwd: '+m.subject,body:content})));
  if(full.attachments?.length&&true){for(const a of full.attachments)area.append(el('p',a.name+' · '+Math.ceil(a.size/1024)+' KB','muted'))}
  
  if((hasBody||verifiedEmpty)&&!loading&&!error)markOpenedRead(m,stamp,scope,request);
 };
 try{
  if(notificationFull&&request===detailVersion&&still(stamp,scope)&&(notificationEmpty||readableBody(notificationFull))){renderFull(notificationFull);return true}
  const cached=detailCache.get(cacheKey)||await safeCache(localCache.getBody(scope,m.id));
  if(request!==detailVersion||!still(stamp,scope))return false;
  if(cached&&readableBody(cached)){renderFull(cached);return true}
  renderFull(m,true);
  const full=await getFull(m,stamp,scope);
  if(request===detailVersion&&still(stamp,scope)){renderFull(full);return readableBody(full)}
 }catch(err){if(request===detailVersion&&still(stamp,scope))renderFull(m,false,err)}
 return false
}

// After SMTP acceptance, verify the authoritative Sent record once by the
// stable Message-ID. This is a read only; never re-submit the draft or SMTP.
let latestSentCheck=null;
async function verifyAcceptedSent(receipt,{scope,uid,stamp,provider,sendId}) {
 const marker={scope,uid,stamp,provider,sendId};latestSentCheck=marker;
 const active=()=>latestSentCheck===marker&&still(stamp,scope)&&mailOwner===uid&&mailProvider===provider;
 const pendingZh='邮件服务器已接受，尚未确认已发送记录，请勿重复发送。',pendingEn='Accepted; Sent record not yet confirmed. Do not resend.';
 const doneZh='邮件服务器已接受，已发送记录已确认（不代表最终送达）。',doneEn='Accepted by mail server; Sent record confirmed (not delivery).';
 if(!active())return;
 say(receipt.sentRecordConfirmed?doneZh:pendingZh,receipt.sentRecordConfirmed?doneEn:pendingEn);
 await load(true);
 if(receipt.sentRecordConfirmed||!active()||navigator.onLine===false)return;
 try {
  const root=provider==='gmail'?'/mail':'/mail/'+provider;
  const result=await mailRequest(root+'/send-status?verify=1&sendId='+encodeURIComponent(sendId),'GET',undefined,uid);
  if(!active()||result.status!=='accepted'||result.messageId!==receipt.messageId||result.sentRecordConfirmed!==true)return;
  await safeCache(localCache.setSendReceipt(scope,sendId,{...receipt,sentRecordConfirmed:true}));
  if(active()&&!composeActive&&[pendingZh,pendingEn].includes($('status').textContent))say(doneZh,doneEn);
 }catch{} // Preserve accepted / unconfirmed, never guess delivery or retry a send.
}
function closeCompose(){window.__goldySaveComposeDraft=null;composeActive=false;const cw=$('composeWorkspace');if(cw){cw.hidden=true;cw.replaceChildren();}document.body.classList.remove('compose-active');render();if(pendingNotificationRef&&!notificationOpening)void openPendingNotification();}
function compose(d={}){
 const cw=$('composeWorkspace');
 if(!cw)return;
 // Preserve the current editor before any compose entry replaces its DOM.
 if(composeActive&&window.__goldySaveComposeDraft){
  if(window.__goldySaveComposeDraft()===false)return;
  if(d.id)d=state.drafts.find(x=>x.id===d.id&&x.ownerScope===currentScope())||d;
 }
 if(detailActive)closeDetail();
 if($('mailWorkspace'))$('mailWorkspace').hidden=true;
 if($('attachmentWorkspace'))$('attachmentWorkspace').hidden=true;
 if($('aiWorkspace'))$('aiWorkspace').hidden=true;
 if($('mailGuideSettings'))$('mailGuideSettings').hidden=true;
 composeActive=true;
 document.body.classList.add('compose-active');
 cw.hidden=false;
 cw.replaceChildren();
 const zh=lang==='zh', L=(a,b)=>zh?a:b;
 const originScope=d.ownerScope||currentScope();
 const draftId=d.id||crypto.randomUUID();
 const originUid=mailOwner,originFrom=profile,originEpoch=epoch,originProvider=mailProvider;
 let sending=false, uncertain=Boolean(d.sendUncertain), retryTarget=null;
 const files=new Map();
 let attached=Array.isArray(d.attachments)?d.attachments.map(a=>({...a,ownerScope:a.ownerScope||originScope,readState:validDraftAttachment(a)||a.stored?'reading':'failed'})):[];
 const exitEditor=()=>{if(!sending&&!attached.some(a=>a.readState==='reading')&&saveComposeDraft())closeCompose();};
 let showCcBcc=Boolean(d.cc||d.bcc);

 // Top Row 1 (fixed)
 const topBar=el('div',undefined,'gmc-topbar');
 const backBtn=btn('‹ '+L('返回','Back'),exitEditor,'gmc-icon-btn');
 const titleEl=el('strong',L('写邮件','Compose'),'gmc-title');
 const topActions=el('div',undefined,'gmc-top-actions');
 const sendBtn=btn(L('发送','Send'),async()=>{
  if(!toInput.value.trim()){say('请填写收件人邮箱地址。','Please enter a recipient address.');toInput.focus();return;}
  if(sending||(!uncertain&&attached.some(a=>a.readState!=='ready')))return;
  if(uncertain){
   try{const root=mailProvider==='gmail'?'/mail':'/mail/'+mailProvider;
    let status=await mailRequest(root+'/send-status?sendId='+encodeURIComponent(draftId),'GET',undefined,originUid);
    if(status.status!=='accepted'&&currentScope()===originScope)status=await mailRequest(root+'/send-status?verify=1&sendId='+encodeURIComponent(draftId),'GET',undefined,originUid);
    if(currentScope()!==originScope)return;
    if(status.status==='accepted'){await safeCache(localCache.setSendReceipt(originScope,draftId,status));state.drafts=state.drafts.filter(x=>x.id!==draftId||x.ownerScope!==originScope);persist();if(currentScope()===originScope){closeCompose();void load(true);}say('已受理，请勿重复发送。','Already accepted; do not resend.');}
    else if(['qq','ali'].includes(originProvider)&&currentScope()===originScope&&mailOwner===originUid&&mailProvider===originProvider&&epoch===originEpoch&&window.__goldySaveComposeDraft===saveComposeDraft&&status.messageId===('<'+draftId.toLowerCase()+'@'+originFrom.split('@')[1].toLowerCase()+'>')&&status.retryable===true&&status.sentRecordConfirmed===false&&['preparing','preflight_retryable'].includes(status.status)){uncertain=false;if(!saveComposeDraft()){uncertain=true;drawAtts();return;}say('确认尚未发送，可使用同一草稿再次点击发送。','Confirmed not sent. Click Send again with the same draft.');lockEditor(false);drawAtts();}
    else if(status.sentRecordConfirmed)say('已通过邮件 ID 查到已发送记录；请勿重复发送。','Sent record found by message ID; do not resend.');else say('发送结果仍未确认，禁止重复发送。','Send outcome unknown; duplicate send blocked.');
   }catch{say('发送结果暂无法查询，请勿重发。','Status unavailable; do not resend.');}return;
  }
  uncertain=true;
  if(!saveComposeDraft()){uncertain=false;return;}
  sending=true;drawAtts();lockEditor(true);
  try{
   const sent=await sendViaGoldy({to:toInput.value.trim(),cc:ccInput.value.trim(),bcc:bccInput.value.trim(),subject:subInput.value.trim(),text:bodyInput.value,attachments:attached,sendId:draftId,expectedScope:originScope,expectedUid:originUid,expectedFrom:originFrom,onProgress:n=>{uploadStatus.hidden=false;uploadStatus.textContent=n===100?L('网络传输完成，等待邮箱服务器确认…','Upload complete; waiting for mail server…'):L('网络上传邮件 ','Uploading message ')+(n===null?'…':n+'%');}});
   await safeCache(localCache.setSendReceipt(originScope,draftId,sent));
   state.drafts=state.drafts.filter(x=>x.id!==draftId||x.ownerScope!==originScope);persist();
   if(still(originEpoch,originScope)){closeCompose();void verifyAcceptedSent(sent,{scope:originScope,uid:originUid,stamp:originEpoch,provider:originProvider,sendId:draftId});}
  }catch(err){
   uncertain=err.code==='send_uncertain';saveComposeDraft();
   uploadStatus.hidden=false;uploadStatus.textContent=err.message;say(err.message,err.message);
   if(err.code==='send_scope_required'&&currentScope()===originScope&&confirm(L('保留当前草稿，为同一 Gmail 邮箱追加发送授权？','Keep draft and authorize sending from the same Gmail account?'))){
    try{const r=await mailRequest('/mail/oauth/send-start','POST',{expectedFrom:originFrom},originUid);if(currentScope()===originScope&&saveComposeDraft()&&r.authorization_url)location.assign(r.authorization_url);}catch(e){say(e.message,e.message);}
   }
  }finally{sending=false;lockEditor(false);drawAtts();}

 },'gmc-send-btn');
 topActions.append(sendBtn);
 topBar.append(backBtn,titleEl,topActions);

 // Top Row 2 (fixed quick tools)
 const topTools=el('div',undefined,'gmc-subbar');
 const ccToggle=btn(L('抄送/密送','Cc/Bcc'),()=>{showCcBcc=!showCcBcc;ccWrap.hidden=!showCcBcc;bccWrap.hidden=!showCcBcc;},'gmc-chip');
 const fileInput=el('input');fileInput.type='file';fileInput.multiple=true;fileInput.hidden=true;
 const attachBtn=btn(L('📎 附件','📎 Attach'),()=>{if(!sending){retryTarget=null;fileInput.click();}},'gmc-chip');
 const saveDraftBtn=btn(L('存草稿','Save Draft'),()=>{
  if(sending)return;const keptAtt=attached.filter(a=>a.readState==='ready'&&a.stored).map(draftAttachmentRef);
  const item={id:draftId,ownerScope:originScope,to:toInput.value,cc:ccInput.value,bcc:bccInput.value,subject:subInput.value,body:bodyInput.value,attachments:attached.map(a=>({...((a.stored)?draftAttachmentRef(a):a),ownerScope:a.ownerScope||originScope})),sendUncertain:uncertain};
  state.drafts=state.drafts.filter(x=>x.id!==draftId||x.ownerScope!==originScope).concat(item);
  for(const f of keptAtt){if(!state.attachments?.some(x=>x.id===f.id&&x.ownerScope===originScope))state.attachments=(state.attachments||[]).concat({...f});}
  if(persist()){say('已存入草稿箱（含附件内容）。','Saved to drafts with attachments.');}
  else{say('草稿已保留在当前会话（附件较大时可能超出浏览器本地存储上限）。','Draft kept in session (large attachments may exceed local storage).');}
 },'gmc-chip');
 const discardBtn=btn(L('丢弃','Discard'),()=>{
  if(sending)return;state.drafts=state.drafts.filter(x=>x.id!==draftId||x.ownerScope!==originScope);persist();closeCompose();
 },'gmc-chip is-danger');
 topTools.append(ccToggle,attachBtn,saveDraftBtn,discardBtn,fileInput);

 // Middle Scrollable Gmail-like Editor
 const scroll=el('div',undefined,'gmc-scroll');
 const makeField=(lbl,input)=>{const r=el('div',undefined,'gmc-field');r.append(el('span',lbl,'gmc-label'),input);return r;};
 const toInput=el('input');toInput.type='email';toInput.multiple=true;toInput.placeholder=L('输入收件人邮箱…','Recipient email…');toInput.value=d.to||'';
 const ccInput=el('input');ccInput.type='email';ccInput.placeholder=L('抄送邮箱…','Cc email…');ccInput.value=d.cc||'';
 const bccInput=el('input');bccInput.type='email';bccInput.placeholder=L('密送邮箱…','Bcc email…');bccInput.value=d.bcc||'';
 const subInput=el('input');subInput.type='text';subInput.placeholder=L('主题','Subject');subInput.value=d.subject||'';
 const bodyInput=el('textarea');bodyInput.className='gmc-body';bodyInput.placeholder=L('撰写邮件正文…','Compose email…');bodyInput.value=d.body||'';

 const ccWrap=makeField(L('抄送','Cc'),ccInput);ccWrap.hidden=!showCcBcc;
 const bccWrap=makeField(L('密送','Bcc'),bccInput);bccWrap.hidden=!showCcBcc;
 const attBar=el('div',undefined,'gmc-att-list'),uploadStatus=el('div',undefined,'gmc-upload-status');
 uploadStatus.hidden=true;uploadStatus.setAttribute('role','status');
 function lockEditor(on){for(const n of [toInput,ccInput,bccInput,subInput,bodyInput,attachBtn,saveDraftBtn,discardBtn])n.disabled=on;}
 function drawAtts(){
  attBar.replaceChildren();attBar.hidden=!attached.length;
  sendBtn.textContent=uncertain?L('查询发送结果','Check send status'):L('发送','Send');
  sendBtn.disabled=sending||(!uncertain&&attached.some(a=>a.readState!=='ready'));
  attached.forEach(a=>{
   const chip=el('div',undefined,'gmc-att-chip');
   const stateLabel=a.readState==='ready'?L('本地读取成功，待发送','Read locally; ready to send'):a.readState==='reading'?L('本地读取 ','Reading locally ')+(a.readProgress??0)+'%':L('读取失败：','Read failed: ')+(a.readError||L('请重试或重新选择文件','Retry or reselect file'));
   chip.append(el('span',a.name+' · '+a.size+' B','gmc-att-name'),el('small',stateLabel,'gmc-att-state'));
   if(a.readState==='reading'){const bar=el('progress');bar.max=100;bar.value=a.readProgress||0;chip.append(bar);}
   if(a.readState==='failed'){const b=btn(L('重试','Retry'),()=>{if(sending)return;const f=files.get(a.id);if(f)readFile(a,f);else{retryTarget=a;fileInput.click();}},'gmc-att-rm');b.disabled=sending;chip.append(b);}
   const rm=btn('×',()=>{if(sending)return;attached=attached.filter(x=>x!==a);files.delete(a.id);drawAtts();saveComposeDraft();},'gmc-att-rm');rm.disabled=sending;chip.append(rm);attBar.append(chip);
  });
 }
 function readFile(a,f){
  if(currentScope()!==originScope||sending)return;
  const active=()=>attached.includes(a)&&window.__goldySaveComposeDraft===saveComposeDraft;
  const fail=msg=>{if(!active())return;a.readState='failed';a.readError=msg;delete a.contentBase64;drawAtts();saveComposeDraft();};
  if(attached.length>20||attached.reduce((n,x)=>n+x.size,0)>ATTACH_LIMIT){fail(L('本地草稿附件总量上限 10 MiB，最多 20 个','Local draft maximum 10 MiB total and 20 files'));return;}
  a.readState='reading';a.readProgress=0;delete a.readError;delete a.contentBase64;delete a.stored;drawAtts();
  const r=new FileReader();
  r.onprogress=e=>{if(active()&&e.lengthComputable){a.readProgress=Math.round(e.loaded/e.total*100);drawAtts();}};
  r.onerror=r.onabort=()=>fail(L('文件读取失败','File read failed'));
  r.onload=async()=>{const data=String(r.result||'');a.contentBase64=data.slice(data.indexOf(',')+1);if(!data.startsWith('data:')||!validDraftAttachment(a)){fail(L('文件内容不完整','Incomplete file'));return;}try{await storeDraftAttachment(originScope,a);a.stored=true;}catch{if(active())fail(L('附件本地保存失败，请重试','Attachment storage failed; retry'));return;}if(!active()){const saved=state.drafts.find(x=>x.id===draftId&&x.ownerScope===originScope)?.attachments?.find(x=>x.id===a.id);if(saved){saved.stored=true;saved.readState='ready';delete saved.contentBase64;persist();}return;}a.readState='ready';a.readProgress=100;drawAtts();saveComposeDraft();};
  try{r.readAsDataURL(f)}catch{fail(L('文件读取失败','File read failed'))}
 }
 fileInput.onchange=()=>{
  const selected=Array.from(fileInput.files||[]);fileInput.value='';
  if(sending||currentScope()!==originScope)return;
  if(retryTarget){const a=retryTarget;retryTarget=null;const f=selected.find(x=>x.name===a.name&&x.size===a.size);if(f){files.set(a.id,f);readFile(a,f);}else say(L('请选择同名同大小文件','Select the same filename and size'),L('请选择同名同大小文件','Select the same filename and size'));return;}
  for(const f of selected){const a={id:crypto.randomUUID(),ownerScope:originScope,name:f.name,size:f.size,type:f.type,readState:'reading',readProgress:0};attached.push(a);files.set(a.id,f);readFile(a,f);}
  drawAtts();saveComposeDraft();
 };
 drawAtts();
 scroll.append(makeField(L('发件人','From'),el('span',profile||L('当前邮箱','My mailbox'),'gmc-from-val')),makeField(L('收件人','To'),toInput),ccWrap,bccWrap,makeField(L('主题','Subject'),subInput),attBar,uploadStatus,bodyInput);

 // Bottom utility bar (fixed row above #nav, aligned flush)
 const botBar=el('div',undefined,'gmc-botbar');
 botBar.append(
  btn(L('📎 添加附件','📎 Attach'),()=>{if(!sending){retryTarget=null;fileInput.click();}},'gmc-chip'),
  btn(L('保存草稿','Save Draft'),()=>saveDraftBtn.click(),'gmc-chip'),
  btn(L('清空正文','Clear'),()=>{if(!sending&&bodyInput.value&&confirm(L('清空正文内容？','Clear body text?')))bodyInput.value='';},'gmc-chip'),
  btn(L('关闭','Close'),exitEditor,'gmc-chip')
 );

 const saveComposeDraft=()=>{
  const hasAny=Boolean(toInput.value.trim()||ccInput.value.trim()||bccInput.value.trim()||subInput.value.trim()||bodyInput.value.trim()||attached.length);
  if(!hasAny)return true;
  const item={id:draftId,ownerScope:originScope,to:toInput.value,cc:ccInput.value,bcc:bccInput.value,subject:subInput.value,body:bodyInput.value,attachments:attached.map(a=>({...((a.stored)?draftAttachmentRef(a):a),ownerScope:a.ownerScope||originScope})),sendUncertain:uncertain};
  state.drafts=state.drafts.filter(x=>x.id!==draftId||x.ownerScope!==originScope).concat(item);return persist();
 };
 window.__goldySaveComposeDraft=saveComposeDraft;
 for(const a of attached.filter(a=>a.readState==='reading'))void (async()=>{
  try{a.id ||= crypto.randomUUID();if(!validDraftAttachment(a)){a.contentBase64=await localCache.getDraftAttachment(originScope,a.id);}if(!validDraftAttachment(a))throw Error('Missing attachment');
   if(!a.stored){await storeDraftAttachment(originScope,a);a.stored=true;}a.readState='ready';
  }catch{a.readState='failed';a.readError=L('附件未能恢复，请重新选择','Attachment unavailable; reselect');}
  if(window.__goldySaveComposeDraft===saveComposeDraft){drawAtts();saveComposeDraft();}
 })();
 const cmpFolders=el('section',undefined,'gmd-folder-bar goldy-shared-folders mail-sync-folders');
 window.GoldyMailDetailUI?.renderFolderBar?.(cmpFolders,{lang,messages,folders:visibleFolders(),getMeta:unreadMeta,active:filter,hiddenFolders:()=>[],
  select:id=>{if(sending||!saveComposeDraft())return;filter=id;mailMark='';closeCompose();},manage:()=>folderDialog(),drop:(id,mailId)=>{const m=messages.find(x=>x.id===mailId);if(m)moveMail(m,id);}});
 const cmpTop=el('div',undefined,'gmd-top-bar goldy-shared-topbar');
 window.GoldyMailDetailUI?.renderTopBar?.(cmpTop,sharedBarHandlers({onBack:exitEditor,onLeave:exitEditor}));
 const cmpUtil=el('div',undefined,'gmd-util-bar goldy-shared-utilbar');
 window.GoldyMailDetailUI?.renderUtilBar?.(cmpUtil,sharedBarHandlers({onLeave:exitEditor}));
 topTools.append(sendBtn);
 cw.append(cmpTop,cmpFolders,topTools,scroll,cmpUtil);
}
async function connect(){
 if(!mailboxEnabled)return;
 bindingView=true;
 if(busy){say('正在检查邮箱绑定，请稍候。','Checking mailbox connection.');return}
 const bindButton=$('bindGmail'),hint=$('bindHint');
 // Show a response immediately on the same visible page, even before Firebase is ready.
 if(hint)hint.textContent=lang==='zh'?'正在检查 Goldy Account 登录状态…':'Checking Goldy Account sign-in…';
 bindButton?.setAttribute('aria-busy','true');
 busy=true;render();
 try{
  if(!window.GoldyAccount?.whenReady){
   throw Error('统一账号组件尚未加载。请刷新页面再试。');
  }
  const account=await window.GoldyAccount.whenReady();
  if(!account?.ready)throw Error('Goldy Account 初始化失败，请刷新页面重试。');
  if(!account.user){
   busy=false;render();
   say('请先登录 Goldy Account，然后再点击 Gmail 绑定。','Sign in to Goldy Account before connecting Gmail.');
   window.GoldyOnboarding?.openAccount?.();
   return;
  }
  if(!account.user.emailVerified){
   busy=false;render();
   say('请先完成 Goldy Account 邮箱验证。','Please verify your Goldy Account email.');
   window.GoldyOnboarding?.openAccount?.();
   return;
  }
  if(mailProvider!=='gmail'&&bindingVerified){
   const existing=await mailRequest('/mail/oauth/status','POST',undefined,account.user.uid);
   if(existing.status==='active'&&existing.email){if(await activateBinding(account.user.uid,'gmail',existing.email)){busy=false;await load(true);return}throw Error('Account changed');}
  }
  say('正在向 Gmail 绑定服务申请授权…','Requesting Gmail authorization…');
  const result=await mailRequest('/mail/oauth/start','POST');
  if(!/^https:\/\/accounts\.google\.com\//.test(result.authorization_url||''))throw Error('授权地址无效');
  say('正在前往 Google 授权页面…','Opening Google authorization…');
  window.location.assign(result.authorization_url);
 }catch(err){
  busy=false;render();
  const message=err?.status===503?(lang==='zh'?'Gmail 授权服务未就绪，请稍后重试。':'Gmail authorization is not configured yet.'):String(err?.message||'未知错误');
  say('绑定未完成：'+message,'Connection failed: '+message);
 }finally{bindButton?.removeAttribute('aria-busy')}
}
let restoring=false;
async function restoreMailbox(){
 if(restoring||busy||bindingVerified||manualBindingView||notificationOpening)return;
 if(!window.GoldyAccount?.whenReady)return;
 restoring=true;
 try{
  const account=await window.GoldyAccount.whenReady();
  if(!account?.ready||!account.user?.emailVerified)return;
  const result=await mailRequest('/mail/oauth/status','POST');
  if(manualBindingView||notificationOpening||bindingVerified||window.GoldyAccount?.state?.()?.uid!==account.user.uid)return;
  if(result.status==='active'&&result.email){
   if(await activateBinding(account.user.uid,'gmail',result.email))await load(true);
   if(new URLSearchParams(location.search).get('mail')==='linked')say('邮箱已成功绑定。','Mailbox linked successfully.');
  }else if(['missing','revoked'].includes(result.status)&&mailProvider==='gmail'&&profile&&mailOwner===account.user.uid){
   await safeCache(localCache.clearBinding(mailOwner));resetMailbox();
  }else if(new URLSearchParams(location.search).get('mail')==='linked'){
   bindingView=true;render();say('授权已返回，但绑定尚未生效。请重试。','Authorization returned but the mailbox is not linked.');
  }
  const reason=new URLSearchParams(location.search).get('reason');
  if(new URLSearchParams(location.search).get('mail')==='error'){
   bindingView=true;render();say('绑定失败：'+(reason||'请重新授权'),'Connection failed: '+(reason||'Retry authorization'));
  }
  if(new URLSearchParams(location.search).has('mail')){const url=new URL(location.href);url.searchParams.delete('mail');url.searchParams.delete('reason');history.replaceState(null,'',url.href)}
 }catch(err){console.warn('Mail status unavailable',err.status||'network')}
 finally{restoring=false}
}
$('skipBinding').onclick=()=>{manualBindingView=false;bindingView=false;filter='inbox';render()};$('reopenBinding').onclick=()=>{manualBindingView=true;bindingView=true;render()};$('bindGmail').onclick=()=>connect(); $('bindOutlook').onclick=()=>{$('bindHint').textContent=lang==='zh'?'Outlook 授权接口尚未接入。':'Outlook is not available yet.'}; $('bindOther').onclick=()=>{$('bindHint').textContent=lang==='zh'?'其他邮箱授权接口尚未接入。':'Other providers are not available yet.'}; $('clientId').value=state.clientId;$('saveConfig').onclick=()=>{state.clientId=$('clientId').value.trim();if(persist())say('已保存客户端 ID。','Client ID saved.')};$('connect').onclick=connect;$('disconnect').onclick=disconnect;$('refresh').onclick=()=>unifiedListView()?void refreshUnified(true):load(true);$('more').onclick=()=>unifiedListView()?void refreshUnified(true,true):load(false);let searchDelay;$('search').oninput=()=>{clearTimeout(searchDelay);searchDelay=setTimeout(render,100)};if($('newFolder'))$('newFolder').onclick=()=>folderDialog();$('quickOrganize').onclick=quickOrganize;$('autoOrganize').onclick=autoOrganize;$('sortTime').onclick=()=>{if(sort==='time'&&!mailMark)ascending=!ascending;sort='time';mailMark='';if(filter==='fav'||filter==='star')filter='all';render()};
function toggleMailMark(mark){if(filter==='fav'||filter==='star'||filter==='draft')filter='all';mailMark=mailMark===mark?'':mark;render()}
$('attachmentPicker').onchange=e=>{for(const f of e.target.files||[])state.attachments=(state.attachments||[]).concat({id:crypto.randomUUID(),name:f.name,size:f.size,type:f.type});persist();e.target.value='';renderAttachments()};$('clearAttachments').onclick=()=>{if(confirm(lang==='zh'?'清空当前账号附件记录？':'Clear current account attachment records?')){state.attachments=(state.attachments||[]).filter(x=>!x.ownerScope||x.ownerScope!==currentScope());persist();renderAttachments()}};$('language').onclick=()=>language(lang==='zh'?'en':'zh');$('nav').onclick=e=>{const b=e.target.closest('[data-route]');if(!b)return;mailNavigation++;mailConsentPending?.settle(false);mailProfileActive=false;$('mailProfilePage').hidden=true;if(pendingMailView){pendingMailView='';mailViewHandoff=null;try{const u=new URL(location.href);u.searchParams.delete('view');history.replaceState(history.state,'',u.href)}catch{}}if(b.dataset.route==='ai'){mailSurface('gem');return}if(b.dataset.route==='compose'){compose();return}mailMark='';$('nav').querySelectorAll('button').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page');if(composeActive){try{window.__goldySaveComposeDraft?.()}catch{}window.__goldySaveComposeDraft=null;composeActive=false;const cw=$('composeWorkspace');if(cw){cw.hidden=true;cw.replaceChildren();}document.body.classList.remove('compose-active');}if(detailActive)closeDetail();filter=b.dataset.route==='inbox'?'inbox':b.dataset.route==='sent'?'sent':b.dataset.route==='draft'?'draft':b.dataset.route==='favorites'?'fav':b.dataset.route==='attachments'?'attachments':b.dataset.route==='ai'?'ai':'inbox';render()};language(lang);
function mergeRows(previous,incoming){const map=new Map(previous.map(m=>[m.id,m]));for(const m of incoming){const old=map.get(m.id);map.set(m.id,old?.attachmentMetadataVersion===1&&m.attachmentMetadataVersion!==1?{...m,attachmentMetadataVersion:1,hasAttachments:old.hasAttachments,attachments:old.attachments,inlineAttachments:old.inlineAttachments}:m);}return [...map.values()]}
function closeDetail(){mailConsentPending?.settle(false);detailVersion++;detailActive=null;window.GoldyMailDetailUI?.clear?.();document.body.classList.remove('mail-reading');$('mailDetail').hidden=true;$('mailDetail').replaceChildren();render();$('mailListScroll').scrollTop=savedScroll;window.scrollTo(0,0);void prefetchBodies([],epoch,currentScope())}
function syncHeader(){
 const hdr=document.querySelector('header #goldy-onboarding'),brand=hdr?.querySelector('.goldy-header-brand'),logo=hdr?.querySelector('.goldy-header-logo');
 if(!brand||!logo)return;
 let address=hdr.querySelector('.mail-header-address');
 if(!address){address=btn('',mailboxPicker,'mail-header-address');brand.insertAdjacentElement('afterend',address)}
 address.textContent=profile?(profile):t('connect');address.title=address.textContent;
 // Keep the shared brand and its grid cell unchanged: address is an absolutely positioned sibling.
 brand.classList.add('mail-brand-with-address');
 $('reopenBinding').style.setProperty('display','none','important');paintNotificationStatus();
 if(!logo.dataset.mailAvatar){logo.dataset.mailAvatar='yes';logo.dataset.mailOriginal=logo.getAttribute('src')}logo.tabIndex=0;logo.setAttribute('role','button');logo.onclick=mailboxPicker;logo.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();mailboxPicker()}};
 logo.setAttribute('aria-label',lang==='zh'?'切换邮箱':'Switch mailbox');
 logo.title=lang==='zh'?'切换邮箱':'Switch mailbox';
 let src=logo.dataset.mailOriginal;
 try{if(mailOwner)src=localStorage.getItem('goldy.mail.avatar.'+mailOwner)||src}catch{}
 if(logo.getAttribute('src')!==src)logo.src=src;
}
function chooseAvatar(){
 if(!mailOwner){window.GoldyOnboarding?.openAccount?.();return}
 const owner=mailOwner, file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';
 dialog(el('h2',lang==='zh'?'更换头像':'Change avatar'),file,btn(lang==='zh'?'恢复默认头像':'Restore default',()=>{try{localStorage.removeItem('goldy.mail.avatar.'+owner)}catch{}close();syncHeader()}));
 file.onchange=async()=>{const f=file.files?.[0];if(!f||f.size>5000000||!['image/png','image/jpeg','image/webp'].includes(f.type))return;
 try{const image=await createImageBitmap(f);if(mailOwner!==owner)return;const c=el('canvas');c.width=c.height=144;const side=Math.min(image.width,image.height);c.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,144,144);image.close();localStorage.setItem('goldy.mail.avatar.'+owner,c.toDataURL('image/jpeg',.88));close();syncHeader()}catch{}}
}
function moveMail(m,id){if(!mailRowCurrent(m)||mailRowScope(m)!==currentScope()||!visibleFolders().some(f=>f.id===id))return;const previous=meta(m).folder||'';update(m,{folder:id});const notice=el('div',undefined,'mail-undo');notice.append(el('span',lang==='zh'?'已归类':'Moved'),btn(lang==='zh'?'撤销':'Undo',()=>{update(m,{folder:previous});notice.remove()}));document.body.append(notice);setTimeout(()=>notice.remove(),5000)}
function attachTouchDrag(button,m){
 let timer,active=false,x=0,y=0,target=null,lastX=0,lastY=0,frame=0,ghost=null;
 function hit(){const rail=$('categoryStrip').querySelector('.gmd-middle-scroll')||$('categoryStrip'),r=rail.getBoundingClientRect();if(lastY>=r.top&&lastY<=r.bottom){if(lastX<r.left+24)rail.scrollLeft-=7;else if(lastX>r.right-24)rail.scrollLeft+=7}
 const next=document.elementFromPoint(lastX,lastY)?.closest('[data-mail-folder]');if(next!==target){target?.classList.remove('drive-drop-target');target=next;target?.classList.add('drive-drop-target')}if(ghost){ghost.style.left=Math.max(0,Math.min(innerWidth-150,lastX-75))+'px';ghost.style.top=Math.max(0,lastY-55)+'px'}if(active)frame=requestAnimationFrame(hit)}
 function stop(drop){clearTimeout(timer);cancelAnimationFrame(frame);if(!active)return;active=false;ghost?.remove();ghost=null;button.classList.remove('mail-dragging');target?.classList.remove('drive-drop-target');const id=target?.dataset.mailFolder;target=null;button.dataset.skipTap='1';setTimeout(()=>delete button.dataset.skipTap,500);if(drop&&id)moveMail(m,id)}
 button.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;const t=e.touches[0];x=lastX=t.clientX;y=lastY=t.clientY;timer=setTimeout(()=>{active=true;button.classList.add('mail-dragging');ghost=el('div',m.subject||'','mail-drag-ghost');document.body.append(ghost);frame=requestAnimationFrame(hit)},450)},{passive:true});
 button.addEventListener('touchmove',e=>{const t=e.touches[0];if(!t)return;lastX=t.clientX;lastY=t.clientY;if(!active&&Math.hypot(lastX-x,lastY-y)>10)clearTimeout(timer);if(active&&e.cancelable)e.preventDefault()},{passive:false});
 button.addEventListener('touchend',e=>{if(active&&e.cancelable)e.preventDefault();stop(true)});button.addEventListener('touchcancel',()=>stop(false));button.addEventListener('contextmenu',e=>e.preventDefault());
 button.addEventListener('click',e=>{if(button.dataset.skipTap){e.stopImmediatePropagation();e.preventDefault()}},true);
}
document.addEventListener('goldy:chrome-ready',()=>{syncHeader();void syncMailbox()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void syncMailbox()});
window.addEventListener('online',()=>void syncMailbox());
window.addEventListener('goldy:account-state',()=>{
 const user=window.GoldyAccount?.state?.();
 if(mailOwner&&document.body.dataset.goldyAccountState!=='restoring'&&document.body.dataset.goldyAccountState!=='error'&&user?.uid!==mailOwner){
  resetMailbox();mailOwner='';window.GoldyMailExtras?.clear();void window.GoldyMailExtras?.clearDevicePush();render();
 }
 void syncMailbox();
});
setInterval(()=>void syncMailbox(),300000);
setTimeout(()=>void syncMailbox(),1500);

function maybeMailGuide(uid){
 if(bindingView||detailActive||$('dialog').open||!$('mailWorkspace')||$('mailWorkspace').hidden)return;
 const common=document.getElementById('goldy-coachmark');if(common&&!common.hidden)return;
 const key='goldy.mail.guide.count.'+uid,session='goldy.mail.guide.session.'+uid;
 try{if(sessionStorage.getItem(session))return;const count=Number(localStorage.getItem(key)||0);if(count>=2)return;sessionStorage.setItem(session,'1');localStorage.setItem(key,String(count+1));showMailGuide()}catch{}
}
function showMailGuide(){
 const steps=[['.mail-header-address','切换邮箱','Switch mailbox','点击头像或邮箱地址切换、绑定或管理邮箱。','Tap the avatar or mailbox address to switch, connect, or manage mailboxes.'],['#categoryStrip .gmd-strip-card:last-child','新建分类','New category','创建自己的邮件文件夹。','Create your own folders.'],['#categoryStrip','拖拽归类','Drag to categorize','手机长按邮件标题，拖入上方已创建的分类；电脑直接拖动。','Touch and hold a message title, then drag it into a category; on desktop, drag directly.'],['#list','邮件阅读','Read messages','点击邮件打开全页阅读；星星和爱心仍可单独操作。','Tap a message for full-page reading; stars and hearts remain independent.'],['#quickOrganize','邮件整理','Organize','使用极速整理和自动整理。','Use quick organize and auto organize.']];
 let index=0,highlight=null;const panel=el('div',undefined,'mail-guide-panel');panel.setAttribute('role','dialog');
 const finish=()=>{highlight?.classList.remove('mail-guide-highlight');panel.remove()};
 const paint=()=>{highlight?.classList.remove('mail-guide-highlight');const step=steps[index];highlight=document.querySelector(step[0]);highlight?.classList.add('mail-guide-highlight');panel.replaceChildren(el('strong',step[lang==='zh'?1:2]),el('p',step[lang==='zh'?3:4]),el('small',(index+1)+' / '+steps.length),btn(lang==='zh'?'跳过':'Skip',finish),btn(lang==='zh'?'上一步':'Previous',()=>{if(index>0){index--;paint()}}),btn(index===steps.length-1?(lang==='zh'?'完成':'Done'):(lang==='zh'?'下一步':'Next'),()=>{if(++index===steps.length)finish();else paint()}));panel.querySelectorAll('button')[1].disabled=index===0};
 document.body.append(panel);paint();
}
if($('mailGuideReplay'))$('mailGuideReplay').onclick=()=>{filter='inbox';$('nav').querySelectorAll('button').forEach(b=>b.toggleAttribute('aria-current',b.dataset.route==='inbox'));$('nav').querySelector('[data-route=inbox]').setAttribute('aria-current','page');render();showMailGuide()};

function renderMailBody(full,content){
 return window.GoldyMailReading.renderBody(full,content,lang);
}

// Background registration uses the verified account, never exposes stored credentials.
let backgroundAttempt='',backgroundBusy=false;
function mailExtrasProvider(){return smtpProvider(mailProvider)?mailProvider:'gmail'}
function extrasScope(){return mailOwner+'|'+profile+'|'+mailExtrasProvider()}
function localTranslationKey(){return 'goldy.mail.translation.localMode.'+(mailOwner||'local')}
function localTranslationEnabled(){try{return localStorage.getItem(localTranslationKey())==='yes'}catch{return false}}
function setLocalTranslationEnabled(on){try{if(on){localStorage.setItem(localTranslationKey(),'yes')}else{localStorage.removeItem(localTranslationKey());window.GoldyMailExtras?.clear?.()}return true}catch{return false}}
function translateOptions(){return {scope:extrasScope()||'local'}}
async function registerBackground(){
 const key=extrasScope();if(!mailOwner||!profile||backgroundBusy||backgroundAttempt===key||!window.GoldyMailExtras)return;
 backgroundBusy=true;
 try{await window.GoldyMailExtras.register(mailRequest,mailExtrasProvider(),lang);if(extrasScope()===key)backgroundAttempt=key}catch{}finally{backgroundBusy=false}
}
const mailTranslations=new Map();let titleQueue=Promise.resolve(),readerCloudIntent=null,mailConsentPending=null;
function translateTitle(button,m){
 if(!window.GoldyMailExtras||!mailOwner)return;
 const target=lang,scope=extrasScope(),original=m.subject||'',explicit=Boolean(titleRenderIntent?.uid===mailOwner&&titleRenderIntent.lang===target);
 titleQueue=titleQueue.catch(()=>{}).then(async()=>{
  if(!button.isConnected||extrasScope()!==scope||lang!==target)return;
  const r=await autoMailText(original,target,{scope:mailRowScope(m),cloudIntent:explicit,request:(...args)=>mailRequest(...args,mailOwner),isCurrent:()=>button.isConnected&&!mailProfileActive&&!detailActive&&!composeActive&&!$('mailWorkspace').hidden&&mailRowCurrent(m)&&lang===target});
  if(r.translated&&button.isConnected&&extrasScope()===scope&&lang===target&&button.querySelector('.mail-row-subject')){button.querySelector('.mail-row-subject').textContent=r.text;button.title=original}
 }).catch(()=>{});
}
async function translateDetail(area,heading,body,full,m,version){
 if(!window.GoldyMailExtras||!mailOwner)return;
 const target=lang,scope=extrasScope(),originalTitle=heading.textContent,originalBody=body.textContent;
 const control=btn(target==='zh'?'查看原文':'View original',()=>{},'mail-translation-toggle');control.hidden=true;heading.after(control);
 try{
  const opts=translateOptions(),[title,content]=await Promise.all([window.GoldyMailExtras.translate(originalTitle,target,opts),window.GoldyMailExtras.translate(originalBody,target,opts)]);
  if(detailVersion!==version||extrasScope()!==scope||lang!==target||!heading.isConnected)return;
  if(!title.translated&&!content.translated){
   if(title.unavailable||content.unavailable){const rsn=content.reason||title.reason||'';const hint=el('small',target==='zh'?('翻译暂不可用'+(rsn==='private_translation_local_unavailable'?'（设备不支持本地翻译，隐私保护已阻止云端发送）':'')+'，已保留原文。'):('Translation unavailable'+(rsn==='private_translation_local_unavailable'?' (on-device translation unavailable; cloud transfer blocked)':'')),'muted');heading.after(hint)}return;
  }
  const translated=window.GoldyMailReading.linkText(el('div',undefined,'mail-translated-body'),content.text);let mode='translated';
  const modes=[['original','原文','Original'],['translated','译文','Translation'],['both','双语','Bilingual']];
  const bar=el('div',undefined,'mail-reading-modes');
  const buttons=modes.map(([id,zh,en])=>btn(target==='zh'?zh:en,()=>{mode=id;paint()}));bar.append(...buttons);
  function paint(){heading.textContent=mode==='original'||!title.translated?originalTitle:mode==='both'?originalTitle+' / '+title.text:title.text;
   body.hidden=mode==='translated'&&content.translated;translated.hidden=mode==='original'||!content.translated;
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(modes[i][0]===mode)))}
  body.after(translated);control.replaceWith(bar);paint();
 }catch(err){if(detailVersion===version&&heading.isConnected)heading.after(el('small',target==='zh'?'翻译失败：'+(err?.message||'请检查 Key 或后台接口'):'Translation failed: '+(err?.message||'check key/backend'),'muted'))}
}
function renderMailExtrasSettings(){
 const panel=$('mailExtrasSettings');if(!panel)return;panel.replaceChildren();
 if(!token||!profile||!mailOwner)return;
 const zh=lang==='zh',owner=mailOwner;
 // Shared category preferences replace the old per-mail FCM placeholder.
 const cacheCard=el('div',undefined,'mail-cache-card');
 cacheCard.append(el('strong',zh?'本地缓存与 Google Drive 备份':'Local Cache & Google Drive Backup'));
 const statLine=el('small',zh?'正在统计本地缓存…':'Checking local cache…');
 const scope=currentScope();
 localCache.stats?.(scope).then(s=>{statLine.textContent=zh?`本地已缓存：${s.listCount} 封列表 / ${s.bodyCount} 封正文（持久化：${s.persisted?'已开启':'未开启'}）`:`Cached: ${s.listCount} rows / ${s.bodyCount} bodies (Persistent: ${s.persisted?'On':'Off'})`}).catch(()=>{});
 const driveStatus=el('small',zh?'绑定 Google Drive 后，缓存将保存在你自己云盘的隐藏空间，不占 Goldy 服务器费用。':'Back up cache to your own Google Drive hidden appDataFolder.');
 const cBtns=el('div',undefined,'mail-cache-actions');
 const persistBtn=btn(zh?'开启防清理':'Keep Local',async()=>{const ok=await localCache.requestPersist?.();statLine.textContent=zh?(ok?'已申请浏览器持久化保存':'浏览器暂未授予持久化权限'):(ok?'Persistence enabled':'Persistence unavailable')});
 const backupBtn=btn(zh?'备份到 Google Drive':'Backup to Drive',async()=>{
  try{
   const cid=window.GoldyMailDriveCache?.getClientId(gmailClientId()||state.clientId);
   if(!cid){const input=window.prompt(zh?'请输入已启用 Google Drive API 的 OAuth Client ID（仅存本机）':'Enter Google OAuth Client ID with Drive API enabled');if(!input)return;localStorage.setItem(window.GoldyMailDriveCache.CLIENT_KEY,input.trim())}
   const opEpoch=epoch, opScope=currentScope(), guard=()=>still(opEpoch,opScope);let r;try{r=await window.GoldyMailDriveCache.backupSnapshot({clientId:window.GoldyMailDriveCache.getClientId(gmailClientId()||state.clientId),uid:owner,provider:mailExtrasProvider(),email:profile,state,cache:localCache,isStillActive:guard})}catch(e){if(e?.code==='cloud_backup_newer_than_local'&&guard()&&confirm(zh?'云端备份数据比当前设备更新，确定要覆盖云端备份吗？':'Cloud backup is newer than this device. Overwrite cloud backup anyway?')){r=await window.GoldyMailDriveCache.backupSnapshot({clientId:window.GoldyMailDriveCache.getClientId(gmailClientId()||state.clientId),uid:owner,provider:mailExtrasProvider(),email:profile,state,cache:localCache,allowOverwriteNewer:true,isStillActive:guard})}else throw e}if(!guard())return;
   driveStatus.textContent=zh?`已备份到 Google Drive（${r.rows} 封列表 / ${r.bodies} 封正文）`:`Backed up (${r.rows} rows / ${r.bodies} bodies)`;
  }catch(err){driveStatus.textContent=(zh?'备份失败：':'Backup failed: ')+(err?.message||'error')}
 });
 const restoreBtn=btn(zh?'从 Google Drive 恢复':'Restore from Drive',async()=>{
  try{
   const opEpoch=epoch, opScope=currentScope(), guard=()=>still(opEpoch,opScope);let r;try{r=await window.GoldyMailDriveCache.restoreSnapshot({clientId:window.GoldyMailDriveCache.getClientId(gmailClientId()||state.clientId),uid:owner,provider:mailExtrasProvider(),email:profile,cache:localCache,allowOlder:false,isStillActive:guard})}catch(e){if(e?.code==='backup_older_than_local'&&guard()&&confirm(zh?'云端备份数据比本地最新缓存更旧，确定仍要覆盖本地吗？':'Cloud backup data is older than local cache. Overwrite local anyway?')){r=await window.GoldyMailDriveCache.restoreSnapshot({clientId:window.GoldyMailDriveCache.getClientId(gmailClientId()||state.clientId),uid:owner,provider:mailExtrasProvider(),email:profile,cache:localCache,allowOlder:true,isStillActive:guard})}else throw e}if(!guard())return;
   if(Array.isArray(r.folders)&&r.folders.length){state.folders=mergeScopedFolders(state.folders,r.folders,opScope);persist()}
   driveStatus.textContent=zh?`已恢复（${r.rows} 封列表 / ${r.bodies} 封正文），刷新列表即可秒看。`:`Restored (${r.rows} rows / ${r.bodies} bodies).`;
   await hydrateBinding(owner);
  }catch(err){driveStatus.textContent=(zh?'恢复失败：':'Restore failed: ')+(err?.message||'error')}
 });
 const clearBtn=btn(zh?'清空本地缓存':'Clear Local Cache',async()=>{await safeCache(localCache.clearScope?.(scope));detailCache.clear();statLine.textContent=zh?'已清空当前邮箱本地缓存':'Local cache cleared'});
 const trashBtn=btn(zh?'打开本地回收站':'Open Local Trash',()=>{filter='trash';render()});cBtns.append(persistBtn,backupBtn,restoreBtn,trashBtn,clearBtn);
 const legacyCount=countLegacyMetaForEmail(profile), legacyFolderCount=(state.folders||[]).filter(f=>f&&!f.ownerScope&&!state.legacyClaimOwners?.folders?.[f.id]).length;
 if((legacyCount>0||legacyFolderCount>0)&&!isLegacyClaimed(scope)){
  const legacyNote=el('small',zh?`检测到旧版（2018）未归属数据：${legacyCount} 条星标/收藏/分类标记、${legacyFolderCount} 个旧分类。确认归属当前账号后方可恢复使用（原记录不会被删除）。`:`Found legacy 2018 data: ${legacyCount} item flags, ${legacyFolderCount} folders. Confirm ownership to restore for this account.`);
  const claimBtn=btn(zh?'确认旧数据归属当前账号':'Claim legacy data for this account',()=>{
   if(!still(epoch,scope))return;
   if(!confirm(zh?'确认将当前邮箱匹配的旧版收藏、星标、分类归属到当前 Goldy 账号？旧数据原文会保留，不会影响其他账号。':'Claim matching legacy flags and folders for this account?'))return;
   const res=claimLegacyDataForScope(scope,profile);
   say(zh?`已安全恢复 ${res.migratedMeta} 条旧版标记，并开放 ${res.claimedFolders} 个旧分类。`:`Restored ${res.migratedMeta} legacy flags.`, `Restored ${res.migratedMeta} legacy flags.`);
   render();
  },'primary');
  cacheCard.append(legacyNote,claimBtn);
 }
 cacheCard.append(statLine,driveStatus,cBtns);
 panel.append(cacheCard);
}

/* QQ is a real mailbox provider on the formal /mail/ entry.  Keep the grant
   on the server: the browser only receives a linked flag and the address. */
async function qqAccount(){const a=await window.GoldyAccount?.whenReady?.();return a?.ready&&a.user?.emailVerified?a.user:null}
function qqPath(id,provider=mailProvider){const [folder,uid]=String(id).split('-');return smtpPath(provider,'message')+'?'+new URLSearchParams({folder,uid}).toString()}
async function detectQQ(provider='qq',{activate=true}={}){
 const user=await qqAccount();if(!user||!smtpProvider(provider)||notificationOpening)return false;
 const checkEpoch=epoch;
 try{
  const status=await mailRequest(smtpPath(provider,'status'),'GET',undefined,user.uid);
  if((await qqAccount())?.uid!==user.uid||epoch!==checkEpoch||notificationOpening||typeof status.linked!=='boolean')return false;
  if(provider==='qq')qqAvailable=true;else aliAvailable=true;$('bindQQ').hidden=!qqAvailable;$('bindAli').hidden=!aliAvailable;
  if(status.linked&&status.email&&!bindingVerified&&activate&&!manualBindingView){if(await activateBinding(user.uid,provider,status.email))await load(true);return bindingVerified}
  if(!status.linked&&mailProvider===provider&&profile&&mailOwner===user.uid){await safeCache(localCache.clearBinding(user.uid));resetMailbox()}
  render();return false;
 }catch{return false}
}
async function api(path){
 if(!token)throw Error('尚未绑定邮箱');
 if(!smtpProvider(mailProvider)){
  if(path==='profile'){const p=await mailRequest('/mail/profile');return {emailAddress:p.email}}
  if(path.startsWith('messages?')){const q=new URLSearchParams(path.split('?')[1]||''),p=new URLSearchParams({limit:q.get('maxResults')||'25'});if(q.get('pageToken'))p.set('page',q.get('pageToken'));const d=await mailRequest('/mail/messages?'+p);return {messages:d.messages||[],nextPageToken:d.next||''}}
  const id=path.match(/^messages\/([A-Za-z0-9_-]+)\?/);if(id)return mailRequest('/mail/messages/'+encodeURIComponent(id[1]));throw Error('不支持的邮件请求');
 }
 if(path.startsWith('messages?')){
  const uid=qqUid,provider=mailProvider,calls=await Promise.allSettled(['inbox','sent'].map(folder=>mailRequest(smtpPath(provider,'messages')+'?folder='+folder,'GET',undefined,uid)));
  if(mailProvider!==provider||uid!==qqUid||(await qqAccount())?.uid!==uid)throw Error('Account changed');
  if(calls.every(x=>x.status==='rejected'))throw calls[0].reason;
  return {messages:calls.flatMap(x=>x.status==='fulfilled'?(x.value.messages||[]):[]),nextPageToken:''};
 }
 const id=path.match(/^messages\/((?:inbox|sent)-[1-9][0-9]{0,9})\?/);if(!id)throw Error('不支持的邮件请求');
 return mailRequest(qqPath(id[1]),'GET',undefined,qqUid);
}
async function qqDialog(provider='qq'){
 const user=await qqAccount();if(!user||!smtpProvider(provider)){window.GoldyOnboarding?.openAccount?.();return}
 const available=()=>provider==='qq'?qqAvailable:aliAvailable,zh=lang==='zh',ali=provider==='ali';
 const title=ali?(zh?'Goldy 域名邮箱':'Goldy Domain Mail'):(zh?'QQ 邮箱':'QQ Mail');
 if(!available()){await detectQQ(provider,{activate:false});if(!available()){say('邮箱暂不可用。','Mailbox is not available.');return}}
 let old;try{old=await mailRequest(smtpPath(provider,'status'),'GET',undefined,user.uid)}catch{say('邮箱暂不可用。','Mailbox is not available.');return}
 const email=el('input'),code=el('input'),feedback=el('p');email.type='email';email.value=old.email||'';email.autocomplete='username';code.type='password';code.autocomplete='new-password';code.maxLength=128;
 const eye=btn('◉',()=>{code.type=code.type==='password'?'text':'password'},'mail-secret-eye');
 const activate=async(address)=>{if((await qqAccount())?.uid!==user.uid)return;if(await activateBinding(user.uid,provider,address)){close();await load(true)}};
 const switchButton=old.linked&&old.email?btn(zh?'使用已绑定邮箱':'Use connected mailbox',()=>void activate(old.email)):null;
 const save=btn(zh?'绑定邮箱':'Connect mailbox',async()=>{
  if(window.GoldyAccount?.state?.()?.uid!==user.uid){feedback.textContent=zh?'账号已切换，请重新打开绑定。':'Account changed; reopen the mailbox dialog.';return}
  const input={email:email.value.trim(),code:code.value.trim()},suffix=ali?'@goldyai.top':'@qq.com';
  if(!/^[A-Za-z0-9_+.-]+@[A-Za-z0-9.-]+$/.test(input.email)||!input.email.toLowerCase().endsWith(suffix)||!input.code){feedback.textContent=zh?'请填写对应邮箱地址与客户端授权凭据。':'Enter the mailbox address and client credential.';return}
  save.disabled=true;code.value='';try{const r=await mailRequest(smtpPath(provider,'bind'),'POST',input,user.uid);if(!r.linked||!r.email)throw Error();await activate(r.email)}catch{feedback.textContent=zh?'暂时无法完成绑定，请重试。':'Unable to connect right now.'}finally{save.disabled=false}
 });
 dialog(el('h2',title),...(switchButton?[switchButton]:[]),el('label',zh?'邮箱地址':'Mail address'),email,el('label',ali?(zh?'客户端专用密码（不是邮箱登录密码）':'Client-specific password (not mailbox sign-in password)'):(zh?'邮箱授权码':'Mail authorization code')),code,eye,el('small',zh?'绑定成功后安全保存授权，无需重复输入。':'Authorization is securely saved after connecting.'),feedback,save);
}
async function disconnect(){
 if(busy)return;const uid=mailOwner,sc=currentScope(),provider=mailProvider,stamp=epoch;busy=true;render();try{await mailRequest(smtpProvider(provider)?smtpPath(provider,'unbind'):'/mail/unbind','POST',undefined,uid);if(!still(stamp,sc))return;await unifiedDirectory.forget(uid,provider,profile);if(!still(stamp,sc))return;await safeCache(localCache.clearBinding(uid));await safeCache(localCache.clearScope?.(sc));resetMailbox();bindingView=false;render();void syncMailbox();say('邮箱已解除绑定。','Mailbox disconnected.')}catch(err){busy=false;render();say('解除绑定失败：'+err.message,'Disconnect failed: '+err.message)}
}
// Gem navigation is a narrowly allowlisted view, never an authentication or mailbox selector.
const MAIL_VIEW_HANDOFF='goldy.mail.gem-route.v1';
let pendingMailView=(()=>{try{const p=new URL(location.href).searchParams,view=p.get('view');return [...p.keys()].length===1&&['inbox','sent','compose','favorites','attachments','me'].includes(view)?view:''}catch{return ''}})();
let mailViewHandoff=null;
try{mailViewHandoff=JSON.parse(sessionStorage.getItem(MAIL_VIEW_HANDOFF)||'null');sessionStorage.removeItem(MAIL_VIEW_HANDOFF)}catch{}
function applyMailView(){
 if(!pendingMailView||pendingNotificationRef||notificationOpening||composeActive||detailActive||!mailOwner||window.GoldyAccount?.state?.()?.uid!==mailOwner)return;
 const view=pendingMailView;pendingMailView='';try{const u=new URL(location.href);u.searchParams.delete('view');history.replaceState(history.state,'',u.href)}catch{}
 if(view==='me'){mailViewHandoff=null;openMailProfile('me');return}
 if(view==='compose'){
  const h=mailViewHandoff,ok=h?.view==='compose'&&h.uid===mailOwner&&h.scope===currentScope()&&Number.isFinite(h.at)&&Math.abs(Date.now()-h.at)<300000&&bindingVerified&&token&&profile;
  mailViewHandoff=null;if(ok)compose();return
 }
 mailViewHandoff=null;
 markInboxRoute();filter=view==='sent'?'sent':view==='favorites'?'fav':view==='attachments'?'attachments':'inbox';
 document.querySelectorAll('#nav button[data-route]').forEach(b=>{if(b.dataset.route===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});render()
}
async function syncMailbox(){
 if(document.visibilityState==='hidden')return;
 if(syncRunning||notificationOpening)return;
 // A user-tapped exact notification outranks default automatic provider discovery.
 if(pendingNotificationRef&&!notificationPaused&&!busy&&!composeActive){void openPendingNotification();if(notificationOpening)return}
 syncRunning=true;
 try{
  const a=await window.GoldyAccount?.whenReady?.();if(!a?.ready)return;
  const uid=a.user?.emailVerified?a.user.uid:'';
  if(mailOwner&&mailOwner!==uid){resetMailbox();mailOwner=''}
  if(!uid)return;
  mailOwner=uid;await hydrateBinding(uid);syncHeader();void refreshUnified();
  if(window.GoldyAccount?.state?.()?.uid!==uid||navigator.onLine===false)return;
  if(!bindingVerified&&!manualBindingView){
   // Check the cached provider first; don't serialize QQ detection ahead of a known Gmail account.
   if(new URLSearchParams(location.search).get('mail')==='linked'||profile&&mailProvider==='gmail'){await restoreMailbox();if(!bindingVerified)await detectQQ('qq');if(!bindingVerified)await detectQQ('ali')}
   else if(profile&&smtpProvider(mailProvider)){const preferred=mailProvider;await detectQQ(preferred);if(!bindingVerified&&!profile)await restoreMailbox();if(!bindingVerified&&!profile)await detectQQ(preferred==='qq'?'ali':'qq')}
   else {await detectQQ('qq');if(!bindingVerified)await detectQQ('ali');if(!bindingVerified)await restoreMailbox()}
  }else if(bindingVerified&&!bindingView&&Date.now()-lastListRefresh>60000)await load(true);
  applyMailView();maybeMailGuide(uid);if(bindingVerified&&profile){if(!detailActive)void prefetchBodies([],epoch,currentScope());void registerBackground();void localCache.requestPersist?.()}
 }catch(err){console.warn('Mail sync unavailable',err.status||'network')}finally{syncRunning=false;if(pendingNotificationRef&&!notificationOpening)void openPendingNotification();}
}
$('bindQQ').onclick=()=>void qqDialog('qq');$('bindAli').onclick=()=>void qqDialog('ali');
$('reopenBinding').addEventListener('click',()=>void Promise.allSettled(['qq','ali'].map(p=>detectQQ(p,{activate:false}))));
function mailExtrasProvider(){return smtpProvider(mailProvider)?mailProvider:'gmail'}
$('version').textContent=(lang==='zh'?'版本号：':'Version: ')+'GoldyAi Mail '+MAIL_RELEASE;




// The notification contains only a non-credential opaque reference. Resolve it
// through the authenticated pilot endpoint, switch to that verified provider,
// and open exactly the referenced message (never a similarly numbered old UID).
const NOTIFICATION_ROUTE_ORIGIN='https://notify-pilot---goldy-mail-gateway-tdavkxt6cq-as.a.run.app';
const validNotifyRef=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const notificationStorage='goldy.mail.pending-notification.v2', notificationDoneStorage='goldy.mail.completed-notification.v2';
const NOTIFICATION_DELAYS=[1500,4000,10000,20000,45000];
let notificationDoneAt=0;
function readNotificationStorage(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
function persistNotificationRef(){
 try{if(pendingNotificationRef)localStorage.setItem(notificationStorage,JSON.stringify({ref:pendingNotificationRef,owner:pendingNotificationOwner,paused:notificationPaused,feedback:notificationPaused?notificationFeedback:''}));else localStorage.removeItem(notificationStorage)}catch{}
 // Also retain the opaque ref in the URL on warm worker handoff. No email/UID in URL.
 try{const u=new URL(location.href);if(pendingNotificationRef)u.searchParams.set('notification',pendingNotificationRef);else u.searchParams.delete('notification');history.replaceState(history.state,'',u.href)}catch{}
}
// Ordinary loading is intentionally silent: no card, modal, overlay, or
// extra row. Only a genuine blocker uses the existing inline status slot.
function paintNotificationStatus(){
 const panel=$('mailBindStatus');if(!panel)return;
 const labels={
 offline:['离线，联网后继续','Offline — will resume when connected'],
 account:['此通知需要原 Goldy 账号','Sign in to the Goldy account for this notification'],
 binding:['此通知对应邮箱未连接','The mailbox for this notification is not connected'],
 paused:['此邮件暂不可读','This message is not readable yet'],
 missing:['通知暂无法定位，可能已过期或不属于当前账号','Notification unavailable; it may be expired or for another account'],
 invalid:['此通知已失效','This notification is no longer valid']
 };
 const label=pendingNotificationRef&&labels[notificationFeedback];
 if(!label){panel.hidden=true;delete panel.dataset.noticeKey;if(panel.childNodes.length)panel.replaceChildren();return}
 // Avoid remounting buttons/focus when the unrelated inbox renders again.
 const key=pendingNotificationRef+':'+notificationFeedback+':'+lang;
 if(panel.dataset.noticeKey===key&&!panel.hidden)return;
 panel.dataset.noticeKey=key;panel.hidden=false;
 const text=el('span',label[lang==='zh'?0:1]);panel.replaceChildren(text);
 if(notificationFeedback!=='invalid')panel.append(btn(lang==='zh'?'重试':'Retry',()=>resumePendingNotification(true),'mail-notification-link'));
 panel.append(btn(lang==='zh'?'忽略':'Dismiss',()=>clearNotificationRef(pendingNotificationRef,false),'mail-notification-link'));
}
function notificationPanel(phase='waiting'){
 notificationFeedback=['offline','account','binding','paused','missing','invalid'].includes(phase)?phase:'';
 paintNotificationStatus()
}
function notificationBounded(promise,ms,fallback){let timer;return Promise.race([Promise.resolve(promise),new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),ms)})]).finally(()=>clearTimeout(timer))}
function clearNotificationRef(ref,completed=true){
 if(pendingNotificationRef!==ref)return;
 notificationRunAbort?.abort();pendingNotificationRef='';pendingNotificationOwner='';notificationPaused=false;notificationRouteMisses=0;clearTimeout(notificationRetryTimer);notificationRetryTimer=0;notificationRetryCount=0;notificationNextRetry=0;
 if(completed){lastNotificationRef=ref;notificationDoneAt=Date.now();try{localStorage.setItem(notificationDoneStorage,JSON.stringify({ref,at:notificationDoneAt}))}catch{}}
 persistNotificationRef();notificationPanel()
}
function queueNotificationRef(ref){
 if(!validNotifyRef(ref))return false;mailNavigation++;mailConsentPending?.settle(false);pendingMailView='';mailViewHandoff=null;
 if(ref===lastNotificationRef&&Date.now()-notificationDoneAt<30000){if(!pendingNotificationRef)persistNotificationRef();return true}
 if(ref!==pendingNotificationRef){
  notificationRunAbort?.abort();pendingNotificationRef=ref;pendingNotificationOwner='';notificationPaused=false;notificationFeedback='';notificationRouteMisses=0;notificationRetryCount=0;notificationNextRetry=0;
  clearTimeout(notificationRetryTimer);notificationRetryTimer=0;persistNotificationRef();notificationPanel('loading');
 }else if(notificationPaused){resumePendingNotification(true);return true}
 // The previous reader (if any) stays visible until the actual target is ready.
 void openPendingNotification();return true
}
function resumePendingNotification(reset=false){
 if(!pendingNotificationRef)return;
 if(reset){clearTimeout(notificationRetryTimer);notificationRetryTimer=0;notificationRetryCount=0;notificationRouteMisses=0;notificationNextRetry=0;notificationPaused=false;notificationPanel('loading');persistNotificationRef()}
 void openPendingNotification()
}
function pauseNotification(phase){
 notificationPaused=true;clearTimeout(notificationRetryTimer);notificationRetryTimer=0;notificationNextRetry=0;notificationPanel(phase);persistNotificationRef()
}
function retryNotification(ref,phase='waiting'){
 if(pendingNotificationRef!==ref)return;
 clearTimeout(notificationRetryTimer);notificationRetryTimer=0;
 if(document.hidden||navigator.onLine===false){notificationPanel(navigator.onLine===false?'offline':'waiting');return}
 if(phase==='missing'&&++notificationRouteMisses>=3){pauseNotification('missing');return}
 if(notificationRetryCount>=NOTIFICATION_DELAYS.length){pauseNotification(phase==='missing'?'missing':'paused');return}
 const ms=NOTIFICATION_DELAYS[notificationRetryCount++];notificationNextRetry=Date.now()+ms;notificationPanel('waiting');
 notificationRetryTimer=setTimeout(()=>{notificationRetryTimer=0;notificationNextRetry=0;void openPendingNotification()},ms)
}
async function notificationRouteRead(path,method,body,account,signal){
 for(let attempt=0;attempt<2;attempt++){
  const token=await account.getIdToken(attempt===1);if(signal?.aborted||window.GoldyAccount?.state?.()?.uid!==account.uid)throw Error('account_changed');
  const r=await fetch(NOTIFICATION_ROUTE_ORIGIN+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',credentials:'omit',redirect:'error',signal:signal&&typeof AbortSignal.any==='function'?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});
  if(signal?.aborted||window.GoldyAccount?.state?.()?.uid!==account.uid)throw Error('account_changed');
  if(r.status===401&&attempt===0)continue;
  if(!r.ok)throw Object.assign(Error('notification_route_unavailable'),{status:r.status});return r.json()
 }
}
async function openPendingNotification(){
 if(notificationOpening||notificationPaused||!pendingNotificationRef)return;
 if(document.hidden||navigator.onLine===false){notificationPanel(navigator.onLine===false?'offline':'waiting');return}
 if(composeActive){notificationPanel('compose');return}
 if(notificationNextRetry>Date.now())return;
 if(busy&&(!syncRunning||manualBindingView)){retryNotification(pendingNotificationRef);return} // respect explicit connection/sending mutation; ordinary read sync is independent
 const ref=pendingNotificationRef,controller=new AbortController();notificationRunAbort=controller;notificationOpening=true;notificationPanel('loading');
 // A newer explicit tap/dismiss must not wait for the earlier network timeout.
 const wait=p=>new Promise((resolve,reject)=>{const abort=()=>reject(Error('notification_superseded'));if(controller.signal.aborted){abort();return}controller.signal.addEventListener('abort',abort,{once:true});Promise.resolve(p).then(resolve,reject).finally(()=>controller.signal.removeEventListener('abort',abort))});
 let u,phase='waiting',routeResolved=false;
 const check=()=>!controller.signal.aborted&&pendingNotificationRef===ref&&window.GoldyAccount?.state?.()?.uid===u?.uid&&!composeActive;
 const stop=()=>{if(!check())throw Error('account_changed')};
 try{
  const a=await wait(notificationBounded(window.GoldyAccount?.whenReady?.(),8000,null));u=a?.ready&&a.user?.emailVerified?a.user:null;
  if(pendingNotificationRef!==ref)return;
  if(!a?.ready){retryNotification(ref);return}
  if(!u||pendingNotificationOwner&&pendingNotificationOwner!==u.uid){pauseNotification('account');return}
  stop();
  const route=await wait(notificationRouteRead('/mail/notifications/resolve','POST',{eventId:ref},u,controller.signal));stop();routeResolved=true;notificationRouteMisses=0;
  const provider=route.provider,native=route.messageId,mailbox=route.mailbox;
  if(!['gmail','qq','ali'].includes(provider)||typeof native!=='string'||typeof mailbox!=='string'||mailbox.length>254||!mailbox.includes('@')||(provider==='gmail'?!/^[A-Za-z0-9_-]{1,128}$/.test(native):!/^[1-9][0-9]{0,9}$/.test(native)||Number(native)>0xffffffff||typeof route.validity!=='string'||!/^[0-9]{1,32}$/.test(route.validity)))throw Object.assign(Error('notification_route_invalid'),{status:400});
  // Only bind local pending intent to the account after the server authenticated this exact event.
  pendingNotificationOwner=u.uid;persistNotificationRef();
  const getBinding=()=>provider==='gmail'?mailRequest('/mail/oauth/status','POST',undefined,u.uid):mailRequest(smtpPath(provider,'status'),'GET',undefined,u.uid);
  const matching=b=>(provider==='gmail'?b?.status==='active':b?.linked===true)&&typeof b.email==='string'&&b.email.toLowerCase()===mailbox.toLowerCase();
  const bound=await wait(getBinding());stop();
  if(!matching(bound)){phase='binding';throw Error('notification_binding_changed')}
  let full,row;
  if(provider==='gmail'){
   // Do not consume the reference merely because a metadata row exists.
   full=await wait(mailRequest('/mail/messages/'+encodeURIComponent(native),'GET',undefined,u.uid));stop();
   if(full?.id!==native)throw Error('notification_message_mismatch');
   row={id:native,from:full.from||'',subject:full.subject||'',to:full.to||'',internalDate:Date.parse(full.date)||0,labelIds:Array.isArray(full.labelIds)?full.labelIds:['INBOX'],attachmentMetadataVersion:full.attachmentMetadataVersion,hasAttachments:full.hasAttachments,attachments:full.attachments||[],inlineAttachments:full.inlineAttachments||[]};
  }else{
   const id='inbox-'+native,qs=new URLSearchParams({folder:'inbox',uid:native,validity:route.validity});
   full=await wait(notificationRouteRead('/mail/'+provider+'/message?'+qs,'GET',undefined,u,controller.signal));stop();
   if(String(full?.uid)!==native)throw Error('notification_message_mismatch');
   row={id,mailboxValidity:route.validity,from:full.from||'',subject:full.subject||'',to:full.to||'',internalDate:Date.parse(full.date)||0,labelIds:['INBOX'],unread:full.unread,read:full.read,attachmentMetadataVersion:full.attachmentMetadataVersion,hasAttachments:full.hasAttachments,attachments:full.attachments||[],inlineAttachments:full.inlineAttachments||[]};
  }
  const verifiedEmpty=route.bodyKind==='empty'&&typeof full.text==='string'&&typeof full.html==='string'&&full.attachmentMetadataVersion===1&&!readableBody(full);
  if(!verifiedEmpty&&!readableBody(full))throw Error('notification_body_waiting');
  // The exact provider grant must still match after fetching the full message.
  const current=await wait(getBinding());stop();
  if(!matching(current)){phase='binding';throw Error('notification_binding_changed')}
  if(busy&&(!syncRunning||manualBindingView))throw Error('notification_busy');
  const activation=await wait(activateNotificationBinding(u.uid,provider,bound.email,check));if(!activation)throw Error('account_changed');stop();
  const e=activation.epoch,scope=activation.scope,guard=()=>check()&&still(e,scope)&&mailProvider===provider;
  if(!guard())return;
  // Merge/persist only the exact verified body; no substitute row and no arbitrary latest mail.
  const existing=messages.find(m=>m.id===row.id&&(provider==='gmail'||m.mailboxValidity===row.mailboxValidity));
  if(provider!=='gmail'&&!existing)messages=messages.filter(m=>m.id!==row.id);
  row={...existing,...row,internalDate:existing?.internalDate||row.internalDate};
  messages=mergeRows(messages,[row]);
  detailCache.set(JSON.stringify([scope,row.id]),full);
  void safeCache(localCache.setBody(scope,row.id,full));
  if(activation.canPersistList){void safeCache(localCache.setList(scope,messages,next,historyCursor));void unifiedDirectory.noteActive(u.uid,provider,bound.email,messages,next,historyCursor,Date.now())}if(!guard())return;
  filter='inbox';mailMark='';document.querySelectorAll('#nav button[data-route]').forEach(b=>{if(b.dataset.route==='inbox')b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  // openMail receives the body already verified; no second network fetch.
  const opened=await openMail(row,'inbox',full,verifiedEmpty);
  if(opened&&guard()&&detailActive?.id===row.id)clearNotificationRef(ref);
  else if(pendingNotificationRef===ref)retryNotification(ref);
 }catch(err){
  if(pendingNotificationRef!==ref)return;
  if(err?.status===401||u&&window.GoldyAccount?.state?.()?.uid!==u.uid){pauseNotification('account');return}
  if(phase==='binding'){pauseNotification('binding');return}
  if(err?.status===400){pauseNotification('invalid');return}
  // 404 can mean a delayed route/body, a different account, or a moved message.
  // Never clear it or open a guessed message. Stop automatic attempts after the bounded window.
  retryNotification(ref,!routeResolved&&err?.status===404?'missing':phase)
 }finally{
  if(notificationRunAbort===controller)notificationRunAbort=null;notificationOpening=false;
  if(pendingNotificationRef&&pendingNotificationRef!==ref)void openPendingNotification();
  else if(!pendingNotificationRef&&detailActive?.id)void syncMailbox()
 }
}
if('serviceWorker'in navigator){navigator.serviceWorker.addEventListener('message',event=>{const p=event.data;let src;try{src=new URL(event.source?.scriptURL||'')}catch{return}if(src.origin!==location.origin||src.pathname!=='/mail/mail-offline.js'||p?.type!=='goldy-notification-open'||p.protocol!=='goldy-notify-v1'||p.app!=='mail'||!validNotifyRef(p.ref))return;if(queueNotificationRef(p.ref))event.ports?.[0]?.postMessage({ok:true})})}
let previousNotificationUid=window.GoldyAccount?.state?.()?.uid||'';
function notificationAccountChanged(){const uid=window.GoldyAccount?.state?.()?.uid||'',changed=uid!==previousNotificationUid;previousNotificationUid=uid;if(pendingNotificationRef&&notificationPaused&&changed&&['account','binding','missing'].includes(notificationFeedback))resumePendingNotification(true);else resumePendingNotification(false)}
window.addEventListener('goldy:account-state',notificationAccountChanged);
window.addEventListener('goldy:account-settled',notificationAccountChanged);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumePendingNotification(false);else if(pendingNotificationRef){clearTimeout(notificationRetryTimer);notificationRetryTimer=0;notificationNextRetry=0}});
window.addEventListener('online',()=>{if(notificationFeedback==='offline'||!notificationPaused)resumePendingNotification(true)});
window.addEventListener('offline',()=>{if(pendingNotificationRef&&!notificationPaused)notificationPanel('offline')});
{
 const done=readNotificationStorage(notificationDoneStorage);if(validNotifyRef(done?.ref)&&Number.isFinite(done?.at)){lastNotificationRef=done.ref;notificationDoneAt=done.at}
 const saved=readNotificationStorage(notificationStorage),urlRef=new URLSearchParams(location.search).get('notification');
 if(validNotifyRef(saved?.ref)&&(!validNotifyRef(urlRef)||urlRef===saved.ref)){pendingNotificationRef=saved.ref;pendingNotificationOwner=typeof saved.owner==='string'?saved.owner:'';notificationPaused=saved.paused===true;notificationPanel(notificationPaused?saved.feedback:navigator.onLine===false?'offline':'loading');void openPendingNotification()}
 else if(validNotifyRef(urlRef))queueNotificationRef(urlRef);
}

// Cache only public static dependencies, never OAuth requests or private API responses.
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('/mail/mail-offline.js?v='+encodeURIComponent(MAIL_RELEASE),{scope:'/mail/'}).then(async()=>{
  const reg=await navigator.serviceWorker.ready;
  const warm=()=>reg.active?.postMessage({type:'warm-public',urls:performance.getEntriesByType('resource').map(r=>r.name)});
  warm();window.addEventListener('goldy:account-state',warm,{once:true});window.addEventListener('load',warm,{once:true});
 }).catch(()=>{});
}

if(typeof module!=='undefined'){module.exports={legacyKeyFor,ensureClaimOwners,isFolderOwnedBy,isLegacyClaimed,countLegacyMetaForEmail,visibleFolders,mergeScopedFolders,claimLegacyDataForScope};}


// Current project-wide residual free credit not independently verified. Existing approved explicit translation still uses backend's 400k monthly cap.
const MAIL_AUTO_CLOUD_APPROVED=false;
function mailConsentKey(){return 'goldy.mail.autoCloud.v1.'+mailOwner}
function approvedMail(){try{return mailOwner&&localStorage.getItem(mailConsentKey())==='yes'}catch{return false}}
function requestMailConsent(uid,valid,explicit){
 if(!valid())return Promise.resolve(false);
 if(approvedMail())return Promise.resolve(true);
 const key=mailConsentKey();try{if(sessionStorage.getItem(key)==='no'&&!explicit)return Promise.resolve(false)}catch{}
 if(mailConsentPending?.uid===uid)return mailConsentPending.promise;
 mailConsentPending?.settle(false);
 const box=el('div',undefined,'mail-permission');box.id='mailPermission';box.setAttribute('role','dialog');box.setAttribute('aria-label',lang==='zh'?'云端翻译授权':'Cloud translation permission');
 const text=el('p',lang==='zh'?'设备无法翻译。允许 Google Cloud 翻译你主动选择的邮件标题或已打开正文？不含附件，不用于训练；可在头像内撤销。':'Allow Google Cloud to translate the message titles or opened text you explicitly select? No attachments or model training. Revoke via your avatar.');
 let finish;const promise=new Promise(resolve=>finish=resolve);
 const settle=allowed=>{if(mailConsentPending?.promise===promise)mailConsentPending=null;box.remove();finish(Boolean(allowed))};
 mailConsentPending={uid,promise,settle};
 box.append(text,btn(lang==='zh'?'允许':'Allow',()=>{if(!valid()||uid!==mailOwner){settle(false);return}try{localStorage.setItem(key,'yes');settle(true)}catch{settle(false)}}),btn(lang==='zh'?'保留原文':'Keep originals',()=>{try{sessionStorage.setItem(key,'no')}catch{}settle(false)}));document.body.append(box);return promise
}
async function autoMailText(text,target,opts){
 const api=window.GoldyMailExtras,uid=mailOwner;
 const local=await api.translate(text,target,opts);
 const valid=()=>uid&&uid===mailOwner&&window.GoldyAccount?.state?.()?.uid===uid&&opts.isCurrent();
 if(!local.unavailable||!valid()||!api.translateApproved)return local;
 const k=JSON.stringify([uid,opts.scope,target,text]);
 // Reuse only a previously authorized translation of this exact text; never
 // send a new background cloud request merely because the list repainted.
 if(approvedMail()&&mailTranslations.has(k))return mailTranslations.get(k);
 if(!MAIL_AUTO_CLOUD_APPROVED&&!opts.cloudIntent)return local;
 if(!approvedMail()&&!await requestMailConsent(uid,valid,opts.cloudIntent===true))return local;
 if(!valid()||!approvedMail())return local;
 if(mailTranslations.has(k))return mailTranslations.get(k);
 const r=await api.translateApproved(text,target,{...opts,approved:true,isCurrent:()=>valid()&&approvedMail()});
 if(valid()&&approvedMail()&&r.translated&&text.length<12000){
  if(mailTranslations.size>=128)mailTranslations.delete(mailTranslations.keys().next().value);
  mailTranslations.set(k,r)
 }
 return r
}
// Shared personal centre, identical public UI module used by AI Memory,
// mounted in Mail with Mail's own app ID, verified account and actions only.
function loadMailProfile(){
 if(window.GoldyWebsiteProfile&&window.GoldyPersonalCenter)return Promise.resolve();
 if(mailProfileLoad)return mailProfileLoad;
 const add=(path,css)=>new Promise((resolve,reject)=>{const n=document.createElement(css?'link':'script');if(css){n.rel='stylesheet';n.href=path}else{n.src=path;n.async=false}n.onload=resolve;n.onerror=()=>{n.remove();reject(Error('profile_dependency'))};document.head.append(n)});
 mailProfileLoad=(async()=>{await Promise.all([add('/common-code/profile/current/goldy-personal-center.css?v=20261217-1734',true),add('/me/website-profile.css?v=20261217-1734',true)]);if(!window.GoldyPersonalCenter)await add('/common-code/profile/current/goldy-personal-center.js?v=20261225-2157',false);if(!window.GoldyWebsiteProfile)await add('/me/website-profile-adapter.js?v=20261217-1734',false);if(!window.GoldyWebsiteProfile)throw Error('profile_unavailable')})().catch(e=>{mailProfileLoad=null;throw e});
 return mailProfileLoad
}
function paintMailProfileTools(){
 const panel=$('mailProfileTools');if(!panel||!mailProfileActive)return;
 const route=$('mailProfileHost').querySelector('.goldy-profile')?.dataset.route||'';
 panel.hidden=!['me','settings'].includes(route);if(panel.hidden)return;
 const zh=lang==='zh',owner=mailOwner,sc=currentScope(),key=JSON.stringify([route,lang,owner,sc]);
 if(panel.dataset.key===key&&panel.childNodes.length)return;panel.dataset.key=key;
 const card=el('div',undefined,'mail-profile-card'),head=el('strong',zh?'邮箱管理':'Mailbox management'),cache=el('small',zh?'本机邮件缓存':'Local mailbox cache');
 card.append(head,btn(zh?'切换或管理绑定邮箱':'Switch or manage mailboxes',mailboxPicker,'mail-account-manage'));
 if(owner&&sc&&window.GoldyAccount?.state?.()?.uid===owner){
  card.append(el('small',profile),cache,btn(zh?'申请本机持久化保存':'Keep local cache',async()=>{if(owner!==mailOwner||sc!==currentScope())return;const ok=await localCache.requestPersist?.();if(cache.isConnected&&owner===mailOwner&&sc===currentScope())cache.textContent=zh?(ok?'本机持久化已开启':'浏览器未授予持久化'):(ok?'Persistent cache enabled':'Persistence unavailable')},'mail-account-manage'));
  void safeCache(localCache.stats?.(sc)).then(v=>{if(v&&cache.isConnected&&owner===mailOwner&&sc===currentScope())cache.textContent=zh?`本机缓存：${v.listCount} 封列表 / ${v.bodyCount} 封正文`:`Local cache: ${v.listCount} rows / ${v.bodyCount} bodies`});
  card.append(btn(zh?'打开本地回收站':'Open local Trash',()=>{mailProfileActive=false;filter='trash';render()},'mail-account-manage'));
 }
 if(typeof Notification!=='undefined'&&Notification.permission==='default')card.append(btn(zh?'允许系统邮件通知':'Allow system notifications',()=>window.GoldyMailNotificationAdapter?.open?.(),'mail-account-manage'));
 else if(typeof Notification!=='undefined')card.append(el('small',zh?'邮件通知由手机系统权限管理。':'Mail notifications follow your device permission.'));
 // Shared backup preferences remain preferences, not authority to upload mailbox data.
 panel.replaceChildren(card)
}
function installMailProfileThemeBridge(){
 const o=window.GoldyOnboarding;if(!o?.profile?.getThemes||typeof o.setTheme!=='function'||o.setTheme.__mailPaletteBridge)return;
 const original=o.setTheme;function next(id){const p=o.profile.getThemes?.()?.find(x=>Array.isArray(x)&&x[0]===id);const result=original.call(o,id);if(mailProfileActive&&p)window.GoldyMailDetailUI?.setSharedPalette?.(p[3],p[6],p[7]);return result}
 next.__mailPaletteBridge=true;o.setTheme=next
}
async function openMailProfileLegacy(route='me'){
 mailConsentPending?.settle(false);if(composeActive){if(window.__goldySaveComposeDraft?.()===false)return;closeCompose()}
 if(detailActive)closeDetail();delete document.body.dataset.mailAngelOverview;mailProfileFirstRoute=['me','settings','security','cache','contact','about','share','install','language','theme'].includes(route)?route:'me';mailProfileActive=true;delete $('mailProfileTools').dataset.key;mailNavigation++;$('mailProfileBack').textContent=lang==='zh'?'‹ 邮箱':'‹ Mail';render();
 const host=$('mailProfileHost');
 if(mailProfileInstance&&host.querySelector('.goldy-profile')){mailProfileInstance.refresh();mailProfileInstance.open(mailProfileFirstRoute);paintMailProfileTools();return}
 host.replaceChildren(el('p',lang==='zh'?'正在加载个人中心…':'Loading My page…','muted'));
 try{await loadMailProfile();if(!mailProfileActive)return;installMailProfileThemeBridge();const o=()=>window.GoldyOnboarding;
 const actions={get account(){return o()?.openAccount?()=>o().openAccount():null},get theme(){return window.GoldyMailDetailUI?.openPalette?()=>window.GoldyMailDetailUI.openPalette(lang==='zh'):null},get language(){return o()?.chooseLanguage?()=>o().chooseLanguage():null},get share(){return document.getElementById('goldy-header-share')?()=>document.getElementById('goldy-header-share').click():null},get install(){return o()?.openGuide?()=>o().openGuide():null}};
 if(!mailProfileInstance)mailProfileInstance=window.GoldyWebsiteProfile.mount(host,{app:'mail',lang:()=>lang,user:()=>window.GoldyAccount?.state?.()||null,brand:()=>lang==='zh'?'GoldyAi 邮箱':'GoldyAi Mail',actions});
 if(!mailProfileInstance)throw Error('profile_unavailable');
 if(!mailProfileObserver){mailProfileObserver=new MutationObserver(paintMailProfileTools);mailProfileObserver.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['data-route']})}
 mailProfileInstance.open(mailProfileFirstRoute);paintMailProfileTools();
 }catch{if(mailProfileActive)host.replaceChildren(btn(lang==='zh'?'个人中心加载失败，重试':'My page could not load. Retry',()=>void openMailProfileLegacy(mailProfileFirstRoute)))}
}
let mailAngelFrame=null,mailAngelView=null;
const mailAngelRows=[['account','我的','Me',''],['settings','设置','Settings',''],['mailbox','邮箱管理','Mailboxes','']];
const mailAngelIcons={mailbox:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',account:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-3a8 8 0 0 1 16 0v3"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M19 5l-3 3M5 19l3-3"/>'};
const mailAngelOpen=(id,event)=>{if(event?.isTrusted!==true||!mailProfileActive)return;if(id==='mailbox'){mailboxPicker();return}if(!['account','settings'].includes(id))return;window.GoldyCompactPreferences?.open(id==='settings'?'settings':'me')};
window.GoldySharedHomeMenu={rows:mailAngelRows,get preferenceOwner(){return window.GoldyAccount?.state?.()?.uid||'device'},get activeGroup(){return 'account'},get lowerRows(){return mailAngelRows},get selectedSub(){return ''},icons:mailAngelIcons,open:mailAngelOpen,messages:{zh:'今天需要我帮你管理邮件吗？',en:'How can I help with your mail today?'}};
function mailAngelSync(){try{if(!mailProfileActive||!mailAngelFrame?.isConnected)return;mailAngelFrame.contentWindow.postMessage({type:'goldy-shared-home-language',lang},location.origin);mailAngelFrame.contentWindow.postMessage({type:'goldy-shared-home-theme',theme:document.body.dataset.goldyActiveTheme||'gold'},location.origin);mailAngelFrame.contentWindow.postMessage({type:'goldy-shared-home-request'},location.origin)}catch{}}
function renderMailAngel(){const host=$('mailProfileHost');if(!host||!mailProfileActive)return;mailProfileInstance=null;$('mailProfileTools').hidden=true;host.replaceChildren();mailAngelView=el('section',undefined,'mail-angel-overview');const heading=el('h2',lang==='zh'?'天使之家':'Angel home','mail-angel-title');const scene=el('div',undefined,'mail-angel-frame-wrap');const original=document.createElement('img');original.className='mail-angel-original';original.alt='';original.src='mail-angel-original.webp?v='+MAIL_RELEASE;scene.append(original);mailAngelFrame=document.createElement('iframe');mailAngelFrame.title=heading.textContent;mailAngelFrame.src='mail-shared-home.html?v=20261227-2207&app=mail';mailAngelFrame.addEventListener('load',mailAngelSync);scene.append(mailAngelFrame);const controls=el('div',undefined,'mail-angel-actions');controls.append(btn(lang==='zh'?'我的':'Me',e=>mailAngelOpen('account',e)),btn(lang==='zh'?'设置':'Settings',e=>mailAngelOpen('settings',e)));mailAngelView.append(heading,scene,controls);host.append(mailAngelView);mailAngelSync()}
function openMailProfile(){mailConsentPending?.settle(false);if(composeActive){if(window.__goldySaveComposeDraft?.()===false)return;closeCompose()}if(detailActive)closeDetail();mailProfileActive=true;document.body.dataset.mailAngelOverview='true';mailNavigation++;$('mailProfileBack').textContent=lang==='zh'?'‹ 邮箱':'‹ Mail';render();renderMailAngel();void loadMailProfile().then(installMailProfileThemeBridge).catch(()=>{})}
window.addEventListener('message',e=>{if(!mailProfileActive||!mailAngelFrame?.isConnected||e.source!==mailAngelFrame.contentWindow||e.origin!==location.origin)return;const d=e.data;if(d?.type==='goldy-shared-home-size'&&Number.isFinite(d.height)&&d.height>0&&d.height<2400){mailAngelFrame.style.height=Math.ceil(d.height)+'px';mailAngelFrame.parentElement?.classList.add('mail-angel-ready')}else if(d?.type==='goldy-shared-home-scene'&&typeof d.image==='string'&&/^\/memory\/angel-home\/assets\/v39-scene-[a-z-]+\.webp$/.test(d.image))mailAngelView?.style.setProperty('--mail-angel-scene',`url('${d.image}')`) });
window.addEventListener('goldy:themechange',mailAngelSync);
const mailOfficialThemeRows=[['classic','经典','Classic','#FFFFFF','#333333','#BDBDBD','#F5F6F7','#E5E7EB'],['gold','香槟流金','Champagne Gold','#D9B36A','#79521E','#D8C08A','#FFF7DF','#ECD29A'],['pink','流金珠光粉','Pearl Pink','#E8A4C0','#934C6C','#E6B8CD','#FFF4F6','#F3CBDC'],['green','流金翡翠绿','Emerald Green','#85BF9B','#286745','#9CC8A5','#F3FFF2','#C5E5C5'],['blue','冰蓝琉璃','Crystal Blue','#9DBCE5','#33568D','#B0C8E3','#F2F7FF','#C6DDF5'],['purple','紫晶流光','Amethyst','#B79AD9','#654280','#CBB1E2','#FAF4FF','#DCC5EF'],['sapphire','深蓝星光','Sapphire Blue','#7298CD','#264D89','#8DAED9','#EDF6FF','#A8BDE8']];
window.GoldyCompactPrefsAdapter={language:()=>lang,themeRows:()=>mailOfficialThemeRows,activeTheme:()=>document.body.dataset.goldyActiveTheme||'gold',setLanguage(v){if(window.GoldyOnboarding?.setLanguage)window.GoldyOnboarding.setLanguage(v);else language(v);mailAngelSync()},setTheme(id,v){window.GoldyOnboarding?.setTheme?.(id);window.GoldyMailDetailUI?.setSharedPalette?.(v[3],v[6],v[7]);mailAngelSync()},theme:()=>window.GoldyMailDetailUI?.openPalette?.(lang==='zh'),accountItems(uid){const own=mailOwner===uid&&window.GoldyAccount?.state?.()?.uid===uid;return [['device','本机邮件缓存','Device mailbox cache',lang==='zh'?'当前邮箱的本机缓存':'Current mailbox local cache',()=>openMailProfileLegacy('me')],['official','Goldy 官方账号','Goldy Account',lang==='zh'?'统一账号已验证':'Verified unified account',lang==='zh'?'已登录':'Signed in'],['mailbox','邮箱管理','Mailbox management',own&&profile?profile:(lang==='zh'?'绑定或切换邮箱':'Connect or switch mailbox'),mailboxPicker]]},settingsItems(){return [['邮箱管理','Mailboxes',mailboxPicker],['系统邮件通知','System notifications',typeof window.GoldyMailNotificationAdapter?.open==='function'?openMailNotificationSettings:null],['隐私与数据安全','Privacy & data security',()=>openMailProfileLegacy('security')],['清理本地缓存','Clear local cache',()=>openMailProfileLegacy('cache')],['Gem 语音与助手','Gem voice and assistant',()=>location.assign('/mail/mail-gem.html?settings=1')],['安装指引','Installation guide',typeof window.GoldyOnboarding?.openGuide==='function'?()=>window.GoldyOnboarding.openGuide():null]]}};
$('mailProfileBack').onclick=()=>{window.GoldyCompactPreferences?.close();mailProfileActive=false;delete document.body.dataset.mailAngelOverview;const q=new URL(location.href);if(q.searchParams.get('profile')==='1'){const fromGem=q.searchParams.get('from')==='gem';q.searchParams.delete('profile');q.searchParams.delete('from');history.replaceState(null,'',q.href);if(fromGem){location.assign('/mail/mail-gem.html');return}}markInboxRoute();render()};
let profileLink=false;function openProfileLink(){if(profileLink||!new URLSearchParams(location.search).has('profile'))return;profileLink=true;openMailProfile()}
document.addEventListener('goldy:chrome-ready',openProfileLink,{once:true});if(new URLSearchParams(location.search).get('profile')==='1')setTimeout(openProfileLink,1200);
window.addEventListener('goldy:account-settled',()=>{if(mailProfileActive){mailProfileInstance?.refresh();paintMailProfileTools()}});
document.addEventListener('click',e=>{const b=e.target.closest('#goldy-header-account,#goldy-header-settings');if(!b)return;e.preventDefault();e.stopImmediatePropagation();void openMailProfile(b.id==='goldy-header-settings'?'settings':'me')},true);
// Dedicated Mail Gem, no iframe or foreign business module.
function mailSurface(mode){
 if(mode==='gem'){
  if(composeActive&&window.__goldySaveComposeDraft?.()===false)return;
  mailConsentPending?.settle(false);window.GoldyMailExtras?.clear?.();location.assign('/mail/mail-gem.html');return
 }
 void openMailProfile(mode==='settings'?'settings':'me')
}

document.addEventListener('click',e=>{
 const b=e.target.closest('#goldy-lang-zh,#goldy-lang-en');
 if(!e.isTrusted||!b||!mailOwner||mailProfileActive||detailActive||composeActive||!unifiedListView()||window.GoldyAccount?.state?.()?.uid!==mailOwner)return;
 const intent={uid:mailOwner,lang:b.id==='goldy-lang-zh'?'zh':'en',at:Date.now()};titleClickIntent=intent;
 queueMicrotask(()=>{if(titleClickIntent===intent&&lang===intent.lang&&mailOwner===intent.uid)language(lang)})
},true);
