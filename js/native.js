// Android (Capacitor) integrations. In a normal browser every function here is a safe no-op.

export const isNative = !!globalThis.Capacitor?.isNativePlatform?.();

export function plugin(name) {
  const C = globalThis.Capacitor;
  if (!C) return null;
  return C.Plugins?.[name] || (C.registerPlugin ? C.registerPlugin(name) : null);
}

// Same interface as the browser Voice class (say / stop / busy / onIdle / onStart / pick / rate),
// backed by Android's own text-to-speech engine (the WebView has no speechSynthesis).
export class NativeVoice {
  constructor() {
    this.tts = plugin('TextToSpeech');
    this.synth = this.tts;          // truthy = voice output available
    this.queue = [];
    this.speaking = false;
    this.rate = 1;
    this.voiceIndex = undefined;

    this.onIdle = null;
    this.onStart = null;
    this.gen = 0;
    this.all = [];
    this.lang = 'en-US';
  }

  async load() {
    try {
      const r = await this.tts.getSupportedVoices();
      this.all = (r.voices || []).map((v, i) => ({ ...v, index: i }));
    } catch { this.all = []; }
    return this.list;
  }

  // voices for the language Ava speaks now
  get list() { const b = this.lang.slice(0, 2).toLowerCase(); return this.all.filter(v => String(v.lang || '').replace('_', '-').toLowerCase().split('-')[0] === b); }

  voices() { return this.list.map(v => ({ voiceURI: String(v.index), name: v.name || v.voiceURI, lang: v.lang })); }

  pick(uri) {
    const v = this.list.find(x => String(x.index) === String(uri)) ||
      this.list.find(x => String(x.lang).replace('_', '-').toLowerCase() === this.lang.toLowerCase() && !/network/i.test(x.voiceURI || '')) || this.list[0];
    this.voiceIndex = v?.index;
    return v;
  }

  get busy() { return this.speaking || this.queue.length > 0; }

  say(text, front = false) {
    if (!this.tts || !String(text).trim()) return;
    front ? this.queue.unshift(text) : this.queue.push(text);
    if (!this.speaking) this.next();
  }

  async next() {
    const text = this.queue.shift();
    if (!text) { this.speaking = false; this.onIdle?.(); return; }
    this.speaking = true;
    const g = this.gen;
    this.onStart?.(text);
    try {
      await this.tts.speak({ text, lang: this.lang, rate: this.rate, pitch: 1.0, volume: 1.0, category: 'playback',
        ...(this.voiceIndex != null ? { voice: this.voiceIndex } : {}) });
    } catch { /* interrupted or engine error */ }
    if (g !== this.gen) return;   // stop() was called meanwhile
    this.next();
  }

  stop() {
    this.gen++;
    this.queue = [];
    try { this.tts?.stop(); } catch {}
    if (this.speaking) { this.speaking = false; this.onIdle?.(); }
  }
}

// Daily reminder via Android notifications.
export async function setReminder(on, hhmm) {
  const LN = plugin('LocalNotifications');
  if (!LN) return 'unsupported';
  await LN.cancel({ notifications: [{ id: 1 }] }).catch(() => {});
  if (!on) return 'off';
  const perm = await LN.requestPermissions();
  if (perm.display !== 'granted') return 'denied';
  const [hour, minute] = hhmm.split(':').map(Number);
  await LN.schedule({ notifications: [{ id: 1, title: 'Time to practise with Ava', body: 'A few minutes today keeps your streak alive.',
    schedule: { on: { hour, minute }, allowWhileIdle: true }, smallIcon: 'ic_stat_ava' }] });
  return 'on';
}

// ---- app updates (no Play Store): the cloud build publishes "Ava English — … (build N)" as the latest release.
// A newer build, signed with the same key, installs OVER the old app: no uninstall, progress is kept.
export const REPO = 'Hasnain-Tariq-Siddique/ava-english';
export const APK_URL = `https://github.com/${REPO}/releases/download/apk-latest/Ava-English.apk`;

export async function installedBuild() {
  try { const info = await plugin('App')?.getInfo?.(); return info ? Number(info.build) || 0 : 0; } catch { return 0; }
}

export function buildFromRelease(release) {
  const m = String(release?.name || '').match(/build (\d+)/i);
  return m ? Number(m[1]) : 0;
}

export async function latestBuild(fetchImpl = globalThis.fetch) {
  const r = await fetchImpl(`https://api.github.com/repos/${REPO}/releases/tags/apk-latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`update check failed (${r.status})`);
  return buildFromRelease(await r.json());
}

// returns { installed, latest, available }
export async function checkUpdate() {
  const [installed, latest] = await Promise.all([installedBuild(), latestBuild()]);
  return { installed, latest, available: installed > 0 && latest > installed };
}

// opens the APK in the phone's browser → download → Android asks "Update this app?"
// (Capacitor hands any non-app URL to Android, which opens it in the browser / download manager.)
export function openUpdate() { location.href = APK_URL; }

export function onBack(handler) {
  const A = plugin('App');
  A?.addListener?.('backButton', handler);
}

export function exitApp() { plugin('App')?.minimizeApp?.(); }
