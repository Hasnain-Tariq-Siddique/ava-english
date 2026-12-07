import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Segmenter, FRAME, SR } from '../js/vad.js';
import { encodeWav, resample } from '../js/wav.js';
import { fixWords, fluency, repeatMatches, similarity, stripFillers, verifyMistake } from '../js/check.js';
import { Store, addDays, today } from '../js/store.js';
import { parseSse, Groq } from '../js/groq.js';
import { checkAnswer, MockApi } from '../js/tutor.js';

function speech(sec, amp = 0.2) {
  const n = Math.round(sec * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR, f0 = 140 + 20 * Math.sin(2 * Math.PI * 0.7 * t);
    let s = 0; for (let k = 1; k < 8; k++) s += Math.sin(2 * Math.PI * f0 * k * t) / k;
    out[i] = amp * s * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t) ** 2) / 2;
  }
  return out;
}
function noise(sec, amp = 0.002) { const n = Math.round(sec * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (Math.random() * 2 - 1) * amp; return o; }
function cat(...a) { const o = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; }
function run(seg, audio) {
  const ev = [];
  for (let i = 0; i + FRAME <= audio.length; i += FRAME) { const r = seg.process(audio.subarray(i, i + FRAME)); if (r) ev.push({ ...r, t: i / SR }); }
  return ev;
}

test('VAD: silence never triggers', () => assert.deepEqual(run(new Segmenter(), noise(4)), []));

test('VAD: one utterance, ends after the pause, trailing silence trimmed', () => {
  const ev = run(new Segmenter({ endSilenceMs: 1100 }), cat(noise(1), speech(2), noise(2)));
  assert.deepEqual(ev.map(e => e.type), ['start', 'end']);
  assert.ok(ev[1].t >= 3.9 && ev[1].t <= 4.4, `end at ${ev[1].t}`);
  const dur = ev[1].audio.length / SR;
  assert.ok(dur >= 2 && dur <= 2.8, `audio ${dur}s`);
});

test('VAD: short thinking pause does not end the turn; patient setting allows longer', () => {
  const a = cat(noise(0.5), speech(1.5), noise(1.4), speech(1.5), noise(2.6));
  assert.deepEqual(run(new Segmenter({ endSilenceMs: 1100 }), a).map(e => e.type), ['start', 'end', 'start', 'end']);
  assert.deepEqual(run(new Segmenter({ endSilenceMs: 1800 }), a).map(e => e.type), ['start', 'end']);
});

test('VAD: finish() on button press delivers speech so far', () => {
  const s = new Segmenter(); run(s, cat(noise(0.3), speech(1.2)));
  const r = s.finish(); assert.equal(r.type, 'end'); assert.equal(r.endedBy, 'button');
});

test('WAV header + resample', () => {
  const w = encodeWav(new Float32Array(1600));
  assert.equal(String.fromCharCode(...w.slice(0, 4)), 'RIFF'); assert.equal(w.length, 44 + 3200);
  assert.equal(resample(new Float32Array(48000), 48000, 16000).length, 16000);
});

test('span verification', () => {
  const t = 'Umm, yesterday he go to the office and he have many meeting.';
  assert.equal(verifyMistake({ original: 'he go to', correct: 'he went to', category: 'verb_tense' }, t), null);
  assert.match(verifyMistake({ original: 'she goes', correct: 'she went', category: 'verb_tense' }, t), /not found/);
  assert.match(verifyMistake({ original: 'he go', correct: 'He go.', category: 'verb_tense' }, t), /identical/);
  assert.match(verifyMistake({ original: 'Umm,', correct: 'Um', category: 'other' }, t), /filler/);
  assert.match(verifyMistake({ original: 'he go', correct: 'he went', category: 'spelling' }, t), /category/);
});

test('repeat check needs the fixed words', () => {
  const req = fixWords('he go to the office', 'he went to the office');
  assert.deepEqual(req, ['went']);
  assert.ok(repeatMatches('Yesterday he went to the office.', 'umm yesterday he went to the office', req).ok);
  assert.ok(!repeatMatches('Yesterday he went to the office.', 'Yesterday he go to the office.', req).ok);
  assert.ok(similarity('a b c', 'a b c') === 1);
  assert.equal(stripFillers('UMM, yesterday, er, I went.'), 'Yesterday, I went.');
});

test('fluency metrics from word timestamps', () => {
  const w = [['Umm', .5, .8], ['I', 1, 1.1], ['go', 1.2, 1.4], ['to', 1.5, 1.6], ['office', 1.7, 2.1], ['uh', 4.5, 4.7], ['yesterday', 4.8, 5.5]]
    .map(([word, start, end]) => ({ word, start, end }));
  const f = fluency(w);
  assert.equal(f.words, 5); assert.equal(f.fillers, 2); assert.equal(Math.round(f.wpm), 60); assert.equal(f.longPauses, 1);
});

test('store: turns, mistakes, spaced review, streak', () => {
  const mem = new Map(); const st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = new Store(st);
  s.s.profile.name = 'A'; s.s.settings.apiKey = 'k';
  const t = s.addTurn({ text: 'hi there friend', reply: 'x', speakS: 90, wpm: 100 });
  s.addMistakes(t, [{ original: 'a', correct: 'b', category: 'articles' }]);
  assert.equal(s.dueMistakes().length, 0);
  assert.equal(s.dueMistakes(addDays(today(), 1)).length, 1);
  const id = s.s.mistakes[0].id;
  s.review(id, true); assert.equal(s.s.mistakes[0].due, addDays(today(), 3));
  s.review(id, false); assert.equal(s.s.mistakes[0].due, addDays(today(), 1));
  assert.equal(s.streak(), 1);
  const s2 = new Store(st); assert.ok(s2.ready); assert.equal(s2.s.turns.length, 1);
  assert.ok(!s2.exportJson().includes('"apiKey": "k"'));
});

test('SSE parser handles split lines and [DONE]', () => {
  const st = {}; const out = [];
  for (const c of ['data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choi', 'ces":[{"delta":{"content":"lo"}}]}\n\ndata: [DONE]\n\n'])
    out.push(...parseSse(c, st));
  assert.deepEqual(out, ['Hel', 'lo']); assert.ok(st.done);
});

test('Groq client: friendly errors and auth header', async () => {
  let seen;
  const g = new Groq('gsk_x', { fetchImpl: async (url, opt) => { seen = opt; return new Response('{"error":{"message":"bad"}}', { status: 401 }); } });
  await assert.rejects(() => g.testKey(), /key was not accepted/);
  assert.equal(seen.headers.Authorization, 'Bearer gsk_x');
  const g2 = new Groq('k', { fetchImpl: async () => new Response('x', { status: 429, headers: { 'retry-after': '7' } }) });
  await assert.rejects(() => g2.testKey(), e => e.status === 429 && e.retryAfter === 7);
});

test('checkAnswer keeps only verified mistakes', async () => {
  const api = { chatJson: async () => ({ corrected: 'I went to the office.', mistakes: [
    { original: 'I go to office', correct: 'I went to the office', category: 'verb_tense', explanation: 'past' },
    { original: 'invented words', correct: 'x', category: 'other' },
    { original: 'I go', correct: 'I go', category: 'verb_tense' }] }) };
  const r = await checkAnswer(api, 'm', 'Umm I go to office yesterday');
  assert.equal(r.mistakes.length, 1); assert.equal(r.dropped.length, 2);
  const mock = await checkAnswer(new MockApi(), 'm', 'Yesterday I go to office and meet my manager.');
  assert.equal(mock.mistakes.length, 2);
});

import { ieltsRound, scoreIelts, objectiveLevel, combineLevels, speakingLevel } from '../js/tutor.js';

test('IELTS rounding to half bands', () => {
  assert.equal(ieltsRound(6.125), 6); assert.equal(ieltsRound(6.25), 6.5); assert.equal(ieltsRound(6.6), 6.5); assert.equal(ieltsRound(6.75), 7);
});

test('IELTS: criteria with unverifiable quotes are not scored', async () => {
  const r = await scoreIelts(new MockApi(), 'm', 'I go to office every day. It is very busy.', 'x');
  assert.equal(r.criteria.grammar_range_accuracy.band, null);
  assert.equal(r.criteria.fluency_coherence.band, 6);
  assert.equal(r.estimate, 6);             // (6 + 5.5) / 2 = 5.75 → 6
  assert.match(r.pronunciation, /not scored/);
});

test('placement levels', () => {
  const items = [['a', 'A1'], ['b', 'A1'], ['c', 'A2'], ['d', 'A2'], ['e', 'B1'], ['f', 'B1'], ['g', 'B2']].map(([id, level]) => ({ id, level }));
  assert.equal(objectiveLevel(items, { a: 1, b: 1, c: 1, d: 1, e: 0, f: 0, g: 1 }), 'A2');
  assert.equal(speakingLevel({ wpm: 70, errPer100: 15 }), 'A2');
  assert.deepEqual(combineLevels(['B1', 'A2', 'C1', 'B1']), { cefr: 'B1', low: 'A2', high: 'B1' });
});

test('store: daily words stable, used-in-speech, weekly, backup restore keeps key', () => {
  const mem = new Map(); const stg = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = new Store(stg);
  const pool = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url))).words;
  const a = s.pickDaily('word', pool, 8, 'A2');
  assert.equal(a.length, 8); assert.deepEqual(s.pickDaily('word', pool, 8, 'A2').map(w => w.id), a.map(w => w.id));
  s.s.settings.apiKey = 'secret';
  const backup = s.exportJson();
  assert.ok(!backup.includes('secret'));
  s.addTurn({ text: 'x', reply: '', speakS: 120, wpm: 90 });
  assert.equal(Math.round(s.weekly().thisWeek.min), 2);
  s.importJson(backup);
  assert.equal(s.s.settings.apiKey, 'secret');
  assert.throws(() => s.importJson('{"x":1}'), /not an Ava backup/);
});

