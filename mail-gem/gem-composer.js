(() => {
'use strict';
const root=document.querySelector('.gem-shell');if(!root)return;
const q=s=>root.querySelector(s),form=q('.gem-composer'),text=q('textarea'),notice=q('.gem-notice'),mic=q('[data-voice]'),send=q('.gem-send'),cam=q('[data-attach]');
if(!form||!text||!mic||!send||!cam)return;
const t=(zh,en)=>document.documentElement.lang.startsWith('zh')?zh:en;
const say=(zh,en)=>{if(notice)notice.textContent=t(zh,en)};
const el=(tag,props={})=>Object.assign(document.createElement(tag),props);
const btn=(title,handler,css='')=>{const b=el('button',{type:'button',textContent:title,className:css});b.addEventListener('click',handler);return b};
const plus=q('.gem-plus')||btn('',()=>{},'gem-btn gem-plus');plus.setAttribute('aria-label','添加 / Add');if(!plus.isConnected){plus.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';send.insertAdjacentElement('beforebegin',plus)}plus.addEventListener('click',()=>{syncMenu();menu.hidden=!menu.hidden});
cam.setAttribute('aria-label','拍照 / Camera');cam.replaceChildren();cam.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="15" rx="3"/><path d="m8 6 2-3h4l2 3"/><circle cx="12" cy="13.5" r="3.5"/></svg>');
const picker=(accept,capture)=>{const p=el('input',{type:'file',hidden:true});if(accept)p.accept=accept;if(capture)p.setAttribute('capture',capture);form.append(p);return p};
const camera=picker('image/*','environment'),photo=picker('image/*'),file=picker('');
const menu=el('div',{className:'gem-input-menu',hidden:true}),choices=[btn('',()=>choose(camera)),btn('',()=>choose(photo)),btn('',()=>choose(file))],recover=btn('',()=>{menu.hidden=true;if(legacyRow&&owned(key)){recording=legacyRow;showRecording()}});recover.hidden=true;recover.style.display='none';menu.append(...choices,recover);form.append(menu);
function syncMenu(){[t('拍照','Camera'),t('上传照片','Upload photo'),t('上传文件','Upload file')].forEach((s,i)=>choices[i].textContent=s);recover.textContent=t('恢复旧录音','Recover old recording')}
const selections=new WeakMap();
function choose(p){menu.hidden=true;if(!key){say('请先登录并打开对话。','Sign in and open a conversation first.');return}selections.set(p,{ctx:key,n:epoch});p.click()}
cam.addEventListener('click',()=>choose(camera));
const drafts=el('div',{className:'gem-input-drafts',hidden:true}),saved=el('div',{className:'gem-input-saved',hidden:true});form.insertAdjacentElement('beforebegin',drafts);drafts.insertAdjacentElement('beforebegin',saved);
const recbar=el('div',{className:'gem-recorder',hidden:true}),play=el('audio',{controls:true,preload:'metadata',hidden:true}),convert=btn('',()=>void recoverRecording()),discard=btn('',()=>void confirmRemove()),hideRecovery=btn('',()=>{detachRecording();showRecording()}),caption=el('p',{className:'gem-record-caption',textContent:''});caption.setAttribute('role','status');recbar.append(play,convert,discard,hideRecovery,caption);drafts.insertAdjacentElement('beforebegin',recbar);
const MAX_FILES=8,MAX_FILE=20*1024*1024,MAX_TOTAL=60*1024*1024,DB='goldy.mail.gem-input.v1',STORE='items';
let dbPromise,key=null,epoch=0,legacyRow=null,recording=null,recURL=null,urls=[],renderSeq=0;
let recordingSession=null,transcription=null,micAcquire=null,voiceState=null,voiceRefresh=0,availabilityAbort=null;
const status=(zh,en)=>window.GoldyGem?.setVoiceStatus?.(zh?t(zh,en):'');
const tell=(zh,en)=>{if(window.GoldyGem?.notify)window.GoldyGem.notify(t(zh,en));else say(zh,en)};
const busy=()=>!!recordingSession||!!transcription;
const CONSENT_VERSION='20261226-azure-stt-v1',MAX_SECONDS=45,MAX_SAMPLES=720000;
const STT_ORIGINS=new Set(['https://wordmatch-voice.442599013.workers.dev','https://voice.goldyai.top']);
function getEndpoint(){try{const existing=new URL(window.GoldyVoiceConfig.privateEndpoint);if(!STT_ORIGINS.has(existing.origin)||existing.pathname!=='/ga-audio-private-v1')return null;return existing.origin+'/ga-gem-stt-v1'}catch{return null}}
function voiceIdentity(){return window.GoldyMailGemHost?.voiceAccount(window)||null}
const languageKey='goldy.mail.gem.speech-locale.v1:',revokedKey='goldy.english.gem.speech-revoked.v1:';
const revoked=new Set();function localRevoked(uid){try{return revoked.has(uid)||localStorage.getItem(revokedKey+uid)==='1'}catch{return revoked.has(uid)}}
function rememberRevoked(uid,value){if(value)revoked.add(uid);else revoked.delete(uid);try{if(value)localStorage.setItem(revokedKey+uid,'1');else localStorage.removeItem(revokedKey+uid)}catch{}}
function spokenLocale(uid){try{const value=localStorage.getItem(languageKey+uid);if(['zh-CN','en-GB'].includes(value))return value}catch{}return document.documentElement.lang.startsWith('zh')?'zh-CN':'en-GB'}

const cancelVoice=btn('×',()=>cancelRecording(),'gem-btn eg-cancel-voice');cancelVoice.hidden=true;mic.insertAdjacentElement('beforebegin',cancelVoice);
function fail(code){const e=Error(code);e.code=code;throw e}
async function abortable(p,signal){if(!signal)return p;if(signal.aborted)fail('cancelled');let abort;try{return await Promise.race([p,new Promise((_,reject)=>{abort=()=>reject(Object.assign(Error('cancelled'),{code:'cancelled'}));signal.addEventListener('abort',abort,{once:true})})])}finally{if(abort)signal.removeEventListener('abort',abort)}}
function contextValid(ctx,n,uid){return owned(ctx)&&n===epoch&&voiceIdentity()?.uid===uid}
async function cloudRequest(path,{ctx,n,user,method='GET',body,locale,requestId,signal}){const endpoint=getEndpoint();if(!endpoint||!user?.uid||!contextValid(ctx,n,user.uid)||signal?.aborted)fail('auth');const token=await abortable(user.getIdToken(),signal);if(typeof token!=='string'||!token||!contextValid(ctx,n,user.uid)||signal?.aborted)fail('auth');const headers={Authorization:'Bearer '+token,Accept:'application/json'};if(body!==undefined)headers['Content-Type']=locale?'audio/wav':'application/json';if(requestId)headers['X-Goldy-Request-Id']=requestId;const url=endpoint+path+(locale?'?locale='+encodeURIComponent(locale):'');let response;try{response=await fetch(url,{method,headers,body,signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})}catch(e){if(signal?.aborted)fail('cancelled');fail('network')}if(!contextValid(ctx,n,user.uid)||signal?.aborted)fail('cancelled');let result;try{result=await response.json()}catch{fail('service')}if(!response.ok||result?.ok!==true){const allowed=['auth','consent','budget','rate','duplicate','invalid','empty','service','timeout','disabled','locale','cancelled'];fail(allowed.includes(result?.code)?result.code:'service')}return result}
function tellCloudError(code){const messages={auth:['请先登录并验证 Goldy Account，未发送。','Sign in to a verified Goldy Account; nothing sent.'],consent:['语音授权未生效或已撤销，未发送。','Voice consent unavailable or revoked; nothing sent.'],budget:['语音可用额度已用完，未发送。仍可输入文字。','Voice allowance reached; nothing sent. Typed chat remains available.'],rate:['语音服务正忙或达到服务额度，请稍后重试。未发送。','Voice service busy or rate limited. Try later; nothing sent.'],duplicate:['录音请求已处理或结果不明，未重复发送。','Voice request handled or uncertain; no repeat sent.'],empty:['没有识别到有效语音，未发送。','No speech recognized; nothing sent.'],invalid:['录音长度或格式不受支持，未发送。','Audio duration or format unavailable; nothing sent.'],timeout:['转写超时，未发送。','Transcription timed out; nothing sent.'],network:['语音服务无法连接，未发送。','Voice service could not connect; nothing sent.'],disabled:['云语音尚未开通，未发送。','Cloud voice is not enabled; nothing sent.'],loading:['正在核对语音授权，请稍等。','Checking voice authorization.'],locale:['请选择主要语音语言，未发送。','Select the main spoken language; nothing sent.'],service:['云端转写未完成，未发送。请重试或使用键盘话筒。','Cloud transcription did not finish; nothing sent. Retry or use keyboard dictation.']};const m=messages[code]||messages.service;if(code!=='cancelled')tell(...m)}
async function refreshVoice(){const ctx=key,n=epoch,user=voiceIdentity(),refresh=++voiceRefresh;availabilityAbort?.abort();voiceState=user?.uid?{uid:user.uid,loading:true,available:false,consent:false}:null;syncMic();if(!ctx||!user?.uid)return;const controller=new AbortController();availabilityAbort=controller;const timer=setTimeout(()=>controller.abort(),8000);try{const r=await cloudRequest('/availability',{ctx,n,user,signal:controller.signal});if(contextValid(ctx,n,user.uid)&&refresh===voiceRefresh){voiceState={uid:user.uid,available:r.available===true&&r.maxSeconds===MAX_SECONDS&&r.consentVersion===CONSENT_VERSION,consent:r.consent===true&&r.consentVersion===CONSENT_VERSION&&!localRevoked(user.uid),serverConsent:r.consent===true&&r.consentVersion===CONSENT_VERSION};syncMic()}}catch(e){if(contextValid(ctx,n,user.uid)&&refresh===voiceRefresh){voiceState={uid:user.uid,available:false,consent:false,error:controller.signal.aborted?'timeout':e.code||'service'};syncMic()}}finally{clearTimeout(timer);if(availabilityAbort===controller)availabilityAbort=null}}
async function setVoiceConsent(allow,user=voiceIdentity(),ctx=key,n=epoch,signal){if(!user?.uid||!ctx)fail('auth');voiceRefresh++;availabilityAbort?.abort();const r=await cloudRequest('/consent',{ctx,n,user,method:'POST',body:JSON.stringify({version:CONSENT_VERSION,allow}),signal});if(r.consentVersion!==CONSENT_VERSION||r.consent!==allow)fail('consent');if(contextValid(ctx,n,user.uid)){rememberRevoked(user.uid,!allow);voiceState={uid:user.uid,available:r.available===true,consent:allow,serverConsent:allow};syncMic()}return allow}
async function revokeCloud(){clearRetry();syncMic();if(busy())cancelRecording();const ctx=key,n=epoch,user=voiceIdentity();if(!user?.uid)return false;rememberRevoked(user.uid,true);voiceState={uid:user.uid,available:false,consent:false,serverConsent:voiceState?.serverConsent||voiceState?.consent};syncMic();const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8000);try{await setVoiceConsent(false,user,ctx,n,ctrl.signal);return true}catch(e){tellCloudError(e.code||'service');return false}finally{clearTimeout(timer)}}
let retryClip=null,clock=0,level=null;
const voiceRow=el('div',{className:'eg-dictate',hidden:true}),timeLabel=el('span'),wave=el('canvas',{width:360,height:60});
voiceRow.append(wave,timeLabel);text.insertAdjacentElement('afterend',voiceRow);
function primeMeter(){
 try{level=new (window.AudioContext||window.webkitAudioContext)();level.resume?.().catch(()=>{})}catch{}
}
function clearRetry(){if(retryClip)clearTimeout(retryClip.id);retryClip=null}
function stopMeter(){clearInterval(clock);clock=0;try{level?.close().catch(()=>{})}catch{}level=null}
function meter(r){
 let analyser,samples;
 try{if(!level)primeMeter();level.resume?.().catch(()=>{});analyser=level.createAnalyser();analyser.fftSize=512;analyser._source=level.createMediaStreamSource(r.stream);analyser._source.connect(analyser);samples=new Float32Array(512)}catch{}
 const start=Date.now(),values=Array(60).fill(2),g=wave.getContext('2d');
 function tick(){
  timeLabel.textContent='0:'+String(Math.min(45,Math.floor((Date.now()-start)/1000))).padStart(2,'0');
  if(!g||!samples)return;
  analyser.getFloatTimeDomainData(samples);
  let total=0;for(const v of samples)total+=v*v;
  const rms=Math.sqrt(total/samples.length);
  values.shift();values.push(2+27*Math.min(1,Math.sqrt(rms*7)));
  g.clearRect(0,0,360,60);g.fillStyle=getComputedStyle(voiceRow).color;
  values.forEach((h,i)=>g.fillRect(i*6,30-h,4,h*2))
 }
 tick();clock=setInterval(tick,48)
}
function appendTranscript(phrase){
 const prior=text.value;
 text.value=prior+(prior&&!/\s$/.test(prior)?' ':'')+phrase.trim();
 text.dispatchEvent(new Event('input',{bubbles:true}));text.scrollTop=text.scrollHeight;syncSend()
}
function syncMic(){
 const recording=recordingSession?.phase==='recording';
 const phase=recordingSession?.phase||(transcription?'transcribing':retryClip?'retry':'');
 if(!recording&&phase!=='starting')stopMeter();
 form.dataset.dictation=phase;voiceRow.hidden=!phase;wave.hidden=!recording;
 if(phase&&!recording)timeLabel.textContent=phase==='starting'?t('启动中…','Starting…'):phase==='retry'?(retryClip.limit?t('已录好，点箭头发送','Tap to send'):t('转写失败，点箭头重试','Tap to retry')):t('正在转文字…','Transcribing…');
 cancelVoice.hidden=!phase;cancelVoice.setAttribute('aria-label',t('取消录音或转写','Cancel dictation'));
 mic.hidden=!!phase;mic.setAttribute('aria-pressed',String(recording));mic.setAttribute('aria-label',t('录音转文字','Dictate'));
 syncSend()
}
function releaseStream(stream){for(const track of stream?.getTracks?.()||[])try{track.stop()}catch{}try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}}
function cancelRecording(){clearRetry();
 const r=recordingSession;recordingSession=null;if(r){clearTimeout(r.timer);r.chunks.length=0;if(r.rec){r.rec.ondataavailable=r.rec.onstop=r.rec.onerror=null}try{if(r.rec?.state!=='inactive')r.rec.stop()}catch{}releaseStream(r.stream);r.resolve?.(false)}
 if(transcription){const tr=transcription;transcription=null;clearTimeout(tr.timer);tr.controller.abort();tr.resolve?.(false)}
 syncMic();status('','')
}
function captureError(e,phase){if(e?.name==='NotAllowedError'||e?.name==='SecurityError')tell('麦克风权限被系统拒绝或当前网页环境不允许。检查系统权限后重试；也可使用键盘话筒。','Microphone denied by the system or unavailable in this page context. Check permission, or use keyboard dictation.');else if(e?.name==='NotFoundError')tell('未检测到麦克风。','No microphone was found.');else if(e?.name==='NotReadableError'||e?.name==='AbortError')tell('麦克风设备暂无法读取，可能正在被其他应用使用。','Microphone is unavailable or in use.');else if(e?.name==='InvalidStateError'&&phase==='permission')tell('账号或页面状态尚未就绪，请重新打开对话。','Account or page is not ready. Reopen this conversation.');else if(phase==='recorder')tell('麦克风已连接，但录音器无法启动。请重试或使用键盘话筒。','Microphone connected but recorder failed to start. Retry or use keyboard dictation.');else tell('无法连接麦克风，请重试或使用键盘话筒。','Could not connect to the microphone. Retry or use keyboard dictation.')}
async function startDictation(){
 if(!key||text.disabled){tell('请先打开可编辑的对话。','Open an editable conversation first.');return}
 if(recordingSession){if(recordingSession.phase==='recording')void finishRecording();return}
 if(transcription||micAcquire||!window.GoldyGem?.canStartVoice?.())return;
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){tell('当前设备或网页环境不支持应用内录音，可使用手机键盘话筒。','Recording is unavailable in this device or page context. Use your keyboard microphone.');return}
 const user=voiceIdentity();if(!user?.uid){tellCloudError('auth');return}if(!voiceState||voiceState.uid!==user.uid||!voiceState.available){if(!voiceState||voiceState.error)void refreshVoice();tellCloudError(voiceState?.loading?'loading':voiceState?.error||'disabled');return}
 const needsConsent=!voiceState.consent;const ctx=key,n=epoch,engine=window.GoldyGem.getEngineMode(),locale=spokenLocale(user.uid);
 // First-use disclosure is part of the normal Gem conversation, not a blocking control.
 // A deliberate finish after this notice authorizes cloud transcription; no audio or consent is sent during capture.
 clearRetry();
 if(needsConsent)window.GoldyGem.notify(t('点发送即同意由 Goldy 经 Microsoft Azure 转写，并发送文字；不保存录音，免费额度用完即暂停，每次最长45秒，可在语音设置撤销。× 取消。','Send to transcribe via Goldy and Microsoft Azure and submit text. No audio is saved; pauses at the free limit, max 45 seconds; revoke in voice settings. × cancels.'),{reveal:true,voiceConsent:true});
 const r={ctx,n,engine,locale,user,needsConsent,phase:'starting',chunks:[],stream:null,rec:null,deliberate:false};recordingSession=r;r.finished=new Promise(resolve=>r.resolve=resolve);syncMic();
 if(!contextValid(ctx,n,user.uid)||recordingSession!==r){if(recordingSession===r)cancelRecording();return}if(recording){detachRecording();showRecording()}
 status('等待麦克风权限…','Waiting for microphone permission…');window.dispatchEvent(new Event('goldy:gem-recording-start'));
 let phase='permission';try{
 // Reset playback-only AudioSession before getUserMedia; otherwise WebKit can reject without prompting.
 try{if(navigator.audioSession)navigator.audioSession.type='auto'}catch{}
 primeMeter();text.blur?.();const host=window.parent?.GoldyMailGemHost,request=host?.requestMicrophone?host.requestMicrophone(window):navigator.mediaDevices.getUserMedia({audio:true});micAcquire=request;let stream;try{stream=await request}finally{if(micAcquire===request)micAcquire=null}
 if(recordingSession!==r||!contextValid(ctx,n,user.uid)){releaseStream(stream);return}r.stream=stream;phase='recorder';
 const types=['audio/mp4','audio/webm;codecs=opus','audio/webm'].filter(x=>MediaRecorder.isTypeSupported?.(x));let rec;for(const mime of [...types,null]){try{rec=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);break}catch(e){if(mime===null)throw e}}r.rec=rec;
 rec.ondataavailable=e=>{if(e.data.size)r.chunks.push(e.data)};rec.onerror=()=>{if(recordingSession===r){cancelRecording();tell('录音未完成，请重试。','Recording failed. Please try again.')}};
 rec.onstop=()=>{releaseStream(stream);clearTimeout(r.timer);if(recordingSession!==r)return;recordingSession=null;const blob=new Blob(r.chunks,{type:rec.mimeType||r.chunks[0]?.type||'audio/mp4'});r.chunks.length=0;if(!r.deliberate||!blob.size||!contextValid(ctx,n,user.uid)){r.resolve(false);status('','');syncMic();if(!r.deliberate)tell('录音意外结束，未发送。','Recording ended unexpectedly; nothing sent.');return}if(r.awaiting){retryClip={limit:true,blob,ctx,n,opts:{engine:r.engine,user,locale,needsConsent:r.needsConsent},id:setTimeout(()=>{clearRetry();syncMic();status('','')},120000)};syncMic();status('','');r.resolve(false);return}void transcribeBlob(blob,ctx,n,{engine:r.engine,user,locale,needsConsent:r.needsConsent}).then(r.resolve)};
 rec.start();r.phase='recording';r.timer=setTimeout(()=>{if(recordingSession!==r)return;r.awaiting=true;void finishRecording()},MAX_SECONDS*1000);syncMic();meter(r);status('录音中…','Recording…')
 }catch(e){if(recordingSession===r){cancelRecording();captureError(e,phase)}}
}
function finishRecording(){const r=recordingSession;if(!r)return transcription?.promise||Promise.resolve(false);if(r.phase==='starting')return Promise.resolve(false);if(r.phase==='recording'){r.deliberate=true;r.phase='stopping';syncMic();status('正在结束录音…','Finishing recording…');try{r.rec.stop()}catch{cancelRecording();return Promise.resolve(false)}releaseStream(r.stream);clearTimeout(r.timer);r.timer=setTimeout(()=>{if(recordingSession===r){cancelRecording();tell('录音结束超时，未发送。','Recording could not finish; nothing sent.')}},5000)}return r.finished}
function audible(samples){if(samples.length<4800)return false;let n=0;for(const v of samples)if(Number.isFinite(v)&&Math.abs(v)>=0.004)n++;return n>=800}
function pcmWav(samples){if(samples.length<4800||samples.length>MAX_SAMPLES)fail('invalid');const bytes=new Uint8Array(44+samples.length*2),d=new DataView(bytes.buffer),tag=(i,x)=>{for(let j=0;j<x.length;j++)bytes[i+j]=x.charCodeAt(j)};tag(0,'RIFF');d.setUint32(4,bytes.length-8,true);tag(8,'WAVE');tag(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,16000,true);d.setUint32(28,32000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);tag(36,'data');d.setUint32(40,samples.length*2,true);for(let i=0;i<samples.length;i++){const v=Math.max(-1,Math.min(1,Number.isFinite(samples[i])?samples[i]:0));d.setInt16(44+i*2,Math.round(v*(v<0?32768:32767)),true)}return bytes}
function transcribeBlob(blob,ctx,n,opts){const ticket={ctx,n,resolve:null,timer:null,controller:new AbortController()};ticket.promise=new Promise(resolve=>ticket.resolve=resolve);transcription=ticket;syncMic();const complete=(ok,phrase='',reason='')=>{if(transcription!==ticket)return;clearTimeout(ticket.timer);transcription=null;status('','');syncMic();ok=!!(ok&&phrase.trim()&&contextValid(ctx,n,opts.user.uid)&&!localRevoked(opts.user.uid));if(ok)appendTranscript(phrase);else if(owned(ctx)&&n===epoch){
 if(['timeout','service','network'].includes(reason||'service')&&!localRevoked(opts.user.uid)){retryClip={blob,ctx,n,opts,id:setTimeout(()=>{clearRetry();syncMic();status('','')},120000)};syncMic();status('','')}
 tellCloudError(reason||'service')}ticket.resolve(ok)};ticket.timer=setTimeout(()=>{ticket.controller.abort();complete(false,'','timeout')},35000);status('正在准备语音…','Preparing speech…');(async()=>{let samples,wav;try{if(transcription!==ticket||!contextValid(ctx,n,opts.user.uid)||ticket.controller.signal.aborted)return;samples=await decode(blob);if(transcription!==ticket||!contextValid(ctx,n,opts.user.uid)||ticket.controller.signal.aborted)return;if(samples.length>MAX_SAMPLES)fail('invalid');if(!audible(samples))fail('empty');if(opts.needsConsent){const timer=setTimeout(()=>ticket.controller.abort(),8000);try{await setVoiceConsent(true,opts.user,ctx,n,ticket.controller.signal);opts.needsConsent=false}catch{fail('consent')}finally{clearTimeout(timer)}}if(transcription!==ticket||!contextValid(ctx,n,opts.user.uid)||ticket.controller.signal.aborted)return;if(localRevoked(opts.user.uid))fail('consent');wav=pcmWav(samples);samples.fill(0);const requestId=opts.requestId||(opts.requestId=crypto.randomUUID?.());if(!requestId)fail('service');status('正在转文字…','Transcribing…');const result=await cloudRequest('',{ctx,n,user:opts.user,method:'POST',body:wav,locale:opts.locale,requestId,signal:ticket.controller.signal});if(result.requestId!==requestId||result.locale!==opts.locale||typeof result.text!=='string'||result.text.length>8000)fail('service');const phrase=result.text.trim();if(!phrase)fail('empty');complete(true,phrase)}catch(e){if(e.code==='consent'&&contextValid(ctx,n,opts.user.uid)){voiceState={uid:opts.user.uid,available:true,consent:false};syncMic()}complete(false,'',e.code||'service')}finally{samples?.fill(0);wav?.fill(0)}})();return ticket.promise}
