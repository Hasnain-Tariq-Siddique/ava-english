// Everything is kept on the phone (localStorage). Nothing is sent anywhere except to the AI provider
// for transcription and replies. The API key is stored only here.

import { saidWord } from './check.js';

const KEY = 'et_v1';

export function today(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

// the learner's own calendar day of a saved time. Times are saved in UTC, so in Pakistan the first 10 letters
// give yesterday until 5 in the morning.
export function dayOf(at) {
  const t = String(at || '');
  if (/^\d{4}-\d\d-\d\d$/.test(t)) return t;
  const d = new Date(t);
  return isNaN(d) ? '' : today(d);
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return today(d);
}

// Text that comes from outside (a backup file, an AI answer) can never become part of a page: no tags, no odd names, no endless nesting
export function cleanData(v, depth = 0) {
  if (typeof v === 'string') return v.replace(/</g, '‹').replace(/>/g, '›');
  if (!v || typeof v !== 'object') return v;
  if (depth > 12) return null;
  if (Array.isArray(v)) return v.map(x => cleanData(x, depth + 1));
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!/^(__proto__|constructor|prototype)$/.test(k)) out[k.replace(/[<>"'`&]/g, '')] = cleanData(x, depth + 1);
  return out;
}

const PLAN_FIELDS = { path: 'obj', roadmaps: 'arr', rmProgress: 'obj', rmPlans: 'obj', rmLessons: 'obj', rmExtra: 'obj', rmActive: 'str',
  recentTopics: 'arr', listen: 'obj', career: 'obj', phrases: 'obj', myAnswers: 'obj', fieldWords: 'obj', appDraft: 'obj' };

export const defaultState = () => ({
  version: 1,
  profile: { name: '', goalMin: 30, createdAt: today() },
  // models: chosen automatically from what the user's key can use ({ chat, check, stt })
  settings: { apiKey: '', models: {}, voiceURI: '', rate: 1.0, pauseMs: 1500, headphones: false, theme: 'dark' },
  days: {},        // { 'YYYY-MM-DD': { speakS, answers, wpmSum, wpmN } }
  turns: [],       // last 300: { at, text, reply, wpm, mistakes:[ids] }
  mistakes: [],    // { id, at, original, correct, corrected, natural, category, explanation, source, repeatOk, practiceOk, due, step, fixed }
  drills: [],      // { at, kind, score, detail }
  sprintStart: '', // first day of the 60-day fluency sprint
  lessons: {},     // { topicId: { at, score, done } }
  vocab: {},       // { id: { kind:'word'|'chunk', added:'YYYY-MM-DD', used:0, step, due } }
  daily: {},       // { 'YYYY-MM-DD': { words:[ids], chunks:[ids] } }
  ratings: [],     // { at, moment:'before'|'after', nervous, confident }
  assessments: [], // { at, kind:'placement'|'ielts', result }
  benchmarks: [],  // { at, day, promptId, text, metrics }
  memory: [],      // short facts the learner shared (job, plans…) so Ava can personalise talks
  sessions: [],    // session reports { at, minutes, answers, fixes, lines, … }
  xp: 0,
  badges: {},      // { badgeId: 'YYYY-MM-DD' }
  customScenarios: [],
  homework: {},    // { 'YYYY-MM-DD': [{ id, type, title, detail, status: pending|done|missed, result }] }
  writing: [],     // IELTS writing attempts
  program: { start: '', completed: 0, days: {}, cando: {} },  // 12-week plan progress
  lastBackup: '',
  lastExport: '',     // the day the learner last saved a backup file themselves
  backupSnooze: '',
});

export class Store {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    let s = null;
    try { s = JSON.parse(storage.getItem(KEY) || 'null'); } catch { s = null; }
    this.s = s && s.version === 1 ? { ...defaultState(), ...s, settings: { ...defaultState().settings, ...s.settings } }
      : defaultState();
    // older builds saved 'speak' as the default: repeating each correction 3 times is the default now
    const st = this.s.settings;
    if (!st.fixV2) { if (st.fixMode !== 'show') st.fixMode = 'repeat'; st.fixV2 = true; }
  }
  // a key kept in the vault is never written here in plain text
  save() {
    const write = () => { const s = this.s.settings.keySealed ? { ...this.s, settings: { ...this.s.settings, apiKey: '' } } : this.s; this.storage.setItem(KEY, JSON.stringify(s)); };
    try { return write(); }
    catch (e) {
      // the phone gives an app limited space: when it is full, the word for word text of the oldest talks goes first.
      // Scores, mistakes and progress always stay, and the talk that is open now is never touched.
      const old = (this.s.sessions || []).slice(0, -5).filter(x => x.lines?.length);
      while (old.length) { for (const x of old.splice(0, 10)) x.lines = []; try { return write(); } catch { /* still full: free some more */ } }
      throw e;
    }
  }
  get ready() { return !!(this.s.profile.name && (this.s.settings.apiKey || this.s.profile.skipKey)); }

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
      this.s.mistakes.push({ id, at: new Date().toISOString(), lang: this.lang, ...m, repeatOk: null, practiceOk: null,
        step: 0, due: addDays(today(), 1), fixed: false });
      if (turn) turn.mistakes.push(id);
    }
    this.save();
  }

  // spaced re-test: 1/3/7/14/30 days; a pass moves on, a fail starts again
  // null means it could not be checked (no internet, or skipped): nothing is lost, it comes back tomorrow
  review(id, passed) {
    const m = this.s.mistakes.find(x => x.id === id);
    if (!m) return;
    if (passed === null) { m.due = addDays(today(), 1); return this.save(); }
    const steps = [1, 3, 7, 14, 30];
    m.step = passed ? Math.min(m.step + 1, steps.length - 1) : 0;
    m.due = addDays(today(), steps[m.step]);
    if (passed && m.step >= 3) m.fixed = true;
    this.save();
  }

  get lang() { return this.s.profile.lang || 'en'; }
  mine(m) { return (m.lang || 'en') === this.lang; }   // mistakes of the language being practised now

  dueMistakes(d = today()) {
    return this.s.mistakes.filter(m => !m.fixed && m.due <= d && this.mine(m)).slice(0, 15);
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
    for (const m of this.s.mistakes) if (!m.fixed && dayOf(m.at) >= since && this.mine(m)) c[m.category] = (c[m.category] || 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }

  addDrill(kind, score, detail) {
    this.s.drills.push({ at: new Date().toISOString(), kind, score, detail });
    if (this.s.drills.length > 500) this.s.drills.shift();
    this.save();
  }

  sprintDay(d = today()) {
    if (!this.s.sprintStart) { this.s.sprintStart = d; this.save(); }
    return Math.round((new Date(d + 'T12:00:00') - new Date(this.s.sprintStart + 'T12:00:00')) / 864e5) + 1;
  }

  // the same new items all day; never repeats an item already introduced
  pickDaily(kind, pool, n, level = 'B1', d = today()) {
    const day = (this.s.daily[d] ||= { words: [], chunks: [] });
    const key = kind === 'word' ? 'words' : 'chunks';
    if (day[key].length >= n) return day[key].slice(0, n).map(id => pool.find(p => p.id === id)).filter(Boolean);
    const L = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], max = L.indexOf(level) + 1;
    const fresh = pool.filter(p => !this.s.vocab[p.id] && L.indexOf(p.level || 'A2') <= max)
      .sort((a, b) => L.indexOf(a.level || 'A2') - L.indexOf(b.level || 'A2') || a.id.localeCompare(b.id));
    for (const p of fresh.slice(0, n - day[key].length)) {
      this.s.vocab[p.id] = { kind, added: d, used: 0, step: 0, due: addDays(d, 1) };
      day[key].push(p.id);
    }
    this.save();
    return day[key].map(id => pool.find(p => p.id === id)).filter(Boolean);
  }

  markUsed(text, pool) {
    const hit = [];
    for (const [id, v] of Object.entries(this.s.vocab)) {
      const item = pool.find(p => p.id === id);
      if (!item) continue;
      if (saidWord(item.word || item.text, text)) { v.used++; hit.push(item.word || item.text); }
    }
    if (hit.length) this.save();
    return hit;
  }

  level() {
    if (this.lang !== 'en') return (this.s.profile.langLevels || {})[this.lang] || 'A1';
    const a = [...this.s.assessments].reverse().find(x => ['placement', 'levelup', 'manual'].includes(x.kind));   // the latest of: placement test, a passed level-up test, a level set by hand
    return a?.result?.cefr || this.s.profile.startLevel || 'B1';
  }

  weekly(d = today()) {
    const sum = (from, to) => {
      let s = 0, ans = 0, ws = 0, wn = 0;
      for (let k = from; k <= to; k++) { const x = this.s.days[addDays(d, -k)]; if (x) { s += x.speakS; ans += x.answers; ws += x.wpmSum; wn += x.wpmN; } }
      return { min: s / 60, answers: ans, wpm: wn ? ws / wn : null };
    };
    const inRange = (m, from, to) => dayOf(m.at) >= addDays(d, -to) && dayOf(m.at) <= addDays(d, -from);
    const cats = (from, to) => { const c = {}; for (const m of this.s.mistakes) if (inRange(m, from, to)) c[m.category] = (c[m.category] || 0) + 1; return c; };
    return { thisWeek: { ...sum(0, 6), cats: cats(0, 6) }, lastWeek: { ...sum(7, 13), cats: cats(7, 13) } };
  }

  importJson(text) {
    if (typeof text !== 'string' || text.length > 8e6) throw new Error('This file is too large to be an Ava backup.');
    let j;
    try { j = cleanData(JSON.parse(text)); } catch { throw new Error('This is not an Ava backup file.'); }
    const obj = v => v && typeof v === 'object' && !Array.isArray(v);
    if (!obj(j) || j.version !== 1 || !obj(j.profile)) throw new Error('This is not an Ava backup file.');
    // keep only known fields with the right shape; never take a key or model list from a file
    const d = defaultState(), clean = {};
    for (const [k, v] of Object.entries(d)) {
      if (!(k in j)) continue;
      if (Array.isArray(v) ? Array.isArray(j[k]) : obj(v) ? obj(j[k]) : typeof j[k] === typeof v) clean[k] = j[k];
    }
    // plans, their progress and the phrase deck are added on first use, so they are not in the default state
    for (const [k, t] of Object.entries(PLAN_FIELDS)) {
      const v = j[k];
      if (t === 'obj' ? obj(v) : t === 'arr' ? Array.isArray(v) : typeof v === 'string' && v.length < 200) clean[k] = v;
    }
    const set = obj(j.settings) ? j.settings : {};
    const safe = { rate: +set.rate || 1, pauseMs: +set.pauseMs || 1500, headphones: !!set.headphones, bargeIn: set.bargeIn !== false, theme: ['light', 'dark', 'auto'].includes(set.theme) ? set.theme : 'dark',
      voiceURI: String(set.voiceURI || ''), mode: String(set.mode || 'partner'), fixMode: ['repeat', 'speak', 'show'].includes(set.fixMode) ? set.fixMode : 'repeat', fixV2: true, nv1: true, reminderStyle: set.reminderStyle === 'alarm' ? 'alarm' : 'note', reminderDays: Number.isInteger(set.reminderDays) && set.reminderDays > 0 && set.reminderDays < 128 ? set.reminderDays : 127, reminder: !!set.reminder, reminderTime: /^\d\d:\d\d$/.test(set.reminderTime) ? set.reminderTime : '20:00' };
    // profile: plain values only, short strings, no HTML
    const prof = {};
    for (const [k, v] of Object.entries(j.profile).slice(0, 80)) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k)) continue;
      if (typeof v === 'string') prof[k] = v.replace(/[<>‹›]/g, '').slice(0, 4000);
      else if (typeof v === 'number' && Number.isFinite(v) || typeof v === 'boolean') prof[k] = v;
      else if (obj(v) && k === 'situation') prof[k] = JSON.parse(JSON.stringify(v));
    }
    this.s = { ...d, ...clean, version: 1, profile: { ...d.profile, ...prof }, settings: { ...this.s.settings, ...safe } };
    this.save();
  }

  exportJson() { const { lock, keySealed, ...set } = this.s.settings; return JSON.stringify({ ...this.s, settings: { ...set, apiKey: '' } }, null, 1); }
  wipe() { this.s = defaultState(); this.save(); }
}
