/* Mail-only display helpers. No network requests or persistent message data. */
((root)=>{
 const urlPattern=/https?:\/\/[^\s<>"']+/gi;
 function linkText(node,value){
  const source=String(value??'');let last=0;
  for(const hit of source.matchAll(urlPattern)){
   const raw=hit[0].replace(/[.,;!?。；，！]+$/u,'');let u;
   try{u=new URL(raw);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)continue}catch{continue}
   node.append(source.slice(last,hit.index));const a=document.createElement('a');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=raw;node.append(a);last=hit.index+raw.length;
  }
  node.append(source.slice(last));return node;
 }
 function bodies(full){
  let html=String(full?.html||''),text=String(full?.text||''),seen=0;
  function walk(p,depth){
   if(!p||depth>12||++seen>120||p.filename)return;
   const mime=String(p.mimeType||'').toLowerCase(), data=p.body?.data;
   if(typeof data==='string'&&data.length<=2000000&&((mime==='text/html'&&!html)||(mime==='text/plain'&&!text))){
    try{const s=new TextDecoder().decode(Uint8Array.from(atob(data.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)));if(mime==='text/html')html=s;else text=s}catch{}
   }
   if(Array.isArray(p.parts))for(const part of p.parts.slice(0,120))walk(part,depth+1);
  }
  walk(full?.payload,0);return {html,text};
 }
 root.GoldyMailReading={linkText,bodies};
})(window);
