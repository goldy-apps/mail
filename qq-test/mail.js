'use strict';
const $=id=>document.getElementById(id),key='goldy.mail.qq.private-preview.v1';
const I={bindTitle:['绑定邮箱','Connect mailbox'],bindIntro:['绑定你的邮箱，开启邮件收发与管理功能。','Connect your mailbox to manage and send email.'],gmailTitle:['Gmail 邮箱','Gmail'],gmailInfo:['使用 Google 账号授权绑定','Connect with Google'],outlookTitle:['Outlook 邮箱','Outlook'],outlookInfo:['使用 Microsoft 账号授权绑定','Connect with Microsoft'],otherTitle:['其他邮箱','Other mailbox'],otherInfo:['手动配置邮箱账户','Set up an email account manually'],bindSecurity:['安全授权 · 独立账户 · 隐私保护','Secure authorization · Private accounts · Privacy'],gmailSetup:['Gmail 授权配置','Gmail OAuth setup'],accounts:['我的邮箱','My accounts'],connect:['绑定邮箱','Connect mailbox'],disconnect:['断开','Disconnect'],refresh:['刷新','Refresh'],config:['Gmail 授权设置','Gmail authorization'],configNote:['仅填写 Google Cloud 的网页客户端 ID，不要填写密码或密钥。需先启用 Gmail API 并配置授权来源。','Enter only your Google Cloud web client ID, never passwords or secrets.'],save:['保存','Save'],pending:['Outlook、QQ 邮箱：待接入，当前不能连接。','Outlook and QQ: not connected yet.'],search:['搜索邮件','Search mail'],searchTool:['搜索','Search'],newFolderTool:['新建分类','New category'],newFolder:['＋ 新建分类','＋ New category'],quickOrganize:['极速整理','Quick organize'],autoOrganize:['自动整理','Auto organize'],home:['‹ 首页','‹ Home'],sortTime:['按时间','By time'],sortFolder:['按文件','By file'],allMail:['全部邮件','All mail'],star:['重要','Important'],fav:['收藏','Favorites'],inbox:['收件箱','Inbox'],sent:['已发送','Sent'],attachments:['附件','Attachments'],attachmentsShort:['附件','Attachments'],favShort:['收藏夹','Favorites'],settings:['我的','Me'],all:['全部','All'],draft:['草稿箱','Drafts'],empty:['暂无邮件','No messages'],unconnected:['尚未连接真实邮箱','No mailbox connected'],cancel:['取消','Cancel'],close:['关闭','Close'],to:['收件人','To'],subject:['主题','Subject'],body:['正文','Body'],send:['发送','Send'],more:['加载更多','Load more'],move:['归入分类','Assign category'],none:['未分类','Unfiled'],rename:['重命名','Rename'],remove:['删除分类','Delete category'],reply:['回复（新草稿）','Reply (new draft)'],forward:['转发（纯文本）','Forward (plain text)'],deleteDraft:['删除草稿','Delete draft'],clearAttachments:['清空附件记录','Clear attachment records'],draftTop:['草稿箱','Drafts']};
let state;try{state=JSON.parse(localStorage.getItem(key)||'{}')}catch{state={}}state={folders:[],meta:{},drafts:[],attachments:[],clientId:'',lang:'zh',...state};let listFailureCode='',listFailed=false, savedScroll=0, mailOwner='', detailVersion=0, detailActive=null, detailCache=new Map(), syncRunning=false;let lang=state.lang==='en'?'en':'zh',filter='inbox',messages=[],token='',profile='',next='',busy=false,epoch=0,sort='time',ascending=false,mailMark='';
let mailProvider='gmail', qqAvailable=false, qqUid='';
function resetQQAccess(){qqAvailable=false;qqUid='';mailProvider='gmail';if($('dialog').open)close();}
const goldyMailApi='https://goldy-apps-mcp.onrender.com';
const mailboxEnabled=true; const gmailClientId=()=>String(window.GoldyMailConfig?.gmailClientId||window.GOLDY_MAIL_OAUTH_CLIENT_ID||'').trim();const t=k=>I[k]?.[lang==='en'?1:0]||k;const say=(zh,en)=>{const msg=lang==='zh'?zh:en;$('status').textContent=msg;if($('bindHint'))$('bindHint').textContent=msg;if(!bindingView&&msg&&!/状态检查|读取失败|正在检查/.test(msg)){const n=el('div',msg,'mail-undo');n.setAttribute('role','status');document.body.append(n);setTimeout(()=>n.remove(),4000)}};function persist(){try{localStorage.setItem(key,JSON.stringify(state));return true}catch{say('本地保存失败，请检查储存权限。','Local save failed.');return false}}function el(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}function btn(txt,fn,cls){const b=el('button',txt,cls);b.type='button';b.addEventListener('click',fn);return b}function dialog(...nodes){const x=btn('×',close,'dialog-close');x.setAttribute('aria-label',t('close'));$('dialogBody').replaceChildren(x,...nodes);if(!$('dialog').open)$('dialog').showModal()}function close(){$('dialog').close()}function language(v){lang=v;state.lang=v;persist();document.documentElement.lang=v==='zh'?'zh-CN':'en';document.querySelectorAll('[data-t]').forEach(n=>n.textContent=t(n.dataset.t));$('search').placeholder=t('search');$('language').textContent=v==='zh'?'English':'简体中文'; $('bindQQ').querySelector('strong').textContent=v==='zh'?'QQ 邮箱':'QQ Mail'; $('qqBindDetail').textContent=v==='zh'?'邮箱地址与授权码':'Address and authorization code';$('version').textContent=(v==='zh'?'版本号：':'Version: ')+'Goldy Magic Mail 20261220-2310';if(detailActive)void openMail(detailActive);else render()}window.GoldyMail={language,settings(){ $('accounts').scrollIntoView({behavior:'smooth'});if(mailboxEnabled)$('config').open=true }};const mk=m=>mailProvider==='qq'?'qq|'+qqUid+'|'+profile+'|'+m.id:profile+'|'+m.id;function meta(m){return state.meta[mk(m)]||{}}function update(m,patch){state.meta[mk(m)]={...meta(m),...patch};persist();render()}
const folderGlyph='<svg class="drive-empty-cover-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5h7l3 3h8v12H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function fitShortcutLabels(){
 for(const label of $('categoryStrip').querySelectorAll('.drive-shortcut-label')){
  const name=label.querySelector('.drive-shortcut-name');label.style.fontSize='10.5px';
  for(let size=10.25;size>=6.75&&name.scrollWidth>name.clientWidth;size-=.25)label.style.fontSize=size+'px';
 }
}
window.addEventListener('resize',fitShortcutLabels);
function renderCategoryStrip(){
 const strip=$('categoryStrip'),offset=strip.scrollLeft;
 const counts=new Map();let all=0;
 for(const m of messages){if(m.labelIds?.includes('TRASH'))continue;all++;const id=meta(m).folder;if(id)counts.set(id,(counts.get(id)||0)+1)}
 const choices=[{id:'',name:t('allMail')},...state.folders];
 strip.replaceChildren();
 for(const f of choices){
  const view=f.id?'f:'+f.id:'all', selected=filter===view;
  const card=btn('',()=>{filter=view;render()},'drive-shortcut'+(selected?' file-folder-selected':''));
  card.setAttribute('aria-pressed',String(selected));card.title=f.name;if(f.id)card.dataset.mailFolder=f.id;
  const cover=el('span',undefined,'drive-shortcut-cover');cover.innerHTML=folderGlyph;
  const label=el('span',undefined,'drive-shortcut-label');
  label.append(el('span',f.name,'drive-shortcut-name'),el('span',f.id?(counts.get(f.id)||0):all,'drive-shortcut-count'));
  card.append(cover,label);
  if(f.id){
   card.addEventListener('dragover',e=>{if(!e.dataTransfer.types.includes('text/plain'))return;e.preventDefault();e.dataTransfer.dropEffect='move';card.classList.add('drive-drop-target')});
   card.addEventListener('dragleave',()=>card.classList.remove('drive-drop-target'));
   card.addEventListener('drop',e=>{e.preventDefault();card.classList.remove('drive-drop-target');const id=e.dataTransfer.getData('text/plain');const mail=messages.find(m=>m.id===id&&!m.labelIds?.includes('TRASH'));if(mail)moveMail(mail,f.id)});
  }
  strip.append(card);
 }
 for(let n=choices.length;n<4;n++){const slot=el('span',undefined,'drive-shortcut drive-shortcut-empty');slot.setAttribute('aria-hidden','true');strip.append(slot)}
 strip.scrollLeft=offset;fitShortcutLabels();
}
function renderSortBar(){
 for(const [id,active] of [['sortTime',sort==='time'&&!mailMark],['sortFolder',sort==='folder'&&!mailMark],['favoriteFilter',mailMark==='fav'||filter==='fav'],['importantFilter',mailMark==='star'||filter==='star']]){
  const b=$(id);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
 }
 $('sortTime').setAttribute('aria-label',lang==='zh'?(ascending?'按时间：从旧到新':'按时间：从新到旧'):(ascending?'By time: oldest first':'By time: newest first'));
}
function currentRows(){
 const q=$('search').value.toLowerCase(), f=state.folders.find(x=>'f:'+x.id===filter);
 const rows=messages.filter(m=>{
  const labels=m.labelIds||[], x=meta(m), trash=labels.includes('TRASH');
  const inView=filter==='trash'?trash:!trash&&(filter==='all'||filter==='inbox'&&labels.includes('INBOX')||filter==='sent'&&labels.includes('SENT')||filter==='fav'&&x.fav||filter==='star'&&x.star||f&&x.folder===f.id);
  return inView&&(!mailMark||x[mailMark])&&((m.subject||'')+' '+(m.from||'')+' '+(m.snippet||'')).toLowerCase().includes(q);
 });
 const byTime=(a,b)=>(ascending?1:-1)*(Number(a.internalDate||0)-Number(b.internalDate||0));
 return rows.sort(sort==='folder'?(a,b)=>String(a.subject||'').localeCompare(String(b.subject||''),lang==='zh'?'zh-CN':'en')||byTime(a,b):byTime);
}
function renderAttachments(){const list=$('attachmentList');list.replaceChildren();const items=state.attachments||[];$('attachmentCount').textContent=items.length;for(const a of items){const row=el('div',undefined,'attachment-row');const info=el('div');info.append(el('strong',a.name),el('small',`${a.type||'文件'} · ${Math.ceil((a.size||0)/1024)} KB`));row.append(info,btn('×',()=>{state.attachments=items.filter(x=>x.id!==a.id);persist();renderAttachments()},'delete-attachment'));list.append(row)}if(!items.length)list.append(el('div',t('empty'),'empty'))}
// The mailbox itself must always remain reachable.  Binding is an optional page,
// not a gate in front of the existing mailbox home.
let bindingView=false; function render(){ syncHeader();if(detailActive)return; $('mailGuideSettings').hidden=true; const unbound=bindingView; $('reopenBinding').hidden=!!profile&&!qqAvailable; $('bindQQ').hidden=!qqAvailable; $('mailBindStatus').textContent=''; $('bindMailboxPage').hidden=!unbound; $('nav').hidden=unbound; $('mailWorkspace').hidden=unbound; $('attachmentWorkspace').hidden=unbound; if(unbound){$('bindGmail').disabled=busy; return;} $('accountState').textContent=!mailboxEnabled?(lang==='zh'?'Gmail 待接入。本站未开启真实邮箱绑定、收信或发送。请勿输入私人邮件，仅用非敏感内容体验本地草稿。':'Gmail integration pending. This site cannot link a real mailbox, read or send mail.'):profile||t('unconnected');$('config').hidden=!mailboxEnabled;$('connect').disabled=!mailboxEnabled||busy||!!token;if(!mailboxEnabled)$('connect').textContent=lang==='zh'?'Gmail 待接入':'Gmail: pending';$('disconnect').hidden=!token;$('refresh').disabled=busy||!token;$('more').hidden=!next||!token;$('more').disabled=busy;$('attachmentWorkspace').hidden=filter!=='attachments';$('mailWorkspace').hidden=filter==='attachments';if(filter==='attachments'){renderAttachments();return}if(filter==='settings'){$('mailWorkspace').hidden=true;$('mailGuideSettings').hidden=false;$('mailGuideReplay').textContent=lang==='zh'?'操作教学':'How to use';renderMailExtrasSettings();return}renderCategoryStrip();renderSortBar();$('listTitle').textContent=filter==='inbox'?t('inbox'):filter==='sent'?t('sent'):filter==='draft'?t('draft'):filter==='fav'?t('fav'):filter==='star'?t('star'):filter==='all'?t('allMail'):state.folders.find(f=>'f:'+f.id===filter)?.name||t(filter);const draft=$('draftBanner');draft.hidden=filter!=='sent'||!state.drafts.length;draft.replaceChildren();if(filter==='sent'&&state.drafts.length){const b=btn('✎ '+t('draftTop')+'（'+state.drafts.length+'）',()=>{const d=state.drafts[0];compose(d)});draft.append(b)}const list=$('list');list.replaceChildren();const rows=filter==='draft'?[]:currentRows();$('count').textContent=filter==='draft'?state.drafts.length:rows.length;if(filter==='draft'){for(const d of state.drafts){const row=el('div',undefined,'mail-row');row.append(btn(d.subject||'(无主题)',()=>compose(d),'mail-open'),btn('×',()=>{if(!confirm(lang==='zh'?'删除这份草稿？':'Delete this draft?'))return;state.drafts=state.drafts.filter(x=>x.id!==d.id);persist();render()},'heart'));list.append(row)}if(!state.drafts.length)list.append(el('div',t('empty'),'empty'));return}for(const m of rows){const row=el('div',undefined,'mail-row');const b=btn(m.subject||'(无主题)',()=>openMail(m),'mail-open');b.append(el('small',m.from||''));translateTitle(b,m);attachTouchDrag(b,m);b.draggable=true;b.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',m.id));row.append(b,btn(meta(m).star?'★':'☆',()=>update(m,{star:!meta(m).star}),'star'),btn(meta(m).fav?'♥':'♡',()=>update(m,{fav:!meta(m).fav}),'heart'));list.append(row)}if(!rows.length)list.append(listFailed?btn(['revoked','qq_auth_failed'].includes(listFailureCode)?(lang==='zh'?'邮箱授权失效，请管理绑定':'Mailbox authorization expired. Manage connection'):(lang==='zh'?'暂时无法加载，点击重试':'Unable to load. Retry'),()=>{if(['revoked','qq_auth_failed'].includes(listFailureCode)){bindingView=true;render()}else load(true)},'empty'):el('div',t('empty'),'empty'));}
function folderDialog(f){const n=el('input');n.maxLength=40;n.value=f?.name||'';n.placeholder=t('newFolder');dialog(el('h2',f?t('rename'):t('newFolder')),n,btn(t('save'),()=>{const name=n.value.trim();if(!name||state.folders.some(x=>x.name===name&&x.id!==f?.id))return;if(f)f.name=name;else state.folders.push({id:crypto.randomUUID(),name});persist();close();render()}))}function quickOrganize(){const by={};for(const m of messages){const k=(m.from||'').split('@')[1]||'未分类';by[k]=(by[k]||0)+1}say(lang==='zh'?`已完成快速整理：识别 ${Object.keys(by).length} 个发件来源。`:`Quick organize found ${Object.keys(by).length} sender groups.`)}function autoOrganize(){say(lang==='zh'?'自动整理已就绪，当前仅整理本地分类，不会删除邮件。':'Auto organize is ready; it only changes local categories and never deletes mail.')}
function header(m,k){return m.payload?.headers?.find(h=>h.name.toLowerCase()===k)?.value||''}
async function sendViaGoldy({to,subject,text}){
 if(!window.GoldyAccount?.whenReady)throw Error('统一账号尚未加载，请刷新页面后重试。');
 const account=await Promise.race([
  window.GoldyAccount.whenReady(),
  new Promise((_,reject)=>setTimeout(()=>reject(Error('统一账号连接超时，请刷新页面后重试。')),10000))
 ]);
 const user=account?.ready?account.user:null;
 if(!user?.emailVerified)throw Error('请先登录并验证 Goldy Account');
 const idToken=await user.getIdToken();
 const r=await fetch(goldyMailApi+'/email/send',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},body:JSON.stringify({to,subject,text}),credentials:'omit',cache:'no-store'});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(data.error||('SES HTTP '+r.status));
 return data;
}async function mailRequest(path,method='GET',body){
 const account=await window.GoldyAccount?.whenReady?.();
 const user=account?.ready?account.user:null;
 if(!user?.emailVerified)throw Object.assign(Error('Sign in required'),{status:401});
 const read=method==='GET'||path==='/mail/oauth/status';
 let idToken=await user.getIdToken();
 for(let i=0;i<(read?3:1);i++){
  const active=await window.GoldyAccount?.whenReady?.();
  if(active?.user?.uid!==user.uid)throw Error('Account changed');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),read?45000:35000);
  try{
   const response=await fetch(goldyMailApi+path,{method,headers:{Authorization:'Bearer '+idToken,...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),cache:'no-store',credentials:'omit',signal:ctrl.signal});
   const data=await response.json().catch(()=>({}));
   if((await window.GoldyAccount?.whenReady?.())?.user?.uid!==user.uid)throw Error('Account changed');
   if(response.ok)return data;
   if(response.status===401&&read&&i===0){idToken=await user.getIdToken(true);continue}
   const err=Object.assign(Error('Mail HTTP '+response.status),{status:response.status,code:data.reason||data.error});
   throw err;
  } catch(err){
   if(!read||i===2||err.status&&![429,500,502,503,504].includes(err.status))throw err;
   await new Promise(r=>setTimeout(r,800*(i+1)+Math.random()*300));
  } finally{clearTimeout(timer)}
 }
 throw Error('Mail unavailable');
}
async function api(path){
 if(mailProvider==='qq')return qqApi(path);
 if(!token)throw Error('尚未绑定 Gmail');
 if(path==='profile'){const p=await mailRequest('/mail/profile');return {emailAddress:p.email}}
 if(path.startsWith('messages?')){
  const query=new URLSearchParams(path.split('?')[1]||'');
  const params=new URLSearchParams({limit:query.get('maxResults')||'25'});
  if(query.get('pageToken'))params.set('page',query.get('pageToken'));
  const data=await mailRequest('/mail/messages?'+params);
  return {messages:data.messages||[],nextPageToken:data.next||''};
 }
 const match=path.match(/^messages\/([A-Za-z0-9_-]+)\?/);
 if(match)return mailRequest('/mail/messages/'+encodeURIComponent(match[1]));
 throw Error('不支持的邮件请求');
}
async function load(reset){
 if(busy||!token)return;
 busy=true;const e=epoch;render();
 try{
  const data=await api('messages?maxResults=25&includeSpamTrash=true'+(!reset&&next?'&pageToken='+encodeURIComponent(next):''));
  if(e!==epoch)return;
  const rows=(data.messages||[]).map(m=>({...m,from:m.from||'',subject:m.subject||''}));
  messages=mergeRows(messages,rows);listFailed=false;listFailureCode='';
  next=data.nextPageToken||'';

 }catch(err){if(e===epoch){console.warn('Mail list unavailable',err.status||'network');listFailureCode=err.code||'';if(!messages.length)listFailed=true}}
 finally{if(e===epoch){busy=false;render();if(token&&profile)void registerBackground()}}
}
function textPart(p){if(!p)return null;if(p.mimeType==='text/plain'&&p.body?.data&&!p.filename)return new TextDecoder().decode(Uint8Array.from(atob(p.body.data.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0)));for(const c of p.parts||[]){const s=textPart(c);if(s!==null)return s}return null}async function openMail(m){
 const request=++detailVersion, owner=mailOwner, stamp=epoch;
 const cacheKey=owner+'|'+profile+'|'+m.id;
 detailActive=m;
 const area=$('mailDetail'), listScroll=$('mailListScroll');
 if(!document.body.classList.contains('mail-reading'))savedScroll=listScroll.scrollTop; document.body.classList.add('mail-reading');
 area.hidden=false; $('mailWorkspace').hidden=true; $('nav').hidden=true;
 const back=btn(lang==='zh'?'‹ 返回':'‹ Back',closeDetail,'mail-detail-back');
 area.replaceChildren(back,el('h2',m.subject||'(无主题)'),el('p',m.from||''),el('p',lang==='zh'?'正在加载…':'Loading…','muted'));
 window.scrollTo(0,0);
 try{
  const full=detailCache.get(cacheKey)||await api('messages/'+encodeURIComponent(m.id)+'?format=full');
  if(request!==detailVersion||stamp!==epoch||owner!==mailOwner||(await window.GoldyAccount?.whenReady?.())?.user?.uid!==owner)return;
  if(detailCache.size>=30)detailCache.delete(detailCache.keys().next().value);detailCache.set(cacheKey,full);
  const bodies=window.GoldyMailReading.bodies(full);
  const pre=renderMailBody(bodies,bodies.text||(bodies.html?'':(lang==='zh'?'此邮件没有可显示的正文。':'No displayable message body.')));
  const content=bodies.text||pre.innerText||pre.textContent;
  // Render only text: never execute or expose untrusted HTML or tracking resources.
  const select=el('select');const o=el('option',t('none'));o.value='';select.append(o);
  for(const f of state.folders){const opt=el('option',f.name);opt.value=f.id;select.append(opt)}
  select.value=meta(m).folder||'';select.onchange=()=>{state.meta[mk(m)]={...meta(m),folder:select.value};persist()};
  const actions=el('div',undefined,'mail-reading-actions'),category=el('label',t('move'),'mail-reading-category'),pair=el('div',undefined,'mail-reading-pair');category.append(select);actions.append(category,pair);
  const heading=el('h2',m.subject||'(无主题)');const date=Number(m.internalDate)?new Date(Number(m.internalDate)).toLocaleString():String(full.date||'');
  area.replaceChildren(back,heading,el('p',full.from||m.from||''),el('small',date),pre,actions,
  ...(mailProvider==='qq'?(full.attachments||[]).map(a=>btn((a.name||t('attachments'))+' · '+Math.ceil(a.size/1024)+' KB',()=>qqDownload(m,a))):[]));
  pair.append(
  btn(t('reply'),()=>compose({to:full.from||m.from||'',subject:'Re: '+m.subject})),
  btn(t('forward'),()=>compose({subject:'Fwd: '+m.subject,body:content})));
  if(full.attachments?.length&&mailProvider!=='qq'){for(const a of full.attachments)area.append(el('p',a.name+' · '+Math.ceil(a.size/1024)+' KB','muted'))}
  translateDetail(area,heading,pre,full,m,request);
 }catch(err){if(request===detailVersion&&stamp===epoch){area.replaceChildren(back,el('h2',m.subject||''),el('p',lang==='zh'?'暂时无法加载，请重试。':'Unable to load. Please retry.'),btn(lang==='zh'?'重试':'Retry',()=>openMail(m)));}}
}
function compose(d={}){const to=el('input'),sub=el('input'),body=el('textarea'),files=el('input');files.type='file';files.multiple=true;to.value=d.to||'';sub.value=d.subject||'';body.value=d.body||'';const label=(k,n)=>{const l=el('label',t(k));l.append(n);return l};const save=btn(t('save'),()=>{const item={id:d.id||crypto.randomUUID(),to:to.value,subject:sub.value,body:body.value};state.drafts=state.drafts.filter(x=>x.id!==item.id).concat(item);for(const f of files.files||[])state.attachments=(state.attachments||[]).concat({id:crypto.randomUUID(),name:f.name,size:f.size,type:f.type});if(persist()){close();filter='draft';render()}});const send=btn(t('send'),async()=>{if(mailProvider!=='qq')return;if(send.disabled)return;send.disabled=true;try{const data={to:to.value.trim(),subject:sub.value.trim(),text:body.value};if(mailProvider==='qq'){
 if(files.files?.length)throw Error(lang==='zh'?'暂不支持添加发信附件。':'Sending attachments is not available yet.');
 const uid=qqUid;const owner=await qqAccount();if(owner?.uid!==uid)throw Error('Goldy Account changed.');
 const sent=await mailRequest('/mail/qq/send','POST',data);
 if(sent.status!=='accepted')throw Error('QQ SMTP did not confirm acceptance.');
 close();say('QQ 邮件服务器已接受邮件。','QQ accepted the message.');
 }else{await sendViaGoldy(data);close();say('邮件已通过 Amazon SES 发送。','Email sent through Amazon SES.');}}catch(err){say('暂时无法确认发送，请先检查已发送邮件。','Send not confirmed; check Sent before retrying.')}finally{send.disabled=false}});dialog(el('h2',t('compose')||'写邮件'),label('to',to),label('subject',sub),label('body',body),el('label',t('attachments')),files,send,save,btn(t('cancel'),close))}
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
  const account=await Promise.race([
   window.GoldyAccount.whenReady(),
   new Promise((_,reject)=>setTimeout(()=>reject(Error('账号恢复超时，请刷新页面重试。')),10000))
  ]);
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
async function disconnect(){
 if(busy)return;
 busy=true;render();
 try{
  await mailRequest(mailProvider==='qq'?'/mail/qq/unbind':'/mail/unbind','POST');
  mailProvider='gmail';qqUid='';
  epoch++;token='';profile='';messages=[];next='';detailCache.clear();bindingView=false;busy=false;render();
  say('邮箱已解除绑定。','Mailbox disconnected.');
 }catch(err){busy=false;render();say('解除绑定失败：'+err.message,'Disconnect failed: '+err.message)}
}
let restoring=false;
async function restoreMailbox(){
 if(restoring||busy||token)return;
 if(!window.GoldyAccount?.whenReady)return;
 restoring=true;
 try{
  const account=await window.GoldyAccount.whenReady();
  if(!account?.ready||!account.user?.emailVerified)return;
  const result=await mailRequest('/mail/oauth/status','POST');
  if(result.status==='active'&&result.email){
   mailProvider='gmail';qqUid='';mailOwner=account.user.uid;profile=result.email;token='server-linked';bindingView=false;filter='inbox';epoch++;render();await load(true);
   if(new URLSearchParams(location.search).get('mail')==='linked')say('邮箱已成功绑定。','Mailbox linked successfully.');
  }else if(new URLSearchParams(location.search).get('mail')==='linked'){
   bindingView=true;render();say('授权已返回，但绑定尚未生效。请重试。','Authorization returned but the mailbox is not linked.');
  }
  const reason=new URLSearchParams(location.search).get('reason');
  if(new URLSearchParams(location.search).get('mail')==='error'){
   bindingView=true;render();say('绑定失败：'+(reason||'请重新授权'),'Connection failed: '+(reason||'Retry authorization'));
  }
  if(new URLSearchParams(location.search).has('mail'))history.replaceState(null,'',location.pathname+location.hash);
 }catch(err){console.warn('Mail status unavailable',err.status||'network')}
 finally{restoring=false}
}
$('skipBinding').onclick=()=>{bindingView=false;filter='inbox';render()};$('reopenBinding').onclick=()=>{bindingView=true;render();void detectQQ()};$('bindGmail').onclick=()=>connect(); $('bindOutlook').onclick=()=>{$('bindHint').textContent=lang==='zh'?'Outlook 授权接口尚未接入。':'Outlook is not available yet.'}; $('bindOther').onclick=()=>{$('bindHint').textContent=lang==='zh'?'其他邮箱授权接口尚未接入。':'Other providers are not available yet.'}; $('clientId').value=state.clientId;$('saveConfig').onclick=()=>{state.clientId=$('clientId').value.trim();if(persist())say('已保存客户端 ID。','Client ID saved.')};$('connect').onclick=connect;$('disconnect').onclick=disconnect;$('refresh').onclick=()=>load(true);$('more').onclick=()=>load(false);$('searchToggle').onclick=()=>{$('search').hidden=!$('search').hidden;if(!$('search').hidden){$('search').focus()}};$('search').oninput=render;$('newFolder').onclick=()=>folderDialog();$('newCategoryShortcut').onclick=()=>folderDialog();$('quickOrganize').onclick=quickOrganize;$('autoOrganize').onclick=autoOrganize;$('sortTime').onclick=()=>{if(sort==='time'&&!mailMark)ascending=!ascending;sort='time';mailMark='';if(filter==='fav'||filter==='star')filter='all';render()};
$('sortFolder').onclick=()=>{sort='folder';mailMark='';if(filter==='fav'||filter==='star')filter='all';render()};
function toggleMailMark(mark){if(filter==='fav'||filter==='star'||filter==='draft')filter='all';mailMark=mailMark===mark?'':mark;render()}
$('importantFilter').onclick=()=>toggleMailMark('star');$('favoriteFilter').onclick=()=>toggleMailMark('fav');$('attachmentPicker').onchange=e=>{for(const f of e.target.files||[])state.attachments=(state.attachments||[]).concat({id:crypto.randomUUID(),name:f.name,size:f.size,type:f.type});persist();e.target.value='';renderAttachments()};$('clearAttachments').onclick=()=>{if(confirm(lang==='zh'?'清空附件记录？':'Clear attachment records?')){state.attachments=[];persist();renderAttachments()}};$('language').onclick=()=>language(lang==='zh'?'en':'zh');$('nav').onclick=e=>{const b=e.target.closest('[data-route]');if(!b)return;mailMark='';$('nav').querySelectorAll('button').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page');filter=b.dataset.route==='inbox'?'inbox':b.dataset.route==='sent'?'sent':b.dataset.route==='draft'?'draft':b.dataset.route==='favorites'?'fav':'settings';if(filter==='settings'){$('accounts').scrollIntoView({behavior:'smooth'})}render()};$('bindQQ').onclick=qqDialog;language(lang);
async function qqAccount(){
 const s=await window.GoldyAccount?.whenReady?.();
 return s?.ready&&s.user?.emailVerified?s.user:null;
}
async function detectQQ(){
 try{
  const user=await qqAccount();if(!user)return;
  const q=await mailRequest('/mail/qq/status');
  if(typeof q.linked!=='boolean'||(await qqAccount())?.uid!==user.uid)return;
  qqAvailable=true;if(q.linked&&q.email&&!token&&!bindingView){mailOwner=user.uid;qqUid=user.uid;mailProvider='qq';profile=q.email;token='server-linked';epoch++;render();await load(true)}else render();
 }catch{}
}
async function qqDialog(){
 const user=await qqAccount();
 if(!user||!qqAvailable){return openPilotAccount();}
 let existing;
 try{existing=await mailRequest('/mail/qq/status');}catch{return say('QQ 邮箱暂不可用。','QQ Mail is not available.');}
 if((await qqAccount())?.uid!==user.uid)return;
 const address=el('input'),code=el('input'),zh=lang==='zh';
 const feedback=el('p');feedback.setAttribute('role','status');
 const label=(v,input)=>{const l=el('label',v);l.append(input);return l;};
 address.type='email';address.autocapitalize='none';address.autocomplete='off';address.spellcheck=false;address.maxLength=254;address.value=existing.email||'';
 code.type='password';code.autocomplete='off';code.maxLength=128;address.className='mail-credential';
 const secretWrap=el('div',undefined,'mail-secret-wrap');code.className='mail-credential';
 const eye=btn('',()=>{const show=code.type==='password';code.type=show?'text':'password';eye.setAttribute('aria-pressed',String(show));eye.setAttribute('aria-label',show?(zh?'隐藏授权码':'Hide code'):(zh?'显示授权码':'Show code'))},'mail-secret-eye');
 eye.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';eye.setAttribute('aria-label',zh?'显示授权码':'Show code');eye.setAttribute('aria-pressed','false');secretWrap.append(code,eye);

 // Input is not written to preferences, controls outside this drawer, logs or URLs.
 const activate=async email=>{
  if((await qqAccount())?.uid!==user.uid)return;
  epoch++;busy=false;mailOwner=user.uid;detailCache.clear();mailProvider='qq';qqUid=user.uid;profile=email;token='server-linked';
  filter='inbox';messages=[];next='';bindingView=false;close();render();await load(true);
 };
 const save=btn(zh?'绑定 QQ 邮箱':'Connect QQ Mail',async()=>{
  if(save.disabled)return;
  const input={email:address.value.trim(),code:code.value.trim()};
  if(!/^[A-Za-z0-9_+.-]+@qq\.com$/i.test(input.email)||!input.code){feedback.textContent=zh?'请输入 QQ 邮箱地址和授权码。':'Enter your QQ Mail address and authorization code.';return;}
  save.disabled=true;code.value='';
  try{
   if((await qqAccount())?.uid!==user.uid)throw Error();
   const r=await mailRequest('/mail/qq/bind','POST',input);
   if(r.linked!==true||!r.email)throw Error();
   await activate(r.email);
  }catch(err){feedback.textContent=err.status===400?(zh?'请核对邮箱地址和授权码。':'Check address and authorization code.'):(zh?'暂时无法完成绑定，请重试。':'Unable to connect right now. Try again.');}
  finally{save.disabled=false;}
 });
 dialog(el('h2',zh?'QQ 邮箱':'QQ Mail'),
  ...(existing.linked&&existing.email?[btn((zh?'打开 ':'Open ')+existing.email,()=>activate(existing.email))]:[]),
  label(zh?'QQ 邮箱地址':'QQ Mail address',address),label(zh?'邮箱授权码':'Mail authorization code',secretWrap),el('small',zh?'绑定成功后安全保存授权，无需重复输入。':'Authorization is securely saved after connecting.'),feedback,save);
}
async function qqApi(path){
 if((await qqAccount())?.uid!==qqUid){
  epoch++;busy=false;profile='';token='';qqUid='';messages=[];mailProvider='gmail';render();
  throw Error('Goldy Account changed.');
 }
 if(path.startsWith('messages?')){
  const uid=qqUid;const calls=await Promise.allSettled(['inbox','sent'].map(k=>mailRequest('/mail/qq/messages?folder='+k)));
  if(mailProvider!=='qq'||uid!==qqUid||(await qqAccount())?.uid!==uid)throw Error('Goldy Account changed.');
  if(calls.every(r=>r.status==='rejected'))throw calls[0].reason;
  return {messages:calls.flatMap(r=>r.status==='fulfilled'?(r.value.messages||[]):[])};
 }
 const id=path.match(/^messages\/((?:inbox|sent)-[1-9][0-9]{0,9})\?/);
 if(!id)throw Error('Invalid QQ message.');
 const uid=qqUid;const full=await mailRequest(qqPath(id[1]));
 if(mailProvider!=='qq'||uid!==qqUid||(await qqAccount())?.uid!==uid)throw Error('Goldy Account changed.');
 return full;
}
function qqPath(id){
 const [kind,uid]=id.split('-');
 return '/mail/qq/message?'+new URLSearchParams({folder:kind,uid}).toString();
}
async function qqDownload(m,a){
 try{
  const e=epoch, user=await qqAccount();if(mailProvider!=='qq'||user?.uid!==qqUid)return;
  const r=await mailRequest(qqPath(m.id)+'&attachment='+encodeURIComponent(a.index));
  if(e!==epoch||(await qqAccount())?.uid!==user.uid)return;
  if(typeof r.data!=='string'||r.data.length>2800000)throw Error();
  const blob=new Blob([Uint8Array.from(atob(r.data),n=>n.charCodeAt(0))],{type:'application/octet-stream'});
  const url=URL.createObjectURL(blob),anchor=el('a');
  anchor.href=url;anchor.download=String(r.name||'attachment').replace(/[^\p{L}\p{N}. _()-]/gu,'_').slice(0,150)||'attachment';
  document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
 }catch{say('QQ 附件下载失败。','QQ attachment download failed.');}
}


async function openPilotAccount(){
 const user=await qqAccount();
 if(!user){
  window.GoldyOnboarding?.openAccount?.();
  return say('请用已验证的 Goldy Account 登录。','Sign in with your verified Goldy Account.');
 }
 await detectQQ();
 if(!qqAvailable)say('当前账号没有 QQ 测试权限。','This account does not have QQ pilot access.');
}
const pilotOther=$('bindOther');
pilotOther.onclick=openPilotAccount;
pilotOther.querySelector('strong').removeAttribute('data-t');
pilotOther.querySelector('small').removeAttribute('data-t');
function paintPilotLabels(){
 const zh=lang==='zh';
 pilotOther.querySelector('strong').textContent=zh?'Goldy Account 登录':'Goldy Account sign-in';
 pilotOther.querySelector('small').textContent=zh?'登录后检查 QQ 测试权限':'Sign in to check QQ pilot access';
}
paintPilotLabels();
document.addEventListener('click',()=>queueMicrotask(paintPilotLabels));


function mergeRows(previous,incoming){const map=new Map(previous.map(m=>[m.id,m]));for(const m of incoming)map.set(m.id,m);return [...map.values()]}
function closeDetail(){detailVersion++;detailActive=null;document.body.classList.remove('mail-reading');$('mailDetail').hidden=true;$('mailDetail').replaceChildren();render();$('mailListScroll').scrollTop=savedScroll;window.scrollTo(0,0)}
function syncHeader(){
 const hdr=document.querySelector('header #goldy-onboarding'),brand=hdr?.querySelector('.goldy-header-brand'),logo=hdr?.querySelector('.goldy-header-logo');
 if(!brand||!logo)return;
 let address=hdr.querySelector('.mail-header-address');
 if(!address){address=btn('',()=>{$('reopenBinding').click()},'mail-header-address');brand.insertAdjacentElement('afterend',address)}
 address.textContent=profile||t('connect');address.title=address.textContent;
 // Keep the shared brand and its grid cell unchanged: address is an absolutely positioned sibling.
 brand.classList.add('mail-brand-with-address');
 $('reopenBinding').style.setProperty('display','none','important');$('mailBindStatus').hidden=true;
 if(!logo.dataset.mailAvatar){logo.dataset.mailAvatar='yes';logo.dataset.mailOriginal=logo.getAttribute('src');logo.tabIndex=0;logo.setAttribute('role','button');logo.onclick=chooseAvatar;logo.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseAvatar()}}}
 logo.setAttribute('aria-label',lang==='zh'?'更换头像':'Change avatar');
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
function moveMail(m,id){if(!state.folders.some(f=>f.id===id))return;const previous=meta(m).folder||'';update(m,{folder:id});const notice=el('div',undefined,'mail-undo');notice.append(el('span',lang==='zh'?'已归类':'Moved'),btn(lang==='zh'?'撤销':'Undo',()=>{update(m,{folder:previous});notice.remove()}));document.body.append(notice);setTimeout(()=>notice.remove(),5000)}
function attachTouchDrag(button,m){
 let timer,active=false,x=0,y=0,target=null,lastX=0,lastY=0,frame=0,ghost=null;
 function hit(){const rail=$('categoryStrip'),r=rail.getBoundingClientRect();if(lastY>=r.top&&lastY<=r.bottom){if(lastX<r.left+24)rail.scrollLeft-=7;else if(lastX>r.right-24)rail.scrollLeft+=7}
 const next=document.elementFromPoint(lastX,lastY)?.closest('[data-mail-folder]');if(next!==target){target?.classList.remove('drive-drop-target');target=next;target?.classList.add('drive-drop-target')}if(ghost){ghost.style.left=Math.max(0,Math.min(innerWidth-150,lastX-75))+'px';ghost.style.top=Math.max(0,lastY-55)+'px'}if(active)frame=requestAnimationFrame(hit)}
 function stop(drop){clearTimeout(timer);cancelAnimationFrame(frame);if(!active)return;active=false;ghost?.remove();ghost=null;button.classList.remove('mail-dragging');target?.classList.remove('drive-drop-target');const id=target?.dataset.mailFolder;target=null;button.dataset.skipTap='1';setTimeout(()=>delete button.dataset.skipTap,500);if(drop&&id)moveMail(m,id)}
 button.addEventListener('touchstart',e=>{if(e.touches.length!==1)return;const t=e.touches[0];x=lastX=t.clientX;y=lastY=t.clientY;timer=setTimeout(()=>{active=true;button.classList.add('mail-dragging');ghost=el('div',m.subject||'','mail-drag-ghost');document.body.append(ghost);frame=requestAnimationFrame(hit)},450)},{passive:true});
 button.addEventListener('touchmove',e=>{const t=e.touches[0];if(!t)return;lastX=t.clientX;lastY=t.clientY;if(!active&&Math.hypot(lastX-x,lastY-y)>10)clearTimeout(timer);if(active&&e.cancelable)e.preventDefault()},{passive:false});
 button.addEventListener('touchend',e=>{if(active&&e.cancelable)e.preventDefault();stop(true)});button.addEventListener('touchcancel',()=>stop(false));button.addEventListener('contextmenu',e=>e.preventDefault());
 button.addEventListener('click',e=>{if(button.dataset.skipTap){e.stopImmediatePropagation();e.preventDefault()}},true);
}
async function syncMailbox(){
 if(syncRunning||document.visibilityState==='hidden'||navigator.onLine===false)return;
 syncRunning=true;
 try{
  const a=await window.GoldyAccount?.whenReady?.();if(!a?.ready)return;
  const u=a.user?.emailVerified?a.user.uid:'';
  if(mailOwner&&mailOwner!==u){resetQQAccess();detailCache.clear();window.GoldyMailExtras?.clear();void window.GoldyMailExtras?.clearDevicePush();epoch++;token='';profile='';messages=[];next='';busy=false;mailOwner='';if(detailActive)closeDetail();render()}
  if(!u)return;mailOwner=u;syncHeader();
  if(!token){await detectQQ()}else if(!bindingView)await load(true);maybeMailGuide(u);if(token&&profile)void registerBackground();
 }catch(err){console.warn('Mail sync unavailable',err.status||'network')}finally{syncRunning=false}
}
document.addEventListener('goldy:chrome-ready',()=>{syncHeader();void syncMailbox()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void syncMailbox()});
window.addEventListener('online',()=>void syncMailbox());
window.addEventListener('goldy:account-state',()=>{if(document.body.dataset.goldyAccountState==='signed-out'&&mailOwner){resetQQAccess();epoch++;token='';profile='';messages=[];next='';busy=false;mailOwner='';detailCache.clear();window.GoldyMailExtras?.clear();void window.GoldyMailExtras?.clearDevicePush();if(detailActive)closeDetail();render()}void syncMailbox()});
setInterval(()=>void syncMailbox(),300000);
setTimeout(()=>void syncMailbox(),1500);

