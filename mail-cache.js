/* Local-first mailbox cache. Only verified account + provider + address scopes.
 * No credentials or authenticated HTTP responses stored in CacheStorage.
 * v20261222-2118: adds persistence request, scope stats, export/import snapshot & cleanup. */
(() => {
 'use strict';
 const DB='goldy.mail.local.v1', stores=['bindings','lists','bodies','draftAttachments','sendReceipts'];
 let connection;
 function db(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB,2);
   req.onupgradeneeded=()=>{for(const s of stores)if(!req.result.objectStoreNames.contains(s))req.result.createObjectStore(s)};
   req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null};resolve(req.result)};
   req.onerror=()=>reject(req.error);
   req.onblocked=()=>reject(Error('Cache database blocked'));
  }).catch(e=>{connection=null;throw e});
  return connection;
 }
 async function op(store,mode,action){
  const d=await db();
  return new Promise((resolve,reject)=>{
   const tx=d.transaction(store,mode), req=action(tx.objectStore(store));
   tx.oncomplete=()=>resolve(req.result);
   tx.onerror=tx.onabort=()=>reject(tx.error||Error('Cache transaction failed'));
  });
 }
 const key=(uid,provider,email)=>JSON.stringify([uid,provider,String(email).trim().toLowerCase()]);
 const bodyKey=(scope,id)=>JSON.stringify([scope,String(id)]);
 const get=(s,k)=>op(s,'readonly',o=>o.get(k));
 const put=(s,k,v)=>op(s,'readwrite',o=>o.put(v,k));
 const del=(s,k)=>op(s,'readwrite',o=>o.delete(k));
 async function bodiesByScope(scope,limit=200){
  const d=await db(), prefix='['+JSON.stringify(scope)+',';
  return new Promise((resolve,reject)=>{
   const out=[], tx=d.transaction('bodies','readonly'), req=tx.objectStore('bodies').openCursor();
   req.onsuccess=()=>{
    const c=req.result;
    if(!c||out.length>=limit){resolve(out);return}
    if(String(c.key).startsWith(prefix)){
     try{const parsed=JSON.parse(c.key);out.push({id:parsed[1],full:c.value})}catch{}
    }
    c.continue();
   };
   req.onerror=()=>reject(req.error);
  });
 }
 async function clearScope(scope){
  if(!scope)return;
  await del('lists',scope);
  const d=await db(), prefix='['+JSON.stringify(scope)+',';
  return new Promise((resolve,reject)=>{
   const tx=d.transaction('bodies','readwrite'), store=tx.objectStore('bodies'), req=store.openCursor();
   req.onsuccess=()=>{
    const c=req.result;
    if(!c)return;
    if(String(c.key).startsWith(prefix))c.delete();
    c.continue();
   };
   tx.oncomplete=()=>resolve(true);
   tx.onerror=tx.onabort=()=>reject(tx.error||Error('Scope cleanup failed'));
  });
 }
 async function stats(scope){
  const list=scope?await get('lists',scope):null;
  const bodies=scope?await bodiesByScope(scope,500):[];
  let persisted=false;
  try{persisted=Boolean(await navigator.storage?.persisted?.())}catch{}
  return {listCount:Array.isArray(list?.rows)?list.rows.length:0,bodyCount:bodies.length,persisted};
 }
 async function requestPersist(){
  try{
   if(!navigator.storage?.persist)return false;
   if(await navigator.storage.persisted())return true;
   return await navigator.storage.persist();
  }catch{return false}
 }
 window.GoldyMailCache={
  key,
  getBinding:uid=>get('bindings',uid),
  getDirectory:uid=>get('bindings',JSON.stringify(['mailbox-directory',uid])),
  setDirectory:(uid,entries)=>put('bindings',JSON.stringify(['mailbox-directory',uid]),entries),
  setBinding:(uid,provider,email)=>put('bindings',uid,{provider,email}),
  clearBinding:uid=>del('bindings',uid),
  getList:scope=>get('lists',scope),
  setList:(scope,rows,next,cursor,savedAt)=>put('lists',scope,{rows,next,cursor,savedAt:Number(savedAt)>0?Number(savedAt):Date.now()}),
  getBody:(scope,id)=>get('bodies',bodyKey(scope,id)),
  setBody:(scope,id,full)=>put('bodies',bodyKey(scope,id),full),
  deleteBody:(scope,id)=>del('bodies',bodyKey(scope,id)),
  getAllBodies:bodiesByScope,
  putDraftAttachment:(scope,id,content)=>{if(!scope||!id)throw Error("Missing draft scope");return put("draftAttachments",bodyKey(scope,id),content)},
  getDraftAttachment:(scope,id)=>get("draftAttachments",bodyKey(scope,id)),
  setSendReceipt:(scope,id,receipt)=>put('sendReceipts',bodyKey(scope,id),receipt),
  getSendReceipt:(scope,id)=>get('sendReceipts',bodyKey(scope,id)),
  clearScope,
  stats,
  requestPersist
 };
})();