test('all data files load and topics have exercises with keys', () => {
  const topics = JSON.parse(readFileSync(new URL('../data/topics.json', import.meta.url)));
  assert.ok(topics.length >= 10);
  for (const t of topics) for (const e of [...t.exercises, ...t.assessment]) if (e.type !== 'speak') assert.ok(e.key, t.id);
  for (const n of ['scenarios', 'ielts', 'placement', 'benchmark', 'shadowing', 'chunks'])
    JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
});

import { levelOf, BADGES, tipsFor } from '../js/features.js';

test('XP levels and badges', () => {
  assert.equal(levelOf(0).index, 0); assert.equal(levelOf(299).index, 0); assert.equal(levelOf(300).index, 1);
  assert.equal(levelOf(650).into, 50);
  const mem = new Map(); const st = new Store({ getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  st.s.sessions.push({ at: 'x' }); st.addTurn({ text: 'a', reply: '', speakS: 700 });
  const earned = BADGES.filter(b => b.test(st.s, st)).map(b => b.id);
  assert.ok(earned.includes('first_talk') && earned.includes('ten_min'));
  assert.ok(!earned.includes('streak7'));
});

test('session tips come from real numbers', () => {
  const rules = JSON.parse(readFileSync(new URL('../data/grammar_rules.json', import.meta.url)));
  const tips = tipsFor({ wpm: 70, answers: 5, minutes: 0.3, fixes: [{ category: 'articles' }, { category: 'articles' }] }, rules);
  assert.ok(tips.some(t => t.includes('longer answers')));
  assert.ok(tips.some(t => t.includes('Articles')));
});

import { buildFromRelease, latestBuild } from '../js/native.js';

test('update check reads the build number from the latest release', async () => {
  assert.equal(buildFromRelease({ name: 'Ava English — latest Android app (build 17)' }), 17);
  assert.equal(buildFromRelease({ name: 'something else' }), 0);
  const fake = async url => { assert.match(url, /releases\/tags\/apk-latest/); return new Response(JSON.stringify({ name: 'x (build 23)' })); };
  assert.equal(await latestBuild(fake), 23);
  await assert.rejects(() => latestBuild(async () => new Response('no', { status: 404 })), /update check failed/);
});

import { chooseHomework, rollHomework, homeworkStreak, storyCoverage } from '../js/homework.js';
import { wordCount, listeningBand, verifyWritingScores } from '../js/ielts2.js';

test('homework: two tasks a day, missed not carried over, streak', () => {
  const a = chooseHomework(0, 'Past simple');
  assert.equal(a.length, 2); assert.notEqual(a[0].type, a[1].type);
  const hw = { '2026-12-05': [{ status: 'done' }, { status: 'done' }], '2026-12-06': [{ status: 'done' }, { status: 'pending' }], '2026-12-07': [{ status: 'done' }, { status: 'done' }] };
  rollHomework(hw, '2026-12-07');
  assert.equal(hw['2026-12-06'][1].status, 'missed');
  assert.equal(homeworkStreak(hw, '2026-12-07'), 1);
});

test('retell coverage counts key points by code', () => {
  const st = { key_points: [['rickshaw', 'market'], ['phone'], ['tea']] };
  assert.deepEqual(storyCoverage(st, 'He went to the market and lost his phone.'), { got: 2, total: 3, missed: ['tea'] });
});

test('IELTS writing: word count, unverifiable quotes, listening band', () => {
  assert.equal(wordCount("It's a test, isn't it?"), 5);
  const text = 'Many people work from home now. This has advantages and disadvantages.';
  const r = verifyWritingScores({ task: { band: 6, quotes: ['many people work from home'] }, coherence: { band: 6, quotes: ['This has advantages'] },
    lexical: { band: 6, quotes: ['made up words here'] }, grammar: { band: 5, quotes: ['many people work'] } }, text);
  assert.equal(r.criteria.lexical.band, null); assert.equal(r.estimate, null);   // all 4 needed for an overall estimate
  assert.deepEqual(listeningBand(20, 20), { raw: 40, band: 9 });
  assert.equal(listeningBand(14, 20).band, 6.5);   // 28/40
});

test('content sizes', () => {
  const words = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url))).words;
  const topics = JSON.parse(readFileSync(new URL('../data/topics.json', import.meta.url)));
  assert.ok(words.length >= 190 && new Set(words.map(w => w.word)).size === words.length);
  assert.ok(topics.length >= 19);
  for (const t of topics) { assert.ok(t.examples.length >= 5, t.id); for (const p of t.prereqs) assert.ok(topics.some(x => x.id === p), `${t.id} → ${p}`); }
});

