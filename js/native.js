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
    this.quick = isNative ? plugin('AvaVoice') : null;   // keeps the voice loaded; the standard plugin is the backup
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

  how() { return { lang: this.lang, rate: this.rate, name: this.all.find(v => v.index === this.voiceIndex)?.voiceURI || '' }; }
  prepare() { this.quick?.prepare?.(this.how())?.catch?.(() => {}); }

  get busy() { return this.speaking || this.queue.length > 0; }

  say(text, front = false) {
    if (!this.tts || !String(text).trim()) return;
    front ? this.queue.unshift(text) : this.queue.push(text);
    if (!this.speaking && !this.held) this.next();
  }

  async next() {
    const text = this.queue.shift();
    if (!text) { this.speaking = false; this.onIdle?.(); return; }
    this.speaking = true; this.now = text;
    const g = this.gen;
    this.onStart?.(text);
    let said = false;
    if (this.quick?.speak) {
      let t; const late = new Promise(r => (t = setTimeout(r, 5000 + text.length * 160 / (this.rate || 1))));   // a phone that never says "finished" must not stop the talk
      try { await Promise.race([this.quick.speak({ text, ...this.how() }), late]); said = true; } catch { /* the standard plugin says it */ } finally { clearTimeout(t); }
    }
    if (g !== this.gen) return;
    if (!said) try {
      await this.tts.speak({ text, lang: this.lang, rate: this.rate, pitch: 1.0, volume: 1.0, category: 'playback',
        ...(this.voiceIndex != null ? { voice: this.voiceIndex } : {}) });
    } catch { /* interrupted or engine error */ }
    if (g !== this.gen) return;   // stop() was called meanwhile
    this.next();
  }

  // be quiet at once, but remember the sentence: resume() says it again and goes on
  hold() {
    if (this.held) return;
    this.held = true;
    if (!this.speaking) return;
    this.gen++; this.queue.unshift(this.now); this.speaking = false;
    try { this.quick?.stop?.()?.catch?.(() => {}); this.tts?.stop()?.catch?.(() => {}); } catch {}
  }
  resume() { this.held = false; if (!this.speaking && this.queue.length) this.next(); }

  stop() {
    this.held = false;
    this.gen++;
    this.queue = [];
    try { this.quick?.stop?.()?.catch?.(() => {}); this.tts?.stop()?.catch?.(() => {}); } catch {}
    if (this.speaking) { this.speaking = false; this.onIdle?.(); }
  }
}

// Daily reminder via Android notifications.
// Two weeks of dated reminders are planned ahead, each with its own message. A day that is already done gets none,
// so the learner is only reminded when it helps. Re-planned every time the app opens and after each talk.
const IDS = Array.from({ length: 15 }, (_, i) => ({ id: 100 + i }));
const LINES = [
  ['Time to talk with Ava', 'Five minutes of speaking today.'],
  ['Your English is waiting', 'One short talk keeps your progress going.'],
  ['Ava has a topic for you', '{topic}. Tap and start talking.'],
  ['Speak a little today', 'Speaking every day is how fluency grows.'],
  ['Quick practice', 'Say three sentences about your day.'],
];
export function reminderPlan({ hhmm = '20:00', now = new Date(), doneToday = false, streak = 0, name = '', topics = [], days = 127 } = {}) {
  const [hour, minute] = String(hhmm).split(':').map(Number);
  const out = [];
  for (let d = 0; d < 14; d++) {
    const at = new Date(now); at.setDate(now.getDate() + d); at.setHours(hour, minute, 0, 0);
    if (d === 0 && (doneToday || at <= now)) continue;
    if (!(days & (1 << at.getDay()))) continue;   // only on the days the learner chose (bit 0 is Sunday)
    const k = (at.getDate() + d) % LINES.length;
    let [title, body] = LINES[k];
    if (d === 0 && streak > 0) { title = `Keep your ${streak} day streak`; body = `${name ? name + ' ' : ''}one short talk today keeps it alive.`; }
    if (d >= 3) { title = 'Ava misses you'; body = 'Come back for five minutes.'; }
    body = body.replace('{topic}', topics[d % Math.max(1, topics.length)] || 'Today you can talk about anything');
    out.push({ id: 100 + d, title, body, schedule: { at, allowWhileIdle: true }, smallIcon: 'ic_stat_ava', extra: { go: 'talk' },
      isExactNotification: false });   // a reminder does not need an exact alarm: no "Alarms and reminders" permission screen
  }
  return out;
}
export async function setReminder(on, hhmm, info = {}) {
  const LN = plugin('LocalNotifications');
  if (!LN) return 'unsupported';
  await LN.cancel({ notifications: [{ id: 1 }, ...IDS] }).catch(() => {});
  if (!on) return 'off';
  let perm = await LN.checkPermissions().catch(() => ({ display: 'prompt' }));
  if (perm.display !== 'granted') perm = await LN.requestPermissions();
  if (perm.display !== 'granted') return 'denied';
  try { await LN.schedule({ notifications: reminderPlan({ hhmm, ...info }) }); }
  catch (e) { return /disabled|not enabled|permission/i.test(String(e?.message || e)) ? 'denied' : 'error'; }
  return 'on';
}
// ---- practice alarm: rings like the clock app, also when the phone is locked or silent (Android only)
export function alarmText({ streak = 0, name = '', topics = [] } = {}) {
  return { title: name ? `${name}, time to practise` : 'Time to practise',
    body: streak > 0 ? `Keep your ${streak} day streak. Speak with Ava for five minutes.` : topics[0] ? `Today's topic: ${topics[0]}. Speak with Ava for five minutes.` : 'Speak with Ava for five minutes.' };
}
// returns { state: 'on' | 'off' | 'denied' | 'unsupported', next (ms), fullScreen }
export async function setAlarm(on, hhmm, days = 127, info = {}) {
  const A = plugin('AvaAlarm');
  if (!A) return { state: 'unsupported' };
  const [hour, minute] = String(hhmm || '20:00').split(':').map(Number);
  if (on) {   // Android shows the alarm page through a notification
    const LN = plugin('LocalNotifications');
    let perm = await LN.checkPermissions().catch(() => ({ display: 'prompt' }));
    if (perm.display !== 'granted') perm = await LN.requestPermissions();
    if (perm.display !== 'granted') { await A.set({ on: false, hour, minute, days }).catch(() => {}); return { state: 'denied' }; }
  }
  const r = await A.set({ on, hour, minute, days, done: !!info.doneToday, ...alarmText(info) });
  return { state: on ? 'on' : 'off', next: r?.next || 0, fullScreen: r?.fullScreen !== false };
}
export const testAlarm = seconds => plugin('AvaAlarm').test({ seconds });
export const alarmScreenSettings = () => plugin('AvaAlarm').fullScreenSettings();
// was Start tapped on the alarm? True once.
export async function takeAlarmStart() { try { return !!(await plugin('AvaAlarm')?.takeStart?.())?.go; } catch { return false; } }

