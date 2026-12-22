/* GoldyAi Mail — Read-Aloud Voice Module (GA-AUDIO compliant)
 * v20261223-0652
 * Reuses Goldy Apps shared audio cache ('wordmatch-microsoft-bilingual-v9') & Microsoft Neural TTS service.
 * Uses SHA-256 content-hashed cache keys (cross-account dedup, NO plain-text email URLs in cache keys).
 * Attaches Goldy Account Bearer token when authenticated. */
(function (root) {
  'use strict';

  const getTtsEndpoint = () => {
    const ep = String(root.GoldyAudio?.ttsEndpoint || '').trim();
    if (!ep) {
      throw Object.assign(Error('统一私有语音接口尚未接通，已停止请求并禁止回退至公共接口。'), { code: 'tts_endpoint_unconfigured', networkRequests: 0 });
    }
    return ep;
  };
  const SHARED_CACHE_NAME = 'wordmatch-microsoft-bilingual-v9';
  const deadline = (p, ms, message) => {
    let t;
    return Promise.race([
      p,
      new Promise((_, reject) => { t = setTimeout(() => reject(Error(message)), ms); })
    ]).finally(() => clearTimeout(t));
  };

  function detectLocale(text) {
    return /[\u3400-\u9fff]/.test(String(text || '')) ? 'zh-CN' : 'en-GB';
  }

  function voiceFor(locale) {
    let actor = 'jack_angel';
    try {
      const c = root.WMCompanions?.read?.() || JSON.parse(localStorage.getItem('wm-companions-v39') || '{}');
      actor = c.slots?.[0] || actor;
    } catch {}
    const male = ['jack_angel', 'golden_staff_angel', 'cal_angel'].includes(actor);
    return String(locale).startsWith('zh')
      ? (male ? 'zh-CN-YunxiNeural' : 'zh-CN-XiaoxiaoNeural')
      : (male ? 'en-GB-RyanNeural' : 'en-GB-SoniaNeural');
  }

  function cleanText(raw) {
    return String(raw || '')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/[ \t\r]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function splitChunks(raw, maxLen = 600) {
    const cleaned = cleanText(raw);
    if (!cleaned) return [];
    const chunks = [];
    // Split on sentence boundaries first, preserving every character
    const parts = cleaned.split(/(?<=[。！？.!?\n])/);
    let buf = '';
    for (const part of parts) {
      if (!part) continue;
      if ((buf + part).length <= maxLen) {
        buf += part;
      } else {
        if (buf.trim()) chunks.push(buf.trim());
        if (part.length <= maxLen) {
          buf = part;
        } else {
          // Hard split oversized single sentence with zero loss
          for (let i = 0; i < part.length; i += maxLen) {
            const slice = part.slice(i, i + maxLen).trim();
            if (slice) chunks.push(slice);
          }
          buf = '';
        }
      }
    }
    if (buf.trim()) chunks.push(buf.trim());
    return chunks;
  }

  async function hashKey(input) {
    const str = String(input || '');
    if (root.crypto?.subtle?.digest && typeof TextEncoder !== 'undefined') {
      const buf = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Deterministic non-reversible fallback hash if SubtleCrypto unavailable
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 2246822507) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  async function getAuthHeaders() {
    const account = await root.GoldyAccount?.whenReady?.();
    const user = account?.ready ? account.user : null;
    if (!user?.emailVerified || typeof user.getIdToken !== 'function') {
      throw Object.assign(Error('请先登录并验证 Goldy Account 后再使用统一语音朗读。'), { code: 'auth_required', networkRequests: 0 });
    }
    const token = await user.getIdToken();
    if (!token) {
      throw Object.assign(Error('未能获取统一账号登录凭证，已阻止未鉴权语音请求。'), { code: 'auth_required', networkRequests: 0 });
    }
    return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token };
  }

  class MailVoicePlayer {
    constructor() {
      this.audio = typeof Audio !== 'undefined' ? new Audio() : null;
      if (this.audio) {
        this.audio.volume = 1;
        this.audio.muted = false;
      }
      this.token = 0;
      this.controller = null;
      this.repeatAudio = new Map();
      this.audioJobs = new Map();
      this.url = null;
      this.playing = false;
      this.onChange = null;
    }

    setState(playing, stateLabel) {
      this.playing = Boolean(playing);
      if (typeof this.onChange === 'function') {
        try { this.onChange(this.playing, stateLabel || ''); } catch {}
      }
    }

    stop() {
      this.token++;
      this.controller?.abort();
      this.controller = null;
      if (this.audio) {
        try { this.audio.pause(); this.audio.currentTime = 0; } catch {}
      }
      if (this.url) {
        try { URL.revokeObjectURL(this.url); } catch {}
        this.url = null;
      }
      this.setState(false, 'stopped');
    }

    async audioKey(text, locale) {
      const voice = voiceFor(locale);
      const digest = await hashKey(`${voice}\n${locale}\n${text}`);
      const base = (typeof location !== 'undefined' && location.href) ? location.href : 'https://goldy-apps.github.io/';
      // GA-AUDIO: cross-account deduped hash key, zero plain-text content in URL
      return { voice, digest, key: new URL(`./__ga_audio_v1__/${voice}/${digest}`, base).href };
    }

    remember(key, blob) {
      this.repeatAudio.delete(key);
      this.repeatAudio.set(key, blob);
      while (this.repeatAudio.size > 16) {
        this.repeatAudio.delete(this.repeatAudio.keys().next().value);
      }
    }

    async fetchAudio(text, locale, signal) {
      // ALWAYS verify identity FIRST (before reading memory cache or Cache API!)
      const headers = await getAuthHeaders();
      const check = () => { if (signal.aborted) throw new DOMException('Stopped', 'AbortError'); };
      check();
      const { voice, digest, key } = await this.audioKey(text, locale);
      const cached = this.repeatAudio.get(key);
      if (cached) return cached;
      let cache, blob;
      try {
        cache = await deadline(caches.open(SHARED_CACHE_NAME), 350, 'Cache timeout');
        const hit = await deadline(cache.match(key), 350, 'Cache timeout');
        if (hit) blob = await deadline(hit.blob(), 600, 'Cache read timeout');
      } catch {}
      check();
      if (!blob) {
        const endpoint = getTtsEndpoint();
        for (let attempt = 0; attempt < 2; attempt++) {
          check();
          const child = new AbortController();
          const abort = () => child.abort();
          signal.addEventListener('abort', abort, { once: true });
          if (signal.aborted) abort();
          const timer = setTimeout(abort, attempt ? 12000 : 22000);
          try {
            const res = await fetch(endpoint, {
              method: 'POST',
              headers,
              body: JSON.stringify({ text, locale, voice, contentHash: digest, lookupOnly: false }),
              signal: child.signal
            });
            if (!res.ok) {
              const e = Error('云端读音暂不可用 HTTP ' + res.status);
              e.status = res.status;
              throw e;
            }
            const actual = res.headers.get('X-Microsoft-Voice');
            if (actual && actual !== voice) {
              throw Error('语音服务尚未确认所选音色');
            }
            blob = await res.blob();
            if (!blob.size || !blob.type.startsWith('audio/')) {
              throw Error('音频数据无效');
            }
            break;
          } catch (e) {
            check();
            if (attempt || !(e.status === 502 || e.status === 503 || e.status === 504 || e.name === 'TypeError' || e.name === 'AbortError')) {
              throw e;
            }
            await new Promise(r => setTimeout(r, 350));
          } finally {
            clearTimeout(timer);
            signal.removeEventListener('abort', abort);
          }
        }
        if (cache) void cache.put(key, new Response(blob)).catch(() => {});
      }
      check();
      this.remember(key, blob);
      return blob;
    }

    async getAudio(text, locale, signal) {
      await getAuthHeaders();
      const { key } = await this.audioKey(text, locale);
      if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
      const ready = this.repeatAudio.get(key);
      if (ready) return ready;
      let job = this.audioJobs.get(key);
      if (!job) {
        const controller = new AbortController();
        const promise = this.fetchAudio(text, locale, controller.signal).finally(() => this.audioJobs.delete(key));
        job = { promise, controller };
        this.audioJobs.set(key, job);
      }
      let abort;
      try {
        return await Promise.race([
          job.promise,
          new Promise((_, reject) => {
            abort = () => reject(new DOMException('Stopped', 'AbortError'));
            signal.addEventListener('abort', abort, { once: true });
            if (signal.aborted) abort();
          })
        ]);
      } finally {
        signal.removeEventListener('abort', abort);
      }
    }

    playBlob(blob, rate, token) {
      return new Promise((resolve, reject) => {
        if (!this.audio) { reject(Error('Audio unavailable')); return; }
        if (this.url) { try { URL.revokeObjectURL(this.url); } catch {} this.url = null; }
        this.url = URL.createObjectURL(blob);
        this.audio.src = this.url;
        this.audio.playbackRate = Number(rate) || 1;
        this.audio.onended = () => resolve(true);
        this.audio.onerror = () => reject(Error('音频播放失败'));
        Promise.resolve(this.audio.play()).catch(reject);
      });
    }

    async toggle(rawText, opts = {}) {
      if (this.playing) {
        this.stop();
        return false;
      }
      const chunks = splitChunks(rawText, opts.maxChunkLen || 600);
      if (!chunks.length) return false;
      this.onChange = opts.onChange || null;
      this.stop();
      const token = ++this.token;
      this.controller = new AbortController();
      const signal = this.controller.signal;
      this.setState(true, 'loading');
      try {
        try {
          if (navigator.audioSession) navigator.audioSession.type = 'playback';
        } catch {}
        for (let i = 0; i < chunks.length; i++) {
          if (token !== this.token || signal.aborted) return false;
          const chunk = chunks[i];
          const locale = opts.locale || detectLocale(chunk);
          const blob = await this.getAudio(chunk, locale, signal);
          if (token !== this.token || signal.aborted) return false;
          // Silently pre-warm the next chunk while playing the current one
          if (i + 1 < chunks.length) {
            const nextChunk = chunks[i + 1];
            const nextLocale = opts.locale || detectLocale(nextChunk);
            void this.getAudio(nextChunk, nextLocale, signal).catch(() => {});
          }
          this.setState(true, 'playing');
          await this.playBlob(blob, opts.rate, token);
        }
        if (token === this.token) this.stop();
        return true;
      } catch (err) {
        if (token === this.token) this.stop();
        if (err && err.name !== 'AbortError') throw err;
        return false;
      }
    }
  }

  const shared = new MailVoicePlayer();
  root.GoldyMailVoice = {
    player: shared,
    SHARED_CACHE_NAME,
    detectLocale,
    voiceFor,
    cleanText,
    splitChunks,
    hashKey,
    toggle: (text, opts) => shared.toggle(text, opts),
    stop: () => shared.stop(),
    isPlaying: () => shared.playing
  };
})(typeof window === 'undefined' ? globalThis : window);
