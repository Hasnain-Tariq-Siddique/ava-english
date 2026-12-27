import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store, today, addDays } from '../js/store.js';
import { addPhrases, duePhrases, reviewPhrase, saidRight, chunks, asPhrase, showMeaning, phraseStats } from '../js/phrases.js';
import { builtIn, packLesson } from '../js/roadmap.js';
import { PRO_PACK } from '../js/propack.js';

const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => (m[k] = v) }; };

test('every Professional English step has its own lesson: 3 ideas, 6 phrases with Roman Urdu meaning, a model answer', () => {
  const rm = builtIn('pro');
  assert.equal(PRO_PACK.length, rm.stages.length);
  for (const s of rm.stages) {
    assert.equal(s.know.length, 3); assert.equal(s.phrases.length, 6); assert.ok(s.model.split(' ').length >= 40);
    for (const p of s.phrases) { assert.ok(p.text && p.meaning); assert.doesNotMatch(p.text + p.meaning, /[&\/·]/); }
    const L = packLesson(s);
    assert.equal(L.phrases[0].text, s.phrases[0].text);
    assert.ok(!L.phrases.some(p => /trade off/i.test(p.text)), 'work phrases, not interview phrases');
    assert.equal(L.check, s.topics[0].q);
  }
  // other plans keep their shape
  assert.equal(builtIn('daily').stages[0].phrases, undefined);
});

test('phrase deck: added once, due tomorrow, spaced 1 3 7 14 30, a miss starts again', () => {
  const s = {}, d = '2026-12-15';
  assert.equal(addPhrases(s, [{ text: 'How was your weekend?', meaning: 'x' }, 'How was your weekend', 'Thank you for the feedback.'], { rm: 'pro', stage: 's1' }, d), 2);
  assert.equal(duePhrases(s, d).length, 0);
  const due = duePhrases(s, addDays(d, 1));
  assert.equal(due.length, 2);
  const k = due[0].key;
  reviewPhrase(s, k, true, addDays(d, 1)); assert.equal(s.phrases[k].due, addDays(d, 4));
  reviewPhrase(s, k, true, addDays(d, 4)); assert.equal(s.phrases[k].due, addDays(d, 11));
  reviewPhrase(s, k, false, addDays(d, 11)); assert.equal(s.phrases[k].step, 0); assert.equal(s.phrases[k].due, addDays(d, 12));
  for (let n = 0; n < 5; n++) reviewPhrase(s, k, true, d);
  assert.equal(duePhrases(s, '9999-01-01').some(p => p.key === k), false, 'learned for good');
  assert.equal(phraseStats(s).learned, 1);
});

test('saying a phrase: small slips pass, missing half fails, old strings still work', () => {
  assert.ok(saidRight('Sorry, could you say that again, please?', 'sorry could you say that again please').ok);
  assert.ok(saidRight('Sorry, could you say that again, please?', 'sorry could you say that again').ok);
  assert.ok(!saidRight('Sorry, could you say that again, please?', 'sorry again').ok);
  assert.ok(!saidRight('Today I am going to call the new clients.', '').ok);
  assert.deepEqual(asPhrase('For example'), { text: 'For example', meaning: '' });
  assert.equal(showMeaning('A2'), true); assert.equal(showMeaning('B2'), false);
  assert.deepEqual(chunks('Hi. I am Sara and I work here. I like it a lot. Thanks!'), ['I am Sara and I work here.', 'I like it a lot.']);
});

test('a backup brings back plans, progress, timelines and the phrase deck, never the key', () => {
  const a = new Store(mem());
  Object.assign(a.s, { path: { id: 'pro', plan: 'pro' }, rmActive: 'pro', rmPlans: { pro: { start: today(), days: 90 } }, rmProgress: { pro: { s0: { learned: true } } },
    roadmaps: [{ id: 'job2|nurse', title: 'Nurse', stages: [] }], phrases: { hi: { text: 'Hi', due: today(), step: 0 } } });
  a.s.settings.apiKey = 'gsk_secret';
  const b = new Store(mem());
  b.importJson(a.exportJson());
  assert.equal(b.s.path.id, 'pro'); assert.equal(b.s.rmActive, 'pro'); assert.equal(b.s.rmPlans.pro.days, 90);
  assert.ok(b.s.rmProgress.pro.s0.learned); assert.equal(b.s.roadmaps[0].title, 'Nurse'); assert.ok(b.s.phrases.hi);
  assert.equal(b.s.settings.apiKey, '');
});

import { patternOk, fillFrame } from '../js/phrases.js';
import { ownVersion, saveAnswer } from '../js/myanswers.js';
import { MockApi } from '../js/tutor.js';

