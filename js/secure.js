// App security:
// 1. The AI key is never written in plain text. On the phone it is encrypted by the Android Keystore
//    (AvaSecure native plugin). In a browser a non-extractable WebCrypto key in IndexedDB encrypts it.
// 2. App lock: a PIN (stored only as a slow PBKDF2 hash with a random salt), asked when the app opens
//    and when it comes back after a minute away. Wrong PINs make you wait longer and longer.
// 3. Private screen: no screenshots and a blank preview in recent apps.
import { isNative, plugin } from './native.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const native = () => (isNative ? plugin('AvaSecure') : null);

// ---------------------------------------------------------------- key vault
const WEB_SLOT = 'et_k';
function idbKey() {
  return new Promise((res, rej) => {
    const o = indexedDB.open('ava_secure', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('k');
    o.onerror = () => rej(o.error);
    o.onsuccess = () => {
      const db = o.result, get = db.transaction('k').objectStore('k').get('aes');
      get.onerror = () => rej(get.error);
      get.onsuccess = async () => {
        if (get.result) return res(get.result);
        const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        const put = db.transaction('k', 'readwrite').objectStore('k').put(k, 'aes');
        put.onsuccess = () => res(k); put.onerror = () => rej(put.error);
      };
    };
  });
}
export const vault = {
  async set(value, storage = localStorage) {
    const n = native();
    if (n) { await n.set({ value: value || '' }); return; }
    if (!value) { storage.removeItem(WEB_SLOT); return; }
    const k = await idbKey(), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(value));
    storage.setItem(WEB_SLOT, b64(iv) + ':' + b64(ct));
  },
  async get(storage = localStorage) {
    const n = native();
    if (n) return (await n.get())?.value || '';
    const p = storage.getItem(WEB_SLOT); if (!p) return '';
    const [iv, ct] = p.split(':');
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await idbKey(), unb64(ct)));
  },
};
// at start: move an old plain text key into the vault, then load the key into memory only
export async function loadKey(store) {
  const S = store.s.settings;
  try {
    if (S.apiKey && S.apiKey !== 'mock') { await vault.set(S.apiKey); S.keySealed = true; store.save(); return; }
    if (S.keySealed) S.apiKey = await vault.get();
  } catch { /* the vault could not be read: the learner adds the key again */ S.keySealed = false; S.apiKey = ''; store.save(); }
}
export async function saveKey(store, k) {
  store.s.settings.apiKey = k;
  try { await vault.set(k); store.s.settings.keySealed = !!k; } catch { store.s.settings.keySealed = false; throw new Error('Could not keep the key safe on this phone. Please try again.'); }
  store.save();
}
// a Groq key looks like gsk_ and a Google key like AIza, then letters and numbers; anything else is refused before it is sent anywhere
export const looksLikeKey = k => /^gsk_[A-Za-z0-9]{20,100}$/.test(k) || /^AIza[A-Za-z0-9_-]{30,60}$/.test(k);

