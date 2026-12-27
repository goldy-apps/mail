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
window.GoldyOnboardingAdapter={set,restore:set,afterRender,openSettings(){if(window.GoldyMail?.settings)window.GoldyMail.settings();else window.GoldyOnboarding?.openTheme()}};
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