test('every Professional English step has 2 sentence patterns with 3 swaps that make real sentences', () => {
  for (const s of builtIn('pro').stages) {
    assert.equal(s.patterns.length, 2);
    for (const p of s.patterns) {
      assert.equal(p.frame.split('___').length, 2); assert.equal(p.meaning.split('___').length, 2); assert.equal(p.swaps.length, 3);
      for (const w of p.swaps) { assert.ok(patternOk(p.frame, fillFrame(p.frame, w)).ok, fillFrame(p.frame, w)); assert.doesNotMatch(w, /[&\/·]/); }
    }
  }
});

test('own sentence with a pattern: keeps the fixed words with something in the gap', () => {
  assert.deepEqual(patternOk('I work as ___.', 'um I work as a driver in Dubai'), { ok: true, gap: 'a driver in dubai' });
  assert.ok(patternOk('Could you ___, please?', 'could you check my visa please').ok);
  assert.ok(!patternOk('Could you ___, please?', 'could you please').ok, 'empty gap');
  assert.ok(!patternOk('I work as ___.', 'I am a driver').ok, 'pattern not used');
  assert.ok(patternOk('Thank you for ___.', 'thank you for the tea').ok);
});

test('my own answer: short sentences with meanings, saved, and part of the backup', async () => {
  const r = await ownVersion(new MockApi(), { question: 'Tell me about yourself', said: 'mera naam Hasnain hai, main sales mein hoon', level: 'A2', model: 'm' });
  assert.ok(r.sentences.length >= 2 && r.sentences.every(x => x.text && x.meaning));
  const a = new Store(mem());
  saveAnswer(a.s, { key: 'pro|s0', q: 'Tell me about yourself', sentences: r.sentences, from: { rm: 'pro', stage: 's0' } });
  assert.equal(a.s.myAnswers['pro|s0'].sentences.length, r.sentences.length);
  const b = new Store(mem()); b.importJson(a.exportJson());
  assert.equal(b.s.myAnswers['pro|s0'].q, 'Tell me about yourself');
  await assert.rejects(ownVersion({ chatJson: async () => ({ sentences: [] }) }, { question: 'q', said: 'x', level: 'A2' }));
});

import { quickStart } from '../js/path.js';

test('onboarding makes the chosen plan on the chosen timeline and goes Home', () => {
  const st = new Store(mem()); let went = '';
  const ctx = { store: st, DATA: {}, go: t => (went = t), S: () => st.s.settings, view: { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] } };
  quickStart(ctx, 'pro', 120);
  assert.equal(went, 'home'); assert.equal(st.s.path.id, 'pro'); assert.equal(st.s.rmPlans.pro.days, 120); assert.equal(st.s.profile.goal, 'office');
  const st2 = new Store(mem()); ctx.store = st2; went = '';
  quickStart(ctx, 'daily', 28);
  assert.equal(went, 'home'); assert.equal(st2.s.path.id, 'daily'); assert.equal(st2.s.profile.planWeeks, 4);
});

import { pickGemini, makeClient, Gemini, Groq as GroqC } from '../js/groq.js';
import { looksLikeKey } from '../js/secure.js';

test('a Google key is a second free option: right client, right models, speech through chat', async () => {
  assert.ok(looksLikeKey('AIza' + 'x'.repeat(35))); assert.ok(looksLikeKey('gsk_' + 'a'.repeat(40))); assert.ok(!looksLikeKey('sk-abc'));
  assert.ok(makeClient('AIza' + 'x'.repeat(35)) instanceof Gemini); assert.ok(makeClient('gsk_' + 'a'.repeat(40)) instanceof GroqC);
  assert.ok(!(makeClient('gsk_' + 'a'.repeat(40)) instanceof Gemini));
  const ids = ['gemini-embedding-001', 'gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-image'];
  assert.equal(pickGemini(ids).chat, 'gemini-3.8-flash');
  assert.equal(pickGemini(ids, ['gemini-3.8-flash']).chat, 'gemini-2.5-flash');
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
    if (url.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'models/gemini-3.8-flash' }, { id: 'models/gemini-embedding-001' }] }), { status: 200 });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'I go to office yesterday' } }] }), { status: 200 });
  };
  const g = new Gemini('AIza' + 'x'.repeat(35), { fetchImpl });
  const r = await g.transcribe(new Float32Array(1600));
  assert.equal(r.text, 'I go to office yesterday');
  const post = calls.find(c => c.url.endsWith('/chat/completions'));
  assert.match(post.url, /generativelanguage\.googleapis\.com/);
  assert.equal(post.body.model, 'gemini-3.8-flash');
  assert.equal(post.body.messages[0].content[1].type, 'input_audio');
  assert.ok(post.body.max_completion_tokens >= 1024);
  await assert.rejects(() => g.searchJson([]));
});

