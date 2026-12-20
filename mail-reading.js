/* Mail-only display helpers. No network requests or persistent message data. */
((root)=>{
 const urlPattern=/https?:\/\/[^\s<>"']+/gi;
 const zwEntity=/&(?:#0*847|#x0*34f|zwnj|zwj|lrm|rlm|shy|#0*173|#x0*ad|#0*820[3-9]|#x0*200[b-f]|#0*8288|#x0*2060|#0*65279|#x0*feff|#0*4447|#0*4448|#0*12644);/gi;
 const nbspEntity=/&(?:nbsp|#0*160|#x0*a0);/gi;
 const invisibleChars=/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]+/g;
 function decodeEntities(s){
  if(!s.includes('&'))return s;
  try{const ta=document.createElement('textarea');ta.innerHTML=s;return ta.value}catch{return s}
 }
 function cleanNodeText(value){
  let s=String(value??'');
  if(!s)return '';
  s=s.replace(zwEntity,'').replace(nbspEntity,' ').replace(invisibleChars,'');
  return s.replace(/[ \t\u00a0]{3,}/g,' ');
 }
 function cleanText(value){
  let s=String(value??'');
  if(!s)return '';
  // Strip raw and double-encoded hidden preheader padding entities (e.g. CommBank &#847;&zwnj;)
  for(let i=0;i<2;i++){
   s=s.replace(zwEntity,'').replace(nbspEntity,' ');
   const d=decodeEntities(s);
   if(d===s)break;
   s=d;
  }
  s=s.replace(invisibleChars,'').replace(/\r\n?/g,'\n');
  s=s.replace(/[ \t\u00a0]{3,}/g,' ').replace(/[ \t]+\n/g,'\n').replace(/\n[ \t]+/g,'\n');
  return s.replace(/\n{3,}/g,'\n\n').trim();
 }
 function linkText(node,value){
  const source=cleanText(value);let last=0;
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
  walk(full?.payload,0);return {html,text:cleanText(text)};
 }
 root.GoldyMailReading={linkText,bodies,cleanText,cleanNodeText};
})(window);
