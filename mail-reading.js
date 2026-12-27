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
   const header=name=>p.headers?.find(h=>String(h.name).toLowerCase()===name)?.value||'';
   if(/^attachment\b/i.test(header('content-disposition')))return;
   if(typeof data==='string'&&data.length<=2000000&&((mime==='text/html'&&!html)||(mime==='text/plain'&&!text))){
    try{const b64=data.replace(/-/g,'+').replace(/_/g,'/').replace(/\s/g,'');const bytes=Uint8Array.from(atob(b64.padEnd(Math.ceil(b64.length/4)*4,'=')),c=>c.charCodeAt(0));const charset=header('content-type').match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1]||'utf-8';let s;try{s=new TextDecoder(charset).decode(bytes)}catch{s=new TextDecoder().decode(bytes)}if(mime==='text/html')html=s;else text=s}catch{}
   }
   if(Array.isArray(p.parts))for(const part of p.parts.slice(0,120))walk(part,depth+1);
  }
  walk(full?.payload,0);return {html,text:cleanText(text),inlineImages:Array.isArray(full?.inlineImages)?full.inlineImages:[]};
 }
 // A sender's absolute line-height is unsafe after mobile font changes: for
 // example a 10px inherited line box around 30px text stacks successive lines.
 // Keep safe explicit spacing as a length (unitless becomes em), never as a
 // raw line-height declaration. The reader CSS enforces a per-element floor.
 function safeLeading(value){
  const v=String(value||'').replace(/\s*!important\s*$/i,'').trim().toLowerCase();
  if(v==='normal'||v==='initial')return '1.4em';
  if(v==='inherit'||v==='unset')return null;
  const m=v.match(/^(\d{1,4}(?:\.\d{1,4})?|\.\d{1,4})(px|pt|pc|em|rem|%)?$/);
  if(!m)return null;
  const n=Number(m[1]),unit=m[2]||'em',cap=unit==='%'?800:unit==='px'?240:unit==='pt'?180:unit==='pc'?15:8;
  return Number.isFinite(n)?Math.min(n,cap)+unit:null;
 }
 // Build safe DOM by copying nodes, never insert the original HTML into the live document.
 function renderBody(full,content,lang='zh'){
  const zh=lang==='zh',tr=(a,b)=>zh?a:b;
  const html=typeof full.html==='string'&&full.html.trim()?full.html:(/^\s*(?:<!doctype html|<html[\s>]|<body[\s>]|<div[\s>]|<p[\s>])/i.test(content)||/<a\s+[^>]*href\s*=/i.test(content)?content:'');
  const node=(tag,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;return n};
  if(!html)return linkText(node('pre','mail-detail-text'),content);
  const tpl=node('template');tpl.innerHTML=html;
  const safe=node('div','mail-detail-html');
  const allowed=new Set(['P','DIV','SPAN','FONT','BR','HR','B','STRONG','I','EM','U','S','STRIKE','SMALL','SUB','SUP','CENTER','UL','OL','LI','BLOCKQUOTE','H1','H2','H3','H4','H5','H6','TABLE','THEAD','TBODY','TFOOT','TR','TD','TH','PRE','CODE','A']);
  const blocked=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','LINK','META','SVG','MATH','VIDEO','AUDIO','HEAD','NOSCRIPT']);
  const inline=new Map();let size=0;
  for(const a of (full.inlineImages||[]).slice(0,12)){
   if(typeof a.cid!=='string'||a.cid.length>300||!/^image\/(png|jpeg|gif|webp)$/.test(a.mime)||typeof a.data!=='string'||a.data.length>350000||!/^[A-Za-z0-9+/]+={0,2}$/.test(a.data)||size+a.data.length>700000)continue;
   size+=a.data.length;inline.set(a.cid.replace(/^<|>$/g,''),'data:'+a.mime+';base64,'+a.data);
  }
  function image(src,alt){const img=node('img');img.alt=alt;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.style.maxWidth='100%';img.style.height='auto';img.src=src;return img}
  let count=0;
  function copy(src,dest,depth=0){if(depth>60)return;for(const n of src.childNodes){
   if(++count>20000)return;
   if(n.nodeType===3){dest.append(document.createTextNode(cleanNodeText(n.textContent)));continue}
   if(n.nodeType!==1||blocked.has(n.tagName))continue;
   if(n.tagName==='IMG'){
    // Do not request invisible or explicit tracking-size images. Normal pictures remain automatic.
    const imageStyle=n.getAttribute('style')||'';
    const dimension=name=>{
     const css=imageStyle.match(new RegExp('(?:^|;)\\s*'+name+'\\s*:\\s*(\\d+(?:\\.\\d+)?)(?:px)?\\s*(?:!important\\s*)?(?:;|$)','i'));
     const attr=(n.getAttribute(name)||'').trim();
     return css?Number(css[1]):/^\d+(?:\.\d+)?(?:px)?$/i.test(attr)?parseFloat(attr):NaN;
    };
    const w=dimension('width'),h=dimension('height');
    if(n.hasAttribute('hidden')||/(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?)(?:\s*!important)?\s*(?:;|$)/i.test(imageStyle)||w===0||h===0||(w<=1&&h<=1))continue;
    const raw=(n.getAttribute('src')||'').trim(),alt=cleanNodeText(n.getAttribute('alt')||'').slice(0,300),cid=raw.startsWith('cid:')?raw.slice(4).replace(/^<|>$/g,''):'';
    if(cid&&inline.has(cid)){dest.append(image(inline.get(cid),alt));continue}
    if(/^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(raw)&&raw.length<450000){dest.append(image(raw.replace(/\s+/g,''),alt));continue}
    let u;try{u=new URL(raw)}catch{}
    if(u&&(u.protocol==='https:'||u.protocol==='http:')&&!u.username&&!u.password){
     const img=image(u.href,alt);
     img.addEventListener('error',()=>{if(alt)img.replaceWith(document.createTextNode(alt));else img.remove();},{once:true});
     dest.append(img);
    }else if(alt)dest.append(document.createTextNode(alt));continue;
   }
   if(!allowed.has(n.tagName)){copy(n,dest,depth+1);continue}
   const out=node(n.tagName.toLowerCase());
   // Preserve safe inline presentation styles (red/green text highlights, bg strips, alignment, borders, spacing)
   const rawStyle=n.getAttribute('style')||'';
   if(rawStyle){
    const safeProps=new Set(['color','background','background-color','font-weight','font-style','text-decoration','text-align','font-size','line-height','padding','padding-top','padding-right','padding-bottom','padding-left','margin','margin-top','margin-right','margin-bottom','margin-left','border','border-top','border-bottom','border-left','border-right','border-radius','border-collapse','vertical-align','width','max-width']);
    const kept=[];let senderLeading=null;
    for(const decl of rawStyle.split(';')){
     const idx=decl.indexOf(':');if(idx<=0)continue;
     const prop=decl.slice(0,idx).trim().toLowerCase();
     const val=decl.slice(idx+1).trim();
     if(!safeProps.has(prop))continue;
     if(/url\(|expression|javascript:|@import|behavior:/i.test(val))continue;
     if(prop==='line-height'){senderLeading=safeLeading(val);continue}
     kept.push(prop+':'+val);
    }
    if(kept.length)out.setAttribute('style',kept.join(';'));
    if(senderLeading)out.style.setProperty('--gmd-mail-sender-leading',senderLeading);
   }
   // Preserve only bounded native table formatting. No sender classes, CSS
   // selectors, events, scripts or resource loading are introduced.
   if(['TD','TH'].includes(n.tagName)){
    for(const name of ['colspan','rowspan']){const v=n.getAttribute(name);if(v&&/^[1-9][0-9]{0,2}$/.test(v)&&Number(v)<=100)out.setAttribute(name,v)}
    const scope=n.getAttribute('scope');if(n.tagName==='TH'&&/^(row|col|rowgroup|colgroup)$/.test(scope||''))out.setAttribute('scope',scope)
   }
   if(['TABLE','TD','TH'].includes(n.tagName)&&!out.style.width){
    const rawWidth=String(n.getAttribute('width')||'').trim();
    if(/^(?:[0-9]{1,4}(?:px)?|[0-9]{1,3}%)$/.test(rawWidth)&&parseInt(rawWidth,10)<=(rawWidth.endsWith('%')?100:4096))out.style.width=rawWidth.endsWith('%')||rawWidth.endsWith('px')?rawWidth:rawWidth+'px';
   }
   if(n.tagName==='TABLE'){
    if((n.getAttribute('role')||'').toLowerCase()==='presentation')out.dataset.mailPresentation='1';
    for(const name of ['border','cellpadding','cellspacing']){const v=n.getAttribute(name);if(v&&/^(0|[1-9][0-9]?)$/.test(v)&&Number(v)<=32)out.setAttribute(name,v)}
   }
   if(n.tagName==='FONT'){const fc=n.getAttribute('color');if(fc&&/^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgb\([^)]+\))$/i.test(fc.trim()))out.style.color=fc.trim();}
   if(['TD','TH','TABLE','DIV','P'].includes(n.tagName)){
    const bg=n.getAttribute('bgcolor');if(bg&&/^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(bg.trim()))out.style.backgroundColor=bg.trim();
    const al=n.getAttribute('align');if(al&&/^(left|center|right|justify)$/i.test(al.trim()))out.style.textAlign=al.trim();if(n.tagName==='TABLE'&&al?.trim().toLowerCase()==='center')out.dataset.mailAlignCenter='1';
   }
   if(n.tagName==='A'){try{const u=new URL(n.getAttribute('href'));if(['http:','https:','mailto:'].includes(u.protocol)&&!u.username&&!u.password){out.href=u.href;out.target='_blank';out.rel='noopener noreferrer'}}catch{}}
   copy(n,out,depth+1);dest.append(out)
  }}
  copy(tpl.content,safe);
  // Precisely recognize the common three-column email presentation wrapper:
  // genuinely empty outer spacer cells surrounding a real nested body. A
  // header, real grid, nonempty gutter, span, or different shape is untouched.
  const emptyCell=c=>!String(c.textContent||'').trim()&&!c.querySelector('img,a,table,hr,pre');
  const visibleBorder=e=>{
   if(Number(e.getAttribute('border'))>0)return true;
   return ['Top','Right','Bottom','Left'].some(side=>{const t=e.style['border'+side+'Style'],w=e.style['border'+side+'Width'];return !!t&&!['none','hidden'].includes(t)&&w!=='0px'&&w!=='0'});
  };
  for(const table of safe.querySelectorAll('table')){
   const rows=[...table.rows];if(!rows.length||rows.length>32||visibleBorder(table))continue;
   const shapes=rows.map(r=>[...r.cells]);
   // Role-free one-column wrappers are common in legacy mail. Only a
   // borderless all-TD layout containing block content qualifies; a header,
   // span or data grid remains on the original data-table path.
   if(!table.tHead&&!table.tFoot&&!table.querySelector('th')&&
      shapes.every(cs=>cs.length===1&&cs[0].tagName==='TD'&&cs[0].colSpan===1&&cs[0].rowSpan===1&&!visibleBorder(cs[0]))&&
      shapes.some(cs=>cs[0].querySelector('table,div,p,h1,h2,h3,img')))table.dataset.mailSingleLayout='1';
   if(!shapes.every(cs=>cs.length===3&&cs.every(c=>c.tagName==='TD'&&c.colSpan===1&&c.rowSpan===1&&!visibleBorder(c))&&emptyCell(cs[0])&&emptyCell(cs[2])&&!emptyCell(cs[1])&&cs[1].querySelector('table,div,p,h1,h2,h3,img')))continue;
   table.dataset.mailSpacerLayout='1';
   for(const [left,center,right] of shapes){left.dataset.mailSpacer='1';right.dataset.mailSpacer='1';center.dataset.mailPrimary='1'}
   // Sanitizer-created hint only, not copied untrusted class/data attrs.
   const cols=node('colgroup');for(let i=0;i<3;i++)cols.append(node('col'));table.prepend(cols);
  }

  // Compact two-column instructional lists (numbers or small pictograms).
  // Never infer a marker from a header, bordered data grid, spans, or a
  // multiple-column layout. Require presentation semantics, an explicit
  // compact sender width, or a repeated numbered explanatory step pattern.
  const numberMarker=c=>/^(?:[0-9０-９]{1,2}[.．、)）]?|[①-⑳❶-❿])$/u.test(c.textContent.trim())&&!c.querySelector('a,img,hr,pre');
  const narrowWidth=c=>{const w=c.style.width||c.style.maxWidth;return /^(?:[0-9]+(?:\.[0-9]+)?px)$/.test(w)?parseFloat(w)<=96:/^[0-9]+(?:\.[0-9]+)?%$/.test(w)&&parseFloat(w)<=25};
  const imageMarker=c=>!c.textContent.trim()&&c.querySelectorAll('img').length===1&&!c.querySelector('a,table,hr,pre')&&narrowWidth(c);
  const narrative=c=>c.textContent.trim().length>=24;
  for(const table of safe.querySelectorAll('table')){
   if(table.dataset.mailSpacerLayout||visibleBorder(table)||table.querySelector('th')||table.tHead||table.tFoot)continue;
   const rows=[...table.rows];
   if(!rows.length||rows.length>32)continue;
   const shapes=rows.map(r=>[...r.cells]);
   if(!shapes.every(cs=>cs.length===2&&cs.every(c=>c.tagName==='TD'&&c.colSpan===1&&c.rowSpan===1&&!visibleBorder(c))&&(numberMarker(cs[0])||imageMarker(cs[0]))&&narrative(cs[1])))continue;
   const repeated=shapes.length>1&&shapes.every(cs=>numberMarker(cs[0]))&&new Set(shapes.map(cs=>cs[0].textContent.trim())).size===shapes.length;
   if(!table.dataset.mailPresentation&&!repeated&&!shapes.every(cs=>narrowWidth(cs[0])))continue;
   table.dataset.mailMarkerLayout='1';
   for(const [marker] of shapes)marker.dataset.mailMarker='1';
   const cols=node('colgroup');cols.append(node('col'),node('col'));table.prepend(cols);
  }
  if(!safe.textContent.trim()&&!safe.querySelector('img,[data-mail-remote-image]')&&full.text)return linkText(node('pre','mail-detail-text'),full.text);
  return safe;
 }
 root.GoldyMailReading={linkText,bodies,cleanText,cleanNodeText,renderBody};
})(window);

