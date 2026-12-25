(()=>{'use strict';
let applied=null;
const set=v=>{
 if(v!=='zh'&&v!=='en')return true;
 if(applied===v)return true;
 if(!window.GoldyMail?.language)return false;
 window.GoldyMail.language(v);applied=v;return true;
};
const extra=new Set(['登录使用统一 Goldy Account。业务数据同步以本应用实际功能为准。','Sign in with your shared Goldy Account. Data synchronization depends on this app’s actual capabilities.']);
function removeNotice(){
 const panel=document.getElementById('goldy-coachmark');
 if(!panel)return;
 for(const p of panel.querySelectorAll('.mkt-account > p.mkt-description:first-child')){
  if(extra.has(p.textContent.trim()))p.remove();
 }
}
function afterRender(v){set(v);removeNotice()}
// Keep the existing theme setting available, and expose the shared notification
// categories from the actual header Settings control rather than a hidden panel.
function openMailSettings(){
 if(!window.GoldyMailNotificationAdapter?.open){window.GoldyOnboarding?.openTheme();return}
 if(document.getElementById('goldy-mail-main-settings'))return;
 const zh=document.documentElement.lang?.startsWith('zh')!==false,d=document.createElement('dialog');
 d.id='goldy-mail-main-settings';d.setAttribute('aria-label',zh?'设置':'Settings');d.style.cssText='max-width: min(360px, 88vw);width:100%;border:1px solid var(--gh-border,#c9bfa7);border-radius:12px;padding:16px;background:var(--surface,#fff);color:var(--text,#222);';
 const title=document.createElement('h2');title.textContent=zh?'设置':'Settings';title.style.cssText='font-size:1.1rem;margin:0 0 12px';
 const btn=(z,e,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=zh?z:e;b.style.cssText='display:block;width:100%;min-height:44px;margin:6px 0;border-radius:8px';b.onclick=()=>{d.close();fn?.()};return b};
 d.append(title,btn('主题','Theme',()=>window.GoldyOnboarding?.openTheme()),btn('通知类别','Notification categories',()=>window.GoldyMailNotificationAdapter.open()),btn('关闭','Close'));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
}
window.GoldyOnboardingAdapter={set,restore:set,afterRender,openSettings:openMailSettings};
if(location.origin!=='https://goldy-apps.github.io')return;
document.addEventListener('goldy:chrome-ready',()=>{
 const panel=document.getElementById('goldy-coachmark');if(!panel)return;
 removeNotice();
 new MutationObserver(removeNotice).observe(panel,{childList:true,subtree:true});
},{once:true});
const release=document.body.dataset.version;
if(!/^\d{8}-\d{4}$/.test(release||''))throw Error('Missing formal release metadata');
const s=document.createElement('script');s.src='/english/shared/chrome/current/goldy-loader.js?v='+encodeURIComponent(release);
Object.assign(s.dataset,{accountMode:'enabled',app:'mail',brand:'GoldyAi Mail',brandZh:'GoldyAi 邮箱',logo:'goldy-mail-brand-20261220-0036-144.png',installLogo:'goldy-mail-brand-20261220-0036-180.png',installNameZh:'GoldyAi 邮箱',installNameEn:'GoldyAi Mail',manifestZh:'/mail/manifest.webmanifest?v='+encodeURIComponent(release),manifestEn:'/mail/manifest-en.webmanifest?v='+encodeURIComponent(release),url:'https://goldy-apps.github.io/mail/',theme:'gold',defaultTheme:'gold',themeKey:'goldy.mail.theme',languageKey:'goldy.mail.interface-language',guideDoneKey:'goldy.mail.guide',version:release,contentRoot:'#app',modalTargets:'header,#app,#nav'});
document.head.append(s);
})();
