// Everything is kept on the phone (localStorage). Nothing is sent anywhere except to the AI provider
// for transcription and replies. The API key is stored only here.

const KEY = 'et_v1';

export function today(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return today(d);
}

export const defaultState = () => ({
  version: 1,
  profile: { name: '', goalMin: 30, createdAt: today() },
  settings: { apiKey: '', chatModel: 'llama-3.3-70b-versatile', checkModel: 'llama-3.3-70b-versatile',
    sttModel: 'whisper-large-v3-turbo', voiceURI: '', rate: 1.0, pauseMs: 1100, headphones: false, theme: 'dark' },
  days: {},        // { 'YYYY-MM-DD': { speakS, answers, wpmSum, wpmN } }
  turns: [],       // last 300: { at, text, reply, wpm, mistakes:[ids] }
  mistakes: [],    // { id, at, original, correct, corrected, natural, category, explanation, source, repeatOk, practiceOk, due, step, fixed }
  drills: [],      // { at, kind, score, detail }
});

export class Store {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    let s = null;
    try { s = JSON.parse(storage.getItem(KEY) || 'null'); } catch { s = null; }
    this.s = s && s.version === 1 ? { ...defaultState(), ...s, settings: { ...defaultState().settings, ...s.settings } }
      : defaultState();
  }
  save() { this.storage.setItem(KEY, JSON.stringify(this.s)); }
  get ready() { return !!(this.s.profile.name && this.s.settings.apiKey); }

  day(d = today()) {
    return (this.s.days[d] ||= { speakS: 0, answers: 0, wpmSum: 0, wpmN: 0 });
  }

  addTurn({ text, reply, speakS = 0, wpm = null }) {
    const d = this.day();
    d.speakS += speakS;
    d.answers += 1;
    if (wpm && isFinite(wpm) && wpm > 0) { d.wpmSum += wpm; d.wpmN += 1; }
    const t = { id: Date.now() + Math.random(), at: new Date().toISOString(), text, reply, wpm, mistakes: [] };
    this.s.turns.push(t);
    if (this.s.turns.length > 300) this.s.turns.splice(0, this.s.turns.length - 300);
    this.save();
    return t;
  }

  addMistakes(turn, list) {
    for (const m of list) {
      const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      this.s.mistakes.push({ id, at: new Date().toISOString(), ...m, repeatOk: null, practiceOk: null,
        step: 0, due: addDays(today(), 1), fixed: false });
      if (turn) turn.mistakes.push(id);
    }
    this.save();
  }

  // spaced re-test: 1/3/7/14/30 days; a pass moves on, a fail starts again
  review(id, passed) {
    const m = this.s.mistakes.find(x => x.id === id);
    if (!m) return;
    const steps = [1, 3, 7, 14, 30];
    m.step = passed ? Math.min(m.step + 1, steps.length - 1) : 0;
    m.due = addDays(today(), steps[m.step]);
    if (passed && m.step >= 3) m.fixed = true;
    this.save();
  }

  dueMistakes(d = today()) {
    return this.s.mistakes.filter(m => !m.fixed && m.due <= d).slice(0, 15);
  }

  streak(d = today()) {
    const ok = x => (this.s.days[x]?.speakS || 0) >= 60;
    let cur = ok(d) ? d : addDays(d, -1), n = 0;
    while (ok(cur)) { n++; cur = addDays(cur, -1); }
    return n;
  }

  categoryCounts(days = 7) {
    const since = addDays(today(), -(days - 1));
    const c = {};
    for (const m of this.s.mistakes) if (!m.fixed && m.at.slice(0, 10) >= since) c[m.category] = (c[m.category] || 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }

  addDrill(kind, score, detail) {
    this.s.drills.push({ at: new Date().toISOString(), kind, score, detail });
    if (this.s.drills.length > 500) this.s.drills.shift();
    this.save();
  }

  exportJson() { return JSON.stringify({ ...this.s, settings: { ...this.s.settings, apiKey: '' } }, null, 1); }
  wipe() { this.s = defaultState(); this.save(); }
}