test('problem report: errors kept on the phone without keys or emails, deleted videos skipped', async () => {
  const help = await import('../js/help.js');
  const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  help.logError('Failed with key gsk_abcdefghijklmnopqrstuvwxyz123 for ali@example.com 03001234567', 'http://x/js/app.js?v=1:12', mem);
  help.logError('Failed with key gsk_abcdefghijklmnopqrstuvwxyz123 for ali@example.com 03001234567', '', mem);   // same error twice is kept once
  const e = help.errors(mem);
  assert.equal(e.length, 1);
  assert.ok(!/gsk_|ali@|0300/.test(JSON.stringify(e)) && e[0].m.includes('[key]') && e[0].s === 'js/app.js:12');
  for (let i = 0; i < 30; i++) help.logError('error ' + i, '', mem);
  assert.equal(help.errors(mem).length, 15);
  const t = help.reportText({ what: 'Mic stopped', build: '44', provider: 'Groq', level: 'A2', withErrors: true, store: mem });
  assert.ok(t.includes('Mic stopped') && t.includes('App build: 44') && t.includes('error 29') && !t.includes('gsk_'));
  const off = help.reportText({ what: 'x', build: '', provider: 'none', level: 'A1', withErrors: false, store: mem });
  assert.ok(!off.includes('Last errors'));
  const listen = await import('../js/listen.js');
  assert.equal(await listen.isGone('abc', { get: async () => ({ status: 404 }) }), true);
  assert.equal(await listen.isGone('abc', { get: async () => ({ status: 401 }) }), false);   // embedding off but still on YouTube
  assert.equal(await listen.isGone('abc', { get: async () => { throw new Error('offline'); } }), false);
  assert.equal(await listen.isGone('abc', null), false);
});

test('cleaning text between tags keeps the space next to bold words and quotes', async () => {
  const { plain } = await import('../js/icons.js');
  assert.equal(plain('Grammar, A2 – B1. Your level: ', true), 'Grammar, A2 to B1. Your level: ');
  assert.equal(plain(' “Yesterday I go”', true), ' Yesterday I go');
  assert.equal(plain(' · x · '), 'x');   // plain strings are still trimmed
});

test('every other language has a beginner to advanced path that places and levels up', async () => {
  const { langPath, placeOnPath, levelUpAfter } = await import('../js/langpath.js');
  assert.equal(langPath('en'), null);
  const rm = langPath('es');
  assert.equal(rm.id, 'lang|es'); assert.equal(rm.stages.length, 20);
  assert.deepEqual([...new Set(rm.stages.map(s => s.lv))], ['A1', 'A2', 'B1', 'B2', 'C1']);
  const st = { s: { profile: { langLevels: { es: 'B1' } }, rmProgress: {} }, save() {} };
  assert.equal(placeOnPath(st, rm, 'B1'), true);
  assert.equal(placeOnPath(st, rm, 'B1'), false);   // only once
  const p = st.s.rmProgress['lang|es'];
  assert.equal(p.s7.passed, true); assert.equal(p.s8, undefined);   // A1 and A2 done, B1 starts
  assert.equal(levelUpAfter(st, rm, 's8'), null);                    // not the last B1 step
  assert.equal(levelUpAfter(st, rm, 's11'), 'B2');                   // last B1 step moves up
  assert.equal(st.s.profile.langLevels.es, 'B2');
  assert.equal(levelUpAfter(st, rm, 's15'), 'C1'); assert.equal(levelUpAfter(st, rm, 's19'), null);   // C1 is the top
});

test('PIN wait cannot be skipped by changing the phone time or restarting the app', async () => {
  const sec = await import('../js/secure.js');
  const L = await sec.makeLock('4826');
  for (let i = 0; i < 5; i++) await sec.checkPin(L, '0000', 1000);
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 365 * 864e5;                          // the phone clock moved a year ahead
    assert.ok(!(await sec.checkPin(L, '4826', 1500)).ok);              // still waiting
  } finally { Date.now = realNow; }
  const saved = JSON.parse(JSON.stringify(L));                         // the app closes and opens again
  assert.ok(saved.waitMs > 25e3 && !('until' in saved));
  assert.ok(!(await sec.checkPin(saved, '4826', 5)).ok);               // a new run starts the rest of the wait again
  assert.ok((await sec.checkPin(saved, '4826', 5 + saved.waitMs + 1)).ok);
  const old = { ...(await sec.makeLock('4826')), until: Date.now() + 60e3 }; delete old.waitMs;   // a lock saved by an older build
  assert.ok(!(await sec.checkPin(old, '4826', 0)).ok && !('until' in old));
});

