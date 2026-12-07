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
    this.list = [];
    this.onIdle = null;
    this.onStart = null;
    this.gen = 0;
  }

  async load() {
    try {
      const r = await this.tts.getSupportedVoices();
      this.list = (r.voices || []).map((v, i) => ({ ...v, index: i })).filter(v => /^en/i.test(v.lang || ''));
    } catch { this.list = []; }
    return this.list;
  }

  voices() { return this.list.map(v => ({ voiceURI: String(v.index), name: v.name || v.voiceURI, lang: v.lang })); }

  pick(uri) {
    const v = this.list.find(x => String(x.index) === String(uri)) ||
      this.list.find(x => /en-US/i.test(x.lang) && !/network/i.test(x.voiceURI || '')) || this.list[0];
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
      await this.tts.speak({ text, lang: 'en-US', rate: this.rate, pitch: 1.0, volume: 1.0, category: 'playback',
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
  await LN.schedule({ notifications: [{ id: 1, title: 'Time to speak with Ava 🎙', body: 'A few minutes today keeps your streak alive.',
    schedule: { on: { hour, minute }, allowWhileIdle: true }, smallIcon: 'ic_stat_ava' }] });
  return 'on';
}

export function onBack(handler) {
  const A = plugin('App');
  A?.addListener?.('backButton', handler);
}

export function exitApp() { plugin('App')?.minimizeApp?.(); }