async function recoverRecording(){tell('旧录音未自动上传；请保留旧档案或重新录音。','Saved recordings are not automatically uploaded. Keep the original or record again.')}
async function confirmRemove(){if(!recording)return;if(recording.volatile){detachRecording();showRecording();return}const ctx=key,row=recording;const ok=await window.GoldyGem?.ask?.(t('删除这段已保存的旧录音？','Delete this saved recording?'),[[t('删除','Delete'),true],[t('取消','Cancel'),false]]);if(ok&&owned(ctx)&&recording===row)await removeRecording()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(busy()||retryClip))cancelRecording()});
const id=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
function db(){if(!dbPromise)dbPromise=new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const s=r.result.createObjectStore(STORE,{keyPath:['uid','conversation','id']});s.createIndex('context',['uid','conversation'],{unique:false})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('Unavailable'))}).catch(e=>{dbPromise=null;throw e});return dbPromise}
const same=(a,b)=>!!a&&!!b&&a[0]===b[0]&&a[1]===b[1],owned=ctx=>!!ctx&&ctx===key;
async function rows(ctx){if(!ctx)return[];const d=await db();return new Promise((res,rej)=>{const tx=d.transaction(STORE,'readonly'),r=tx.objectStore(STORE).index('context').getAll(IDBKeyRange.only(ctx));r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function mutate(ctx,fn){const d=await db();return new Promise((res,rej)=>{const tx=d.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),r=s.index('context').getAll(IDBKeyRange.only(ctx));let result;r.onsuccess=()=>{try{result=fn(s,r.result)}catch(e){try{tx.abort()}catch{}rej(e)}};r.onerror=()=>rej(r.error);tx.oncomplete=()=>res(result);tx.onabort=tx.onerror=()=>rej(tx.error||Error('Transaction failed'))})}
async function addFiles(list,ctx,n){if(!owned(ctx)||n!==epoch)return;let count=0;try{await mutate(ctx,(s,items)=>{if(!owned(ctx)||n!==epoch)throw Error('Account changed');let num=items.filter(r=>r.kind==='attachment'&&r.state==='draft').length,total=items.reduce((sum,r)=>sum+(r.blob?.size||0),0);for(const f of list){if(!f.size||f.size>MAX_FILE||num>=MAX_FILES||total+f.size>MAX_TOTAL)continue;s.put({uid:ctx[0],conversation:ctx[1],id:id(),kind:'attachment',state:'draft',name:String(f.name||'attachment').slice(0,240),blob:f,ts:Date.now()});num++;total+=f.size;count++}});if(owned(ctx)){if(count<list.length)say('部分文件超出上限：单个20MB、最多8份待保存、本对话60MB。','Limits: 20 MB per file, 8 drafts, 60 MB per conversation.');await renderCards()}}catch{if(owned(ctx))say('本机存储不可用，附件未保存。','Local storage unavailable; attachment not saved.')}}
for(const p of [camera,photo,file]){p.multiple=p!==camera;p.addEventListener('change',()=>{const selection=selections.get(p),list=Array.from(p.files||[]);selections.delete(p);p.value='';if(selection&&list.length)void addFiles(list,selection.ctx,selection.n)})}
function releaseURLs(){for(const u of urls)URL.revokeObjectURL(u);urls=[]}
function card(row,ctx){const wrap=el('div',{className:'gem-file-card'}),u=URL.createObjectURL(row.blob),a=el('a',{textContent:row.name,href:u,download:row.name,rel:'noopener'});urls.push(u);a.title=t('下载本机文件','Download local file');wrap.append(a,el('small',{textContent:t('仅本机 · 未发给AI','Local only · not sent to AI')+' · '+Math.ceil(row.blob.size/1024)+' KB'}));const x=btn('×',async()=>{try{await mutate(ctx,(s,items)=>{if(owned(ctx)&&items.some(r=>r.id===row.id))s.delete([ctx[0],ctx[1],row.id])});if(owned(ctx))await renderCards()}catch{if(owned(ctx))say('未能删除附件。','Attachment not removed.')}});x.setAttribute('aria-label',t('删除附件','Remove attachment'));wrap.append(x);return wrap}
async function renderCards(){const ctx=key,seq=++renderSeq;releaseURLs();drafts.replaceChildren();saved.replaceChildren();drafts.hidden=saved.hidden=true;if(!ctx)return;try{const list=await rows(ctx);if(!owned(ctx)||seq!==renderSeq)return;const ds=list.filter(r=>r.kind==='attachment'&&r.state==='draft'),ss=list.filter(r=>r.kind==='attachment'&&r.state==='saved');if(ds.length){drafts.hidden=false;drafts.append(...ds.map(r=>card(r,ctx)),btn(t('保存到本机对话','Save locally to chat'),()=>commitDraft(),'gem-local-save'))}if(ss.length){saved.hidden=false;saved.append(...ss.map(r=>card(r,ctx)))}legacyRow=list.find(r=>r.kind==='recording')||null;recover.hidden=!legacyRow;recover.style.display=legacyRow?'':'none';if(recording&&!legacyRow&&!recording.volatile)detachRecording();showRecording()}catch{if(owned(ctx))say('无法读取本机附件。','Cannot read local attachments.')}}
async function commitDraft(){const ctx=key;if(!ctx)return false;try{await mutate(ctx,(s,list)=>{if(!owned(ctx))throw Error('Account changed');for(const r of list)if(r.kind==='attachment'&&r.state==='draft')s.put({...r,state:'saved'})});if(owned(ctx))await renderCards();return true}catch{if(owned(ctx))say('附件仍未确认保存。','Attachment save unconfirmed.');return false}}
function syncSend(){
 const has=!!text.value.trim(),voice=!!recordingSession||!!transcription||!!retryClip;
 plus.hidden=has||voice;send.hidden=!has&&!voice;if(has||voice)menu.hidden=true;
 send.setAttribute('aria-label',voice?t('转写并发送文字','Transcribe and send text'):t('发送','Send'))
}
text.addEventListener('input',syncSend);new MutationObserver(syncSend).observe(send,{attributes:true,attributeFilter:['disabled']});document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!plus.contains(e.target))menu.hidden=true});
function setContext(uid,conversation){if(!uid||!conversation){reset();return}const next=[String(uid),String(conversation)];if(same(next,key))return;reset();key=next;syncSend();void renderCards();void refreshVoice()}