test('every code file minifies cleanly for the phone build', async () => {
  const { transformSync } = await import('esbuild');
  const { readdirSync, readFileSync } = await import('node:fs');
  for (const n of readdirSync('js').filter(n => n.endsWith('.js'))) {
    const out = transformSync(readFileSync('js/' + n, 'utf8'), { loader: 'js', minify: true, format: 'esm', charset: 'utf8', target: 'es2020' }).code;
    assert.ok(out.length > 0, n);
  }
  assert.ok(transformSync(readFileSync('css/app.css', 'utf8'), { loader: 'css', minify: true, target: 'chrome90' }).code.length > 1000);
});

test('another language: every Ava line comes with its meaning, and the meaning is never spoken', async () => {
  const { splitMeaning, speakable, systemPrompt } = await import('../js/tutor.js');
  const { splitSentences } = await import('../js/tts.js');
  const line = 'Ahoj! Jak se máš? (= Hi! How are you?) Já jsem Ava. (= I am Ava.)';
  assert.deepEqual(splitMeaning(line), { say: 'Ahoj! Jak se máš? Já jsem Ava.', mean: 'Hi! How are you? I am Ava.' });
  assert.equal(splitMeaning('Dobrý den. (= Good da').say, 'Dobrý den.');   // a meaning still being written is hidden
  const [done, rest] = splitSentences('Ahoj! (= Hi! How are you?) Jak se máš? ');
  assert.ok(done.every(p => !/^\(=[^)]*$/.test(p)), 'never cuts a meaning in half');
  assert.ok([...done, rest].map(speakable).join(' ').indexOf('How are') < 0);
  for (const level of ['A1', 'B2', 'C1']) assert.match(systemPrompt({ lang: 'Czech', level, mean: 'English' }), /after EVERY Czech sentence add its meaning in simple English/);
  assert.match(systemPrompt({ lang: 'Arabic', level: 'B1', mean: 'Roman Urdu' }), /meaning in simple Roman Urdu/);
  assert.doesNotMatch(systemPrompt({ lang: 'English', level: 'A1' }), /\(= meaning\)/);
});

test('meaning language: English by default, the learner can choose another', async () => {
  const { meanLang, MEAN_LANGS } = await import('../js/langs.js');
  assert.equal(meanLang({ settings: {} }), 'English');
  assert.equal(meanLang({ settings: { meanLang: 'Roman Urdu' } }), 'Roman Urdu');
  assert.equal(meanLang({ settings: { meanLang: '<img>' } }), 'English');
  assert.ok(MEAN_LANGS.includes('Arabic'));
});

test('the phone build joins all code into one file without errors', async () => {
  const { buildSync } = await import('esbuild');
  const r = buildSync({ entryPoints: ['js/app.js'], bundle: true, format: 'esm', minify: true, write: false, target: 'es2020', logLevel: 'silent' });
  assert.equal(r.errors.length, 0);
  assert.ok(r.outputFiles[0].text.length > 100000);
});

test('every ready role play has a group, 3 tasks and 4 phrases; the prompt carries tasks and how hard Ava acts', async () => {
  const { readFileSync } = await import('node:fs');
  const { systemPrompt, ROLE_MOOD } = await import('../js/tutor.js');
  const { scenarios } = JSON.parse(readFileSync('data/scenarios.json', 'utf8'));
  for (const s of scenarios) {
    assert.ok(s.cat, s.id); assert.equal(s.tasks.length, 3, s.id); assert.equal(s.phrases.length, 4, s.id);
    assert.doesNotMatch(s.goal + s.title, /[–&]/, s.id);
  }
  const p = systemPrompt({ scenario: { ...scenarios[0], mood: 'hard' }, level: 'B1' });
  assert.match(p, /trying to: Introduce yourself/);
  assert.ok(p.includes(ROLE_MOOD.hard));
  assert.ok(!systemPrompt({ scenario: scenarios[0], level: 'B1' }).includes(ROLE_MOOD.hard));
});

// ---- build 58: bugs found by reading the code ----
import { saidWord } from '../js/check.js';
import { dayOf, today as today58, addDays as addDays58, Store as Store58 } from '../js/store.js';
import { goalCheck as goalCheck58, saveSession as saveSession58 } from '../js/features.js';
import { extractJson as extractJson58 } from '../js/groq.js';
const mem58 = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; };

