/* Local-first mailbox cache. Only verified account + provider + address scopes.
 * No credentials or authenticated HTTP responses stored in CacheStorage. */
(() => {
 'use strict';
 const DB='goldy.mail.local.v1', stores=['bindings','lists','bodies'];
 let connection;
 function db(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB,1);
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
 window.GoldyMailCache={
  key, getBinding:uid=>get('bindings',uid),
  setBinding:(uid,provider,email)=>put('bindings',uid,{provider,email}),
  clearBinding:uid=>del('bindings',uid),
  getList:scope=>get('lists',scope), setList:(scope,rows,next,cursor)=>put('lists',scope,{rows,next,cursor}),
  getBody:(scope,id)=>get('bodies',bodyKey(scope,id)),
  setBody:(scope,id,full)=>put('bodies',bodyKey(scope,id),full),
  deleteBody:(scope,id)=>del('bodies',bodyKey(scope,id))
 };
})();