function detachRecording(){if(recURL){URL.revokeObjectURL(recURL);recURL=null}try{play.pause()}catch{}play.removeAttribute('src');play.load?.();recording=null}
function reset(){clearRetry();voiceState=null;voiceRefresh++;availabilityAbort?.abort();availabilityAbort=null;epoch++;renderSeq++;key=null;menu.hidden=true;for(const p of [camera,photo,file]){p.value='';selections.delete(p)}cancelRecording();releaseURLs();drafts.replaceChildren();saved.replaceChildren();drafts.hidden=saved.hidden=true;detachRecording();legacyRow=null;recover.hidden=true;recover.style.display='none';recbar.hidden=true;mic.setAttribute('aria-pressed','false');syncSend()}
function showRecording(){
 const row=recording;recbar.hidden=!row;
 if(!row)return;
 play.hidden=false;convert.hidden=true;discard.hidden=false;hideRecovery.hidden=false;
 convert.textContent=t('重新转写','Retry transcription');discard.textContent=t('删除旧录音','Delete old recording');hideRecovery.textContent=t('关闭','Close');convert.disabled=busy();
 if(!recURL){recURL=URL.createObjectURL(row.blob);play.src=recURL}
 caption.textContent='';
}
async function removeRecording(){const row=recording,ctx=key;if(!row||!ctx)return;try{await mutate(ctx,s=>{if(owned(ctx))s.delete([ctx[0],ctx[1],row.id])});if(owned(ctx)){detachRecording();await renderCards()}}catch{if(owned(ctx))say('旧录音未能删除。','Old recording not removed.')}}
mic.setAttribute('aria-label',t('语音输入','Dictate'));
mic.addEventListener('click',startDictation);
async function decode(blob){const AC=window.AudioContext||window.webkitAudioContext,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!AC||!Offline)throw Error('Audio decode unavailable');const ac=new AC();let audio;try{audio=await ac.decodeAudioData(await blob.arrayBuffer())}finally{await ac.close().catch(()=>{})}if(!Number.isFinite(audio.duration)||audio.duration>MAX_SECONDS)fail('invalid');const off=new Offline(1,Math.max(1,Math.ceil(audio.duration*16000)),16000),src=off.createBufferSource();src.buffer=audio;src.connect(off.destination);src.start();return new Float32Array((await off.startRendering()).getChannelData(0))}
function canLeave(){if(busy()){tell('录音或转写还在进行；完成后可切换页面。','Recording or transcription is still active; switch after it completes.');return false}return true}
function canFinish(){return !!retryClip||!!recordingSession||!!transcription}
async function finishForSubmit(){
 if(retryClip){
  const a=retryClip;
  if(!contextValid(a.ctx,a.n,a.opts.user.uid)||busy()||a.opts.engine!==window.GoldyGem.getEngineMode())return false;
  clearRetry();return transcribeBlob(a.blob,a.ctx,a.n,a.opts)
 }
 if(recordingSession?.phase!=='recording')return false;
 return finishRecording()
}
window.GoldyGemInput=Object.freeze({setContext,reset,renderCards,commitDraft,canLeave,isBusy:busy,canFinish,finishForSubmit,refreshVoice,revokeCloud,getVoiceStatus:()=>voiceState?{...voiceState}:null});window.addEventListener('pagehide',reset);syncMenu();syncMic();new MutationObserver(syncMic).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
})();