function maybeMailGuide(uid){
 if(bindingView||detailActive||$('dialog').open||!$('mailWorkspace')||$('mailWorkspace').hidden)return;
 const common=document.getElementById('goldy-coachmark');if(common&&!common.hidden)return;
 const key='goldy.mail.guide.count.'+uid,session='goldy.mail.guide.session.'+uid;
 try{if(sessionStorage.getItem(session))return;const count=Number(localStorage.getItem(key)||0);if(count>=2)return;sessionStorage.setItem(session,'1');localStorage.setItem(key,String(count+1));showMailGuide()}catch{}
}
function showMailGuide(){
 const steps=[['.mail-header-address','绑定邮箱','Connect mailbox','点击邮箱地址进入绑定或管理。','Tap the email address to connect or manage your mailbox.'],['#newCategoryShortcut','新建分类','New category','创建自己的邮件文件夹。','Create your own folders.'],['#categoryStrip','拖拽归类','Drag to categorize','手机长按邮件标题，拖入上方已创建的分类；电脑直接拖动。','Touch and hold a message title, then drag it into a category; on desktop, drag directly.'],['#list','邮件阅读','Read messages','点击邮件打开全页阅读；星星和爱心仍可单独操作。','Tap a message for full-page reading; stars and hearts remain independent.'],['#quickOrganize','邮件整理','Organize','使用极速整理和自动整理。','Use quick organize and auto organize.']];
 let index=0,highlight=null;const panel=el('div',undefined,'mail-guide-panel');panel.setAttribute('role','dialog');
 const finish=()=>{highlight?.classList.remove('mail-guide-highlight');panel.remove()};
 const paint=()=>{highlight?.classList.remove('mail-guide-highlight');const step=steps[index];highlight=document.querySelector(step[0]);highlight?.classList.add('mail-guide-highlight');panel.replaceChildren(el('strong',step[lang==='zh'?1:2]),el('p',step[lang==='zh'?3:4]),el('small',(index+1)+' / '+steps.length),btn(lang==='zh'?'跳过':'Skip',finish),btn(lang==='zh'?'上一步':'Previous',()=>{if(index>0){index--;paint()}}),btn(index===steps.length-1?(lang==='zh'?'完成':'Done'):(lang==='zh'?'下一步':'Next'),()=>{if(++index===steps.length)finish();else paint()}));panel.querySelectorAll('button')[1].disabled=index===0};
 document.body.append(panel);paint();
}
$('mailGuideReplay').onclick=()=>{filter='inbox';$('nav').querySelectorAll('button').forEach(b=>b.toggleAttribute('aria-current',b.dataset.route==='inbox'));$('nav').querySelector('[data-route=inbox]').setAttribute('aria-current','page');render();showMailGuide()};