import { pickModels, extractJson } from '../js/groq.js';

test('model choice: best available for this key, never a non-chat model', () => {
  const ids = ['whisper-large-v3-turbo', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'meta-llama/llama-guard-4-12b', 'playai-tts'];
  assert.deepEqual(pickModels(ids), { chat: 'openai/gpt-oss-20b', check: 'openai/gpt-oss-120b', stt: 'whisper-large-v3-turbo' });
  assert.equal(pickModels(['some-new-model', 'whisper-large-v3']).chat, 'some-new-model');
  assert.equal(pickModels(ids, ['openai/gpt-oss-20b']).chat, 'openai/gpt-oss-120b');
});

test('self-healing: a model that is "not available" is replaced automatically', async () => {
  const calls = [];
  let saved = null;
  const fetchImpl = async (url, opt) => {
    if (url.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'llama-3.3-70b-versatile' }, { id: 'openai/gpt-oss-20b' }, { id: 'whisper-large-v3-turbo' }] }));
    const body = JSON.parse(opt.body); calls.push(body.model);
    if (body.model === 'llama-3.3-70b-versatile') return new Response('{"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it."}}', { status: 404 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '```json\n{"ok": true}\n```' } }] }));
  };
  const g = new Groq('k', { fetchImpl, models: { chat: 'llama-3.3-70b-versatile', check: 'llama-3.3-70b-versatile' }, onModels: m => (saved = m) });
  const r = await g.chatJson([{ role: 'user', content: 'x' }]);
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(calls, ['llama-3.3-70b-versatile', 'openai/gpt-oss-20b']);
  assert.equal(saved.check, 'openai/gpt-oss-20b');
});

