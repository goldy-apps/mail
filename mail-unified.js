/* Verified, per-Goldy-account mailbox directory and local-first inbox snapshots.
 * No provider credentials, new permissions, sends, remote mailbox mutation or
 * cloud backup. Each row retains its provider + address + UID identity. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GoldyMailUnified=api})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const providers=['gmail','qq','ali'], norm=x=>String(x||'').trim().toLowerCase();
 const validEmail=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+$/.test(x);
 const scope=(uid,p,email)=>JSON.stringify([uid,p,norm(email)]);
 const listKey=sc=>JSON.stringify(['unified-inbox',sc]);
 function validRow(p,m){return m&&typeof m.id==='string'&&(p==='gmail'?/^[A-Za-z0-9_-]{1,128}$/.test(m.id):/^(inbox|sent)-[1-9][0-9]{0,9}$/.test(m.id)&&Number(m.id.split('-')[1])<=0xffffffff)}
 function merge(p,old,rows){const map=new Map();for(const m of [...old,...rows])if(validRow(p,m)){const prev=map.get(m.id);const sameValidity=p==='gmail'||!prev?.mailboxValidity||!m.mailboxValidity||prev.mailboxValidity===m.mailboxValidity;map.set(m.id,prev&&sameValidity&&prev.attachmentMetadataVersion===1&&m.attachmentMetadataVersion!==1?{...m,attachmentMetadataVersion:1,hasAttachments:prev.hasAttachments,attachments:prev.attachments,inlineAttachments:prev.inlineAttachments}:m)}return [...map.values()]}
 function decodeStatus(p,d){if(p==='gmail'){if(d?.status==='active'&&validEmail(d.email))return {linked:true,email:d.email.trim()};if(['missing','revoked'].includes(d?.status))return {linked:false};}else if(d?.linked===true&&validEmail(d.email))return {linked:true,email:d.email.trim()};else if(d?.linked===false)return {linked:false};throw Error('mailbox_status_unconfirmed')}
 function create({request,cache,activeUid,onChange=()=>{},online=()=>true,now=()=>Date.now()}){
  let uid='',generation=0,hydrated=false,hydrateJob=null,refreshJob=null,entries=new Map(),errors=new Set(),checked=new Set(),unlinked=new Set(),changedAt=0,opening=new WeakMap();
  const same=(u,g)=>Boolean(u&&u===uid&&g===generation&&activeUid()===u);
  const emit=()=>{if(activeUid()===uid)onChange()};
  const reset=(u='')=>{uid=u;generation++;hydrated=false;hydrateJob=null;refreshJob=null;entries=new Map();errors=new Set();checked=new Set();unlinked=new Set();changedAt=0};
  function owner(u){if(!u||u!==activeUid())return false;if(u!==uid)reset(u);return true}
  const entry=(p,email)=>entries.get(p)?.scope===scope(uid,p,email)?entries.get(p):null;
  const writes=new Map();
  const safe=async p=>{try{return await p}catch{return null}};
  const status=async(p,u)=>decodeStatus(p,await request(p==='gmail'?'/mail/oauth/status':'/mail/'+p+'/status',p==='gmail'?'POST':'GET',undefined,u));
  function snapshots(){return activeUid()===uid?[...entries.values()].map(e=>({...e,rows:[...e.rows]})):[]}
  function getError(){return activeUid()===uid?{pending:!hydrated||checked.size<providers.length,running:!!refreshJob,failed:errors.size}: {pending:false,running:false,failed:0}}
  async function saveDirectory(u,g){if(!same(u,g))return;const queued=(writes.get(u)||Promise.resolve()).then(()=>same(u,g)?safe(cache.setDirectory(u,[...entries.values()].map(e=>({provider:e.provider,email:e.email})))):null);writes.set(u,queued);await queued;if(writes.get(u)===queued)writes.delete(u);}
  async function loadCache(e,u,g){
   const revision=e.revision;const [native,own]=await Promise.all([safe(cache.getList(e.scope)),safe(cache.getList(listKey(e.scope)))]);
   if(!same(u,g)||entry(e.provider,e.email)!==e||e.revision!==revision)return;
   // A true newer snapshot preserves newer removals, rather than unioning stale inbox rows.
   if(Array.isArray(native?.rows))e.nativeKnown=native.rows.map(m=>m.id);
   const src=(Number(native?.savedAt)||0)>(Number(own?.savedAt)||0)?native:own||native;
   if(src&&Array.isArray(src.rows)){e.rows=merge(e.provider,[],src.rows);e.next=String(src.next||'');e.cursor=src.cursor||'';e.savedAt=Number(src.savedAt)||0;e.loaded=true;e.ownSnapshot=src===own;e.revision++}
  }
  function add(u,p,email){if(!providers.includes(p)||!validEmail(email))return null;unlinked.delete(p);let e=entry(p,email);if(!e){e={provider:p,email:email.trim(),scope:scope(u,p,email),rows:[],next:'',cursor:'',savedAt:0,loaded:false,ownSnapshot:false,revision:0};entries.set(p,e)}return e}
  async function hydrate(u){
   if(!owner(u))return;if(hydrated)return;if(hydrateJob)return hydrateJob;const g=generation;
   hydrateJob=(async()=>{const saved=await safe(cache.getDirectory(u));if(!same(u,g))return;
    const jobs=[];for(const b of Array.isArray(saved)?saved:[])if(providers.includes(b.provider)&&validEmail(b.email)&&!entries.has(b.provider)){const e=add(u,b.provider,b.email);jobs.push(loadCache(e,u,g))}
    await Promise.all(jobs);if(!same(u,g))return;hydrated=true;emit();
   })().finally(()=>{if(same(u,g))hydrateJob=null});return hydrateJob;
  }
  async function noteActive(u,p,email,rows,next,cursor,savedAt=0){
   if(!owner(u)||!providers.includes(p)||!validEmail(email))return;
   if(entries.has(p)&&!entry(p,email)){generation++;refreshJob=null;hydrateJob=null;hydrated=false;changedAt=0;}
   const g=generation,e=add(u,p,email);checked.add(p);errors.delete(p);
   if(Array.isArray(rows)&&savedAt>=e.savedAt&&savedAt>0){const newIds=new Set(rows.map(m=>m.id)),removed=new Set((e.nativeKnown||(!rows.length&&!next?e.rows.map(m=>m.id):[])).filter(id=>!newIds.has(id)));e.rows=merge(p,e.rows.filter(m=>!removed.has(m.id)),rows);e.nativeKnown=[...newIds];if(!e.ownSnapshot)e.next=String(next||'');e.cursor=cursor||e.cursor||'';e.savedAt=savedAt;e.loaded=true;e.revision++}
   await saveDirectory(u,g);if(same(u,g))emit();
  }
  async function forget(u,p,email){
   if(!owner(u))return;const e=entry(p,email);if(!e)return;
   // Invalidate every pending old-provider result before the next discovery.
   generation++;hydrateJob=null;refreshJob=null;checked.add(p);unlinked.add(p);entries.delete(p);changedAt=0;const g=generation;emit();await saveDirectory(u,g);if(same(u,g)&&!entry(p,email))await safe(cache.clearScope?.(listKey(e.scope)));
  }
  async function verify(u,p,email){if(!owner(u))return false;const g=generation,before=entry(p,email);
   const s=await status(p,u);if(!same(u,g)||entry(p,email)!==before)return false;
   if(!s.linked||norm(s.email)!==norm(email)){await forget(u,p,email);return false}return Boolean(entry(p,email));
  }
  async function fetchRows(e,u,g,more=false){
   const p=e.provider,old=e.rows,revision=e.revision;let rows=old,next=e.next,cursor=e.cursor;
   if(!same(u,g)||entry(p,e.email)!==e)return;
   if(p==='gmail'){
    if(more&&!next)return;
    let delta=false;
    if(!more&&typeof cursor==='string'&&cursor){
     try{const d=await request('/mail/changes?cursor='+encodeURIComponent(cursor),'GET',undefined,u);
      if(d?.cursor&&!d.gap){const removed=new Set(d.removed||[]);rows=merge(p,old.filter(m=>!removed.has(m.id)),d.messages||[]);cursor=d.cursor;delta=true}}catch{}
    }
    if(!delta){
     if(!more){try{const baseline=await request('/mail/changes','GET',undefined,u);cursor=baseline?.cursor||''}catch{cursor=''}}
     const q=new URLSearchParams({limit:'25'});if(more)q.set('page',next);
     const d=await request('/mail/messages?'+q,'GET',undefined,u);if(!Array.isArray(d?.messages))throw Error('mailbox_list_invalid');
     // Full refresh restarts authoritative paging. Keep older rows only when
     // they were loaded previously and reconcile them before exposing them.
     let kept=more?old:[];
     if(!more&&old.length){
      const incoming=new Set(d.messages.map(m=>m.id)),known=old.filter(m=>!incoming.has(m.id)).slice(0,500);
      for(let i=0;i<known.length;i+=40){
       const r=await request('/mail/reconcile','POST',{ids:known.slice(i,i+40).map(m=>m.id)},u);
       if(!Array.isArray(r?.messages))throw Error('mailbox_reconcile_invalid');kept.push(...r.messages);
      }
     }
     rows=merge(p,kept,d.messages);next=String(d.next||'')
    }
   }else{
    if(more)return;
    // IMAP delta cursor (including UIDVALIDITY) preserves correct removals.
    let delta=false;try{
     const previous=cursor&&typeof cursor==='object'?cursor:{},known=old.filter(m=>m.id.startsWith('inbox-'));
     const d=await request('/mail/'+p+'/changes?folder=inbox','POST',{cursor:previous.inbox||null,known:known.slice(0,500).map(m=>Number(m.id.split('-')[1]))},u);
     if(d?.cursor&&Array.isArray(d.messages)){const gone=new Set(d.removed||[]),v=String(d.cursor.validity||''),sameV=!previous.inbox?.validity||String(previous.inbox.validity)===v;const refreshed=d.messages.map(m=>({...m,...(/^[0-9]{1,32}$/.test(v)?{mailboxValidity:v}:{})}));rows=merge(p,d.gap||!sameV?[]:known.filter(m=>!gone.has(m.id)),refreshed);cursor={inbox:d.cursor};delta=true}
    }catch{}
    if(!delta){const d=await request('/mail/'+p+'/messages?folder=inbox','GET',undefined,u);if(!Array.isArray(d?.messages))throw Error('mailbox_list_invalid');rows=merge(p,[],d.messages);cursor='';}
    next=''
   }
   if(!same(u,g)||entry(p,e.email)!==e||e.revision!==revision)return;
   const s=await status(p,u);if(!same(u,g)||entry(p,e.email)!==e||e.revision!==revision)return;
   if(!s.linked||norm(s.email)!==norm(e.email)){forget(u,p,e.email);return}
   // An active list refresh may have populated a newer snapshot while we read.
   e.rows=rows;e.next=next;e.cursor=cursor;e.savedAt=now();e.loaded=true;e.ownSnapshot=true;e.revision++;errors.delete(p);
   await safe(cache.setList(listKey(e.scope),rows,next,cursor,e.savedAt));if(same(u,g))emit();
  }
  async function refresh(u,{force=false,skipScope='',more=false}={}){
   if(!owner(u)||!online())return;await hydrate(u);if(activeUid()!==u||uid!==u)return;
   if(refreshJob){if(!more&&!force)return refreshJob;await refreshJob;if(!owner(u)||!online())return;if(refreshJob)return refreshJob}if(!force&&!more&&changedAt&&now()-changedAt<60000)return;
   const g=generation;changedAt=now();
   const job=(async()=>{
    await Promise.all(providers.map(async p=>{
     try{
      const before=entries.get(p);const s=await status(p,u);if(!same(u,g)||entries.get(p)!==before)return;checked.add(p);errors.delete(p);
      if(!s.linked){entries.delete(p);unlinked.add(p);emit();return}
      const e=add(u,p,s.email);if(!e.savedAt)await loadCache(e,u,g);
      if(!same(u,g)||entry(p,e.email)!==e)return;emit();
      if(e.scope===skipScope&&!more&&e.loaded)return;
      if(more&&!e.next)return;
      await fetchRows(e,u,g,more)
     }catch{if(same(u,g)){checked.add(p);errors.add(p);emit()}}
    }));
    if(same(u,g))await saveDirectory(u,g)
   })().finally(()=>{if(same(u,g)){refreshJob=null;emit()}});
   refreshJob=job;emit();return job
  }
  function rows(){if(activeUid()!==uid)return [];const out=[];for(const e of entries.values())for(const raw of e.rows){const m={...raw};opening.set(m,{provider:e.provider,email:e.email,scope:e.scope,uid});out.push(m)}return out}
  function source(m){return opening.get(m)||null}
  function has(m){const s=source(m),e=s&&s.uid===uid&&activeUid()===uid&&entry(s.provider,s.email);return Boolean(e?.rows.some(r=>r.id===m.id&&String(r.mailboxValidity||'')===String(m.mailboxValidity||'')&&Number(r.internalDate||0)===Number(m.internalDate||0)))}
  return {hydrate,refresh,reset,noteActive,forget,verify,snapshots,source,has,rows,getError,entry,scope:()=>uid,isUnlinked:p=>unlinked.has(p)}
 }
 return {create,scope,decodeStatus,merge,validRow,listKey}
});