// ---------------------------------------------------------------- PIN
export const PIN_ITER = 210000;
export async function hashPin(pin, salt, iter = PIN_ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: iter }, base, 256));
}
export async function makeLock(pin) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, iter: PIN_ITER, hash: await hashPin(pin, salt), len: pin.length, fails: 0, waitMs: 0, private: true };
}
export const validPin = p => /^\d{4,8}$/.test(p) && !/^(\d)\1+$/.test(p) && !['1234', '12345', '123456', '1234567', '12345678', '0123', '4321', '2580'].includes(p);
// wait after wrong PINs: none for the first 4, then 30 s, 1 min, 2 min... up to 30 min
export const waitAfter = fails => (fails < 5 ? 0 : Math.min(30 * 60e3, 30e3 * 2 ** (fails - 5)));
function same(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
// The wait counts only while Ava is open, on a clock the phone's time setting cannot move.
// Changing the date or time, or closing the app, never shortens it; a restart keeps the rest of the wait.
const RUN = new WeakMap();   // lock -> { at, left } for this run of the app
const mono = () => globalThis.performance?.now?.() ?? Date.now();
export function waitLeft(lock, now = mono()) {
  if (lock.until) { lock.waitMs = Math.min(30 * 60e3, Math.max(0, lock.until - Date.now())); delete lock.until; }   // older locks kept a clock time
  let r = RUN.get(lock);
  if (!r) { r = { at: now, left: lock.waitMs || 0 }; RUN.set(lock, r); }
  const left = Math.max(0, r.left - Math.max(0, now - r.at));
  lock.waitMs = left;   // saved with the app data
  return left;
}
export async function checkPin(lock, pin, now = mono()) {
  const w = waitLeft(lock, now);
  if (w > 0) return { ok: false, wait: w };
  const ok = same(await hashPin(pin, lock.salt, lock.iter || PIN_ITER), lock.hash);
  if (ok) { lock.fails = 0; lock.waitMs = 0; RUN.set(lock, { at: now, left: 0 }); return { ok: true }; }
  lock.fails = (lock.fails || 0) + 1;
  const ms = waitAfter(lock.fails); lock.waitMs = ms; RUN.set(lock, { at: now, left: ms });
  return { ok: false, wait: ms, left: Math.max(0, 5 - lock.fails) };
}

// fingerprint (or face): only on the phone; the PIN always stays as the backup way in
export async function bioStatus() { try { return (await native()?.bioStatus()) || { available: false }; } catch { return { available: false }; } }
export async function bioUnlock(title = 'Unlock Ava') { try { return (await native()?.bioUnlock({ title }))?.ok === true; } catch { return false; } }

export async function setPrivate(on) { try { await native()?.setPrivate({ on: !!on }); } catch {} }

// ---------------------------------------------------------------- lock screen
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const AWAY_MS = 60e3;
let shown = false, hiddenAt = 0;
const LOCK_SVG = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const DEL_SVG = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m16 9-5 6M11 9l5 6"/></svg>';
const BIO_SVG = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 11v3a8 8 0 0 1-1.5 4.7M8.5 13.5v.5a4 4 0 0 1-.8 2.4M15.5 13v1.5c0 1.5-.3 3-.9 4.3M6 9.5A6.5 6.5 0 0 1 18 11v2.5M4.5 15.5c.3-.8.5-1.6.5-2.5v-1a7 7 0 0 1 1.5-4.3M9 4.6A7 7 0 0 1 19 11"/></svg>';
// hero: a welcome block shown above the pad instead of the plain lock icon
// left: what fills the bottom left key: 'ok' (a button), 'bio' (fingerprint) or '' (empty)
function pinPad(title, sub, hero, left) {
  const leftKey = left === 'ok' ? '<button data-x="ok" class="padok">OK</button>' : left === 'bio' ? `<button data-x="bio" class="padbio" aria-label="Use fingerprint">${BIO_SVG}</button>` : '<span></span>';
  return `${hero || ''}<div class="lockbox">${hero ? '' : `<div class="lockic">${LOCK_SVG}</div>`}
    <h1 id="lt">${title}</h1><p class="muted" id="ls" aria-live="polite">${sub}</p><div class="dots" id="dots" aria-hidden="true"></div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}${leftKey}<button data-n="0">0</button><button data-x="del" aria-label="Delete">${DEL_SVG}</button></div></div>`;
}
// asks for a PIN on a full screen pad; onPin returns true to close, or a message to show
export function pinScreen({ title, sub, onPin, extra = '', onExtra, closable, hero, len, onBio }) {
  const el = document.createElement('div'); el.className = 'lockscr' + (hero ? ' welcome2' : ''); el.innerHTML = pinPad(title, sub, hero, len ? (onBio ? 'bio' : '') : 'ok') + extra + (closable ? '<button class="btn ghost" id="lcancel">Cancel</button>' : '');
  document.body.appendChild(el);
  let pin = '', busy = false;
  const dots = () => (el.querySelector('#dots').innerHTML = Array.from({ length: len || Math.max(4, pin.length) }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''));
  const msg = t => (el.querySelector('#ls').textContent = t);
  const submit = async () => {
    if (busy || pin.length < 4) return;
    busy = true; msg('Checking');
    const r = await onPin(pin); busy = false; pin = ''; dots();
    if (r === true) { el.remove(); return; }
    msg(r || 'Try again'); el.querySelector('.lockbox').classList.add('shake'); setTimeout(() => el.querySelector('.lockbox')?.classList.remove('shake'), 400);
  };
  // with a known PIN length the screen opens by itself on the last digit, like a phone lock
  el.querySelectorAll('[data-n]').forEach(b => (b.onclick = () => { if (busy) return; if (pin.length < (len || 8)) { pin += b.dataset.n; dots(); navigator.vibrate?.(8); if (len && pin.length === len) setTimeout(submit, 120); } }));
  el.querySelector('[data-x="del"]').onclick = () => { if (!busy) { pin = pin.slice(0, -1); dots(); } };
  el.querySelector('[data-x="ok"]')?.addEventListener('click', submit);
  el.querySelector('[data-x="bio"]')?.addEventListener('click', () => onBio(el));
  if (closable) el.querySelector('#lcancel').onclick = () => { el.remove(); closable(); };
  onExtra?.(el);
  dots();
  return el;
}
const fmt = ms => (ms >= 60e3 ? `${Math.ceil(ms / 60e3)} minutes` : `${Math.ceil(ms / 1e3)} seconds`);
// resolves when the PIN screen is gone (at once when it is not shown)
let locking = null;
export const whenUnlocked = () => (shown && locking) || Promise.resolve();

export function lockNow(store) {
  const L = store.s.settings.lock;
  if (!L?.hash || shown) return Promise.resolve();
  shown = true;
  return locking = new Promise(done => {
    const finish = el => { L.fails = 0; L.waitMs = 0; delete L.until; RUN.delete(L); store.save(); el.remove(); shown = false; done(); };
    const bio = async el => { if (await bioUnlock()) finish(el); };
    const name = (store.s.profile?.name || '').trim(), hr = new Date().getHours();
    const hi = hr < 5 ? 'Welcome back' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const streak = store.streak?.() || 0;
    const hero = `<div class="lockhero"><img class="lockapp" src="icons/icon.svg" alt="" width="76" height="76"><p class="lockbrand">Ava English</p>
      <h2 class="lockhi">${hi}${name ? `, ${esc(name)}` : ''}</h2><p class="locksub">${streak > 1 ? `${streak} day streak. Keep it going today.` : 'Ready for today’s English practice?'}</p></div>`;
    const bioKey = L.bio && L.len;
    pinScreen({ title: 'Enter your PIN', sub: L.bio ? 'Or use your fingerprint' : 'Your progress stays private on this phone', hero, len: L.len, onBio: bioKey ? bio : null,
      extra: `${L.bio && !bioKey ? '<button class="btn primary" id="usebio">Use fingerprint</button>' : ''}<button class="linkbtn lockforgot" id="forgot">Forgot PIN</button>`,
      onExtra: el => {
        el.querySelector('#forgot').onclick = () => forgot(store);
        el.querySelector('#usebio')?.addEventListener('click', () => bio(el));
        if (L.bio) setTimeout(() => bio(el), 300);   // the fingerprint prompt opens by itself
      },
      onPin: async pin => {
        const r = await checkPin(L, pin); store.save();
        if (r.ok) { if (!L.len) { L.len = pin.length; store.save(); } shown = false; done(); return true; }   // older locks learn the length for next time
        if (r.wait && r.left === undefined) return `Too many tries. Wait ${fmt(r.wait)}, then enter your PIN again.`;   // waiting: no PIN is checked
        if (r.wait) return `Wrong PIN. Wait ${fmt(r.wait)} and try again.`;
        return `Wrong PIN. ${r.left} tries before a wait.`;
      } });
  });
}
function forgot(store) {
  if (!confirm('Without the PIN the only way in is to erase everything in Ava on this phone: your progress, words, plans and key. Your exported backup files are not touched. Erase and start again?')) return;
  if (!confirm('This cannot be undone. Erase all Ava data now?')) return;
  vault.set('').catch(() => {}).finally(() => { localStorage.clear(); indexedDB.deleteDatabase?.('ava_secure'); location.reload(); });
}
// lock when the app opens and when it comes back after a minute away
export function watchLock(store) {
  const L = () => store.s.settings.lock;
  setPrivate(L()?.hash && L().private !== false);
  document.addEventListener('visibilitychange', () => {
    if (!L()?.hash) return;
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) lockNow(store);
  });
}