test('extra settings are dropped if a model rejects them', async () => {
  const bodies = [];
  const fetchImpl = async (url, opt) => {
    const b = JSON.parse(opt.body); bodies.push(b);
    if (b.reasoning_effort) return new Response('{"error":{"message":"property reasoning_effort is unsupported"}}', { status: 400 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"a":1}' } }] }));
  };
  const g = new Groq('k', { fetchImpl, models: { check: 'openai/gpt-oss-120b' } });
  assert.deepEqual(await g.chatJson([{ role: 'user', content: 'x' }]), { a: 1 });
  assert.ok(bodies[0].reasoning_effort && !bodies[1].reasoning_effort && !bodies[1].response_format);
  assert.throws(() => extractJson('no json here'), /valid data/);
});

// ---------------------------------------------------------------- 12-week program
import { buildSteps, programDay, weekOf, prog, CHECKPOINTS } from '../js/program.js';
const PROGRAM = JSON.parse(readFileSync(new URL('../data/program.json', import.meta.url), 'utf8'));
const SCEN = JSON.parse(readFileSync(new URL('../data/scenarios.json', import.meta.url), 'utf8')).scenarios;
const TOPICS = JSON.parse(readFileSync(new URL('../data/topics.json', import.meta.url), 'utf8'));

test('program: 12 weeks, every lesson and role-play exists, 7 talks each', () => {
  assert.equal(PROGRAM.weeks.length, 12);
  const sc = new Set(SCEN.map(s => s.id)), tp = new Set(TOPICS.map(t => t.id));
  for (const w of PROGRAM.weeks) {
    assert.equal(w.talks.length, 7);
    w.lessons.forEach(l => assert.ok(tp.has(l), l));
    Object.values(w.scenarios).flat().forEach(s => assert.ok(sc.has(s), s));
    assert.ok(w.scenarios.default.length);
  }
});

test('program: a day only advances when the previous session is finished', () => {
  const s = {};
  assert.equal(programDay(s, '2026-01-01'), 1);
  prog(s).days['2026-01-01'] = { n: 1, steps: [] };
  assert.equal(programDay(s, '2026-01-02'), 1);      // day 1 not finished → still day 1
  prog(s).completed = 1;
  assert.equal(programDay(s, '2026-01-05'), 2);      // gap of days doesn't skip content
  assert.equal(weekOf(7), 1); assert.equal(weekOf(8), 2); assert.equal(weekOf(200), 12);
});

test('program: every day of 84 has a speaking step, no duplicate steps, check-ups on schedule', () => {
  for (let n = 1; n <= 84; n++) {
    for (const [goal, pace] of [['daily', 'standard'], ['job', 'light'], ['office', 'intensive'], ['ielts', 'standard'], ['abroad', 'light'], ['daily', 'intensive']]) {
      const st = buildSteps({ n, week: PROGRAM.weeks[weekOf(n) - 1], goal, hasPlacement: n > 1, due: 2, pace });
      assert.ok(st.some(x => ['talk', 'roleplay', 'check'].includes(x.kind)), `day ${n}`);
      assert.equal(new Set(st.map(x => x.id)).size, st.length, `dup on day ${n}`);
      const refs = st.filter(x => x.kind === 'drill').map(x => x.ref);
      assert.equal(new Set(refs).size, refs.length, `same drill twice on day ${n}`);
      assert.equal(st.some(x => x.kind === 'bench'), CHECKPOINTS.includes(n));
      assert.ok(st.length <= { light: 4, standard: 5, intensive: 6 }[pace], `day ${n} too long at ${pace}`);
      if (pace === 'light') assert.ok(!st.some(x => x.id === 'drill'), `light day ${n} has an extra drill`);
    }
  }
  const d1 = buildSteps({ n: 1, week: PROGRAM.weeks[0], hasPlacement: false });
  assert.deepEqual(d1.map(x => x.kind), ['level', 'bench', 'talk']);
  assert.equal(buildSteps({ n: 7, week: PROGRAM.weeks[0] }).slice(-1)[0].kind, 'check');
});

test('program: pace changes the size of a day', () => {
  const w = PROGRAM.weeks[1], len = pace => buildSteps({ n: 9, week: w, pace }).length;
  assert.ok(len('light') < len('standard') && len('standard') < len('intensive'));
});