function renderMailBody(full,content){
 const html=typeof full.html==='string'&&full.html.trim()?full.html:(/^\s*(?:<!doctype html|<html[\s>]|<body[\s>]|<div[\s>]|<p[\s>])/i.test(content)?content:'');
 if(!html)return window.GoldyMailReading.linkText(el('pre',undefined,'mail-detail-text'),content);
 // Inert template; copy text and safe formatting only. No scripts, forms, remote images, styles or automatic network requests.
 const template=el('template');template.innerHTML=html;
 const safe=el('div',undefined,'mail-detail-html'),allowed=new Set(['P','DIV','BR','B','STRONG','I','EM','U','UL','OL','LI','BLOCKQUOTE','H1','H2','H3','H4','TABLE','THEAD','TBODY','TR','TD','TH','PRE','CODE','A']);
 const blocked=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','LINK','META','SVG','MATH','IMG','VIDEO','AUDIO']);
 function copy(src,dest){for(const n of src.childNodes){if(n.nodeType===3){dest.append(document.createTextNode(n.textContent));continue}if(n.nodeType!==1||blocked.has(n.tagName))continue;
 if(!allowed.has(n.tagName)){copy(n,dest);continue}const out=el(n.tagName.toLowerCase());if(n.tagName==='A'){try{const u=new URL(n.getAttribute('href'));if(['http:','https:','mailto:'].includes(u.protocol)){out.href=u.href;out.target='_blank';out.rel='noopener noreferrer'}}catch{}}
 copy(n,out);dest.append(out)}}
 copy(template.content,safe);return safe;
}


