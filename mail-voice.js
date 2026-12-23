/* Magic Mail adapter for the established Goldy Apps GA-AUDIO player.
 * The shared provider handles verified account, consent, cache and private network.
 * No new synthesis endpoint, storage system, voice or UI. */
(function(root){
 'use strict';
 let player=null, owner=null, currentText='', onChange=null, error=null;
 const abortError=()=>new DOMException('Stopped','AbortError');
 const locale=text=>/[\u3400-\u9fff]/.test(text)?'zh-CN':'en-GB';
 const fail=(message,code)=>Object.assign(Error(message),{code});
 function cleanText(raw){return String(raw||'').replace(/https?:\/\/\S+/gi,' ').replace(/[ \t\r]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();}
 function chunks(raw,limit=600){
  const parts=cleanText(raw).split(/(?<=[。！？.!?\n])/),out=[];let buf='';
  const push=()=>{if(buf.trim())out.push(buf.trim());buf='';};
  for(const part of parts){
   if(!part)continue;
   if(buf.length+part.length>limit)push();
   if(part.length<=limit){buf+=part;continue;}
   for(const cp of part){if(buf.length+cp.length>limit)push();buf+=cp}
  }
  push();return out;
 }
 function status(s){
  onChange?.(s==='loading'||s==='playing',s);
  if(s==='ready'){currentText='';owner=null;root.GoldyPrivateVoice?.reset?.()}
 }
 function stop(){
  player?.stop();currentText='';owner=null;root.GoldyPrivateVoice?.reset?.();
 }
 function account(){
  const user=root.GoldyAccount?.state?.();
  if(!user?.uid||!user.emailVerified)throw fail('请先登录并验证 Goldy Account 后再朗读邮件。','AUTH_REQUIRED');
  return user;
 }
 async function toggle(raw,opts={}){
  const text=cleanText(raw);if(!text)return false;
  const user=account();
  if(!root.GoldyAudio||!root.GoldyPrivateVoice||!root.GoldyVoiceConfig)throw fail('统一私有语音暂未接通。','PRIVATE_PROVIDER_REQUIRED');
  onChange=typeof opts.onChange==='function'?opts.onChange:null;error=null;
  if(player&&owner===user.uid&&currentText===text){
   if(player.state==='loading'){stop();return false}
   if(player.state==='playing'){player.pause();return false}
   if(player.state==='paused'){await player.resume();if(error)throw error;return true}
  }
  stop();
  // The existing explicitly labelled read-aloud control is the one-step opt-in.
  // Existing account-level consent remains valid across Apps.
  if(!root.GoldyPrivateVoice.hasConsent(user.uid))root.GoldyPrivateVoice.allowConsent(user.uid);
  if(!player)player=new root.GoldyAudio({privateProvider:root.GoldyPrivateVoice.getAudio,onState:status,onError:e=>{error=e}});
  owner=user.uid;currentText=text;player.unlock();
  const rate=Number(opts.rate)||Number(root.WMGlobalSettings?.getReadingSpeed?.())||1;
  await player.start(chunks(text).map(text=>({text,locale:opts.locale||locale(text)})),{privacy:'private',rate,title:'GoldyAi Mail'});
  if(error)throw error;
  return player.state==='playing';
 }
 root.addEventListener('goldy:account-state',()=>{if(owner&&root.GoldyAccount?.state?.()?.uid!==owner)stop()});
 root.addEventListener('pagehide',stop);
 root.GoldyMailVoice={toggle,stop,cleanText,splitChunks:chunks,SHARED_CACHE_NAME:'wordmatch-microsoft-bilingual-v9'};
})(window);
