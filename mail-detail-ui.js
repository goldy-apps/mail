/* Goldy Magic Mail — Interactive Detail UI Controller (v20261222-1101)
 * Wires the finalized detail preview shell directly to real Gmail / QQ Mail data & callbacks.
 */
(function (root) {
  'use strict';

  const PALETTE_KEY = 'goldy_mail_palette';
  const STYLE_MODE_KEY = 'goldy_mail_detail_style_mode_v1';
  const ALPHA_KEY = 'goldy_mail_detail_alpha_v1';
  const GRAD2_KEY = 'goldy_mail_detail_grad2_v1';
  const BODY_MODE_KEY = 'goldy_mail_detail_body_mode_v1';
  const FG_KEY = 'goldy_mail_detail_fg_custom_v1';
  const UTIL_ORDER_KEY = 'goldy_mail_util_order_v1';
  const UTIL_HIDDEN_KEY = 'goldy_mail_util_hidden_v1';
  const FOLDER_HIDDEN_KEY = 'goldy_mail_folder_hidden_v1';
  const FORMAT_PREFIX = 'goldy_mail_format_prefs_v2:';

  const GOLDY_PALETTES = [
    { name: '奶油暖金', primary: '#c98a1a', secondary: '#fcf7eb', grad2: '#e8b85a' },
    { name: '柔和粉樱', primary: '#d65c8a', secondary: '#fff4f7', grad2: '#f3bfd2' },
    { name: '淡紫雅白', primary: '#7b52d8', secondary: '#f6f3ff', grad2: '#cbb8f8' },
    { name: '素净纯白', primary: '#3b5bdb', secondary: '#ffffff', grad2: '#a6bbfa' },
    { name: '薄荷浅绿', primary: '#23996b', secondary: '#f2fbf6', grad2: '#9fe2c4' },
    { name: '静谧深黑', primary: '#c9a24d', secondary: '#141418', grad2: '#f0dfae' }
  ];

  const LIUJIN_PRESETS = [
    { name: '香槟流金', primary: '#c5922b', secondary: '#fcf7eb', grad2: '#f6e4b5', swatch: 'linear-gradient(135deg,#c99632 0%,#fcf0cb 46%,#a8731a 78%,#f3dca0 100%)' },
    { name: '流金珠光粉', primary: '#cc5d88', secondary: '#fff4f7', grad2: '#f8d2e1', swatch: 'linear-gradient(135deg,#d66a93 0%,#fde7ef 46%,#b84874 78%,#f5cade 100%)' },
    { name: '流金翡翠绿', primary: '#2e9c70', secondary: '#f2fbf6', grad2: '#c5eedc', swatch: 'linear-gradient(135deg,#3aa87c 0%,#e2f7ee 46%,#217d58 80%,#bde8d5 100%)' },
    { name: '流金薰衣草', primary: '#8e6fd4', secondary: '#f6f3ff', grad2: '#dfd5fa', swatch: 'linear-gradient(135deg,#9779dc 0%,#f2ecff 46%,#7352bd 80%,#d7cbf7 100%)' },
    { name: '流金星海蓝', primary: '#4b82cf', secondary: '#f2f7ff', grad2: '#cfe1fa', swatch: 'linear-gradient(135deg,#568fd9 0%,#e8f2ff 46%,#3667ad 80%,#c6dbf7 100%)' },
    { name: '流金曜石黑', primary: '#c9a24d', secondary: '#141418', grad2: '#f0dfae', swatch: 'linear-gradient(135deg,#b58932 0%,#f7e7b8 46%,#2c2720 82%,#c9a24d 100%)' }
  ];

  const FG_SWATCHES = ['#18181b', '#ffffff', '#c98a1a', '#5c3f08', '#d65c8a', '#7b52d8', '#23996b', '#3b5bdb'];

  const ICON_PATHS = {
    all: '<rect x="4" y="4" width="6" height="6" rx="1.2" stroke="currentColor" stroke-width="1.8"/><rect x="14" y="4" width="6" height="6" rx="1.2" stroke="currentColor" stroke-width="1.8"/><rect x="4" y="14" width="6" height="6" rx="1.2" stroke="currentColor" stroke-width="1.8"/><rect x="14" y="14" width="6" height="6" rx="1.2" stroke="currentColor" stroke-width="1.8"/>',
    plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    inbox: '<path d="M4 13l2-7h12l2 7v6H4v-6zM4 13h5l1.5 2h3L15 13h5" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4 18-7z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    file: '<path d="M6 3h8l4 4v14H6V3zM14 3v4h4" stroke="currentColor" stroke-width="1.7"/>',
    box: '<rect x="3" y="5" width="18" height="4" rx="1" stroke="currentColor" stroke-width="1.7"/><path d="M5 9v10h14V9M10 13h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    ban: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.7"/><path d="M6.3 6.3l11.4 11.4" stroke="currentColor" stroke-width="1.7"/>',
    star: '<path d="M12 3l2.6 5.3 5.9.8-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8L3.5 9.1l5.9-.8L12 3z" stroke="currentColor" stroke-width="1.7"/>',
    note: '<path d="M4 4h16v12l-4 4H4V4z" stroke="currentColor" stroke-width="1.7"/><path d="M8 9h8M8 13h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    save: '<path d="M12 3v12M8 11l4 4 4-4M4 17v3h16v-3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    speak: '<path d="M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    translate: '<path d="M4 6h10M9 4v2M6 6c1 4 3.5 7 6 9M12 6c-1 3.5-3 6.5-6 9M14 20l3.5-9L21 20M15.2 17h4.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    attach: '<path d="M21 11.5l-9.2 9.2a5 5 0 0 1-7-7l9.2-9.2a3.3 3.3 0 0 1 4.7 4.7l-9.2 9.2a1.7 1.7 0 0 1-2.4-2.4l8.5-8.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    format: '<path d="M4 6h16M4 12h10M4 18h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="18" cy="12" r="2.2" stroke="currentColor" stroke-width="1.6"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'
  };

  const BUILTIN_FOLDERS = [
    { id: 'inbox', zh: '收件箱', en: 'Inbox', icon: 'inbox', builtin: true },
    { id: 'unread', zh: '未读', en: 'Unread', icon: 'inbox', builtin: true },
    { id: 'sent', zh: '已发送', en: 'Sent', icon: 'send', builtin: true },
    { id: 'trash', zh: '已删除', en: 'Trash', icon: 'trash', builtin: true },
    { id: 'fav', zh: '收藏', en: 'Fav', icon: 'star', builtin: true },
    { id: 'star', zh: '重要', en: 'Star', icon: 'star', builtin: true }
  ];

  const DEFAULT_UTILS = [
    { id: 'attach', zh: '附件', en: 'Files', icon: 'attach' },
    { id: 'note', zh: '备注', en: 'Note', icon: 'note' },
    { id: 'save', zh: '保存', en: 'Save', icon: 'save' },
    { id: 'speak', zh: '朗读', en: 'Read', icon: 'speak' },

    { id: 'format', zh: '格式', en: 'Format', icon: 'format' },
    { id: 'delete', zh: '删除', en: 'Delete', icon: 'trash' },
    { id: 'cloud', zh: '网盘', en: 'Drive', icon: 'box' },
    { id: 'remind', zh: '提醒', en: 'Remind', icon: 'star' },
    { id: 'print', zh: '打印', en: 'Print', icon: 'file' }
  ];

  const COLOR_MARKS = [
    { label: '默认', color: 'rgba(255,255,255,0.14)', swatch: '#16161f' },
    { label: '曜金', color: '#e2b453', swatch: '#e2b453' },
    { label: '星紫', color: '#9b72f2', swatch: '#9b72f2' },
    { label: '翡翠', color: '#4ad08a', swatch: '#4ad08a' },
    { label: '玫瑰', color: '#ff6b8b', swatch: '#ff6b8b' }
  ];

  let bodyScale = 1;
  let stopDetailLayout = () => {};
  const detailScrollState = new WeakMap();
  let editMode = false;
  let toastTimer = null;
  let activeFolderId = 'all';
  let metaHidden = true;
  const FOLDER_BAR_OPEN_KEY = 'goldy.mail.detail.folderBarOpen';
  const FOLDER_ORDER_KEY = 'goldy.mail.detail.folderOrder';
  let folderBarOpen = true;
  let transState = { mode: 'original', titleText: '', bodyText: '', translated: false, unavailable: false, loading: false };

  function loadJson(k, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      return v == null ? fallback : v;
    } catch { return fallback; }
  }
  function saveJson(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
  }

  function parseColorRgb(raw, fallback) {
    const str = String(raw || '').trim();
    const m = str.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    const h = str.replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback || [201, 138, 26];
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  }
  function relLum(rgb) {
    const lin = rgb.map(v => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  function contrastRatio(l1, l2) {
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function mixRgb(a, b, t) {
    return [
      Math.round(a[0] * t + b[0] * (1 - t)),
      Math.round(a[1] * t + b[1] * (1 - t)),
      Math.round(a[2] * t + b[2] * (1 - t))
    ];
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  }
  function getStoredStr(k, fb) {
    try { const v = localStorage.getItem(k); return v === null ? fb : v; } catch { return fb; }
  }
  function setStoredStr(k, v) {
    try { localStorage.setItem(k, String(v)); } catch {}
  }

  function loadFgPrefs() {
    const d = loadJson(FG_KEY, null);
    if (d && typeof d === 'object') {
      return {
        enabled: !!d.enabled,
        fontColor: d.fontColor || '#18181b',
        iconColor: d.iconColor || '#c98a1a',
        scope: (d.scope === 'body' || d.scope === 'all') ? d.scope : 'buttons'
      };
    }
    return { enabled: false, fontColor: '#18181b', iconColor: '#c98a1a', scope: 'buttons' };
  }

  function applyFgPrefs(prefs) {
    const rs = document.documentElement.style;
    const shell = document.getElementById('mailDetail');
    if (prefs && prefs.enabled) {
      rs.setProperty('--gmd-custom-font-color', prefs.fontColor);
      rs.setProperty('--gmd-custom-icon-color', prefs.iconColor);
      if (prefs.scope === 'body') {
        if (shell) shell.setAttribute('data-fg-scope', 'body');
      } else if (prefs.scope === 'all') {
        if (shell) shell.setAttribute('data-fg-scope', 'all');
        rs.setProperty('--gmd-btn-text', prefs.fontColor);
        rs.setProperty('--gmd-btn-icon', prefs.iconColor);
      } else {
        if (shell) shell.removeAttribute('data-fg-scope');
        rs.setProperty('--gmd-btn-text', prefs.fontColor);
        rs.setProperty('--gmd-btn-icon', prefs.iconColor);
      }
    } else {
      if (shell) shell.removeAttribute('data-fg-scope');
      rs.removeProperty('--gmd-custom-font-color');
      rs.removeProperty('--gmd-custom-icon-color');
    }
  }

  function syncDetailContrast() {
    // Capsule is solid primary, unlike translucent detail cards. Compute the
    // actual foreground for both pale and dark custom themes. No white-on-white.
    const headerCss=getComputedStyle(document.documentElement),styles=document.documentElement.style;
    const hp=parseColorRgb(headerCss.getPropertyValue('--gmd-primary'),[156,107,32]),hb=parseColorRgb(headerCss.getPropertyValue('--gmd-bg-app'),[252,247,235]);
    const lum=relLum(hp),back=relLum(hb),dark=relLum([24,24,27]),white=1;
    styles.setProperty('--gmd-lang-on-primary',contrastRatio(lum,white)>=contrastRatio(lum,dark)?'#fff':'#18181b');
    const deep=mixRgb(hp,[18,18,22],.55);
    styles.setProperty('--gmd-nav-active',contrastRatio(back,lum)>=4.5?rgbToHex(hp):contrastRatio(back,relLum(deep))>=4.5?rgbToHex(deep):contrastRatio(back,white)>=contrastRatio(back,dark)?'#fff':'#18181b');
    const fg = loadFgPrefs();
    if (fg.enabled) {
      applyFgPrefs(fg);
      if (fg.scope !== 'body') return;
    } else {
      const shell = document.getElementById('mailDetail');
      if (shell) shell.removeAttribute('data-fg-scope');
    }
    const rs = document.documentElement.style;
    const cs = getComputedStyle(document.documentElement);
    const pRgb = parseColorRgb(cs.getPropertyValue('--gmd-primary'), [201, 138, 26]);
    const p2Rgb = parseColorRgb(cs.getPropertyValue('--gmd-primary-2'), [232, 184, 90]);
    const bRgb = parseColorRgb(cs.getPropertyValue('--gmd-body-bg') || cs.getPropertyValue('--gmd-bg-app'), [252, 247, 235]);
    const mode = getStoredStr(STYLE_MODE_KEY, 'solid');
    const a = Math.max(0, Math.min(1, Number(getStoredStr(ALPHA_KEY, '50')) / 100));

    let fillRgb = pRgb;
    if (mode === 'gradient') fillRgb = mixRgb(pRgb, p2Rgb, 0.5);
    else if (mode === 'liujin') fillRgb = mixRgb(mixRgb(pRgb, [255, 255, 255], 0.58), p2Rgb, 0.65);

    const renderedRgb = mixRgb(fillRgb, bRgb, a);
    const bgLum = relLum(renderedRgb);
    const cWhite = contrastRatio(bgLum, 1.0);
    const cDark = contrastRatio(bgLum, relLum([24, 24, 27]));
    const cPrimary = contrastRatio(bgLum, relLum(pRgb));

    const bestText = cWhite >= cDark ? '#ffffff' : '#18181b';
    rs.setProperty('--gmd-btn-text', bestText);

    let bestIcon = bestText;
    if (cPrimary >= 3.6) {
      bestIcon = rgbToHex(pRgb);
    } else if (cDark > cWhite) {
      const deepP = mixRgb(pRgb, [18, 18, 22], 0.52);
      bestIcon = contrastRatio(bgLum, relLum(deepP)) >= 3.8 ? rgbToHex(deepP) : '#18181b';
    } else {
      bestIcon = '#ffffff';
    }
    rs.setProperty('--gmd-btn-icon', bestIcon);
  }

  function applyBodyMode(mode) {
    const m = (mode === 'white' || mode === 'dark') ? mode : 'theme';
    const rs = document.documentElement.style;
    const cs = getComputedStyle(document.documentElement);
    const bgHex = cs.getPropertyValue('--gmd-bg-app').trim() || '#fcf7eb';
    const bgIsLight = relLum(parseColorRgb(bgHex, [252, 247, 235])) > 0.36;
    if (m === 'white') {
      rs.setProperty('--gmd-body-bg', '#ffffff');
      rs.setProperty('--gmd-text', '#16161a');
      rs.setProperty('--gmd-muted', '#555760');
      rs.setProperty('--gmd-border-soft', 'rgba(20, 20, 24, 0.14)');
      rs.setProperty('--gmd-accent-link', '#1d5fd6');
    } else if (m === 'dark') {
      rs.setProperty('--gmd-body-bg', '#121216');
      rs.setProperty('--gmd-text', '#f5efe3');
      rs.setProperty('--gmd-muted', '#a89f91');
      rs.setProperty('--gmd-border-soft', 'rgba(255, 255, 255, 0.16)');
      rs.setProperty('--gmd-accent-link', '#7cb4ff');
    } else {
      rs.setProperty('--gmd-body-bg', 'color-mix(in srgb, var(--gmd-bg-app) 96%, #ffffff 4%)');
      rs.setProperty('--gmd-text', bgIsLight ? '#141418' : '#f5efe3');
      rs.setProperty('--gmd-muted', bgIsLight ? '#5a5650' : '#a89f91');
      rs.setProperty('--gmd-border-soft', bgIsLight ? 'rgba(20, 20, 24, 0.14)' : 'rgba(255, 255, 255, 0.16)');
      rs.setProperty('--gmd-accent-link', bgIsLight ? '#1d5fd6' : '#7cb4ff');
    }
    setStoredStr(BODY_MODE_KEY, m);
    syncDetailContrast();
  }

  function applyStyleMode(mode) {
    const m = (mode === 'gradient' || mode === 'liujin') ? mode : 'solid';
    const rs = document.documentElement.style;
    if (m === 'liujin') {
      rs.setProperty(
        '--gmd-card-bg',
        'linear-gradient(135deg, color-mix(in srgb, var(--gmd-primary) var(--gmd-alpha), transparent) 0%, color-mix(in srgb, #ffffff var(--gmd-alpha), transparent) 46%, color-mix(in srgb, var(--gmd-primary-2) var(--gmd-alpha), transparent) 100%)'
      );
    } else if (m === 'gradient') {
      rs.setProperty(
        '--gmd-card-bg',
        'linear-gradient(135deg, color-mix(in srgb, var(--gmd-primary) var(--gmd-alpha), transparent), color-mix(in srgb, var(--gmd-primary-2) var(--gmd-alpha), transparent))'
      );
    } else {
      rs.setProperty('--gmd-card-bg', 'color-mix(in srgb, var(--gmd-primary) var(--gmd-alpha), transparent)');
    }
    setStoredStr(STYLE_MODE_KEY, m);
    syncDetailContrast();
  }

  function applyAlpha(pct) {
    const val = Math.max(0, Math.min(100, Number(pct)));
    document.documentElement.style.setProperty('--gmd-alpha', val + '%');
    setStoredStr(ALPHA_KEY, String(val));
    syncDetailContrast();
  }

  function applyPalette(primary, secondary, grad2) {
    const rs = document.documentElement.style;
    const cs = getComputedStyle(document.documentElement);
    const p = primary ? rgbToHex(parseColorRgb(primary, [201, 138, 26])) : (cs.getPropertyValue('--gmd-primary').trim() || '#c98a1a');
    const sec = secondary ? rgbToHex(parseColorRgb(secondary, [252, 247, 235])) : (cs.getPropertyValue('--gmd-bg-app').trim() || '#fcf7eb');
    const g2 = grad2 ? rgbToHex(parseColorRgb(grad2, [232, 184, 90])) : (getStoredStr(GRAD2_KEY, '#e8b85a') || '#e8b85a');
    rs.setProperty('--gmd-primary', p);
    rs.setProperty('--gmd-gold', p);
    rs.setProperty('--gmd-purple', p);
    rs.setProperty('--gmd-gold-soft', `color-mix(in srgb, ${p} 18%, transparent)`);
    rs.setProperty('--gmd-border', `color-mix(in srgb, ${p} 34%, transparent)`);
    rs.setProperty('--gmd-bg-app', sec);
    rs.setProperty('--gmd-primary-2', g2);
    saveJson(PALETTE_KEY, { primary: p, secondary: sec, accent: p, grad2: g2 });
    setStoredStr(GRAD2_KEY, g2);
    applyBodyMode(getStoredStr(BODY_MODE_KEY, 'theme'));
    applyStyleMode(getStoredStr(STYLE_MODE_KEY, 'solid'));
  }

  // Restore saved 0802 palette, style, alpha, bodyMode & fg prefs early
  const initialPal = loadJson(PALETTE_KEY, null);
  const initG2 = getStoredStr(GRAD2_KEY, initialPal?.grad2 || '#e8b85a');
  applyAlpha(getStoredStr(ALPHA_KEY, '50'));
  if (initialPal && initialPal.primary && initialPal.secondary) {
    applyPalette(initialPal.primary, initialPal.secondary, initG2);
  } else {
    applyPalette('#c98a1a', '#fcf7eb', '#e8b85a');
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function svg(path, w, h) {
    return `<svg width="${w || 14}" height="${h || 14}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${path}</svg>`;
  }

  function parseSender(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/^"?([^"<]+?)"?\s*<([^>]+)>$/);
    if (m) return { name: m[1].trim() || m[2].trim(), email: m[2].trim() };
    if (s.includes('@')) return { name: s.split('@')[0], email: s };
    return { name: s || '发件人', email: '' };
  }

  function initialOf(name) {
    const s = String(name || '').trim();
    return s ? s.slice(0, 1).toUpperCase() : '?';
  }

  function loadUtils() {
    const order = loadJson(UTIL_ORDER_KEY, []);
    if (!Array.isArray(order) || !order.length) return DEFAULT_UTILS.slice();
    const byId = Object.fromEntries(DEFAULT_UTILS.map(u => [u.id, u]));
    const ordered = order.map(id => byId[id]).filter(Boolean);
    DEFAULT_UTILS.forEach(u => { if (!ordered.some(x => x.id === u.id)) ordered.push(u); });
    return ordered;
  }

  function promoteUtil(id) {
    const utils = loadUtils();
    const idx = utils.findIndex(u => u.id === id);
    if (idx > 0) {
      const [item] = utils.splice(idx, 1);
      utils.unshift(item);
      saveJson(UTIL_ORDER_KEY, utils.map(u => u.id));
    }
  }

  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }

  // Viewport-safe app-owned mail reader sheets. Keep existing actions and semantics.
  function raiseSmallMailSheet(mask, sheet, close, trigger, longEditor=false) {
    const active = trigger?.isConnected ? trigger : document.activeElement;
    const previous = new Map();
    let released = false;
    mask.classList.add('gmd-raised-small');
    mask.classList.toggle('gmd-raised-long',longEditor);
    const title = sheet.querySelector('.gmd-sheet-head > span');
    const first = sheet.querySelector('.gmd-sheet-head button');
    if (title) { title.id = 'gmd-small-sheet-title'; sheet.setAttribute('aria-labelledby',title.id); }
    sheet.setAttribute('role','dialog');
    sheet.setAttribute('aria-modal','true');
    const block = () => {
      for (let n=mask;n?.parentElement && n!==document.body;n=n.parentElement) {
        for (const sibling of n.parentElement.children) {
          if (sibling===n || !(sibling instanceof HTMLElement) || /^(SCRIPT|STYLE|LINK)$/.test(sibling.tagName)) continue;
          if (!previous.has(sibling)) previous.set(sibling,sibling.inert);
          sibling.inert = true;
        }
      }
    };
    const fit = () => {
      if (!mask.isConnected || released) return;
      const r=mask.getBoundingClientRect(),v=root.visualViewport;
      const vt=v?.offsetTop||0,vb=vt+(v?.height||root.innerHeight);
      const start=Math.max(r.top,vt);
      let end=Math.min(r.bottom,vb);
      const nav=document.querySelector('[data-goldy-main-nav],#nav');
      if(nav && getComputedStyle(nav).display!=='none' && getComputedStyle(nav).visibility!=='hidden'){
        const nr=nav.getBoundingClientRect();
        if(nr.height && nr.top>=start && nr.top<end && nr.bottom>=end-1) end=nr.top;
      }
      mask.style.setProperty('--gmd-small-start',Math.max(0,start-r.top)+'px');
      mask.style.setProperty('--gmd-small-space',Math.max(0,end-start)+'px');
    };
    const key = e => {
      if (e.key==='Escape') {e.preventDefault();e.stopPropagation();close();return;}
      if (e.key!=='Tab') return;
      const controls=[...sheet.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')].filter(n=>n.getClientRects().length&&!n.closest('[hidden]')&&getComputedStyle(n).visibility!=='hidden');
      if (!controls.length) {e.preventDefault();return;}
      const inSheet=controls.includes(document.activeElement),start=controls[0],end=controls.at(-1);
      if(e.shiftKey && (!inSheet || document.activeElement===start)){e.preventDefault();end.focus();}
      else if(!e.shiftKey && (!inSheet || document.activeElement===end)){e.preventDefault();start.focus();}
    };
    const focus = e => {if(!released&&mask.isConnected&&!sheet.contains(e.target))first?.focus({preventScroll:true});};
    const release = (restore=true) => {
      if(released)return;
      released=true;observer.disconnect();
      root.removeEventListener('resize',fit);
      root.visualViewport?.removeEventListener('resize',fit);
      root.visualViewport?.removeEventListener('scroll',fit);
      mask.removeEventListener('keydown',key);document.removeEventListener('focusin',focus);
      mask.classList.remove('gmd-raised-small','gmd-raised-long');
      sheet.removeAttribute('role');sheet.removeAttribute('aria-modal');sheet.removeAttribute('aria-labelledby');
      if(title?.id==='gmd-small-sheet-title')title.removeAttribute('id');
      for(const [n,was] of previous)n.inert=was;
      if(restore&&active?.isConnected&&!active.closest('[inert]'))active.focus?.({preventScroll:true});
    };
    const observer=new MutationObserver(()=>{if(!mask.isConnected||mask.classList.contains('is-hidden')||mask.closest('[hidden]'))release(false);else block()});
    observer.observe(document.body,{childList:true,subtree:true});
    block();fit();root.addEventListener('resize',fit);
    root.visualViewport?.addEventListener('resize',fit);
    root.visualViewport?.addEventListener('scroll',fit);
    mask.addEventListener('keydown',key);document.addEventListener('focusin',focus);
    first?.focus({preventScroll:true});
    return release;
  }

  function clear() {
    document.querySelector('#mailDetail .gmd-raised-small')?.goldyClose?.(false);
    stopDetailLayout();
    try { root.GoldyMailVoice?.stop?.(); } catch {}
    editMode = false;
    bodyScale = 1;
    document.body.classList.remove('gmd-active');
    const area = document.getElementById('mailDetail');
    if (area) { area.classList.remove('gmd-shell', 'is-editing', 'is-loading'); detailScrollState.delete(area); }
  }

  function renderFolderBar(bar, opts) {
    const {lang, messages, folders, getMeta, active, select, manage, drop} = opts;
    const zh=lang==='zh', L=(a,b)=>zh?a:b;
    const entries=[{id:'all',label:L('全部','All'),icon:'all'},...BUILTIN_FOLDERS.map(f=>({...f,label:zh?f.zh:f.en})),...folders.map(f=>({id:'f:'+f.id,rawId:f.id,label:f.name,customIcon:f.icon,color:f.color}))];
    const isTrash=m=>Boolean(m.labelIds?.includes('TRASH')||getMeta(m).localTrash);
    const isUnread=m=>Boolean((m.labelIds?.includes('UNREAD')||m.unread===true||m.read===false)&&!getMeta(m).localRead);
    const rows=messages.filter(m=>!isTrash(m));
    const trashRows=messages.filter(isTrash);
    const count=f=>opts.countOverride?.(f.id)??(f.id==='trash'?trashRows.length:rows.filter(m=>{const x=getMeta(m),l=m.labelIds||[];return f.id==='all'||f.id==='inbox'&&l.includes('INBOX')||f.id==='unread'&&isUnread(m)||f.id==='sent'&&l.includes('SENT')||f.id==='fav'&&x.fav||f.id==='star'&&x.star||f.rawId&&x.folder===f.rawId}).length);
    const prev=bar.querySelector('.gmd-middle-scroll')?.scrollLeft||0;
    bar.classList.add('goldy-shared-folders');
    const make=(f,edge=false)=>{
      const card=el('button',undefined,'gmd-strip-card'+(edge?' is-fixed-edge':'')+(active===f.id?' is-active':''));
      card.type='button';card.title=f.label;card.setAttribute('aria-pressed',String(active===f.id));
      const top=el('span',undefined,'goldy-folder-icon-row');
      if(f.customIcon)top.append(el('span',f.customIcon,'goldy-folder-emoji'));else top.innerHTML=svg(ICON_PATHS[f.icon]||ICON_PATHS.box,14,14);
      if(f.id==='add')card.dataset.folderAdd='true';if(f.id!=='add')top.append(el('span',String(count(f)),'goldy-folder-count'));
      card.append(top,el('span',f.label,'gmd-card-label'));
      if(/^#[0-9a-f]{6}$/i.test(f.color||'')){card.style.setProperty('--folder-color',f.color);card.classList.add('has-folder-color')}
      card.onclick=()=>f.id==='add'?manage():select(f.id);
      if(f.rawId){card.dataset.mailFolder=f.rawId;card.ondragover=e=>{e.preventDefault();card.classList.add('is-drop-target')};card.ondragleave=()=>card.classList.remove('is-drop-target');card.ondrop=e=>{e.preventDefault();card.classList.remove('is-drop-target');drop?.(f.rawId,e.dataTransfer.getData('text/plain'))}}
      return card;
    };
    const middle=el('div',undefined,'gmd-middle-scroll');
    const hidden=new Set(opts.allowHide?[...(opts.hiddenFolders?.()||[]),...(opts.extraHidden||[])]:[]);
    const order=loadJson(FOLDER_ORDER_KEY,[]);
    const items=entries.slice(1).filter(f=>!hidden.has(f.id));
    if(Array.isArray(order)&&order.length){
      items.sort((a,b)=>{
        const ia=order.indexOf(a.id),ib=order.indexOf(b.id);
        if(ia===-1&&ib===-1)return 0;if(ia===-1)return 1;if(ib===-1)return -1;return ia-ib;
      });
    }
    for(const f of items){
      const card=make(f);
      card.dataset.sortId=f.id;
      if(opts.withEditBadges){
        opts.attachCardEdit?.(card,middle,FOLDER_ORDER_KEY);
      }
      card.addEventListener('click',e=>{
        if(e.target?.dataset?.rmFolder){
          e.stopPropagation();
          const cur=new Set(loadJson(FOLDER_HIDDEN_KEY,[]));
          cur.add(f.id);saveJson(FOLDER_HIDDEN_KEY,[...cur]);
          opts.onRemoveFolder?.(f.id);
          return;
        }
        if(opts.isEditing?.()){e.preventDefault();e.stopPropagation();return;}
      },true);
      middle.append(card);
    }
    bar.replaceChildren(make(entries[0],true),middle,make({id:'add',label:L('新增','Add'),icon:'plus'},true));middle.scrollLeft=prev;
  }

  function showLoading(area, msg, opts) {
    stopDetailLayout();
    area.className = 'gmd-shell is-loading';
    const zh = !opts || opts.lang !== 'en';
    const top = el('div', undefined, 'gmd-top-bar');
    const backBtn = el('button', '‹', 'gmd-icon-btn');
    backBtn.type = 'button';
    backBtn.setAttribute('aria-label', zh ? '返回' : 'Back');
    backBtn.onclick = () => opts?.closeDetail?.();
    top.append(backBtn);
    const sc = el('div', undefined, 'gmd-scroll-area');
    const card = el('div', undefined, 'gmd-loading-card');
    card.append(el('h3', msg?.subject || (zh ? '(无主题)' : '(No subject)')));
    if (msg?.from) card.append(el('small', msg.from));
    if (msg?.snippet) card.append(el('p', msg.snippet, 'gmd-loading-snippet'));
    card.append(el('span', zh ? '正在后台同步完整正文…' : 'Syncing full message in background…', 'gmd-loading-pill'));
    sc.append(card);
    area.replaceChildren(top, sc);
  }

  function render(area, ctx) {
    area.querySelector('.gmd-raised-small')?.goldyClose?.(false);
    stopDetailLayout();
    const {
      m, full, bodies, bodyNode, contentText, profile, lang,
      messages, folders, getMeta, updateMeta, moveMail,
      addFolder, deleteFolder, compose, closeDetail, onSelectMail,
      translateOptions, requestVersion, getCurrentVersion
    } = ctx;
    const zh = lang === 'zh';
    const pScope = ctx.preferenceScope || '';
    const scopedKey = (base) => pScope ? `${base}::${pScope}` : base;
    const formatKey = pScope ? FORMAT_PREFIX + pScope : '';
    const L = (z, e) => (zh ? z : e);

    // Determine initial folder scope from filter or message metadata
    if (ctx.initialFilter) {
      if (ctx.initialFilter.startsWith('f:')) activeFolderId = ctx.initialFilter;
      else if (['inbox', 'unread', 'sent', 'trash', 'fav', 'star', 'all'].includes(ctx.initialFilter)) activeFolderId = ctx.initialFilter;
      else activeFolderId = 'all';
    }

    // Keep the offset only when the same identified message is re-rendered
    // (including a fresh body replacing the loading state). A different
    // message, account, or closed reader always starts at the top.
    const scrollKey = pScope && m.id != null ? JSON.stringify([pScope,m.id]) : null;
    const oldScroll = area.querySelector('.gmd-scroll-area');
    const sameMessage = scrollKey && detailScrollState.get(area) === scrollKey;
    const previousScroll = sameMessage && oldScroll ? oldScroll.scrollTop : 0;
    detailScrollState.set(area,scrollKey);
    document.body.classList.add('gmd-active');
    area.classList.remove('is-loading');
    area.classList.add('gmd-shell');
    area.classList.toggle('is-editing', editMode);
    area.replaceChildren();

    metaHidden = true;
    transState = { mode: 'original', titleText: '', bodyText: '', translated: false, unavailable: false, loading: false };

    const sender = parseSender(full.from || m.from || '');
    const headerVal = (k) => (full.payload?.headers?.find(h => String(h.name || '').toLowerCase() === k)?.value) || '';
    const toRaw = full.to || m.to || full.deliveredTo || m.deliveredTo || headerVal('to') || headerVal('delivered-to') || headerVal('x-original-to') || profile || '';
    const recipient = toRaw ? parseSender(toRaw) : {name: profile || L('当前邮箱', 'My Mailbox'), email: profile || ''};
    const dateStr = Number(m.internalDate)
      ? new Date(Number(m.internalDate)).toLocaleString(zh ? 'zh-CN' : 'en-AU')
      : String(full.date || '');
    const msgMeta = getMeta(m) || {};
    const subjectStr = m.subject || L('(无主题)', '(No subject)');

    // Toast helper
    const toastEl = el('div', '', 'gmd-toast is-hidden');
    function toast(text) {
      toastEl.textContent = text;
      toastEl.classList.remove('is-hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.add('is-hidden'), 2000);
    }

    // Bottom sheet modal
    const modalMask = el('div', undefined, 'gmd-modal-mask is-hidden');
    const sheet = el('div', undefined, 'gmd-sheet');
    modalMask.append(sheet);
    let releaseSheet=null, actionTrigger=null;
    modalMask.goldyClose=closeSheet;
    modalMask.addEventListener('click', e => { if (e.target === modalMask) closeSheet(); });
    function closeSheet(restoreFocus=true) { modalMask.classList.add('is-hidden'); releaseSheet?.(restoreFocus!==false);releaseSheet=null; }
    function openSheet(title, html, onMount) {
      if(document.getElementById('goldySharedPaletteMask'))return;
      releaseSheet?.(false);releaseSheet=null;
      const trigger=actionTrigger||document.activeElement;
      sheet.innerHTML = `<div class="gmd-sheet-head"><span>${esc(title)}</span><button type="button" class="gmd-sheet-close" id="gmd-sheet-close">${L('关闭', 'Close')}</button></div>${html}`;
      modalMask.classList.remove('is-hidden');
      sheet.querySelector('#gmd-sheet-close').onclick = closeSheet;
      if (onMount) onMount(sheet);
      releaseSheet=raiseSmallMailSheet(modalMask,sheet,closeSheet,trigger,!!sheet.querySelector('.gmd-style-tabs,#gmd-util-lib'));
    }

    // Edit mode bar (iOS long-press jiggle)
    const editBar = el('div', undefined, 'gmd-edit-done-bar' + (editMode ? '' : ' is-hidden'));
    editBar.innerHTML = `<span>${L('编辑模式：点右上角「−」移除', 'Edit mode: tap − to remove')}</span><button type="button" class="gmd-edit-done-btn">${L('完成', 'Done')}</button>`;
    editBar.querySelector('button').onclick = () => setEditMode(false);
    function setEditMode(on) {
      editMode = !!on;
      area.classList.toggle('is-editing', editMode);
      editBar.classList.toggle('is-hidden', !editMode);
    }
    function attachLongPress(node) {
      let timer = null;
      const start = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          setEditMode(true);
          toast(L('已进入编辑模式，点右上角 − 可移除', 'Edit mode on — tap − to remove'));
        }, 450);
      };
      const cancel = () => clearTimeout(timer);
      node.addEventListener('touchstart', start, { passive: true });
      node.addEventListener('touchend', cancel);
      node.addEventListener('touchmove', cancel);
      node.addEventListener('mousedown', start);
      node.addEventListener('mouseup', cancel);
      node.addEventListener('mouseleave', cancel);
    }

    // Helper: get emails in currently selected folder
    function getFolderMails() {
      const list = Array.isArray(messages) ? messages : [];
      return list.filter(item => {
        const labels = item.labelIds || [];
        const im = getMeta(item) || {};
        if (labels.includes('TRASH') || im.localTrash) return false;
        if (activeFolderId === 'all') return true;
        if (activeFolderId === 'inbox') return labels.includes('INBOX');
        if (activeFolderId === 'sent') return labels.includes('SENT');
        if (activeFolderId === 'fav') return !!im.fav;
        if (activeFolderId === 'star') return !!im.star;
        if (activeFolderId.startsWith('f:')) return im.folder === activeFolderId.slice(2);
        return true;
      });
    }

    function allFolderEntries() {
      const custom = (ctx.getFolders() || []).map(f => ({
        id: 'f:' + f.id,
        rawId: f.id,
        label: f.name,
        icon: 'star',
        builtin: false
      }));
      const built = BUILTIN_FOLDERS.map(f => ({
        id: f.id,
        rawId: f.id,
        label: zh ? f.zh : f.en,
        icon: f.icon,
        builtin: true
      }));
      return built.concat(custom);
    }

    function activeFolderLabel() {
      if (activeFolderId === 'all') return L('全部', 'All');
      const found = allFolderEntries().find(f => f.id === activeFolderId);
      return found ? found.label : L('全部', 'All');
    }

    function formatPrefs() {
      return (formatKey && loadJson(formatKey, null)) || { senderName: '', signature: '' };
    }
    function buildComposeBody(base) {
      const pref = formatPrefs();
      const sig = pref.signature ? `\n\n--\n${pref.signature}` : '';
      return String(base || '') + sig;
    }

    // ============ 1. TOP BAR (7 items) ============
    const topBar = el('header', undefined, 'gmd-top-bar');
    function makeIconBtn(title, path, onClick) {
      const b = el('button', undefined, 'gmd-icon-btn');
      b.type = 'button';
      b.title = title;
      b.setAttribute('aria-label', title);
      b.innerHTML = svg(path, 16, 16);
      b.onclick = onClick;
      return b;
    }

    const backBtn = makeIconBtn(L('返回', 'Back'), '<path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', closeDetail);

    const langCapsule = el('div', undefined, 'gmd-lang-capsule');
    langCapsule.setAttribute('role', 'group');
    langCapsule.setAttribute('aria-label', L('中英文翻译切换', 'Toggle translation'));
    langCapsule.setAttribute('data-lang', root.GoldyMailExtras?.detectLanguage?.(bodies.text || subjectStr) || (zh ? 'en' : 'zh'));
    langCapsule.innerHTML = '<div class="gmd-lang-thumb"></div><span class="gmd-l-zh" role="button" tabindex="0" aria-label="中文">中</span><span class="gmd-l-en" role="button" tabindex="0" aria-label="English">A</span>';

    const shareBtn = makeIconBtn(L('分享', 'Share'), '<path d="M12 4v11M8 8l4-4 4 4M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', async () => {
      const shareData = {
        title: subjectStr,
        text: `${subjectStr}\n${L('发件人', 'From')}: ${sender.name}${sender.email ? ' (' + sender.email + ')' : ''}\n${L('时间', 'Date')}: ${dateStr}`,
        url: new URL(location.pathname, location.origin).href
      };
      if (navigator.share) {
        try { await navigator.share(shareData); toast(L('已拉起系统分享面板', 'Share sheet opened')); return; }
        catch (err) { if (err && err.name === 'AbortError') return; }
      }
      if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(shareData.text); toast(L('已复制邮件摘要', 'Copied summary')); return; } catch {}
      }
      toast(L('当前环境不支持系统分享', 'Share not supported'));
    });

    const themeBtn = makeIconBtn(L('色板设置', 'Palette'), '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-1.5-.5-2 1-1.5 2.5-1.5h1.5a4 4 0 0 0 4-4C21.5 6.8 17.2 3 12 3z" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="11" r="1.2" fill="currentColor"/><circle cx="11" cy="7.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/>', openPaletteSheet);

    const replyTopBtn = makeIconBtn(L('一键回复', 'Reply'), '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', () => {
      compose({ to: full.from || m.from || '', subject: 'Re: ' + subjectStr, body: buildComposeBody('') });
    });
    const composeNewBtn = makeIconBtn(L('写新邮件', 'Compose'), '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', () => {
      compose({ body: buildComposeBody('') });
    });
    const forwardTopBtn = makeIconBtn(L('一键转发', 'Forward'), '<path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0-6 6v4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', () => {
      compose({ subject: 'Fwd: ' + subjectStr, body: buildComposeBody(contentText) });
    });

    const folderToggleBtn = makeIconBtn(L('文件夹栏', 'Folders'), '<path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>', () => {
      folderBarOpen = true;
      folderBar.classList.remove('is-collapsed');
      area.classList.add('has-folder-bar-open');
      folderToggleBtn.classList.add('is-open');
      folderBar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    folderToggleBtn.classList.add('gmd-folder-toggle-btn');
    folderToggleBtn.classList.toggle('is-open', folderBarOpen);

    const readMailText = () => {
      const showingTrans = transState.translated && transState.mode === 'translated';
      const titlePart = showingTrans ? (transState.titleText || subjectStr) : subjectStr;
      const bodyPart = showingTrans ? (transState.bodyText || contentText || bodies.text || '') : (contentText || bodies.text || '');
      return [titlePart, bodyPart].filter(Boolean).join('。 ');
    };
    const speakBtn = makeIconBtn(L('朗读邮件（微软语音与统一缓存）', 'Read aloud (Microsoft voice and shared cache)'), '<path d="M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', async () => {
      if (!root.GoldyMailVoice?.toggle) { toast(L('语音模块未加载', 'Voice module unavailable')); return; }
      const txt = readMailText();
      if (!txt.trim()) { toast(L('没有可朗读的邮件内容', 'Nothing to read aloud')); return; }
      try {
        await root.GoldyMailVoice.toggle(txt, {
          onChange: (playing, st) => {
            speakBtn.classList.toggle('is-speaking', playing);
            speakBtn.setAttribute('aria-pressed', String(playing));
            if (st === 'loading') toast(L('正在准备微软语音…', 'Preparing voice…'));
          }
        });
      } catch (err) {
        speakBtn.classList.remove('is-speaking');
        toast(L('朗读暂不可用：', 'Read aloud failed: ') + (err?.message || ''));
      }
    });
    speakBtn.classList.add('gmd-speak-btn');

    topBar.append(backBtn, langCapsule, speakBtn, folderToggleBtn, shareBtn, themeBtn, replyTopBtn, composeNewBtn, forwardTopBtn);

    // ============ 2. FOLDER BAR ============
    const folderBar = el('section', undefined, 'gmd-folder-bar' + (folderBarOpen ? '' : ' is-collapsed'));
    folderBar.setAttribute('aria-label', L('文件夹栏', 'Folders'));
    area.classList.toggle('has-folder-bar-open', folderBarOpen);

    function attachDragReorder(card, container, storageKey) {
      let pressTimer = null, dragging = false, startX = 0;
      const clear = () => { clearTimeout(pressTimer); };
      card.addEventListener('pointerdown', e => {
        if (e.target?.dataset?.rm || e.target?.dataset?.rmFolder) return;
        startX = e.clientX;
        clear();
        if (!editMode) {
          pressTimer = setTimeout(() => {
            setEditMode(true);
            try { navigator.vibrate && navigator.vibrate(15); } catch {}
          }, 420);
        } else {
          dragging = true;
          card.classList.add('is-dragging');
          try { card.setPointerCapture(e.pointerId); } catch {}
        }
      });
      card.addEventListener('pointermove', e => {
        if (!dragging) {
          if (Math.abs(e.clientX - startX) > 10) clear();
          return;
        }
        const siblings = [...container.querySelectorAll('.gmd-strip-card:not(.is-dragging)')];
        for (const sib of siblings) {
          const r = sib.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right) {
            if (e.clientX < r.left + r.width / 2) container.insertBefore(card, sib);
            else container.insertBefore(card, sib.nextSibling);
            break;
          }
        }
      });
      const finish = () => {
        clear();
        if (dragging) {
          dragging = false;
          card.classList.remove('is-dragging');
          const order = [...container.querySelectorAll('.gmd-strip-card')].map(c => c.dataset.sortId).filter(Boolean);
          if (order.length && storageKey) saveJson(storageKey, order);
        }
      };
      card.addEventListener('pointerup', finish);
      card.addEventListener('pointercancel', finish);
      card.addEventListener('contextmenu', e => { if (editMode) e.preventDefault(); });
    }

    function renderFolders() {
      renderFolderBar(folderBar,{lang,messages,folders:ctx.getFolders(),getMeta,active:activeFolderId,hiddenFolders:()=>[],
        extraHidden:[],
        withEditBadges:true,
        isEditing:()=>editMode,
        attachCardEdit:attachDragReorder,
        onRemoveFolder:()=>{renderFolders();toast(L('已隐藏该按钮','Hidden'));},
        select:id=>{activeFolderId=id;ctx.onFolderSelect?.(id);renderFolders();updateSwipeStatus()},
        manage:()=>{setEditMode(false);ctx.manageFolders(()=>{renderFolders();updateSwipeStatus()})},
        drop:id=>{moveMail(m,id);activeFolderId='f:'+id;ctx.onFolderSelect?.(activeFolderId);renderFolders();updateSwipeStatus()}
      });
    }

    // ============ 3. SCROLL AREA ============
    const scrollArea = el('div', undefined, 'gmd-scroll-area');

    // Swipe prev/next bar
    const swipeNav = el('div', undefined, 'gmd-swipe-nav');
    const prevBtn = el('button', L('‹ 上一封', '‹ Prev'), 'gmd-swipe-btn');
    prevBtn.type = 'button';
    const swipeStatus = el('span', '');
    const nextBtn = el('button', L('下一封 ›', 'Next ›'), 'gmd-swipe-btn');
    nextBtn.type = 'button';
    swipeNav.append(prevBtn, swipeStatus, nextBtn);

    function stepMail(delta) {
      const list = getFolderMails();
      if (list.length <= 1) {
        toast(L('当前文件夹只有 1 封邮件', 'Only 1 email in this folder'));
        return;
      }
      const curIdx = Math.max(0, list.findIndex(x => x.id === m.id));
      const nextIdx = (curIdx + delta + list.length) % list.length;
      const target = list[nextIdx];
      if (target && target.id !== m.id) {
        onSelectMail(target, activeFolderId);
      }
    }
    prevBtn.onclick = () => stepMail(-1);
    nextBtn.onclick = () => stepMail(1);

    function updateSwipeStatus() {
      const list = getFolderMails();
      const idx = list.findIndex(x => x.id === m.id);
      const pos = idx >= 0 ? idx + 1 : 1;
      swipeStatus.textContent = `${activeFolderLabel()} · ${pos} / ${Math.max(1, list.length)}${L('（左右滑动切换）', ' (swipe)')}`;
      prevBtn.disabled = list.length <= 1;
      nextBtn.disabled = list.length <= 1;
    }

    // Touch swipe left/right on scrollArea (never fire from bars or pinch-to-zoom)
    let tsX = 0, tsY = 0, tsMulti = false, tsBlocked = false;
    scrollArea.addEventListener('touchstart', e => {
      tsMulti = e.touches && e.touches.length > 1;
      tsBlocked = !!(e.target && e.target.closest && e.target.closest('.gmd-top-bar,.gmd-folder-bar,.gmd-util-bar,.gmd-middle-scroll'));
      if (!e.touches || !e.touches[0]) return;
      tsX = e.touches[0].clientX;
      tsY = e.touches[0].clientY;
    }, { passive: true });
    scrollArea.addEventListener('touchend', e => {
      if (tsMulti || tsBlocked || !e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - tsX;
      const dy = e.changedTouches[0].clientY - tsY;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        stepMail(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    // Subject Row (fixed 12px left, hide/expand right)
    const subjectRow = el('div', undefined, 'gmd-subject-row');
    const sourceAtts = full?.attachmentMetadataVersion===1?full.attachments:m?.attachmentMetadataVersion===1?m.attachments:full?.attachments;
    const detailAtts = Array.isArray(sourceAtts)?sourceAtts.filter(a=>a.inline!==true&&a.isInline!==true&&!/^inline\b/i.test(a.disposition||'')):[];
    const hasDetailAtts = detailAtts.length>0;
    const heading = el('h1', subjectStr + (hasDetailAtts ? ' 📎' : ''), 'gmd-subject-text');
    const toggleMetaBtn = el('button', metaHidden ? L('展开', 'Show') : L('隐藏', 'Hide'), 'gmd-toggle-meta-btn');
    toggleMetaBtn.type = 'button';
    toggleMetaBtn.setAttribute('aria-expanded', String(!metaHidden));
    subjectRow.append(heading, toggleMetaBtn);

    // 3-Row Meta Panel (发件人 / 收件人 / 时间): hidden by default on every mail open
    const metaPanel = el('section', undefined, 'gmd-meta-panel' + (metaHidden ? ' is-hidden' : ''));
    toggleMetaBtn.onclick = () => {
      metaHidden = !metaHidden;
      metaPanel.classList.toggle('is-hidden', metaHidden);
      toggleMetaBtn.textContent = metaHidden ? L('展开', 'Show') : L('隐藏', 'Hide');
      toggleMetaBtn.setAttribute('aria-expanded', String(!metaHidden));
    };

    function miniBtn(title, innerHtml, onClick, extraCls) {
      const b = el('button', undefined, 'gmd-mini-btn' + (extraCls ? ' ' + extraCls : ''));
      b.type = 'button';
      b.title = title;
      b.setAttribute('aria-label', title);
      b.innerHTML = innerHtml;
      b.onclick = onClick;
      return b;
    }

    // Row 1: Sender (no avatar; label left-aligned with recipient; right actions stay on name row)
    const row1 = el('div', undefined, 'gmd-meta-row is-sender-row');
    const r1Top = el('div', undefined, 'gmd-sender-top');
    const r1Left = el('div', undefined, 'gmd-meta-left');
    const r1Name = el('span', L('发件人：', 'From: ') + sender.name, 'gmd-meta-primary');
    r1Left.append(r1Name);
    const r1Actions = el('div', undefined, 'gmd-meta-actions');
    const blockBtn = miniBtn(L('拒收', 'Block'), svg('<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.9"/><path d="M5.6 5.6l12.8 12.8" stroke="currentColor" stroke-width="1.9"/>', 13, 13), () => {
      toast(L('拒收尚未接通。', 'Sender blocking is not connected yet.'));
    });
    const adBtn = miniBtn(L('这是广告', 'Ad'), L('广', 'Ad'), () => {
      const nextVal = !getMeta(m).isAd;
      updateMeta(m, { isAd: nextVal });
      adBtn.classList.toggle('is-on', nextVal);
      toast(nextVal ? L('已标记为广告', 'Marked as ad') : L('已取消广告标记', 'Unmarked ad'));
    }, msgMeta.isAd ? 'is-on' : '');
    const reportBtn = miniBtn(L('举报', 'Report'), svg('<path d="M4 21V5h11l1 2h4v9h-6l-1-2H6v7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', 13, 13), () => {
      toast(L('举报尚未接通。', 'Reporting is not connected yet.'));
    });
    r1Actions.append(blockBtn, adBtn, reportBtn);
    r1Top.append(r1Left, r1Actions);
    const r1Email = el('div', sender.email || (full.from || m.from || ''), 'gmd-sender-email-line');
    row1.append(r1Top, r1Email);

    // Row 2: Recipient
    const row2 = el('div', undefined, 'gmd-meta-row');
    const r2Left = el('div', undefined, 'gmd-meta-left');
    const r2Lines = el('div', undefined, 'gmd-meta-lines');
    r2Lines.append(
      el('span', L('收件人：', 'To: ') + recipient.name, 'gmd-meta-primary'),
      el('span', recipient.email, 'gmd-meta-sub')
    );
    r2Left.append(r2Lines);
    const r2Actions = el('div', undefined, 'gmd-meta-actions');
    const remindBtn = miniBtn(L('加入提醒', 'Remind'), svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', 13, 13), () => {
      toast(L('提醒尚未接通。', 'Reminders are not connected yet.'));
    });
    const moveBtn = miniBtn(L('移动到文件夹', 'Move'), svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" stroke="currentColor" stroke-width="1.8"/>', 13, 13), openMoveSheet);
    const printBtn = miniBtn(L('打印', 'Print'), svg('<path d="M6 9V4h12v5M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v6H6v-6z" stroke="currentColor" stroke-width="1.8"/>', 13, 13), () => {
      try { window.print(); } catch {}
    });
    r2Actions.append(remindBtn, moveBtn, printBtn);
    row2.append(r2Left, r2Actions);

    // Row 3: Time + Heart / Star / Color
    const row3 = el('div', undefined, 'gmd-meta-row');
    const r3Left = el('div', undefined, 'gmd-meta-left');
    r3Left.append(el('span', L('时间：', 'Date: ') + dateStr, 'gmd-meta-sub'));
    const r3Actions = el('div', undefined, 'gmd-meta-actions');
    const heartBtn = miniBtn(L('爱心收藏', 'Favorite'), svg('<path d="M12 20s-7-4.5-9-8.5C1.5 8 4 5 7.5 5c2 0 3.5 1 4.5 2.5C13 6 14.5 5 16.5 5 20 5 22.5 8 21 11.5 19 15.5 12 20 12 20z" stroke="currentColor" stroke-width="1.8"/>', 13, 13), () => {
      const nextVal = !getMeta(m).fav;
      updateMeta(m, { fav: nextVal });
      heartBtn.classList.toggle('is-heart', nextVal);renderFolders();
      toast(nextVal ? L('已爱心收藏', 'Favorited') : L('已取消收藏', 'Unfavorited'));
    }, msgMeta.fav ? 'is-heart' : '');
    const starBtn = miniBtn(L('星星标重点', 'Important'), svg('<path d="M12 3l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.4l6-.9L12 3z" stroke="currentColor" stroke-width="1.8"/>', 13, 13), () => {
      const nextVal = !getMeta(m).star;
      updateMeta(m, { star: nextVal });
      starBtn.classList.toggle('is-on', nextVal);renderFolders();
      toast(nextVal ? L('已标星重点', 'Marked important') : L('已取消星标', 'Unstarred'));
    }, msgMeta.star ? 'is-on' : '');
    const colorBtn = miniBtn(L('自定义邮件颜色', 'Color mark'), svg('<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-1.5-.5-2 1-1.5 2.5-1.5h1.5a4 4 0 0 0 4-4C21.5 6.8 17.2 3 12 3z" stroke="currentColor" stroke-width="1.7"/>', 13, 13), openColorSheet);
    r3Actions.append(heartBtn, starBtn, colorBtn);
    row3.append(r3Left, r3Actions);

    const msgAtts = detailAtts;
    if (msgAtts.length) {
      const attRow = el('div', undefined, 'gmd-meta-row gmd-meta-att-row');
      const attLeft = el('div', undefined, 'gmd-meta-left');
      attLeft.append(el('span', L('附件：', 'Files: ') + msgAtts.map(a => '📎 ' + (a.name || a.filename || L('附件', 'File'))).join(' · '), 'gmd-meta-sub'));
      attRow.append(attLeft);
      metaPanel.append(row1, row2, row3, attRow);
    } else {
      metaPanel.append(row1, row2, row3);
    }

    // Translation mode chip bar (hidden until translation available/loaded)
    const transBar = el('div', undefined, 'gmd-trans-bar');
    transBar.hidden = true;

    // Body Card (Draggable + Pinch-to-Zoom 0.85x-2.5x)
    const bodyCard = el('article', undefined, 'gmd-body-card');
    bodyCard.setAttribute('draggable', 'true');
    if (msgMeta.accentColor) bodyCard.style.borderColor = msgMeta.accentColor;

    const zoomBadge = el('button', '100%', 'gmd-body-zoom-badge is-hidden');
    zoomBadge.type = 'button';
    const zoomWrap = el('div', undefined, 'gmd-body-zoom-wrap');
    const inlineAvatar = el('span', initialOf(sender.name), 'gmd-body-inline-avatar');
    inlineAvatar.setAttribute('aria-hidden', 'true');
    const firstBlock = bodyNode && bodyNode.querySelector ? bodyNode.querySelector('p, div, h1, h2, h3, h4') : null;
    if (firstBlock && firstBlock.parentNode === bodyNode) {
      firstBlock.prepend(inlineAvatar);
      zoomWrap.append(bodyNode);
    } else {
      const firstRow = el('div', undefined, 'gmd-body-first-line');
      firstRow.append(inlineAvatar, el('span', sender.name, 'gmd-meta-sub'));
      zoomWrap.append(firstRow, bodyNode);
    }

    const translatedNode = el('div', undefined, 'gmd-translated-body');
    translatedNode.hidden = true;
    const bilingualDivider = el('div', L('── 以下为译文 ──', '── Translation ──'), 'gmd-bilingual-divider');
    bilingualDivider.hidden = true;
    zoomWrap.append(bilingualDivider, translatedNode);

    // Attachments inline summary if present
    if (detailAtts.length) {
      const attBox = el('div', undefined, 'gmd-bilingual-divider');
      attBox.textContent = L(`附件（${detailAtts.length}）：`, `Attachments (${detailAtts.length}): `) +
        detailAtts.map(a => `${a.name} (${Math.ceil((a.size || 0) / 1024)} KB)`).join(' · ');
      zoomWrap.append(attBox);
    }

    bodyCard.append(zoomBadge, zoomWrap);

    function applyZoom(next) {
      bodyScale = Math.max(0.25, Math.min(2.5, Math.round(next * 100) / 100));
      // CSS zoom participates in layout; the old transform left a stale
      // unscaled scroll height and could clip text past the bottom bar.
      zoomWrap.style.transform = '';
      zoomWrap.style.width = 'auto';
      if (root.CSS?.supports?.('zoom','1')) {
        zoomWrap.style.zoom = String(bodyScale);
        zoomWrap.style.width = '100%';
        zoomWrap.style.maxWidth = 'none';
        zoomWrap.style.removeProperty('--gmd-font-scale');
      } else {
        zoomWrap.style.zoom = '';
        zoomWrap.style.maxWidth = '100%';
        zoomWrap.style.setProperty('--gmd-font-scale',String(bodyScale));
      }
      zoomBadge.textContent = `${Math.round(bodyScale * 100)}%`;
      zoomBadge.classList.toggle('is-hidden', Math.abs(bodyScale - 1) < 0.02);
    }
    zoomBadge.onclick = () => { applyZoom(1); toast(L('正文已还原 100%', 'Zoom reset 100%')); };

    let pinchDist = 0, pinchStartScale = 1;
    const tDist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    bodyCard.addEventListener('touchstart', e => {
      if (e.touches.length === 2) {
        e.stopPropagation();
        pinchDist = tDist(e.touches[0], e.touches[1]);
        pinchStartScale = bodyScale;
      }
    }, { passive: true });
    bodyCard.addEventListener('touchmove', e => {
      if (e.touches.length === 2 && pinchDist > 0) {
        e.preventDefault();
        e.stopPropagation();
        applyZoom(pinchStartScale * (tDist(e.touches[0], e.touches[1]) / pinchDist));
      }
    }, { passive: false });
    bodyCard.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        applyZoom(bodyScale + (e.deltaY < 0 ? 0.1 : -0.1));
      }
    }, { passive: false });
    bodyCard.addEventListener('dblclick', () => {
      if (Math.abs(bodyScale - 1) > 0.02) {
        applyZoom(1);
        toast(L('正文已还原 100%', 'Zoom reset 100%'));
      }
    });

    scrollArea.append(swipeNav, subjectRow, metaPanel, transBar, bodyCard);

    // Translation rendering & capsule wiring
    function paintTranslation(mode) {
      transState.mode = mode;
      const showTrans = transState.translated && (mode === 'translated' || mode === 'both');
      const showOrig = !transState.translated || mode === 'original' || mode === 'both';
      heading.textContent = (showTrans && transState.titleText)
        ? (mode === 'both' ? `${subjectStr} / ${transState.titleText}` : transState.titleText)
        : subjectStr;
      bodyNode.hidden = !showOrig;
      bilingualDivider.hidden = !(mode === 'both' && transState.translated);
      translatedNode.hidden = !showTrans;
      langCapsule.setAttribute('data-lang', mode === 'translated' ? transState.target : (root.GoldyMailExtras?.detectLanguage?.(bodies.text || subjectStr) || (zh ? 'en' : 'zh')));
      transBar.querySelectorAll('.gmd-trans-chip').forEach(b => {
        b.classList.toggle('is-active', b.dataset.mode === mode);
      });
    }

    function renderTransChips() {
      transBar.hidden = !transState.translated;
      transBar.replaceChildren();
      const defs = [
        ['original', L('原文', 'Original')],
        ['translated', L('译文', 'Translation')],
        ['both', L('双语', 'Bilingual')]
      ];
      for (const [id, label] of defs) {
        const b = el('button', label, 'gmd-trans-chip' + (transState.mode === id ? ' is-active' : ''));
        b.type = 'button';
        b.dataset.mode = id;
        b.onclick = () => {
          if ((id === 'translated' || id === 'both') && !transState.translated) {
            void runTranslation(true, id, transState.target||lang, true, true);
            return;
          }
          paintTranslation(id);
        };
        transBar.append(b);
      }
    }

    async function runTranslation(switchToTranslated, targetMode, requestedTarget, localOnly = false, explicit = false) {
      const api = root.GoldyMailExtras, state = transState;
      if (!api || state.loading || ctx.loading) return;
      const origBody = bodies.text || contentText || bodyNode.textContent || '';
      const originalLang = api.detectLanguage(origBody || subjectStr);
      const target = requestedTarget || lang;
      if (state.translated && target === state.target) { paintTranslation(targetMode || 'translated'); return; }
      if (!api.needsTranslation(subjectStr,target) && !api.needsTranslation(origBody,target)) {
        paintTranslation('original'); toast(L('已显示原文', 'Original is already in this language')); return;
      }
      const isCurrent = () => transState === state && getCurrentVersion() === requestVersion && heading.isConnected && ctx.isTranslationCurrent?.() === true;
      if (!isCurrent()) return;
      // Never upload in the background. The selected message only, after a click and a disclosure.
      if (!isCurrent()) return;
      state.loading = true;
      if(explicit||!localOnly)toast(L('正在翻译…','Translating…'));
      try {
        const opts = {...translateOptions(),request:ctx.requestCloudTranslation,cloudIntent:explicit||!localOnly,isCurrent};
        const translate = ctx.autoMailText||api.translate;
        const [tRes,bRes] = await Promise.all([translate(subjectStr,target,opts),translate(origBody,target,opts)]);
        if (!isCurrent()) return;
        if (tRes.unavailable || bRes.unavailable) {
          if(explicit||!localOnly)toast(L('翻译暂不可用，已保留原文。','Translation unavailable; original retained.'));return;
        }
        if (!tRes.translated && !bRes.translated) { paintTranslation('original');toast(L('当前邮件无需翻译','No translation needed'));return; }
        state.target = target;
        state.translated = true;
        state.titleText = tRes.translated ? tRes.text : '';
        state.bodyText = bRes.translated ? bRes.text : '';
        translatedNode.replaceChildren();
        if (root.GoldyMailReading?.linkText) root.GoldyMailReading.linkText(translatedNode, state.bodyText || origBody);
        else translatedNode.textContent = state.bodyText || origBody;
        renderTransChips();paintTranslation(targetMode || 'translated');
        if(explicit||!localOnly)toast(L('已完成翻译', 'Translated'));
      } catch (err) {
        if (!isCurrent()) return;
        const code=err?.code||'';
        toast(code==='translation_not_configured'||code==='private_translation_not_verified'
          ? L('云端翻译尚未接通，已保留原文。','Cloud translation is not configured; original retained.')
          : L('翻译未成功，已保留原文，可稍后重试。','Translation failed; original retained. Retry later.'));
      } finally { state.loading=false; }
    }

    langCapsule.onclick = e => {const target=e.target.closest('.gmd-l-zh')?'zh':'en';if(target!==lang)ctx.changeLanguage(target,true);else void runTranslation(true,'translated',target,true,true)};
    langCapsule.onkeydown = e => {if(e.key==='Enter'||e.key===' '){e.preventDefault();e.target.click()}};

    // ============ 4. QUICK UTILITY BAR ============
    const utilBar = el('section', undefined, 'gmd-util-bar');
    utilBar.setAttribute('aria-label', L('快捷功能栏', 'Quick actions'));

    const utilAllBtn = el('button', undefined, 'gmd-strip-card is-fixed-edge');
    utilAllBtn.type = 'button';
    utilAllBtn.innerHTML = `${svg(ICON_PATHS.all, 14, 14)}<span class="gmd-card-label">${L('全部', 'All')}</span>`;
    utilAllBtn.onclick = () => { if (editMode) { setEditMode(false); return; } openUtilLibrary(); };

    const utilMid = el('div', undefined, 'gmd-middle-scroll');

    const utilAddBtn = el('button', undefined, 'gmd-strip-card is-fixed-edge');
    utilAddBtn.type = 'button';
    utilAddBtn.innerHTML = `${svg(ICON_PATHS.plus, 14, 14)}<span class="gmd-card-label">${L('新增', 'Add')}</span>`;
    utilAddBtn.onclick = () => { setEditMode(false); openUtilLibrary(); };

    utilBar.append(utilAllBtn, utilMid, utilAddBtn);

    function renderUtils() {
      const hidden = new Set(loadJson(UTIL_HIDDEN_KEY, []));
      const order = loadJson(UTIL_ORDER_KEY, []);
      const visible = loadUtils().filter(u => !hidden.has(u.id));
      if (Array.isArray(order) && order.length) {
        visible.sort((a, b) => {
          const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
          if (ia === -1 && ib === -1) return 0; if (ia === -1) return 1; if (ib === -1) return -1; return ia - ib;
        });
      }
      utilMid.replaceChildren();
      for (const u of visible) {
        const label = zh ? u.zh : u.en;
        const card = el('button', undefined, 'gmd-strip-card');
        card.type = 'button';
        card.dataset.sortId = u.id;
        card.innerHTML = `<span class="gmd-minus-badge" data-rm="${esc(u.id)}">−</span>${svg(ICON_PATHS[u.icon] || ICON_PATHS.box, 14, 14)}<span class="gmd-card-label">${esc(label)}</span>`;
        attachDragReorder(card, utilMid, UTIL_ORDER_KEY);
        card.addEventListener('click', e => {
          if (e.target.dataset && e.target.dataset.rm) {
            e.stopPropagation();
            hidden.add(u.id);
            saveJson(UTIL_HIDDEN_KEY, [...hidden]);
            renderUtils();
            toast(L(`已移除「${label}」，可在「新增」中加回`, `Hidden ${label}`));
            return;
          }
          if (editMode) return;
          promoteUtil(u.id);
          renderUtils();
          utilMid.scrollLeft = 0;
          actionTrigger=[...area.querySelectorAll('.gmd-strip-card[data-sort-id]')].find(n=>n.dataset.sortId===u.id);
          try{handleUtilAction(u.id,label);}finally{actionTrigger=null;}
        });
        utilMid.append(card);
      }
    }

    function handleUtilAction(id, label) {
      if (id === 'attach') openAttachSheet();
      else if (id === 'note') openNoteSheet();
      else if (id === 'save') openSaveSheet();
      else if (id === 'speak') speakBtn.click();
      else if (id === 'translate') void runTranslation(true,'translated',lang,true,true);
      else if (id === 'format') openFormatSheet();
      else if (id === 'remind') remindBtn.click();
      else if (id === 'delete') openDeleteSheet();
      else if (id === 'print') { try { window.print(); } catch {} }
      else toast(L(`「${label}」尚未接通。`, `${label} is not connected yet.`));
    }

    function openDeleteSheet() {
      openSheet(
        L('删除邮件', 'Delete message'),
        `<div style="font-size:12px;color:var(--gmd-muted);">${L('此操作将把该邮件移出当前本地视图并返回列表（不会删除云端原件）。', 'Hide this message locally and return to list (server copy untouched).')}</div>
         <button type="button" class="gmd-sheet-btn" id="gmd-confirm-del">${L('确认移出', 'Confirm')}</button>`,
        s => {
          s.querySelector('#gmd-confirm-del').onclick = () => {
            const labels = Array.isArray(m.labelIds) ? m.labelIds : (m.labelIds = []);
            if (!labels.includes('TRASH')) labels.push('TRASH');
            closeSheet(false);
            closeDetail();
          };
        }
      );
    }

    // ============ SHEETS ============
    function openPaletteSheet() {
      const cs = getComputedStyle(document.documentElement);
      const curP = rgbToHex(parseColorRgb(cs.getPropertyValue('--gmd-primary'), [201, 138, 26]));
      const curS = rgbToHex(parseColorRgb(cs.getPropertyValue('--gmd-bg-app'), [252, 247, 235]));
      const curG = rgbToHex(parseColorRgb(getStoredStr(GRAD2_KEY, '#e8b85a'), [232, 184, 90]));
      const curAlpha = Number(getStoredStr(ALPHA_KEY, '50'));
      openSheet(
        L('阅读页色板设置', 'Reader Palette'),
        `<div class="gmd-style-tabs" role="tablist" aria-label="${L('色板样式', 'Palette style')}">
           <button type="button" class="gmd-style-tab" data-sm="solid">${L('纯色', 'Solid')}</button>
           <button type="button" class="gmd-style-tab" data-sm="gradient">${L('渐变', 'Grad')}</button>
           <button type="button" class="gmd-style-tab" data-sm="liujin">${L('流金', 'Gold')}</button>
           <button type="button" class="gmd-style-tab" data-sm="font">${L('字体', 'Text')}</button>
         </div>
         <div id="gmd-style-hint" style="font-size:11px;color:var(--gmd-muted);"></div>
         <div id="gmd-bg-section" style="display:flex;flex-direction:column;gap:8px;">
           <div class="gmd-palette-grid" id="gmd-palette-grid"></div>
           <div class="gmd-picker-row">
             <label class="gmd-picker-box"><span>${L('主色调', 'Primary')}</span><input type="color" id="gmd-pick-p" value="${esc(curP)}"></label>
             <label class="gmd-picker-box"><span>${L('辅色调', 'Bg')}</span><input type="color" id="gmd-pick-s" value="${esc(curS)}"></label>
           </div>
           <div id="gmd-grad-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
             <span style="font-size:12px;color:var(--gmd-muted);">${L('搭配渐变/高光色', 'Highlight color')}</span>
             <label class="gmd-picker-box" style="padding:4px 10px;"><span>${L('渐变色', 'Grad')}</span><input type="color" id="gmd-pick-g" value="${esc(curG)}"></label>
           </div>
         </div>
         <div id="gmd-fg-section" class="gmd-fg-panel" style="display:none;">
           <div style="display:flex;justify-content:space-between;align-items:center;">
             <span style="font-size:12px;font-weight:600;">${L('1. 字体颜色（永远不透明）', '1. Text color (opaque)')}</span>
             <label class="gmd-picker-box" style="padding:3px 8px;"><span>${L('自定义', 'Pick')}</span><input type="color" id="gmd-pick-fg-font" value="#18181b"></label>
           </div>
           <div class="gmd-fg-swatch-row" id="gmd-fg-font-swatches"></div>
           <div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px;">
             <span style="font-size:12px;font-weight:600;">${L('2. 图标颜色（永远不透明）', '2. Icon color (opaque)')}</span>
             <label class="gmd-picker-box" style="padding:3px 8px;"><span>${L('自定义', 'Pick')}</span><input type="color" id="gmd-pick-fg-icon" value="#c98a1a"></label>
           </div>
           <div class="gmd-fg-swatch-row" id="gmd-fg-icon-swatches"></div>
           <div style="font-size:12px;color:var(--gmd-muted);">${L('适用范围：', 'Scope:')}</div>
           <div class="gmd-fg-scope-row">
             <button type="button" class="gmd-lib-toggle" data-fgscope="buttons" style="padding:6px 0;">${L('仅功能键', 'Buttons')}</button>
             <button type="button" class="gmd-lib-toggle" data-fgscope="body" style="padding:6px 0;">${L('正文与标题', 'Body')}</button>
             <button type="button" class="gmd-lib-toggle" data-fgscope="all" style="padding:6px 0;">${L('全部适用', 'All')}</button>
           </div>
           <button type="button" class="gmd-lib-toggle" id="gmd-btn-fg-reset" style="width:100%;padding:7px 0;">${L('恢复智能自动配色', 'Reset Auto Contrast')}</button>
         </div>
         <div style="display:flex;flex-direction:column;gap:6px;">
           <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--gmd-muted);">
             <span>${L('按钮框内底色透明度（仅改底色）', 'Button fill opacity')}</span>
             <strong id="gmd-alpha-val" style="color:var(--gmd-primary);font-variant-numeric:tabular-nums;">${curAlpha}%</strong>
           </div>
           <input type="range" id="gmd-pick-alpha" min="0" max="100" step="5" value="${curAlpha}" style="width:100%;accent-color:var(--gmd-primary);cursor:pointer;">
         </div>
         <div style="font-size:12px;color:var(--gmd-muted);">${L('正文阅读区底色：', 'Reading surface:')}</div>
         <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
           <button type="button" class="gmd-lib-toggle" data-bm="theme" style="padding:6px 0;">${L('跟随主题', 'Theme')}</button>
           <button type="button" class="gmd-lib-toggle" data-bm="white" style="padding:6px 0;">${L('纯白底', 'White')}</button>
           <button type="button" class="gmd-lib-toggle" data-bm="dark" style="padding:6px 0;">${L('深黑底', 'Dark')}</button>
         </div>`,
        s => {
          let curSm = getStoredStr(STYLE_MODE_KEY, 'solid');
          let activeTab = curSm;
          let fgPrefs = loadFgPrefs();
          const pp = s.querySelector('#gmd-pick-p');
          const ps = s.querySelector('#gmd-pick-s');
          const pg = s.querySelector('#gmd-pick-g');
          const gridEl = s.querySelector('#gmd-palette-grid');
          const hintEl = s.querySelector('#gmd-style-hint');
          const gradRow = s.querySelector('#gmd-grad-row');
          const bgSection = s.querySelector('#gmd-bg-section');
          const fgSection = s.querySelector('#gmd-fg-section');
          const fgFontPick = s.querySelector('#gmd-pick-fg-font');
          const fgIconPick = s.querySelector('#gmd-pick-fg-icon');
          const fgFontSwatches = s.querySelector('#gmd-fg-font-swatches');
          const fgIconSwatches = s.querySelector('#gmd-fg-icon-swatches');
          const fgResetBtn = s.querySelector('#gmd-btn-fg-reset');

          function syncFgUI() {
            fgFontPick.value = fgPrefs.fontColor;
            fgIconPick.value = fgPrefs.iconColor;
            fgFontSwatches.innerHTML = FG_SWATCHES.map(c =>
              `<button type="button" class="gmd-fg-swatch ${fgPrefs.enabled && fgPrefs.fontColor.toLowerCase() === c.toLowerCase() ? 'is-active' : ''}" data-fgfont="${c}" style="background:${c};" aria-label="${c}"></button>`
            ).join('');
            fgIconSwatches.innerHTML = FG_SWATCHES.map(c =>
              `<button type="button" class="gmd-fg-swatch ${fgPrefs.enabled && fgPrefs.iconColor.toLowerCase() === c.toLowerCase() ? 'is-active' : ''}" data-fgicon="${c}" style="background:${c};" aria-label="${c}"></button>`
            ).join('');
            fgFontSwatches.querySelectorAll('[data-fgfont]').forEach(btn => {
              btn.onclick = () => {
                fgPrefs.enabled = true; fgPrefs.fontColor = btn.dataset.fgfont;
                saveJson(FG_KEY, fgPrefs); syncDetailContrast(); syncFgUI();
              };
            });
            fgIconSwatches.querySelectorAll('[data-fgicon]').forEach(btn => {
              btn.onclick = () => {
                fgPrefs.enabled = true; fgPrefs.iconColor = btn.dataset.fgicon;
                saveJson(FG_KEY, fgPrefs); syncDetailContrast(); syncFgUI();
              };
            });
            s.querySelectorAll('[data-fgscope]').forEach(btn => {
              btn.classList.toggle('is-on', fgPrefs.scope === btn.dataset.fgscope);
            });
          }

          fgFontPick.oninput = e => { fgPrefs.enabled = true; fgPrefs.fontColor = e.target.value; saveJson(FG_KEY, fgPrefs); syncDetailContrast(); syncFgUI(); };
          fgIconPick.oninput = e => { fgPrefs.enabled = true; fgPrefs.iconColor = e.target.value; saveJson(FG_KEY, fgPrefs); syncDetailContrast(); syncFgUI(); };
          s.querySelectorAll('[data-fgscope]').forEach(btn => {
            btn.onclick = () => {
              fgPrefs.enabled = true; fgPrefs.scope = btn.dataset.fgscope;
              saveJson(FG_KEY, fgPrefs); syncDetailContrast(); syncFgUI();
              toast(L('适用范围：', 'Scope: ') + btn.textContent);
            };
          });
          fgResetBtn.onclick = () => {
            fgPrefs.enabled = false; saveJson(FG_KEY, fgPrefs); syncDetailContrast(); syncFgUI();
            toast(L('已恢复智能自动配色', 'Reset to auto contrast'));
          };

          function renderGrid() {
            s.querySelectorAll('.gmd-style-tab').forEach(t => t.classList.toggle('is-active', t.dataset.sm === activeTab));
            if (activeTab === 'font') {
              bgSection.style.display = 'none';
              fgSection.style.display = 'flex';
              hintEl.textContent = L('手动锁定字体与图标颜色，永远 100% 不透明。', 'Manual font/icon colors stay 100% opaque.');
              syncFgUI();
              return;
            }
            bgSection.style.display = 'flex';
            fgSection.style.display = 'none';
            gradRow.style.display = curSm === 'solid' ? 'none' : 'flex';
            if (curSm === 'liujin') {
              hintEl.textContent = L('流金模式：斜向珠光金属光泽。', 'Metallic pearlescent shimmer.');
              gridEl.innerHTML = LIUJIN_PRESETS.map(p =>
                `<button type="button" class="gmd-palette-card" data-p="${p.primary}" data-s="${p.secondary}" data-g="${p.grad2}"><span style="width:20px;height:20px;border-radius:6px;flex-shrink:0;border:1px solid var(--gmd-border-soft);background:${p.swatch};"></span><span>${esc(p.name)}</span></button>`
              ).join('');
            } else if (curSm === 'gradient') {
              hintEl.textContent = L('渐变模式：双色斜向柔光渐变。', 'Two-tone diagonal gradient.');
              gridEl.innerHTML = GOLDY_PALETTES.map(p =>
                `<button type="button" class="gmd-palette-card" data-p="${p.primary}" data-s="${p.secondary}" data-g="${p.grad2}"><span style="width:20px;height:20px;border-radius:6px;flex-shrink:0;border:1px solid var(--gmd-border-soft);background:linear-gradient(135deg,${p.primary},${p.grad2});"></span><span>${esc(p.name)}</span></button>`
              ).join('');
            } else {
              hintEl.textContent = L('纯色模式：同色系深浅搭配，正文保持最浅底色。', 'Tone-on-tone solid palette.');
              gridEl.innerHTML = GOLDY_PALETTES.map(p =>
                `<button type="button" class="gmd-palette-card" data-p="${p.primary}" data-s="${p.secondary}" data-g="${p.grad2}"><span class="gmd-palette-swatches"><i style="background:${p.primary};"></i><i style="background:${p.secondary};"></i></span><span>${esc(p.name)}</span></button>`
              ).join('');
            }
            gridEl.querySelectorAll('.gmd-palette-card').forEach(card => {
              card.onclick = () => {
                pp.value = card.dataset.p; ps.value = card.dataset.s; pg.value = card.dataset.g;
                applyPalette(card.dataset.p, card.dataset.s, card.dataset.g);
                applyStyleMode(curSm);
                toast(L(`已应用「${card.textContent.trim()}」`, 'Palette applied'));
              };
            });
          }

          s.querySelectorAll('.gmd-style-tab').forEach(tab => {
            tab.onclick = () => {
              activeTab = tab.dataset.sm;
              if (activeTab !== 'font') {
                curSm = activeTab;
                applyStyleMode(curSm);
              }
              renderGrid();
            };
          });

          pp.oninput = e => applyPalette(e.target.value, ps.value, pg.value);
          ps.oninput = e => applyPalette(pp.value, e.target.value, pg.value);
          pg.oninput = e => applyPalette(pp.value, ps.value, e.target.value);

          const alphaSlider = s.querySelector('#gmd-pick-alpha');
          const alphaVal = s.querySelector('#gmd-alpha-val');
          alphaSlider.oninput = e => {
            alphaVal.textContent = e.target.value + '%';
            applyAlpha(e.target.value);
          };

          const curBm = getStoredStr(BODY_MODE_KEY, 'theme');
          s.querySelectorAll('[data-bm]').forEach(btn => {
            btn.classList.toggle('is-on', btn.dataset.bm === curBm);
            btn.onclick = () => {
              applyBodyMode(btn.dataset.bm);
              s.querySelectorAll('[data-bm]').forEach(x => x.classList.toggle('is-on', x === btn));
            };
          });
          renderGrid();
        }
      );
    }

    function openMoveSheet() {
      const custom = ctx.getFolders();
      const html = custom.length
        ? custom.map(f => `<button type="button" class="gmd-sheet-close" style="text-align:left;padding:9px 12px;" data-mv="${esc(f.id)}">${esc(f.name)}</button>`).join('')
        : `<div style="font-size:12px;color:var(--gmd-muted);">${L('暂无自定义文件夹，请先在第二排「新增」创建。', 'No custom folders yet.')}</div>`;
      openSheet(L('移动到文件夹', 'Move to folder'), html, s => {
        s.querySelectorAll('[data-mv]').forEach(b => {
          b.onclick = () => {
            moveMail(m, b.dataset.mv);
            activeFolderId = 'f:' + b.dataset.mv;
            renderFolders();
            updateSwipeStatus();
            closeSheet();
            toast(L(`已移动到「${b.textContent}」`, `Moved to ${b.textContent}`));
          };
        });
      });
    }

    function openColorSheet() {
      openSheet(
        L('自定义邮件颜色', 'Message Color'),
        `<div class="gmd-color-row">${COLOR_MARKS.map(c => `<button type="button" class="gmd-color-dot" title="${esc(c.label)}" data-c="${esc(c.color)}" style="background:${esc(c.swatch)};"></button>`).join('')}</div>`,
        s => {
          s.querySelectorAll('.gmd-color-dot').forEach(dot => {
            dot.onclick = () => {
              const col = dot.dataset.c;
              bodyCard.style.borderColor = col;
              updateMeta(m, { accentColor: col });
              closeSheet();
              toast(L('已更新邮件标记颜色', 'Color updated'));
            };
          });
        }
      );
    }

    function openNoteSheet() {
      const curNote = getMeta(m).note || '';
      openSheet(
        L('备注', 'Note'),
        `<textarea class="gmd-sheet-textarea" id="gmd-note-box" rows="4" placeholder="${L('输入针对此邮件的备注…', 'Add a note for this email…')}">${esc(curNote)}</textarea>
         <button type="button" class="gmd-sheet-btn" id="gmd-save-note">${L('保存备注', 'Save note')}</button>`,
        s => {
          s.querySelector('#gmd-save-note').onclick = () => {
            const val = s.querySelector('#gmd-note-box').value;
            updateMeta(m, { note: val });
            closeSheet();
            toast(L('备注已保存', 'Note saved'));
          };
        }
      );
    }

    function openAttachSheet() {
      const atts = detailAtts;
      const html = atts.length
        ? atts.map(a => `<div class="gmd-lib-row"><span>${esc(a.name)}</span><span style="color:var(--gmd-muted);">${Math.ceil((a.size || 0) / 1024)} KB</span></div>`).join('')
        : `<div style="font-size:12px;color:var(--gmd-muted);">${L('当前邮件暂无附件。', 'No attachments on this message.')}</div>`;
      openSheet(L('附件管理', 'Attachments'), html);
    }

    function openFormatSheet() {
      const pref = formatPrefs();
      openSheet(
        L('格式设置', 'Format'),
        `<input class="gmd-sheet-input" id="gmd-fmt-name" value="${esc(pref.senderName)}" placeholder="${L('发件人名称', 'Display name')}">
         <input class="gmd-sheet-input" id="gmd-fmt-sig" value="${esc(pref.signature)}" placeholder="${L('默认邮件签名', 'Email signature')}">
         <button type="button" class="gmd-sheet-btn" id="gmd-save-fmt">${L('保存格式设置', 'Save format')}</button>`,
        s => {
          s.querySelector('#gmd-save-fmt').onclick = () => {
            if (!formatKey || getCurrentVersion() !== requestVersion) return;
            saveJson(formatKey, {
              senderName: s.querySelector('#gmd-fmt-name').value.trim(),
              signature: s.querySelector('#gmd-fmt-sig').value.trim()
            });
            closeSheet();
            toast(L('格式设置已保存', 'Format saved'));
          };
        }
      );
    }

    function openSaveSheet() {
      openSheet(
        L('保存到本地 / 导出', 'Save / Export'),
        `<div style="font-size:12px;color:var(--gmd-muted);">${L('选择保存或导出格式：', 'Choose format:')}</div>
         <button type="button" class="gmd-sheet-btn" id="gmd-exp-pdf">${L('保存 / 导出为 PDF', 'Save as PDF')}</button>
         <button type="button" class="gmd-sheet-close" id="gmd-exp-png" style="padding:10px 12px;font-weight:600;">${L('保存为图片（PNG）', 'Save as PNG')}</button>
         <button type="button" class="gmd-sheet-close" id="gmd-exp-html" style="padding:10px 12px;">${L('保存到本地（.html）', 'Save as .html')}</button>`,
        s => {
          s.querySelector('#gmd-exp-pdf').onclick = () => {
            closeSheet();
            toast(L('正在调用打印以另存为 PDF', 'Opening print dialog'));
            setTimeout(() => { try { window.print(); } catch {} }, 220);
          };
          s.querySelector('#gmd-exp-png').onclick = () => {
            const c = document.createElement('canvas');
            c.width = 750; c.height = 540;
            const cx = c.getContext('2d');
            cx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--gmd-bg-app').trim() || '#0d0d12';
            cx.fillRect(0, 0, c.width, c.height);
            cx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--gmd-gold').trim() || '#e2b453';
            cx.lineWidth = 3;
            cx.strokeRect(24, 24, c.width - 48, c.height - 48);
            cx.fillStyle = cx.strokeStyle;
            cx.font = 'bold 26px sans-serif';
            cx.fillText('Goldy Magic Mail', 52, 74);
            cx.fillStyle = '#f5efe3';
            cx.font = 'bold 21px sans-serif';
            cx.fillText(subjectStr.slice(0, 34), 52, 130);
            cx.fillStyle = '#a89f91';
            cx.font = '17px sans-serif';
            cx.fillText(`${L('发件人：', 'From: ')}${sender.name} ${sender.email}`.slice(0, 44), 52, 174);
            cx.fillText(`${L('时间：', 'Date: ')}${dateStr}`, 52, 208);
            cx.fillStyle = '#f5efe3';
            cx.font = '18px sans-serif';
            const txt = String(zoomWrap.innerText || contentText || '').replace(/\s+/g, ' ').trim();
            for (let i = 0; i < 7; i++) {
              const line = txt.slice(i * 34, (i + 1) * 34);
              if (!line) break;
              cx.fillText(line, 52, 266 + i * 32);
            }
            const a = document.createElement('a');
            a.download = 'goldy-mail.png';
            a.href = c.toDataURL('image/png');
            a.click();
            closeSheet();
            toast(L('已导出 PNG 图片', 'Exported PNG'));
          };
          s.querySelector('#gmd-exp-html').onclick = () => {
            const safeBody = esc(contentText || bodies.text || '').replace(/\n/g, '<br>');
            const blob = new Blob([
              `<!doctype html><meta charset="utf-8"><title>${esc(subjectStr)}</title>` +
              `<h2>${esc(subjectStr)}</h2><p>${esc(sender.name)} ${esc(sender.email)}</p><p>${esc(dateStr)}</p><hr><div>${safeBody}</div>`
            ], { type: 'text/html;charset=utf-8' });
            const a = document.createElement('a');
            a.download = 'goldy-mail.html';
            a.href = URL.createObjectURL(blob);
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
            closeSheet();
            toast(L('已保存本地 .html 文件', 'Saved .html'));
          };
        }
      );
    }

    function openUtilLibrary() {
      openSheet(
        L('功能库增减（新增 / 移除）', 'Quick Actions Library'),
        `<div style="font-size:11px;color:var(--gmd-muted);">${L('移除仅从滑动栏隐藏，随时可重新加回：', 'Hidden items remain available here:')}</div>
         <div style="display:flex;flex-direction:column;gap:6px;" id="gmd-util-lib"></div>`,
        s => {
          const draw = () => {
            const box = s.querySelector('#gmd-util-lib');
            const hidden = new Set(loadJson(UTIL_HIDDEN_KEY, []));
            box.replaceChildren();
            for (const u of DEFAULT_UTILS) {
              const on = !hidden.has(u.id);
              const row = el('div', undefined, 'gmd-lib-row');
              row.append(el('span', zh ? u.zh : u.en));
              const tog = el('button', on ? L('显示中', 'Shown') : L('添加', 'Add'), 'gmd-lib-toggle' + (on ? ' is-on' : ''));
              tog.type = 'button';
              tog.onclick = () => {
                if (hidden.has(u.id)) hidden.delete(u.id); else hidden.add(u.id);
                saveJson(UTIL_HIDDEN_KEY, [...hidden]);
                draw();
                renderUtils();
              };
              row.append(tog);
              box.append(row);
            }
          };
          draw();
        }
      );
    }

    area.append(scrollArea, topBar, folderBar, utilBar, editBar, modalMask, toastEl);
    renderFolders();
    renderUtils();
    const nav=document.getElementById('nav');
    const fitDetail=()=>{
      if(!area.isConnected||!utilBar.isConnected)return;
      const bounds=area.getBoundingClientRect(),dock=utilBar.getBoundingClientRect();
      const visibleBox=bar=>bar.getBoundingClientRect();
      const topDock=visibleBox(topBar),folderDock=visibleBox(folderBar);
      const headerBottom=Math.max(topDock.height>0?topDock.bottom:bounds.top,folderDock.height>0?folderDock.bottom:bounds.top);
      const navTop=nav&&getComputedStyle(nav).display!=='none'?nav.getBoundingClientRect().top:bounds.bottom;
      const footerTop=Math.min(dock.height>0?dock.top:bounds.bottom,navTop);
      const setInset=(name,value)=>{const px=Math.max(0,Math.ceil(value))+'px';if(scrollArea.style.getPropertyValue(name)!==px)scrollArea.style.setProperty(name,px)};
      setInset('--gmd-detail-top',headerBottom-bounds.top);
      setInset('--gmd-detail-bottom',bounds.bottom-footerTop);
    };
    const detailObserver=root.ResizeObserver?new root.ResizeObserver(fitDetail):null;
    for(const bar of [area,topBar,folderBar,utilBar,nav])if(bar&&detailObserver){try{detailObserver.observe(bar,{box:"border-box"})}catch{detailObserver.observe(bar)}}
    root.addEventListener('resize',fitDetail);root.visualViewport?.addEventListener('resize',fitDetail);
    fitDetail();
    stopDetailLayout=()=>{detailObserver?.disconnect();root.removeEventListener('resize',fitDetail);root.visualViewport?.removeEventListener('resize',fitDetail);stopDetailLayout=()=>{}};
    updateSwipeStatus();
    applyZoom(bodyScale);
    if(previousScroll>0)scrollArea.scrollTop=previousScroll;
    syncDetailContrast();

    if(!ctx.loading)queueMicrotask(()=>{if(heading.isConnected&&root.GoldyMailExtras?.needsTranslation && [subjectStr,bodies.text||contentText||bodyNode.textContent].some(x=>root.GoldyMailExtras.needsTranslation(x,lang)))void runTranslation(true,'translated',lang,true,ctx.explicitCloudIntent===true)});
  }

  function syncTheme() {
    try {
      const saved = loadJson(PALETTE_KEY, null);
      const p = (saved && saved.primary) ? saved : GOLDY_PALETTES[0];
      applyPalette(p.primary, p.secondary, p.grad2);
      const rs = document.documentElement.style;
      if (p.secondary) {
        rs.setProperty('--paper', p.secondary);
        rs.setProperty('--gh-bg', p.secondary);
      }
      if (p.primary) rs.setProperty('--gold', p.primary);
    } catch {}
  }
  syncTheme();

  function renderTopBar(bar, opts = {}) {
    const zh = opts.lang !== 'en';
    const L = (z, e) => (zh ? z : e);
    bar.className = 'gmd-top-bar goldy-shared-topbar';
    bar.replaceChildren();
    const mkBtn = (title, path, fn, cls) => {
      const b = el('button', undefined, 'gmd-icon-btn' + (cls ? ' ' + cls : ''));
      b.type = 'button';
      b.title = title;
      b.setAttribute('aria-label', title);
      b.innerHTML = svg(path, 16, 16);
      b.onclick = () => fn && fn(b);
      return b;
    };
    const backBtn = mkBtn(L('返回', 'Back'), '<path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', opts.onBack);
    const langCap = el('div', undefined, 'gmd-lang-capsule');
    langCap.setAttribute('role', 'switch');
    langCap.setAttribute('aria-label', L('中英文翻译切换', 'Toggle translation'));
    langCap.setAttribute('data-lang', opts.langOn ? 'zh' : 'en');
    langCap.innerHTML = '<div class="gmd-lang-thumb"></div><span class="gmd-l-zh">中</span><span class="gmd-l-en">A</span>';
    langCap.onclick = () => opts.onTranslate?.(langCap);

    const speakBtn = mkBtn(L('朗读', 'Read aloud'), '<path d="M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>', opts.onSpeak, 'gmd-speak-btn');
    const folderBtn = mkBtn(L('文件夹栏', 'Folders'), '<path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>', opts.onFolders, 'gmd-folder-toggle-btn is-open');
    const shareBtn = mkBtn(L('分享', 'Share'), '<path d="M12 4v11M8 8l4-4 4 4M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', opts.onShare);
    const themeBtn = mkBtn(L('色板设置', 'Palette'), '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-1.5-.5-2 1-1.5 2.5-1.5h1.5a4 4 0 0 0 4-4C21.5 6.8 17.2 3 12 3z" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="11" r="1.2" fill="currentColor"/><circle cx="11" cy="7.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/>', () => {
      if (opts.onPalette) opts.onPalette();
      else openSharedPaletteSheet(zh);
    });
    const replyBtn = mkBtn(L('一键回复', 'Reply'), '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', opts.onReply);
    const composeBtn = mkBtn(L('写新邮件', 'Compose'), '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', opts.onCompose);
    const fwdBtn = mkBtn(L('一键转发', 'Forward'), '<path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0-6 6v4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>', opts.onForward);
    bar.append(backBtn, langCap, speakBtn, folderBtn, shareBtn, themeBtn, replyBtn, composeBtn, fwdBtn);
  }

  function openSharedPaletteSheet(zh, trigger = document.activeElement) {
    if(document.querySelector('#mailDetail .gmd-modal-mask:not(.is-hidden)'))return;
    const existing = document.getElementById('goldySharedPaletteMask');
    if (existing) { if (existing.goldyClose) existing.goldyClose(false); else existing.remove(); }
    const mask = el('div', undefined, 'gmd-modal-mask');
    mask.id = 'goldySharedPaletteMask';
    mask.style.cssText = 'position:fixed;inset:0;z-index:1200;background:rgba(0,0,0,0.36);display:flex;align-items:flex-end;justify-content:center;';
    const sheet = el('div', undefined, 'gmd-sheet');
    sheet.style.cssText = 'width:100%;max-width:780px;background:var(--gmd-bg-app,#fcf7eb);color:var(--gmd-text,#1f1910);border-radius:18px 18px 0 0;padding:14px 16px calc(env(safe-area-inset-bottom,0px) + 18px);';
    const head = el('div', undefined, 'gmd-sheet-head');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;font-weight:700;';
    const closeB = el('button', zh ? '关闭' : 'Close');
    closeB.type = 'button';
    closeB.style.cssText = 'border:1px solid var(--gmd-border-soft,#d7c7a4);background:var(--gmd-card-bg,#fff);color:var(--gmd-btn-text,#1f1910);border-radius:8px;padding:4px 10px;';
    let release = null;
    const close = (restore=true) => {release?.(restore!==false);mask.remove();};
    mask.goldyClose=close;
    closeB.onclick = () => close();
    head.append(el('span', zh ? '色板设置' : 'Palette'), closeB);
    const grid = el('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;';
    for (const p of GOLDY_PALETTES) {
      const card = el('button');
      card.type = 'button';
      card.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 6px;border-radius:12px;border:1px solid var(--gmd-border-soft,#ddd);background:${p.secondary};color:${p.secondary === '#141418' ? '#f5efe3' : '#1f1910'};font-size:12px;font-weight:600;`;
      const dot = el('span');
      dot.style.cssText = `width:22px;height:22px;border-radius:50%;background:${p.primary};display:block;`;
      card.append(dot, el('span', p.name));
      card.onclick = () => {
        applyPalette(p.primary, p.secondary, p.grad2);
        syncTheme();
        close();
      };
      grid.append(card);
    }
    sheet.append(head, grid);
    mask.append(sheet);
    mask.onclick = e => { if (e.target === mask) close(); };
    document.body.append(mask);
    release=raiseSmallMailSheet(mask,sheet,close,trigger);
  }

  function renderUtilBar(bar, opts = {}) {
    const zh = opts.lang !== 'en';
    const L = (z, e) => (zh ? z : e);
    bar.className = 'gmd-util-bar goldy-shared-utilbar';
    bar.replaceChildren();
    const allBtn = el('button', undefined, 'gmd-strip-card is-fixed-edge');
    allBtn.type = 'button';
    allBtn.innerHTML = `${svg(ICON_PATHS.all, 14, 14)}<span class="gmd-card-label">${L('全部', 'All')}</span>`;
    allBtn.onclick = () => opts.onAll?.();

    const mid = el('div', undefined, 'gmd-middle-scroll');
    const order = loadJson(UTIL_ORDER_KEY, []);
    const items = DEFAULT_UTILS.slice();
    if (Array.isArray(order) && order.length) {
      items.sort((a, b) => {
        const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
        if (ia === -1 && ib === -1) return 0; if (ia === -1) return 1; if (ib === -1) return -1; return ia - ib;
      });
    }
    for (const u of items) {
      const c = el('button', undefined, 'gmd-strip-card');
      c.type = 'button';
      c.innerHTML = `${svg(ICON_PATHS[u.icon] || ICON_PATHS.star, 14, 14)}<span class="gmd-card-label">${zh ? u.zh : u.en}</span>`;
      c.onclick = () => opts.onAction?.(u.id, c);
      mid.append(c);
    }

    const addBtn = el('button', undefined, 'gmd-strip-card is-fixed-edge');
    addBtn.type = 'button';
    addBtn.innerHTML = `${svg(ICON_PATHS.plus, 14, 14)}<span class="gmd-card-label">${L('新增', 'Add')}</span>`;
    addBtn.onclick = () => opts.onAdd?.();
    bar.append(allBtn, mid, addBtn);
  }

  root.GoldyMailDetailUI = { render, renderFolderBar, renderTopBar, renderUtilBar, showLoading, clear, syncTheme, openPalette: openSharedPaletteSheet, setSharedPalette(primary,secondary,grad2){if(![primary,secondary,grad2].every(x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x)))return false;applyPalette(primary,secondary,grad2);syncTheme();return true} };
})(window);