test('a word counts only when it is really said, in any normal form', () => {
  assert.ok(saidWord('commute', 'I was commuting for two hours'));
  assert.ok(saidWord('rely on', 'She relies on her team'));
  assert.ok(saidWord('plan', 'We planned it'));
  assert.ok(saidWord('deal with', 'I have to deal with clients'));
  assert.ok(!saidWord('fix', 'a fixture on the wall'));
  assert.ok(!saidWord('goal', 'the goalkeeper was good'));
  assert.ok(!saidWord('deal with', 'a deal is a deal'));
});

test('saved times are read in the learner\'s own day', () => {
  const late = new Date(); late.setHours(0, 30, 0, 0);   // half past midnight: still yesterday in UTC for Pakistan
  assert.equal(dayOf(late.toISOString()), today58());
  assert.equal(dayOf('2026-01-05'), '2026-01-05');
  assert.equal(dayOf(undefined), ''); assert.equal(dayOf('bad'), '');
});

test('a review that could not be checked keeps the progress; three passes fix a mistake', () => {
  const s = new Store58(mem58());
  s.addMistakes(null, [{ original: 'a', correct: 'b', category: 'other' }]);
  const m = s.s.mistakes[0];
  s.review(m.id, true); s.review(m.id, true); s.review(m.id, null);
  assert.equal(m.step, 2); assert.equal(m.due, addDays58(today58(), 1)); assert.equal(m.fixed, false);
  s.review(m.id, true); assert.equal(m.fixed, true);
});

test('full storage frees old talk text and still saves', () => {
  let cap = Infinity; const m = {};
  const s = new Store58({ getItem: () => null, setItem: (k, v) => { if (v.length > cap) throw new Error('QuotaExceededError'); m[k] = v; } });
  s.s.sessions = Array.from({ length: 30 }, (_, i) => ({ id: 's' + i, answers: 3, goal: { done: [true] }, lines: [{ who: 'me', text: 'x'.repeat(1000) }] }));
  s.save(); cap = 22000; s.s.xp = 7; s.save();
  const j = JSON.parse(m.et_v1);
  assert.equal(j.xp, 7); assert.equal(j.sessions.length, 30); assert.ok(j.sessions[0].goal);
  assert.equal(j.sessions[0].lines.length, 0); assert.equal(j.sessions[29].lines.length, 1);
  cap = 10; assert.throws(() => s.save(), /Quota/);
});

test('continuing a role play keeps its goal result', () => {
  const s = new Store58(mem58()), goal = { done: [true, false, true], n: 3 };
  const base = { id: 'r1', speakS: 5, answers: 4, mistakes: 0, scenario: 'X', lines: [], fixes: [], wpmN: 0, wpmSum: 0 };
  saveSession58({ store: s }, { ...base, goal });
  assert.deepEqual(s.s.sessions[0].goal, goal);
  assert.ok(!('goal' in saveSession58({ store: s }, { ...base, id: 'r2' })));
});

test('a cut AI answer gives a clear message', () => assert.throws(() => extractJson58('{"a":{"b":1}, "c":[{"d":2}'), /cut short/));

// ---- build 59: the practice alarm ----
import { reminderPlan as plan59, alarmText as text59 } from '../js/native.js';
test('reminders come only on the chosen days, and the alarm text is clean', () => {
  const now = new Date(2026, 11, 27, 10, 0);   // a Sunday
  const wk = plan59({ hhmm: '20:00', now, days: 62 });
  assert.equal(wk.length, 10); assert.ok(wk.every(n => n.schedule.at.getDay() >= 1 && n.schedule.at.getDay() <= 5));
  assert.equal(plan59({ hhmm: '20:00', now }).length, 14);
  assert.match(text59({ name: 'Ali', streak: 4 }).body, /4 day streak/);
  assert.match(text59({ topics: ['Food'] }).body, /Food/);
  assert.ok(!/undefined|[—–·→|&;]/.test(JSON.stringify([text59(), text59({ name: 'Ali', topics: ['Food'] })])));
});
test('a backup keeps the alarm choice but never a broken one', () => {
  const s = new Store58(mem58());
  s.importJson(JSON.stringify({ version: 1, profile: { name: 'A' }, settings: { reminder: true, reminderStyle: 'alarm', reminderDays: 62, reminderTime: '07:30' } }));
  assert.equal(s.s.settings.reminderStyle, 'alarm'); assert.equal(s.s.settings.reminderDays, 62);
  s.importJson(JSON.stringify({ version: 1, profile: { name: 'A' }, settings: { reminderStyle: '<b>', reminderDays: 900 } }));
  assert.equal(s.s.settings.reminderStyle, 'note'); assert.equal(s.s.settings.reminderDays, 127);
});