// Background registration uses the verified account, never exposes stored credentials.
let backgroundAttempt='',backgroundBusy=false;
function mailExtrasProvider(){return mailProvider==='qq'?'qq':'gmail'}
function extrasScope(){return mailOwner+'|'+profile+'|'+mailExtrasProvider()}
function cloudConsent(){try{return !!mailOwner&&localStorage.getItem('goldy.mail.translation.consent.'+mailOwner)==='yes'}catch{return false}}
function translateOptions(){return {scope:extrasScope(),allowRemote:cloudConsent(),remote:async(texts,source,target)=>{
 const r=await mailRequest('/mail/translate','POST',{texts,source,target,consent:true});return r.texts;
}}}
async function registerBackground(){
 const key=extrasScope();if(!mailOwner||!profile||backgroundBusy||backgroundAttempt===key||!window.GoldyMailExtras)return;
 backgroundBusy=true;
 try{await window.GoldyMailExtras.register(mailRequest,mailExtrasProvider(),lang);if(extrasScope()===key)backgroundAttempt=key}catch{}finally{backgroundBusy=false}
}
let titleQueue=Promise.resolve();
function translateTitle(button,m){
 if(!window.GoldyMailExtras||!mailOwner)return;
 const target=lang,scope=extrasScope(),original=m.subject||'';
 titleQueue=titleQueue.catch(()=>{}).then(async()=>{
  if(!button.isConnected||extrasScope()!==scope||lang!==target)return;
  const r=await window.GoldyMailExtras.translate(original,target,translateOptions());
  if(r.translated&&button.isConnected&&extrasScope()===scope&&lang===target&&button.firstChild?.nodeType===3){button.firstChild.textContent=r.text;button.title=original}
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
   if(title.unavailable||content.unavailable){const hint=el('small',target==='zh'?'当前翻译不可用，已保留原文。':'Translation unavailable; original preserved.','muted');heading.after(hint)}return;
  }
  const translated=window.GoldyMailReading.linkText(el('div',undefined,'mail-translated-body'),content.text);let mode='translated';
  const modes=[['original','原文','Original'],['translated','译文','Translation'],['both','双语','Bilingual']];
  const bar=el('div',undefined,'mail-reading-modes');
  const buttons=modes.map(([id,zh,en])=>btn(target==='zh'?zh:en,()=>{mode=id;paint()}));bar.append(...buttons);
  function paint(){heading.textContent=mode==='original'||!title.translated?originalTitle:mode==='both'?originalTitle+' / '+title.text:title.text;
   body.hidden=mode==='translated'&&content.translated;translated.hidden=mode==='original'||!content.translated;
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(modes[i][0]===mode)))}
  body.after(translated);control.replaceWith(bar);paint();
 }catch{if(detailVersion===version&&heading.isConnected)heading.after(el('small',target==='zh'?'翻译暂不可用，已保留原文。':'Translation unavailable; original preserved.','muted'))}
}
function renderMailExtrasSettings(){
 const panel=$('mailExtrasSettings');if(!panel)return;panel.replaceChildren();
 if(!token||!profile||!mailOwner)return;
 const zh=lang==='zh',owner=mailOwner;
 const push=btn(zh?'开启新邮件通知':'Enable new mail notifications',async()=>{
  push.disabled=true;try{await window.GoldyMailExtras.enablePush((...args)=>{if(owner!==mailOwner)throw Error('account_changed');return mailRequest(...args)},mailExtrasProvider(),lang);say('已登记新邮件通知，实际接收取决于后台任务和系统权限。','Notifications registered; delivery depends on background service and permissions.')}catch{say('通知暂不可用或未授权。','Notifications unavailable or not permitted.')}finally{push.disabled=false}
 });
 const stop=btn(zh?'关闭通知':'Disable notifications',async()=>{try{await mailRequest('/mail/sync/register','POST',{provider:mailExtrasProvider(),lang,clearToken:true});say('已关闭新邮件通知。','Notifications disabled.')}catch{say('未能关闭通知，请重试。','Unable to disable notifications.')}});
 const cloud=btn(cloudConsent()?(zh?'撤回云端翻译同意':'Withdraw cloud translation consent'):(zh?'允许云端翻译':'Allow cloud translation'),()=>{
  if(owner!==mailOwner)return;
  if(cloudConsent()){localStorage.removeItem('goldy.mail.translation.consent.'+owner);window.GoldyMailExtras.clear()}
  else if(confirm(zh?'允许将需要翻译的邮件文字发送给已配置的云端翻译服务？原始邮件不会被修改。':'Allow email text requiring translation to be sent to the configured cloud translation service? Original mail is not modified.'))localStorage.setItem('goldy.mail.translation.consent.'+owner,'yes');
  render();
 });
 panel.append(push,stop,cloud);
}