// a tap on a reminder opens a talk
// a test notification in a few seconds, so the learner sees that reminders work
export async function testReminder() {
  const LN = plugin('LocalNotifications');
  if (!LN) return 'unsupported';
  let perm = await LN.checkPermissions().catch(() => ({ display: 'prompt' }));
  if (perm.display !== 'granted') perm = await LN.requestPermissions();
  if (perm.display !== 'granted') return 'denied';
  try {
    await LN.schedule({ notifications: [{ id: 99, title: 'Reminders are on', body: 'Ava will remind you to practise every day.', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true }, smallIcon: 'ic_stat_ava', isExactNotification: false }] });
    return 'on';
  } catch { return 'error'; }
}
export function onReminderTap(fn) {
  plugin('LocalNotifications')?.addListener?.('localNotificationActionPerformed', e => { if (e?.notification?.extra?.go === 'talk') fn(); });
}

// ---- app updates (no Play Store): the code is private, so the APK alone is in a public repo (scripts/publish-apk.sh). It publishes "Ava English — … (build N)" as the latest release.
// A newer build, signed with the same key, installs OVER the old app: no uninstall, progress is kept.
export const REPO = 'Hasnain-Tariq-Siddique/ava-english-app';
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

// In-app update: Ava downloads the new APK itself and opens Android's "Update this app?" screen.
// onProgress(pct) while it downloads. Returns 'opened', 'permission' (the learner must allow Ava to
// install updates once, then tap Update again) or 'browser' (older app without the native part).
let upHandle = null;
export async function openUpdate(onProgress, { reuse = false } = {}) {
  const U = isNative ? plugin('AvaUpdate') : null;
  if (U?.install) {
    try {
      upHandle?.remove?.(); upHandle = await U.addListener?.('progress', e => onProgress?.(e.pct));
      const r = await U.install({ url: APK_URL, reuse });
      return r?.needsPermission ? 'permission' : 'opened';
    } catch (e) {
      if (!/not implemented|not available|unimplemented/i.test(String(e?.message || e))) throw e;
    } finally { upHandle?.remove?.(); upHandle = null; }
  }
  try { await U?.openUrl?.({ url: APK_URL }); if (U?.openUrl) return 'browser'; } catch {}
  window.open(APK_URL, '_system') || (location.href = APK_URL);
  return 'browser';
}

export function onBack(handler) {
  const A = plugin('App');
  A?.addListener?.('backButton', handler);
}

// the phone's top and bottom bars in Ava's own colours
export function screenBars(dark) { try { plugin('SystemBars')?.setStyle?.({ style: dark ? 'DARK' : 'LIGHT' })?.catch?.(() => {}); plugin('AvaScreen')?.bars?.({ dark })?.catch?.(() => {}); } catch { /* older app */ } }

export function exitApp() { plugin('App')?.minimizeApp?.(); }

// open a web link outside the app (WhatsApp, GitHub); in the browser a new tab
export async function openLink(url) {
  if (!/^https:\/\//.test(url)) return;
  const U = plugin('AvaUpdate');
  try { if (U?.openUrl) { await U.openUrl({ url }); return; } } catch {}
  window.open(url, '_blank', 'noopener');
}
