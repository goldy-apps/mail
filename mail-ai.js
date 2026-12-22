/* GoldyAi Mail — BYOK Google Gemini Assistant (v20261222-2150)
 * Users paste their own Google AI Studio Gemini API Key.
 * Keys are stored ONLY on this device (scoped by Goldy Account UID).
 * Translation calls MUST respect explicit cloud-translation consent and abort immediately when revoked. */
(function (root) {
 'use strict';
 const KEY_PREFIX = 'goldy.mail.ai.cfg.';
 const DEFAULT_MODEL = 'gemini-2.5-flash';
 const DEFAULT_PROMPTS = [
  { id: 'digest', zh: '邮箱归纳', en: 'Inbox Digest', prompt: '请用简洁的中文分条归纳下面这些邮件的核心事项、需要回复的邮件和紧急提醒：' },
  { id: 'summary', zh: '重点总结', en: 'Key Takeaways', prompt: '请总结这些邮件中最重要的 3-5 个重点信息、日期和金额：' },
  { id: 'reply', zh: '帮写回复', en: 'Draft Reply', prompt: '请帮我拟写一封礼貌、清晰、可直接发送的回复邮件草稿：' },
  { id: 'organize', zh: '分类建议', en: 'Organize Tips', prompt: '请根据发件人和主题，为这些邮件给出 3-6 个简洁的文件夹分类建议：' }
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

 function scopeKey(uid) {
  return KEY_PREFIX + (uid || 'local');
 }
 function loadCfg(uid) {
  try {
   const raw = JSON.parse(localStorage.getItem(scopeKey(uid)) || '{}');
   return {
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : DEFAULT_MODEL,
    customPrompts: Array.isArray(raw.customPrompts) && raw.customPrompts.length ? raw.customPrompts : DEFAULT_PROMPTS
   };
  } catch {
   return { apiKey: '', model: DEFAULT_MODEL, customPrompts: DEFAULT_PROMPTS };
  }
 }
 function saveCfg(uid, cfg) {
  try { localStorage.setItem(scopeKey(uid), JSON.stringify(cfg)); return true; } catch { return false; }
 }

 async function callGemini({ uid, prompt, modelOverride, signal, checkConsent }) {
  const cfg = loadCfg(uid);
  if (!cfg.apiKey) throw Error('missing_key');
  if (typeof checkConsent === 'function' && !checkConsent()) {
   throw Object.assign(Error('consent_required'), { code: 'consent_required' });
  }
  const model = (modelOverride || cfg.model || DEFAULT_MODEL).replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  if (signal) {
   if (signal.aborted) { ctrl.abort(); throw Error('aborted'); }
   signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
   const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
     contents: [{ parts: [{ text: String(prompt || '').slice(0, 24000) }] }],
     generationConfig: { temperature: 0.3 }
    }),
    signal: ctrl.signal
   });
   const data = await res.json().catch(() => ({}));
   if (!res.ok) {
    const msg = data?.error?.message || ('HTTP ' + res.status);
    throw Object.assign(Error(msg), { status: res.status });
   }
   if (typeof checkConsent === 'function' && !checkConsent()) {
    throw Object.assign(Error('consent_withdrawn'), { code: 'consent_withdrawn' });
   }
   const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
   if (!text) throw Error('empty_response');
   return text;
  } finally {
   clearTimeout(timer);
   if (signal) signal.removeEventListener('abort', onAbort);
  }
 }

 async function translateTexts(items, src, target, uid, opts = {}) {
  const { signal, checkConsent, allowRemote } = opts;
  if (allowRemote !== true || (typeof checkConsent === 'function' && !checkConsent())) {
   throw Object.assign(Error('consent_required'), { code: 'consent_required' });
  }
  const cfg = loadCfg(uid);
  if (!cfg.apiKey) throw Error('missing_key');
  const targetName = target === 'zh' ? 'Simplified Chinese' : 'English';
  const prompt = [
   `Translate the following JSON array of strings from ${src === 'zh' ? 'Chinese' : 'English'} into ${targetName}.`,
   'Preserve exact array length and order. Return ONLY a valid JSON array of translated strings, with no markdown fences or extra commentary.',
   JSON.stringify(items)
  ].join('\n');
  const out = await callGemini({ uid, prompt, signal, checkConsent });
  const cleaned = out.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed) || parsed.length !== items.length) throw Error('invalid_translation');
  return parsed.map(v => String(v));
 }

 function hasKey(uid) {
  return Boolean(loadCfg(uid).apiKey);
 }

 function render(container, ctx) {
  if (!container) return;
  const { uid, lang = 'zh', messages = [], onCompose } = ctx || {};
  const zh = lang !== 'en';
  const cfg = loadCfg(uid);
  container.replaceChildren();

  const wrap = el('div', undefined, 'mail-ai-wrap');
  const head = el('div', undefined, 'mail-ai-head');
  head.append(
   el('h2', zh ? 'GoldyAi 助手（自带 Key）' : 'GoldyAi Assistant (BYOK)'),
   el('small', zh
    ? '使用你自己的 Google AI Studio 免费 API Key，每日免费额度归你本人所有；邮件翻译仍严格遵守「允许云端翻译」开关，撤回后立即停止远端调用。'
    : 'Uses your own Google AI Studio Gemini API Key directly in your browser. Mail translation strictly follows your cloud translation consent toggle.')
  );
  wrap.append(head);

  const keyCard = el('div', undefined, 'mail-ai-card');
  keyCard.append(el('strong', zh ? 'Google Gemini API Key 设置（仅存本机）' : 'Gemini API Key (Stored Locally)'));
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

  const keyStatus = el('small', cfg.apiKey ? (zh ? '已保存本地 Key（开启「允许云端翻译」后可用于邮件翻译）' : 'Local key saved (requires cloud translation consent for mail translation)') : (zh ? '尚未配置 Key，可前往 aistudio.google.com 免费获取' : 'No key yet — get a free one at aistudio.google.com'), 'mail-ai-status');
  const saveBtn = btn(zh ? '保存设置' : 'Save', () => {
   cfg.apiKey = keyInput.value.trim();
   cfg.model = modelInput.value.trim() || DEFAULT_MODEL;
   saveCfg(uid, cfg);
   keyStatus.textContent = cfg.apiKey ? (zh ? '已保存（仅限当前账号本机）' : 'Saved locally for this account') : (zh ? '已清除 Key' : 'Key cleared');
  }, 'primary');
  const clearBtn = btn(zh ? '清除 Key' : 'Clear Key', () => {
   keyInput.value = '';
   cfg.apiKey = '';
   saveCfg(uid, cfg);
   keyStatus.textContent = zh ? '已清除本地 Key' : 'Local key cleared';
  });
  const actRow = el('div', undefined, 'mail-ai-actions');
  actRow.append(saveBtn, clearBtn);

  const link = el('a', zh ? '打开 Google AI Studio 获取免费 Key ↗' : 'Get free key at Google AI Studio ↗', 'mail-ai-link');
  link.href = 'https://aistudio.google.com/apikey';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  keyCard.append(row, el('label', zh ? '模型名称（默认 gemini-2.5-flash）' : 'Model name'), modelInput, actRow, keyStatus, link);
  wrap.append(keyCard);

  const workCard = el('div', undefined, 'mail-ai-card');
  workCard.append(el('strong', zh ? '邮件 AI 快捷指令（可自定义）' : 'AI Mail Shortcuts'));
  const promptArea = el('textarea');
  promptArea.rows = 3;
  promptArea.placeholder = zh ? '输入你的问题，或点击下方快捷指令自动带上近期邮件…' : 'Ask anything or tap a shortcut below…';
  promptArea.value = cfg.customPrompts[0]?.prompt || '';

  const chipRow = el('div', undefined, 'mail-ai-chips');
  const outBox = el('pre', '', 'mail-ai-output');
  outBox.hidden = true;
  const copyRow = el('div', undefined, 'mail-ai-actions');
  copyRow.hidden = true;
  const copyBtn = btn(zh ? '复制结果' : 'Copy', async () => {
   try { await navigator.clipboard.writeText(outBox.textContent); copyBtn.textContent = zh ? '已复制' : 'Copied'; setTimeout(() => { copyBtn.textContent = zh ? '复制结果' : 'Copy'; }, 1500); } catch {}
  });
  const draftBtn = btn(zh ? '填入写邮件' : 'Open in Compose', () => {
   if (typeof onCompose === 'function') onCompose({ body: outBox.textContent });
  });
  copyRow.append(copyBtn, draftBtn);

  function mailDigestContext() {
   const sample = messages.slice(0, 20).map((m, i) => `${i + 1}. 主题：${m.subject || '(无主题)'} | 发件人：${m.from || ''} | 摘要：${(m.snippet || '').slice(0, 120)}`);
   return sample.length ? sample.join('\n') : (zh ? '（当前列表暂无缓存邮件）' : '(No cached messages yet)');
  }

  async function runPrompt(instruction) {
   const text = String(instruction || promptArea.value || '').trim();
   if (!text) return;
   if (!loadCfg(uid).apiKey) {
    outBox.hidden = false;
    outBox.textContent = zh ? '请先在上方填写并保存你的 Google Gemini API Key。' : 'Please save your Google Gemini API Key above first.';
    return;
   }
   outBox.hidden = false;
   copyRow.hidden = true;
   outBox.textContent = zh ? '正在调用你本机的 Gemini Key 生成中…' : 'Generating with your Gemini key…';
   try {
    const res = await callGemini({ uid, prompt: `${text}\n\n---\n当前邮箱近期邮件：\n${mailDigestContext()}` });
    outBox.textContent = res;
    copyRow.hidden = false;
   } catch (err) {
    outBox.textContent = (zh ? '调用失败：' : 'Failed: ') + (err?.message || 'error');
   }
  }

  for (const p of cfg.customPrompts) {
   chipRow.append(btn(zh ? p.zh : p.en, () => {
    promptArea.value = p.prompt;
    void runPrompt(p.prompt);
   }, 'mail-ai-chip'));
  }

  const runBtn = btn(zh ? '执行 AI 指令' : 'Run AI', () => void runPrompt(promptArea.value), 'primary');
  const savePromptBtn = btn(zh ? '保存为常用指令' : 'Save Shortcut', () => {
   const txt = promptArea.value.trim();
   if (!txt) return;
   const title = window.prompt(zh ? '给这条自定义指令起个名字（如：周报归纳）' : 'Name this shortcut', zh ? '自定义' : 'Custom');
   if (!title) return;
   cfg.customPrompts = [...cfg.customPrompts.slice(0, 11), { id: 'c_' + Date.now(), zh: title.trim().slice(0, 10), en: title.trim().slice(0, 12), prompt: txt }];
   saveCfg(uid, cfg);
   render(container, ctx);
  });
  const btnRow = el('div', undefined, 'mail-ai-actions');
  btnRow.append(runBtn, savePromptBtn);

  workCard.append(chipRow, promptArea, btnRow, outBox, copyRow);
  wrap.append(workCard);
  container.append(wrap);
 }

 const api = { hasKey, loadCfg, saveCfg, callGemini, translateTexts, render };
 root.GoldyMailAI = api;
 if (typeof module !== 'undefined') module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
