/* GoldyAi Mail — Optional Google Drive AppData Cache Sync (v20261222-2200)
 * Fixes from 2150 re-test:
 *  - Compares ACTUAL data timestamp (list.savedAt), NEVER exportedAt.
 *  - Checks existing cloud backup freshness BEFORE writing so older devices cannot overwrite newer cloud data.
 *  - Enforces per-scope concurrency lock and aborts immediately when account/scope changes mid-flight.
 *  - Only backs up explicitly account-scoped folders (never global unscoped legacy folders). */
(function (root) {
 'use strict';
 const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
 const CLIENT_KEY = 'goldy.mail.drive.clientId';
 let gsiPromise = null;
 let accessToken = '';
 const activeLocks = new Set();

 function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
 }

 function scopeKey(uid, provider, email) {
  return JSON.stringify([String(uid || '').trim(), String(provider || '').trim().toLowerCase(), normalizeEmail(email)]);
 }

 function dataSavedAt(list) {
  const n = Number(list?.savedAt ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
 }

 function assertActive(isStillActive) {
  if (typeof isStillActive === 'function' && !isStillActive()) {
   throw Object.assign(Error('account_switched'), { code: 'account_switched' });
  }
 }

 async function withScopeLock(scope, fn) {
  if (activeLocks.has(scope)) {
   throw Object.assign(Error('sync_in_progress'), { code: 'sync_in_progress' });
  }
  activeLocks.add(scope);
  try { return await fn(); }
  finally { activeLocks.delete(scope); }
 }

 async function scopeFileName(uid, provider, email) {
  const raw = scopeKey(uid, provider, email);
  let hex = '';
  if (root.crypto?.subtle?.digest) {
   const buf = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
   hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
  } else {
   let h = 2166136261;
   for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
   hex = (h >>> 0).toString(16).padStart(8, '0');
  }
  return `goldy-ai-mail-cache-v2-${hex}.json`;
 }

 function loadGIS() {
  if (root.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiPromise) return gsiPromise;
  gsiPromise = new Promise((resolve, reject) => {
   const s = document.createElement('script');
   s.src = 'https://accounts.google.com/gsi/client';
   s.async = true;
   s.onload = () => resolve();
   s.onerror = () => reject(Error('Google Identity script failed'));
   document.head.append(s);
  });
  return gsiPromise;
 }

 function getClientId(fallback) {
  try { return (localStorage.getItem(CLIENT_KEY) || fallback || '').trim(); }
  catch { return String(fallback || '').trim(); }
 }

 async function ensureToken(clientId) {
  if (!clientId) throw Error('missing_client_id');
  await loadGIS();
  return new Promise((resolve, reject) => {
   const tc = root.google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: DRIVE_SCOPE,
    callback: resp => {
     if (resp?.error) reject(Error(resp.error));
     else { accessToken = resp.access_token || ''; resolve(accessToken); }
    }
   });
   tc.requestAccessToken({ prompt: accessToken ? '' : 'consent' });
  });
 }

 async function findFileId(tok, fileName) {
  const q = encodeURIComponent(`name='${fileName}' and 'appDataFolder' in parents and trashed=false`);
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)`, {
   headers: { Authorization: 'Bearer ' + tok }
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(d?.error?.message || ('Drive HTTP ' + r.status));
  return d.files?.[0]?.id || '';
 }

 async function readRemoteJson(tok, fileId) {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
   headers: { Authorization: 'Bearer ' + tok }
  });
  if (!res.ok) throw Error('Drive download HTTP ' + res.status);
  return res.json();
 }

 function validateRestorePayload(data, expected) {
  if (!data || typeof data !== 'object') throw Error('invalid_backup');
  const normEmail = normalizeEmail(expected.email);
  const expectedScope = scopeKey(expected.uid, expected.provider, normEmail);
  if (
   String(data.ownerUid || '') !== String(expected.uid || '') ||
   String(data.provider || '').toLowerCase() !== String(expected.provider || '').toLowerCase() ||
   normalizeEmail(data.email) !== normEmail ||
   String(data.scope || '') !== expectedScope
  ) {
   throw Object.assign(Error('backup_owner_mismatch'), { code: 'backup_owner_mismatch' });
  }
  return true;
 }

 function filterScopedFolders(folders, scope) {
  if (!Array.isArray(folders)) return [];
  // NEVER write global unscoped legacy folders into an account-isolated cloud backup.
  return folders.filter(f => f && typeof f === 'object' && f.ownerScope === scope);
 }

 function checkBackupWriteAllowed(localList, remoteData, allowOverwriteNewer = false) {
  if (!remoteData || typeof remoteData !== 'object') return true;
  const localTime = dataSavedAt(localList);
  const remoteTime = dataSavedAt(remoteData.list);
  if (remoteTime > localTime && !allowOverwriteNewer) {
   throw Object.assign(Error('cloud_backup_newer_than_local'), {
    code: 'cloud_backup_newer_than_local',
    localSavedAt: localTime,
    remoteSavedAt: remoteTime
   });
  }
  return true;
 }

 async function applyRestorePayload(data, { uid, provider, email, cache, allowOlder = false, isStillActive }) {
  assertActive(isStillActive);
  validateRestorePayload(data, { uid, provider, email });
  const scope = scopeKey(uid, provider, email);
  return withScopeLock(scope, async () => {
   assertActive(isStillActive);
   const localList = await cache.getList(scope);
   assertActive(isStillActive);
   // Strictly compare ACTUAL data timestamp (list.savedAt), NEVER exportedAt.
   const localSavedAt = dataSavedAt(localList);
   const backupDataSavedAt = dataSavedAt(data.list);
   const isNewerOrEqual = !localSavedAt || (backupDataSavedAt > 0 && backupDataSavedAt >= localSavedAt);

   if (!isNewerOrEqual && !allowOlder) {
    throw Object.assign(Error('backup_older_than_local'), {
     code: 'backup_older_than_local',
     localSavedAt,
     backupSavedAt: backupDataSavedAt
    });
   }

   let restoredRows = 0;
   if (Array.isArray(data?.list?.rows)) {
    assertActive(isStillActive);
    await cache.setList(scope, data.list.rows, data.list.next || '', data.list.cursor || '', backupDataSavedAt || Date.now());
    restoredRows = data.list.rows.length;
   }
   let bodyCount = 0;
   if (Array.isArray(data?.bodies)) {
    for (const b of data.bodies) {
     assertActive(isStillActive);
     if (!b?.id || !b?.full) continue;
     const existing = await cache.getBody(scope, b.id);
     assertActive(isStillActive);
     if (!existing || allowOlder) {
      await cache.setBody(scope, b.id, b.full);
      bodyCount++;
     }
    }
   }
   return {
    folders: filterScopedFolders(data?.folders, scope),
    rows: restoredRows,
    bodies: bodyCount,
    backupSavedAt: backupDataSavedAt,
    skippedOlder: !isNewerOrEqual
   };
  });
 }

 async function backupSnapshot({ clientId, uid, provider, email, state, cache, allowOverwriteNewer = false, isStillActive }) {
  if (!uid || !provider || !email) throw Error('missing_account_scope');
  const normEmail = normalizeEmail(email);
  const scope = scopeKey(uid, provider, normEmail);
  assertActive(isStillActive);
  return withScopeLock(scope, async () => {
   const fileName = await scopeFileName(uid, provider, normEmail);
   assertActive(isStillActive);
   const tok = await ensureToken(clientId);
   assertActive(isStillActive);
   const list = await cache.getList(scope);
   assertActive(isStillActive);
   const fileId = await findFileId(tok, fileName);
   assertActive(isStillActive);
   if (fileId) {
    const existingRemote = await readRemoteJson(tok, fileId);
    assertActive(isStillActive);
    validateRestorePayload(existingRemote, { uid, provider, email });
    checkBackupWriteAllowed(list, existingRemote, allowOverwriteNewer);
   }
   const bodies = await cache.getAllBodies(scope, 100);
   assertActive(isStillActive);
   const safeFolders = filterScopedFolders(state?.folders, scope);
   const payload = JSON.stringify({
    schemaVersion: 3,
    version: '20261222-2200',
    exportedAt: Date.now(),
    ownerUid: String(uid),
    provider: String(provider).toLowerCase(),
    email: normEmail,
    scope,
    folders: safeFolders,
    list: list ? { ...list, savedAt: dataSavedAt(list) } : { rows: [], next: '', cursor: '', savedAt: 0 },
    bodies
   });
   const metadata = { name: fileName, ...(fileId ? {} : { parents: ['appDataFolder'] }) };
   const boundary = '-------goldy_drive_' + Date.now();
   const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${payload}\r\n--${boundary}--`;
   const url = fileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
   const res = await fetch(url, {
    method: fileId ? 'PATCH' : 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body
   });
   assertActive(isStillActive);
   if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw Error(d?.error?.message || ('Drive upload HTTP ' + res.status));
   }
   return {
    fileName,
    scope,
    savedAt: dataSavedAt(list),
    rows: Array.isArray(list?.rows) ? list.rows.length : 0,
    bodies: bodies.length,
    folders: safeFolders.length
   };
  });
 }

 async function restoreSnapshot({ clientId, uid, provider, email, cache, allowOlder = false, isStillActive }) {
  if (!uid || !provider || !email) throw Error('missing_account_scope');
  const fileName = await scopeFileName(uid, provider, email);
  assertActive(isStillActive);
  const tok = await ensureToken(clientId);
  assertActive(isStillActive);
  const fileId = await findFileId(tok, fileName);
  assertActive(isStillActive);
  if (!fileId) throw Error('no_backup');
  const data = await readRemoteJson(tok, fileId);
  assertActive(isStillActive);
  return applyRestorePayload(data, { uid, provider, email, cache, allowOlder, isStillActive });
 }

 const api = {
  CLIENT_KEY,
  scopeKey,
  dataSavedAt,
  scopeFileName,
  validateRestorePayload,
  filterScopedFolders,
  checkBackupWriteAllowed,
  applyRestorePayload,
  getClientId,
  backupSnapshot,
  restoreSnapshot
 };
 root.GoldyMailDriveCache = api;
 if (typeof module !== 'undefined') module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
