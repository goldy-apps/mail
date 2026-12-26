/* GoldyAi Mail — BYOK Google Gemini Chat Assistant (v20261223-0610)
 * Users paste their own Google AI Studio Gemini API Key.
 * Keys & chat history are stored ONLY on this device (scoped by Goldy Account UID).
 * Privacy guard: mailbox/cloud data stays on-device; Gemini receives only individually confirmed generic current input. */
(function (root) {
 'use strict';
 const KEY_PREFIX = 'goldy.mail.ai.cfg.';
 const CHAT_PREFIX = 'goldy.mail.ai.chat.';
 const DEFAULT_MODEL = 'gemini-2.5-flash';
 let activeEpoch = 0;
 let activeUid = '';
 const activeControllers = new Set();
 function abortAll() {
  activeEpoch++;
  for (const c of activeControllers) { try { c.abort(); } catch {} }
  activeControllers.clear();
 }
 const DEFAULT_PROMPTS = [
  { id: 'digest', zh: '邮箱归纳', en: 'Inbox Digest', prompt: '请用简洁的中文分条归纳我近期邮件的核心事项、需要回复的邮件和紧急提醒。' },
  { id: 'summary', zh: '重点总结', en: 'Key Takeaways', prompt: '请总结我近期邮件中最重要的 3-5 个重点信息、日期和金额。' },
  { id: 'reply', zh: '帮写回复', en: 'Draft Reply', prompt: '请帮我拟写一封礼貌、清晰、可直接发送的回复邮件草稿。' },
  { id: 'organize', zh: '分类建议', en: 'Organize Tips', prompt: '请根据发件人和主题，为这些邮件给出 3-6 个简洁的文件夹分类建议。' }
 ];

 const el = (tag, txt, cls) => {
  const n = document.createElement(tag);
  if (txt !== undefined) n.textContent = txt;
  if (cls) n.className = cls;
  return n;
 };
 const btn = (txt, fn, cls) => {
  const b = el('button', txt, cls);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
 };

 function scopeKey(uid) { return KEY_PREFIX + (uid || 'local'); }
 function chatKey(uid) { return CHAT_PREFIX + (uid || 'local'); }

 function loadCfg(uid) {
  try {
   const raw = JSON.parse(localStorage.getItem(scopeKey(uid)) || '{}');
   return {
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : DEFAULT_MODEL,
    consentAccepted: Boolean(raw.consentAccepted),
    customPrompts: Array.isArray(raw.customPrompts) && raw.customPrompts.length ? raw.customPrompts : DEFAULT_PROMPTS
   };
  } catch {
   return { apiKey: '', model: DEFAULT_MODEL, customPrompts: DEFAULT_PROMPTS };
  }
 }
 function saveCfg(uid, cfg) {
  try { localStorage.setItem(scopeKey(uid), JSON.stringify(cfg)); return true; } catch { return false; }
 }

 function loadChat(uid) {
  try {
   const raw = JSON.parse(localStorage.getItem(chatKey(uid)) || '[]');
   return Array.isArray(raw) ? raw.slice(-40) : [];
  } catch { return []; }
 }
 function saveChat(uid, list) {
  try { localStorage.setItem(chatKey(uid), JSON.stringify(list.slice(-40))); } catch {}
 }

 async function callGemini({ uid, prompt, modelOverride, signal, checkConsent }) {
  const cfg = loadCfg(uid);
  if (!cfg.apiKey) throw Error('missing_key');
  if (typeof checkConsent === 'function' && !checkConsent()) {
   throw Object.assign(Error('consent_required'), { code: 'consent_required' });
  }
  const model = (modelOverride || cfg.model || DEFAULT_MODEL).replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const myEpoch = activeEpoch;
  const ctrl = new AbortController();
  activeControllers.add(ctrl);
  const onAbort = () => ctrl.abort();
  if (signal) {
   if (signal.aborted) { ctrl.abort(); throw Error('aborted'); }
   signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
   const payloadContents = [{ role: 'user', parts: [{ text: String(prompt || '').slice(0, 12000) }] }];
   const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
     contents: payloadContents,
     generationConfig: { temperature: 0.35 }
    }),
    signal: ctrl.signal
   });
   const data = await res.json().catch(() => ({}));
   if (!res.ok) {
    const msg = data?.error?.message || ('HTTP ' + res.status);
    throw Object.assign(Error(msg), { status: res.status });
   }
   if (myEpoch !== activeEpoch) throw Object.assign(Error('aborted_stale'), { code: 'aborted_stale', name: 'AbortError' });
   if (typeof checkConsent === 'function' && !checkConsent()) {
    throw Object.assign(Error('consent_withdrawn'), { code: 'consent_withdrawn' });
   }
   const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
   if (!text) throw Error('empty_response');
   return text;
  } finally {
   clearTimeout(timer);
   activeControllers.delete(ctrl);
   if (signal) signal.removeEventListener('abort', onAbort);
  }
 }

 // This API accepts private translation input from older consumers; fail closed regardless of saved Key or consent.
 async function translateTexts() {
  throw Object.assign(Error('private_translation_blocked'), { code: 'private_translation_blocked' });
 }

 // Local keyword classification is a guard, not a claim of reliable detection of arbitrary private text.
 const looksMailIntent = text => /邮件|邮箱|收件箱|发件人|附件|归纳|回信|总结|分类|搜索|查找|\b(?:inbox|e-?mails?|mailbox|sender|subject|snippet|attachment|forwarded|summari[sz]e|digest|search|categorize|reply)\b/i.test(text);
 function looksPrivate(text, messages) {
  const q=String(text).toLowerCase().replace(/\s+/g,' ').trim();
  if(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|https?:\/\/|(?:^|\n)\s*(?:from|to|subject|sent|date|发件人|收件人|主题|日期)\s*[:：]|(?:password|api\s*key|access token|private key|密码|验证码|令牌)\s*[:：]|\b(?:\d[ -]?){8,}\b/i.test(text))return true;
  return (messages||[]).some(m=>[m?.subject,m?.from,m?.snippet].some(v=>{
   const t=String(v||'').toLowerCase().replace(/\s+/g,' ').trim();
   if(t.length<6)return false;
   if(q.includes(t)||t.includes(q)&&q.length>=8)return true;
   const words=t.split(' ');for(let i=0;i+4<words.length;i++){if(q.includes(words.slice(i,i+5).join(' ')))return true}
   return false;
  }));
 }
 function localMailResult(text, messages, zh, shortcutId) {
  const all=Array.isArray(messages)?messages:[];
  const L=(z,e)=>zh?z:e;
  if(shortcutId==='reply'||/帮写回复|回信|\b(?:draft|write)\s+(?:a\s+)?reply\b/i.test(text)){
   return L('本地通用回复草稿（请按实际邮件自行补充；未自动发送）：\n您好，\n感谢您的邮件。我已收到相关信息，将尽快核实并回复。\n此致','Local generic reply draft (please fill in the actual details; not sent):\nHello,\nThank you for your email. I have received it and will review the details and respond as soon as possible.\nKind regards');
  }
  if(shortcutId==='organize'||/分类|organi[sz]e|categorize/i.test(text)){
   const counts=new Map();for(const m of all){const value=String(m?.from||L('未知发件人','Unknown sender'));counts.set(value,(counts.get(value)||0)+1)}
   const groups=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,6);
   return L('本地缓存发件人分组建议（不会自动移动邮件）：','Local cached sender groups (no messages moved):')+'\n'+(groups.map(([k,n])=>k+' — '+n).join('\n')||L('暂无缓存邮件。','No cached mail.'));
  }
  const query=String(text).match(/(?:搜索|查找|search(?:\s+for)?)\s*[:：]?\s*(.+)/i)?.[1]?.trim();
  const filtered=query?all.filter(m=>[m?.subject,m?.from,m?.snippet].some(x=>String(x||'').toLowerCase().includes(query.toLowerCase()))):all;
  const sample=filtered.slice(0,query?20:5);
  const rows=sample.map((m,i)=>[i+1+'. '+String(m?.subject||L('无主题','No subject')),L('发件人：','From: ')+String(m?.from||''),m?.mailbox?L('收件邮箱：','Mailbox: ')+String(m.mailbox):'',String(m?.snippet||'').slice(0,160)].filter(Boolean).join('\n'));
  return L(query?'本地缓存搜索结果（':'本地缓存邮件摘录（',query?'Local cached search results (':'Local cached mail excerpts (')+filtered.length+L(' 封；不是云端AI总结，不会上传）：',' messages; not a cloud AI summary; nothing uploaded):')+'\n'+(rows.join('\n\n')||L('未找到缓存邮件。','No matching cached messages.'));
 }

 function hasKey(uid) {
  return Boolean(loadCfg(uid).apiKey);
 }

 function render(container, ctx) {
  if (!container) return;
  const { uid, lang = 'zh', messages = [], onCompose } = ctx || {};
  const nextUid = String(uid || 'local');
  if (activeUid && activeUid !== nextUid) abortAll();
  activeUid = nextUid;
  const zh = lang !== 'en';
  const cfg = loadCfg(uid);
  const history = loadChat(uid);
  let showKeyPanel = !cfg.apiKey;
  let sending = false;

  container.replaceChildren();
  const shell = el('div', undefined, 'mail-ai-chat-shell');

  // --- Top bar: title + New Chat + Key Settings toggle ---
  const topBar = el('div', undefined, 'mail-ai-chat-topbar');
  const titleWrap = el('div', undefined, 'mail-ai-chat-title');
  titleWrap.append(
   el('strong', zh ? 'GoldyAi 助手' : 'GoldyAi Assistant'),
   el('small', cfg.apiKey ? (cfg.model || DEFAULT_MODEL) : (zh ? '未配置 Key' : 'No key set'))
  );
  const topBtns = el('div', undefined, 'mail-ai-chat-topbtns');
  const newChatBtn = btn(zh ? '新对话' : 'New', () => {
   history.length = 0;
   saveChat(uid, history);
   drawMessages();
  }, 'mail-ai-mini-pill');
  const keyToggleBtn = btn(zh ? '设置 Key' : 'API Key', () => {
   showKeyPanel = !showKeyPanel;
   keyCard.hidden = !showKeyPanel;
   keyToggleBtn.classList.toggle('is-active', showKeyPanel);
  }, 'mail-ai-mini-pill' + (showKeyPanel ? ' is-active' : ''));
  topBtns.append(newChatBtn, keyToggleBtn);
  topBar.append(titleWrap, topBtns);

  // --- Collapsible Key Settings Card (keeps easy Google AI Studio link) ---
  const keyCard = el('div', undefined, 'mail-ai-card mail-ai-key-drawer');
  keyCard.hidden = !showKeyPanel;
  keyCard.append(el('strong', zh ? 'Google Gemini API Key 设置（仅存本机）' : 'Gemini API Key (Local Only)'));

  const row = el('div', undefined, 'mail-ai-key-row');
  const keyInput = el('input');
  keyInput.type = 'password';
  keyInput.autocomplete = 'off';
  keyInput.placeholder = zh ? '粘贴你的 AIza... API Key' : 'Paste your AIza... API Key';
  keyInput.value = cfg.apiKey;
  const eye = btn('◉', () => { keyInput.type = keyInput.type === 'password' ? 'text' : 'password'; }, 'mail-ai-icon-btn');
  row.append(keyInput, eye);

  const modelInput = el('input');
  modelInput.type = 'text';
  modelInput.value = cfg.model;
  modelInput.placeholder = DEFAULT_MODEL;
  modelInput.className = 'mail-ai-model-input';

  const consentWrap = el('div', zh
   ? '隐私与费用：Key 仅存本机，不授权传输邮件或云盘内容。通用对话仅发送你本次明确确认的公开、非个人、非保密文字至 Google Gemini；免费服务可能用于模型改进及人工审核，不得输入私人资料。Google 可能按现有项目计费，应用不升级付费服务。仅限年满18岁、符合 Gemini 条款的专业/商业用途及获支持地区；本应用无法核实付费资格，欧洲经济区、英国、瑞士不使用远端通用对话。'
   : 'Privacy & billing: Your key stays on-device and does not authorize sharing mail or cloud files. Generic chat sends only the current public, non-personal, non-confidential text you expressly confirm to Google Gemini. Free services may use it for model improvement and human review. Do not enter private data. Google may charge under your existing project; the app does not upgrade services. Only for adults 18+, eligible professional/business use and supported regions under Gemini terms. As paid eligibility cannot be verified here, do not use remote generic chat in the EEA, UK or Switzerland.', 'mail-ai-consent-box');

  const keyStatus = el('small', cfg.apiKey
   ? (zh ? '已保存本地 Key，已开启对话窗口。' : 'Key saved locally. Ready to chat.')
   : (zh ? '保存 Key 后可逐次确认通用对话；本地邮箱工具不需要 Key。' : 'Save a key for individually confirmed generic chat; local mail tools need no key.'), 'mail-ai-status');

  const saveBtn = btn(zh ? '保存并开始对话' : 'Save & Chat', () => {
   const nextKey = keyInput.value.trim();
   if (!nextKey || nextKey !== cfg.apiKey) abortAll();
   cfg.consentAccepted = Boolean(nextKey);
   cfg.apiKey = nextKey;
   cfg.model = modelInput.value.trim() || DEFAULT_MODEL;
   saveCfg(uid, cfg);
   titleWrap.querySelector('small').textContent = cfg.apiKey ? cfg.model : (zh ? '未配置 Key' : 'No key set');
   if (cfg.apiKey) {
    keyStatus.textContent = zh ? '已保存（仅存本机）' : 'Saved locally';
    showKeyPanel = false;
    keyCard.hidden = true;
    keyToggleBtn.classList.remove('is-active');
    inputBox.focus();
   } else {
    keyStatus.textContent = zh ? '已清除 Key' : 'Key cleared';
   }
  }, 'primary');
  const clearBtn = btn(zh ? '清除 Key' : 'Clear', () => {
   abortAll();
   keyInput.value = '';
   cfg.apiKey = '';
   cfg.consentAccepted = false;
   saveCfg(uid, cfg);
   titleWrap.querySelector('small').textContent = zh ? '未配置 Key' : 'No key set';
   keyStatus.textContent = zh ? '已清除本地 Key' : 'Key cleared';
  });
  const actRow = el('div', undefined, 'mail-ai-actions');
  actRow.append(saveBtn, clearBtn);

  const link = el('a', zh ? '打开 Google AI Studio 获取免费 Key ↗' : 'Get free key at Google AI Studio ↗', 'mail-ai-link');
  link.href = 'https://aistudio.google.com/apikey';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const terms=el('a',zh?'Gemini API 使用条款 ↗':'Gemini API terms ↗','mail-ai-link');
  terms.href='https://ai.google.dev/gemini-api/terms';terms.target='_blank';terms.rel='noopener noreferrer';
  keyCard.append(row, el('label' , zh ? '模型名称（默认 gemini-2.5-flash）' : 'Model name'), modelInput, consentWrap, actRow, keyStatus, link, terms);

  // --- Chat Messages Area ---
  const feed = el('div', undefined, 'mail-ai-chat-feed');


  function appendBubble(msg, idx) {
   const isUser = msg.role === 'user';
   const wrap = el('div', undefined, 'mail-ai-msg ' + (isUser ? 'is-user' : 'is-ai'));
   const bubble = el('div', msg.text || '', 'mail-ai-bubble');
   wrap.append(bubble);
   if (!isUser && msg.text && !msg.pending) {
    const tools = el('div', undefined, 'mail-ai-bubble-tools');
    const cBtn = btn(zh ? '复制' : 'Copy', async () => {
     try {
      await navigator.clipboard.writeText(msg.text);
      cBtn.textContent = zh ? '已复制' : 'Copied';
      setTimeout(() => { cBtn.textContent = zh ? '复制' : 'Copy'; }, 1400);
     } catch {}
    }, 'mail-ai-bubble-btn');
    const dBtn = btn(zh ? '填入写邮件' : 'To Compose', () => {
     if (typeof onCompose === 'function') onCompose({ body: msg.text });
    }, 'mail-ai-bubble-btn');
    tools.append(cBtn, dBtn);
    wrap.append(tools);
   }
   feed.append(wrap);
   return wrap;
  }

  function drawMessages() {
   feed.replaceChildren();
   if (!history.length) {
    const empty = el('div', undefined, 'mail-ai-chat-welcome');
    empty.append(
     el('strong', zh ? '你好，我是 GoldyAi 助手' : 'Hi, I am GoldyAi Assistant'),
     el('small', zh ? '邮件快捷指令仅在本机处理；通用对话仅限公开、非敏感问题，每次发送前确认。' : 'Mail shortcuts run locally. Generic chat is for public, non-sensitive questions only; confirm each send.')
    );
    feed.append(empty);
   } else {
    history.forEach((m, i) => appendBubble(m, i));
   }
   requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });
  }

  // --- Bottom Dock: Shortcut Chips + Chat Input ---
  const dock = el('div', undefined, 'mail-ai-chat-dock');
  const chipRow = el('div', undefined, 'mail-ai-chips');

  const inputRow = el('div', undefined, 'mail-ai-input-row');
  const inputBox = el('textarea');
  inputBox.rows = 1;
  inputBox.className = 'mail-ai-chat-input';
  inputBox.placeholder = zh ? '给 GoldyAi 发消息…' : 'Message GoldyAi…';
  inputBox.addEventListener('input', () => {
   inputBox.style.height = 'auto';
   inputBox.style.height = Math.min(110, Math.max(38, inputBox.scrollHeight)) + 'px';
  });
  inputBox.addEventListener('keydown', e => {
   if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    void sendChat(inputBox.value);
   }
  });
  const sendBtn = btn(zh ? '发送' : 'Send', () => void sendChat(inputBox.value), 'mail-ai-send-btn');
  inputRow.append(inputBox, sendBtn);

  async function sendChat(rawText, includeInboxContext = false, shortcutId = '') {
   const text = String(rawText || '').trim();
   if (!text || sending) return;
   const localOnly=includeInboxContext||looksMailIntent(text);
   // Keep the mailbox route on-device, even with no API key or offline.
   if(localOnly){
    inputBox.value='';inputBox.style.height='38px';
    history.push({role:'user',text},{role:'model',text:localMailResult(text,messages,zh,shortcutId)});
    saveChat(uid,history);drawMessages();return;
   }
   // Detect obvious private markers or a match to cached mail; detection is intentionally not represented as exhaustive.
   if(looksPrivate(text,messages)){
    history.push({role:'user',text},{role:'model',text:zh?'隐私保护：检测到可能的邮件或个人资料，未发送。请使用本地邮箱工具。':'Privacy protection: possible mail or personal data detected; nothing sent. Use local mail tools.'});
    saveChat(uid,history);drawMessages();return;
   }
   if (!loadCfg(uid).apiKey) {
    showKeyPanel = true;
    keyCard.hidden = false;
    keyToggleBtn.classList.add('is-active');
    keyStatus.textContent = zh ? '请先粘贴并保存你的 Google Gemini API Key。' : 'Please save your Gemini API Key first.';
    return;
   }
   // Do not reuse an earlier consent or infer paid/no-training status from a key.
   // A confirmation is for this current prompt only, never mailbox context or stored history.
   if(!window.confirm(zh
    ?'请确认：我年满18岁，位于 Gemini 获支持地区（不在欧洲经济区、英国或瑞士），按 Gemini 条款用于专业/商业用途；本次文字完全公开、非个人、非保密，不含邮件、云盘或其他私人资料。仅本次文字会发送给 Google Gemini，免费服务可能用于模型改进及人工审核。任一条件不符请取消；取消不发送。'
    :'Confirm: I am 18+, in a Gemini-supported region outside the EEA, UK and Switzerland, and using this for eligible professional/business purposes under Gemini terms. This current text is public, non-personal and non-confidential, and contains no mail, cloud files or other private data. Only this text is sent to Google Gemini; free services may use it for model improvement and human review. Cancel if any condition is not met; cancel sends nothing.'))return;
   sending = true;
   sendBtn.disabled = true;
   inputBox.value = '';
   inputBox.style.height = '38px';

   history.push({ role: 'user', text });
   saveChat(uid, history);
   drawMessages();

   const pendingWrap = appendBubble({ role: 'model', text: zh ? '正在思考…' : 'Thinking…', pending: true });
   feed.scrollTop = feed.scrollHeight;

   // Intentionally omit all stored history, including old/local mailbox extracts and model outputs.
   const reqEpoch = activeEpoch;
   const reqUid = nextUid;
   try {
    const reply = await callGemini({ uid, prompt:text, checkConsent:()=>reqEpoch===activeEpoch&&reqUid===activeUid });
    if (reqEpoch !== activeEpoch || reqUid !== activeUid) return;
    history.push({ role: 'model', text: reply });
    saveChat(uid, history);
   } catch (err) {
    if (reqEpoch !== activeEpoch || reqUid !== activeUid || err?.code === 'aborted_stale' || err?.name === 'AbortError') return;
    history.push({ role: 'model', text: (zh ? '调用失败：' : 'Failed: ') + (err?.message || 'error') });
   } finally {
    pendingWrap.remove();
    sending = false;
    sendBtn.disabled = false;
    drawMessages();
   }
  }

  for (const p of cfg.customPrompts) {
   chipRow.append(btn(zh ? p.zh : p.en, () => void sendChat(p.prompt, true, p.id), 'mail-ai-chip'));
  }
  chipRow.append(btn(zh ? '＋ 自定义' : '＋ Custom', () => {
   const txt = window.prompt(zh ? '输入快捷指令内容：' : 'Enter shortcut prompt:');
   if (!txt || !txt.trim()) return;
   const title = window.prompt(zh ? '给这条指令起个名字：' : 'Shortcut name:', zh ? '常用' : 'Custom');
   if (!title || !title.trim()) return;
   cfg.customPrompts = [...cfg.customPrompts.slice(0, 11), {
    id: 'c_' + Date.now(),
    zh: title.trim().slice(0, 10),
    en: title.trim().slice(0, 12),
    prompt: txt.trim()
   }];
   saveCfg(uid, cfg);
   render(container, ctx);
  }, 'mail-ai-chip is-add'));

  dock.append(chipRow, inputRow);
  shell.append(topBar, keyCard, feed, dock);
  container.append(shell);
  drawMessages();
 }

 async function sendGeneric({uid,text,confirmed,isCurrent,signal,messages=[]}){
  const valid=()=>Boolean(uid&&confirmed===true&&typeof isCurrent==='function'&&isCurrent()&&root.GoldyAccount?.state?.()?.uid===uid&&root.GoldyAccount?.state?.()?.emailVerified===true&&!signal?.aborted);
  if(!valid()||looksMailIntent(text)||looksPrivate(text,messages))throw Object.assign(Error('private_or_unconfirmed'),{code:'private_or_unconfirmed'});
  return callGemini({uid,prompt:String(text),signal,checkConsent:valid});
 }
 const api = { hasKey, loadCfg, saveCfg, translateTexts, abortAll, render,
  localReply(text,messages,zh){return localMailResult(String(text||''),messages,zh)},
  isMailIntent:looksMailIntent,looksPrivate,sendGeneric };
 root.GoldyMailAI = api;
 if (typeof module !== 'undefined') module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
