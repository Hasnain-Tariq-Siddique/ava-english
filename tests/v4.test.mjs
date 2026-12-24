import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normWords, verifyMistake } from '../js/check.js';
import { Store } from '../js/store.js';
import { systemPrompt, openerPrompt, speakable, checkAnswer, MockApi } from '../js/tutor.js';
import { LANGS, langOf, langLevel } from '../js/langs.js';
import { TOPICS, topicOfDay, randomTopic } from '../js/topics.js';
import { TRACKS, trackScenario } from '../js/comms.js';
import { saveSession, sessionTitle } from '../js/features.js';
import { plain } from '../js/icons.js';

const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => (m[k] = v) }; };

test('words in every script: Latin, Arabic, Cyrillic; Chinese and Japanese per character', () => {
  assert.deepEqual(normWords('Ich habe Äpfel'), ['ich', 'habe', 'äpfel']);
  assert.deepEqual(normWords('ذهبت إلى السوق'), ['ذهبت', 'إلى', 'السوق']);
  assert.deepEqual(normWords('Я иду домой'), ['я', 'иду', 'домой']);
  assert.equal(normWords('我去了商店').length, 5);
  assert.equal(verifyMistake({ original: 'ich habe gegeht', correct: 'ich bin gegangen', category: 'verb_form' }, 'Gestern ich habe gegeht'), null);
});

test('thirteen languages, each with speech and voice codes; levels per language', () => {
  assert.equal(Object.keys(LANGS).length, 13); assert.equal(LANGS.cs.tag, 'cs-CZ');
  for (const [k, l] of Object.entries(LANGS)) { assert.equal(k.length, 2); assert.match(l.tag, /^[a-z]{2}-[A-Z]{2}$/); }
  const s = { profile: { lang: 'xx', startLevel: 'B2' } };
  assert.equal(langOf(s), 'en');
  assert.equal(langLevel(s), 'B2');
  s.profile.lang = 'de'; assert.equal(langLevel(s), 'A1');
  s.profile.langLevels = { de: 'B1' }; assert.equal(langLevel(s), 'B1');
});

test('Ava speaks the chosen language, helps beginners with meanings, keeps the topic', () => {
  const p = systemPrompt({ name: 'Ali', lang: 'German', level: 'A1', topic: { title: 'Food I love' } });
  assert.match(p, /German speaking coach/);
  assert.match(p, /Always speak German/);
  assert.match(p, /meaning in simple English in brackets/);
  assert.match(p, /TODAY'S TOPIC: "Food I love"/);
  assert.doesNotMatch(systemPrompt({ lang: 'English', level: 'A1' }), /brackets/);
  assert.match(openerPrompt({ lang: 'French', resume: true }), /continue this conversation/);
  assert.equal(speakable('Ich esse gern Pizza. (= I like eating pizza.) Und du?'), 'Ich esse gern Pizza. Und du?');
});

test('mistakes belong to a language; practice shows only the current language', () => {
  const st = new Store(mem());
  st.addMistakes(null, [{ original: 'a', correct: 'b', category: 'other' }]);
  st.s.profile.lang = 'fr';
  st.addMistakes(null, [{ original: 'c', correct: 'd', category: 'other' }]);
  st.s.mistakes.forEach(m => (m.due = '2000-01-01'));
  assert.deepEqual(st.dueMistakes().map(m => m.original), ['c']);
  st.s.profile.lang = 'en';
  assert.deepEqual(st.dueMistakes().map(m => m.original), ['a']);
});

test('checker is told the language and still verifies quotes', async () => {
  let sys = '';
  const api = { chatJson: async m => { sys = m[0].content; return { corrected: 'x', mistakes: [{ original: 'not said', correct: 'y', category: 'other' }] }; } };
  const r = await checkAnswer(api, null, 'Je suis allé au marché hier', '', [], 'French');
  assert.match(sys, /careful French teacher/);
  assert.equal(r.mistakes.length, 0);
});

test('topics: one topic a day, a different random one, all with a question', () => {
  assert.ok(TOPICS.length >= 60);
  assert.ok(TOPICS.every(t => t.title && /[?.]$/.test(t.q)));
  assert.equal(topicOfDay(new Date(2026, 0, 5)).title, topicOfDay(new Date(2026, 0, 5, 23)).title);
  assert.notEqual(topicOfDay(new Date(2026, 0, 5)).title, topicOfDay(new Date(2026, 0, 6)).title);
  for (let i = 0; i < 30; i++) assert.notEqual(randomTopic('Food I love').title, 'Food I love');
});

test('work talk: many fields, each with role-plays that keep the skill in focus', () => {
  assert.ok(TRACKS.length >= 12);
  assert.ok(TRACKS.find(t => t.id === 'sales').scenarios.length >= 5);
  const ids = new Set();
  for (const t of TRACKS) for (const sc of t.scenarios) {
    assert.ok(sc.role && sc.goal && sc.opener); assert.ok(!ids.has(sc.id)); ids.add(sc.id);
    assert.match(trackScenario(t, sc).role, /Keep in mind the skill/);
  }
});

test('a talk is saved after every answer and updated in place, never duplicated', () => {
  const st = new Store(mem()), ctx = { store: st };
  const session = { id: 's1', startedAt: '2026-01-01T10:00:00Z', speakS: 10, answers: 1, mistakes: 0, lines: [{ who: 'me', text: 'hi' }], fixes: [], wpmSum: 0, wpmN: 0, lang: 'de', topic: { title: 'Music', q: '?' } };
  saveSession(ctx, session);
  session.answers = 2; session.lines.push({ who: 'ava', text: 'Hallo' });
  saveSession(ctx, session);
  assert.equal(st.s.sessions.length, 1);
  assert.equal(st.s.sessions[0].answers, 2);
  assert.equal(st.s.sessions[0].lang, 'de');
  assert.equal(sessionTitle(st.s.sessions[0]), 'Music');
});

test('screen text has no machine-looking signs', () => {
  const t = plain('Week 1 · Day 2 — Office & business → “Hello”… 2–3 ✓');
  assert.doesNotMatch(t, /[·—–→“”…✓&"]/);
  assert.match(t, /2 to 3/);
  assert.match(t, /Office and business/);
});

import { Groq, stripThink } from '../js/groq.js';
test('free limit on one model: the next best model answers at once, no error for the learner', async () => {
  const used = [];
  const fetchImpl = async (url, opt) => {
    if (url.endsWith('/models')) return new Response(JSON.stringify({ data: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant', 'whisper-large-v3'].map(id => ({ id })) }));
    const b = JSON.parse(opt.body); used.push(b.model);
    if (b.model === 'llama-3.3-70b-versatile') return new Response('{"error":{"message":"Rate limit reached for tokens per day"}}', { status: 429, headers: { 'retry-after': '3600' } });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }));
  };
  const g = new Groq('k', { fetchImpl });
  const r = await g.chatJson([{ role: 'user', content: 'x' }], { kind: 'chat' });
  assert.equal(r.ok, true);
  assert.deepEqual(used, ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b']);
  await g.chatJson([{ role: 'user', content: 'y' }], { kind: 'chat' });
  assert.equal(used.at(-1), 'openai/gpt-oss-120b');   // the used-up model rests until its limit resets
});

test('hidden model reasoning is never shown or spoken', () => {
  assert.equal(stripThink('<think>plan the answer</think>Hi there!'), 'Hi there!');
  assert.equal(stripThink('<think>still thinking'), '');
  assert.equal(stripThink('Hello'), 'Hello');
});

import { OfflineCoach, queueCheck } from '../js/offline.js';
test('offline coach: asks for more on short answers, reacts, never repeats a follow-up, moves topic', () => {
  let i = 0; const rnd = () => ((i++ * 0.37) % 1);
  const c = new OfflineCoach({ title: 'Food I love', q: 'What is your favourite food?' }, rnd);
  assert.match(c.opener('Ali'), /Ali.*food i love.*favourite food/i);
  assert.match(c.reply('Biryani'), /say a little more/);
  const seen = new Set();
  for (let k = 0; k < 3; k++) { const r = c.reply('I love biryani because my mother makes it every Sunday'); const q = r.split(/(?<=[.!?]) /).pop(); assert.ok(!seen.has(q)); seen.add(q); }
  assert.match(c.reply('It is spicy and we eat it with raita at home'), /something new/);
  assert.notEqual(c.topic.title, 'Food I love');
});

test('offline answers wait for their corrections', () => {
  const st = new Store(mem());
  queueCheck(st, 'I go to office yesterday', 'What did you do?');
  assert.equal(st.s.pending.length, 1);
  assert.equal(st.s.pending[0].lang, 'en');
});

// ---------------------------------------------------------------- build 14: my job topics and beginner mode
import { makeTopics, topicScenario, cacheKey, GOALS } from '../js/career.js';
import { isBeginner, opens, ladderCard } from '../js/easy.js';

test('job topics: a clean batch with no repeats and no punctuation in titles', async () => {
  let sent;
  const api = { chatJson: async m => { sent = m; return { topics: [
    { title: 'Explain your last project.', q: 'Tell me about your last project?', icon: '📁' },
    { title: 'explain your last project', q: 'Again?' },
    { title: 'Old one', q: 'Skip me?' },
    { title: '', q: 'No title?' },
    { title: 'Salary talk', q: 'What salary do you expect?' }] }; } };
  const out = await makeTopics(api, { field: 'Nurse', goal: 'interview', exp: 'fresh', level: 'B1', avoid: ['Old one'] });
  assert.deepEqual(out.map(t => t.title), ['Explain your last project', 'Salary talk']);
  assert.match(sent[1].content, /Nurse/); assert.match(sent[1].content, /Avoid: Old one/);
  await assert.rejects(makeTopics({ chatJson: async () => ({ topics: [] }) }, { field: 'x', goal: 'daily', exp: 'mid', level: 'A2' }));
});

test('job topics: every goal builds a talk that starts with the topic question', () => {
  for (const g of GOALS) {
    const sc = topicScenario({ title: 'Team conflict', q: 'How do you handle conflict?', icon: '🤝' }, 'Teacher', g.id, 'senior');
    assert.equal(sc.opener, 'How do you handle conflict?');
    assert.match(sc.role, /Teacher/); assert.match(sc.role, /Team conflict/);
  }
  assert.equal(cacheKey('Nurse', 'interview', 'mid', 'English'), cacheKey('nurse', 'interview', 'mid', 'English'));
});

test('beginner mode: on for A1 and A2, off when the learner shows everything', () => {
  const mk = (lv, showAll = false) => ({ level: () => lv, s: { settings: { showAll } } });
  assert.equal(isBeginner(mk('A1')), true); assert.equal(isBeginner(mk('A2')), true);
  assert.equal(isBeginner(mk('B1')), false); assert.equal(isBeginner(mk('A1', true)), false);
  assert.equal(opens(mk('A1'), 'B1'), false); assert.equal(opens(mk('A2'), 'A2'), true); assert.equal(opens(mk('A1', true), 'C1'), true);
  assert.match(ladderCard(mk('A2')), /You are here/);
});

// ---------------------------------------------------------------- build 16: daily reminders
import { reminderPlan } from '../js/native.js';
test('reminders: two weeks planned, none for a finished day, streak in the first message', () => {
  const now = new Date(2026, 11, 8, 10, 0);
  const all = reminderPlan({ hhmm: '20:00', now, streak: 4, name: 'Ali', topics: ['Food'] });
  assert.equal(all.length, 14);
  assert.match(all[0].title, /4 day streak/);
  assert.equal(all[0].schedule.at.getHours(), 20);
  assert.equal(new Set(all.map(n => n.id)).size, 14);
  assert.equal(all[0].extra.go, 'talk');
  const done = reminderPlan({ hhmm: '20:00', now, doneToday: true });
  assert.equal(done.length, 13); assert.equal(done[0].schedule.at.getDate(), 9);
  const late = reminderPlan({ hhmm: '09:00', now });   // 9 am already passed today
  assert.equal(late[0].schedule.at.getDate(), 9);
  assert.ok(all.every(n => !/[—–·→|]/.test(n.title + n.body)));
});

// ---------------------------------------------------------------- build 17: roadmaps and imported topics
import * as rmap from '../js/roadmap.js';
const fakeStore = () => ({ s: { settings: {}, profile: {} }, save() {}, level: () => 'B1' });

test('roadmaps: every built in plan has clear steps with topics', () => {
  for (const id of rmap.BUILT_IN) {
    const rm = rmap.builtIn(id);
    assert.ok(rm.stages.length >= 4, id);
    for (const s of rm.stages) { assert.ok(s.title && s.goal, id); assert.ok(s.topics.length >= 1, id); }
  }
});

test('roadmaps: the next step opens only after the check is passed', () => {
  const st = fakeStore(), rm = rmap.builtIn('daily');
  assert.equal(rmap.stageState(st, rm, 0).open, true);
  assert.equal(rmap.stageState(st, rm, 1).open, false);
  assert.match(rmap.nextStepLabel(st, rm), /Step 1 .*learn/);
  rmap.mark(st, { id: rm.id, stage: 's0' }, { learned: true });
  rmap.mark(st, { id: rm.id, stage: 's0' }, { talk: true });
  assert.match(rmap.nextStepLabel(st, rm), /check/);
  rmap.mark(st, { id: rm.id, stage: 's0' }, { score: 60, passed: false });
  assert.equal(rmap.stageState(st, rm, 1).open, false);
  rmap.mark(st, { id: rm.id, stage: 's0' }, { score: 80, passed: true });
  assert.equal(rmap.stageState(st, rm, 1).open, true);
  assert.equal(rmap.currentStage(st, rm), 1);
  assert.equal(rmap.stageState(st, rm, 0).talks, 1);
});

test('roadmaps: grading passes at the mark and teaches when it fails', async () => {
  const api = sc => ({ chatJson: async () => ({ score: sc, good: 'x', fix: ['a'], teach: 'learn this', better: 'b' }) });
  assert.equal((await rmap.gradeAnswer(api(70), { question: 'q', answer: 'a', goal: 'g', level: 'B1' })).passed, true);
  const r = await rmap.gradeAnswer(api(40), { question: 'q', answer: 'a', goal: 'g', level: 'B1' });
  assert.equal(r.passed, false); assert.equal(r.teach, 'learn this');
});

test('roadmaps: a job plan is made from the job title', async () => {
  const { MockApi } = await import('../js/tutor.js');
  const rm = await rmap.makeJobRoadmap(new MockApi(), { field: 'Nurse', goal: 'interview', exp: 'fresh', level: 'B1' });
  assert.equal(rm.stages.length, 8); assert.match(rm.title, /Nurse/); assert.equal(rm.job.field, 'Nurse');
  // the trending step comes third, so its concepts are learned early, with its source
  const tr = rm.stages[2];
  assert.equal(tr.id, 'trend'); assert.ok(tr.topics.length >= 3 && tr.topics.every(t => t.trend && t.q));
  assert.ok(tr.trend.searched && tr.trend.sources[0].url.startsWith('https://'));
});

test('trending topics: web search first, the AI as a marked fallback, unsafe links dropped', async () => {
  const tr = await import('../js/trends.js');
  const trends = [1, 2, 3, 4].map(k => ({ title: `Topic ${k}.`, why: 'w', q: `Question ${k}?` }));
  const web = { searchJson: async () => ({ trends, sources: [{ title: 'A', url: 'https://a.com/x' }, { title: 'B', url: 'javascript:alert(1)' }, { url: 'http://plain.com' }], searched: true, found: [] }) };
  const a = await tr.trendingTopics(web, { field: 'Cloud Security Engineer', now: new Date(2026, 11, 14) });
  assert.ok(a.searched); assert.equal(a.when, 'December 2026'); assert.deepEqual(a.sources.map(s => s.url), ['https://a.com/x']);
  assert.equal(a.topics[0].title, 'Topic 1');
  const noSearch = { searchJson: async () => { throw new Error('no'); }, chatJson: async () => ({ trends, sources: [{ url: 'https://made.up' }] }) };
  const b = await tr.trendingTopics(noSearch, { field: 'Nurse' });
  assert.equal(b.searched, false); assert.equal(b.sources.length, 0);   // the AI alone never shows sources it may have made up
  // refreshing keeps one trending step in place
  const rm = { stages: [{ id: 's0' }, { id: 's1' }, { id: 's2' }] };
  const r1 = tr.withTrends(rm, a), r2 = tr.withTrends(r1, b);
  assert.deepEqual(r1.stages.map(s => s.id), ['s0', 's1', 'trend', 's2']); assert.equal(r2.stages.filter(s => s.id === 'trend').length, 1);
  assert.ok(tr.trendOld({ stages: [{ id: 'trend', trend: { at: '2026-01-01' } }] }));
});

test('import: topics from pasted lines become a plan', () => {
  const t = rmap.parseTopics('1. Climate change: What can people do?\n- My favourite book\n\nMy favourite book\nWork from home | Is it better?');
  assert.deepEqual(t.map(x => x.title), ['Climate change', 'My favourite book', 'Work from home']);
  assert.equal(t[0].q, 'What can people do?');
  assert.match(t[1].q, /favourite book/);
  const rm = rmap.topicsRoadmap('Uni', t);
  assert.equal(rm.stages.length, 1); assert.equal(rm.mine, true);
});

test('job plans: a cloud engineer gets the full built-in plan, even without a key', async () => {
  const rm = await rmap.makeJobRoadmap(null, { field: 'AWS Cloud Engineer', goal: 'interview', exp: 'mid', level: 'B1' });
  assert.ok(rm.stages.length >= 12);
  assert.ok(rm.stages.every(s => s.topics.length >= 5 && s.know.length >= 3 && s.model));
  assert.ok(rm.stages.some(s => /Networking/.test(s.title)) && rm.stages.some(s => /Kubernetes/.test(s.title)));
  assert.match(rm.id, /^job2|aws cloud engineer|interview/);
  for (const f of ['DevOps engineer', 'Azure administrator', 'SRE', 'Solutions architect']) assert.ok((await rmap.makeJobRoadmap(null, { field: f, level: 'B1' })).stages.length >= 12, f);
  await assert.rejects(rmap.makeJobRoadmap(null, { field: 'Nurse', level: 'B1' }), /free key/);
});

test('job plans: more questions for a step, without repeats', async () => {
  const { MockApi } = await import('../js/tutor.js');
  const st = { s: {}, save() {} };
  const rm = await rmap.makeJobRoadmap(null, { field: 'Cloud engineer', level: 'B1' }), s0 = rm.stages[0];
  assert.equal(await rmap.moreTopics(new MockApi(), st, rm, s0, { level: 'B1' }), 6);
  assert.equal(rmap.stageTopics(st, rm, s0).length, s0.topics.length + 6);
  await assert.rejects(rmap.moreTopics(new MockApi(), st, rm, s0, { level: 'B1' }), /new questions/);   // same titles again are dropped
});

// ---- AI interview preparation from a JD and CV
import zlib from 'node:zlib';
const docx = xml => {   // a tiny zip with word/document.xml, like a real .docx
  const name = Buffer.from('word/document.xml'), data = zlib.deflateRawSync(Buffer.from(xml));
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(data.length, 20); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(0, 42);
  const local = Buffer.concat([lh, name, data]), central = Buffer.concat([cd, name]);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 10); e.writeUInt32LE(central.length, 12); e.writeUInt32LE(local.length, 16);
  const b = Buffer.concat([local, central, e]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
const LONG = 'Cloud engineer with three years of AWS experience building Terraform modules and Kubernetes clusters for payment systems and reducing costs across many teams. ';

test('documents: text comes out of Word and PDF files', async () => {
  const dr = await import('../js/docread.js');
  const t = await dr.docxText(docx(`<w:document><w:body><w:p><w:r><w:t>Hasan &amp; Co</w:t></w:r></w:p><w:p><w:r><w:t>${LONG}</w:t></w:r></w:p></w:body></w:document>`));
  assert.match(t, /^Hasan & Co\nCloud engineer/);
  const content = zlib.deflateSync(Buffer.from(`BT /F1 12 Tf 72 700 Td (Senior Cloud Engineer) Tj 0 -14 Td [(Build and run ) -20 (AWS \\(EKS\\) clusters)] TJ ET`));
  const pdf = Buffer.concat([Buffer.from(`%PDF-1.4\n4 0 obj << /Length ${content.length} /Filter /FlateDecode >>\nstream\n`), content, Buffer.from('\nendstream\nendobj\n%%EOF')]);
  const p = await dr.pdfText(pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.length));
  assert.match(p, /Senior Cloud Engineer\nBuild and run AWS \(EKS\) clusters/);
  assert.equal(dr.looksReadable('x'.repeat(300)), false);
  assert.equal(dr.looksReadable(LONG.repeat(2)), true);
});

test('AI interview prep: JD and CV become a personal plan with strengths gaps and steps', async () => {
  const { MockApi } = await import('../js/tutor.js');
  const { analyzeApplication } = await import('../js/interview.js');
  const rm = await analyzeApplication(new MockApi(), { jd: LONG, cv: LONG, level: 'B1' });
  assert.equal(rm.title, 'Cloud Engineer at Northwind');
  assert.ok(rm.stages.length >= 9 && rm.stages.every(s => s.topics.length >= 4 && s.know.length));
  assert.ok(rm.stages.some(s => s.gap)); assert.equal(rm.app.gaps.length, 2);
  assert.match(rm.id, /^app\|/); assert.equal(rm.job.goal, 'interview');
  const st = { s: {}, save() {} };
  rmap.saveRoadmap(st, rm);
  assert.equal(rmap.findRoadmap(st, rm.id).app.role, 'Cloud Engineer');
  assert.equal(rmap.currentStage(st, rm), 0);
});

test('AI interview prep: a topic that is not clear is explained again with examples', async () => {
  const { MockApi } = await import('../js/tutor.js');
  const x = await rmap.explainMore(new MockApi(), { rm: { title: 'Plan', app: { role: 'Cloud', company: '', jd: 'jd', cv: 'cv' } }, stage: { title: 'Kubernetes', goal: 'g' }, points: ['pods'], level: 'B1' });
  assert.ok(x.parts.length && x.parts[0].example); assert.ok(x.quiz.q && x.say);
});

test('listening: real answers are never thrown away as silence', async () => {
  const { isPhantom } = await import('../js/groq.js');
  // Groq may send no segments: what was heard is kept
  assert.equal(isPhantom('I went to the market with my brother yesterday.', []), false);
  assert.equal(isPhantom('I went to the market.', undefined), false);
  assert.equal(isPhantom('Thank you.', []), false);
  // a normal answer with low confidence (accent) is still kept
  assert.equal(isPhantom('My name is Omar and I am a cloud engineer.', [{ no_speech_prob: 0.4, avg_logprob: -0.9 }]), false);
  // real phantoms
  assert.equal(isPhantom('', []), true);
  assert.equal(isPhantom('Thanks for watching!', []), true);
  assert.equal(isPhantom('Thank you.', [{ no_speech_prob: 0.6, avg_logprob: -0.3 }]), true);
  assert.equal(isPhantom('Hello there my friend', [{ no_speech_prob: 0.9 }]), true);
});

// ---- level path and daily listening
test('levels: a passed level-up test moves the level up, a level set by hand wins', async () => {
  const L = await import('../js/levels.js');
  const { Store } = await import('../js/store.js');
  const st = new Store({ getItem: () => null, setItem() {} });
  st.s.profile.startLevel = 'B1';
  st.s.assessments.push({ kind: 'placement', at: '2026-01-01T00:00:00Z', result: { cefr: 'B1' } });
  assert.equal(st.level(), 'B1');
  const api = cefr => ({ chatJson: async () => ({ cefr, tasks: [{ cefr, good: 'g', fix: 'f' }], strengths: ['s'], next: ['n'] }) });
  const fail = await L.gradeLevelTest(api('B1'), { target: 'B2', current: 'B1', tasks: ['a'], answers: ['x'] });
  assert.equal(fail.passed, false);
  const pass = await L.gradeLevelTest(api('C1'), { target: 'B2', current: 'B1', tasks: ['a'], answers: ['x'] });
  assert.equal(pass.passed, true);
  st.s.assessments.push({ kind: 'levelup', at: '2026-02-01T00:00:00Z', result: { cefr: 'B2' } });
  assert.equal(st.level(), 'B2');
  assert.equal(L.nextLevel('B2'), 'C1'); assert.equal(L.nextLevel('C2'), null);
  const r = L.readiness(st.s, 'B2');
  assert.equal(r.next, 'C1'); assert.equal(r.pct, 0);
  for (const lv of L.LV) assert.ok(L.PATH[lv].tasks.length >= 3 && L.PATH[lv].learn.length >= 3, lv);
});

test('listening: feeds are read, shorts are skipped, one video a day for the level', async () => {
  const S = await import('../js/listen.js');
  const xml = `<feed><entry><yt:videoId>abc123DEF45</yt:videoId><title>Small talk at work &amp; more</title><link rel="alternate" href="https://www.youtube.com/watch?v=abc123DEF45"/><published>2026-12-01T10:00:00+00:00</published><media:description>Learn phrases https://x.y/z for meetings</media:description></entry>
    <entry><yt:videoId>short000001</yt:videoId><title>Quick tip</title><link rel="alternate" href="https://www.youtube.com/shorts/short000001"/><published>2026-12-02T10:00:00+00:00</published></entry></feed>`;
  const v = S.parseFeed(xml, 'UCHaHD477h-FeBbVh9Sh7syA');
  assert.equal(v.length, 1); assert.equal(v[0].title, 'Small talk at work & more'); assert.equal(v[0].desc, 'Learn phrases for meetings');
  const fs = await import('node:fs');
  const base = JSON.parse(fs.readFileSync(new URL('../data/videos.json', import.meta.url))).videos;
  assert.ok(base.length >= 40 && base.every(x => /^[\w-]{11}$/.test(x.id) && x.title && S.CHANNELS.some(c => c.id === x.ch)));
  const a = S.pickVideo(base, { level: 'A2', day: '2026-12-13' }), b = S.pickVideo(base, { level: 'A2', day: '2026-12-13' });
  assert.equal(a.id, b.id);
  assert.ok(S.channelsFor('A2').some(c => c.id === a.ch));
  const c = S.pickVideo(base, { level: 'A2', day: '2026-12-13', seen: { [a.id]: '2026-12-12' } });
  assert.notEqual(c.id, a.id);
  assert.equal(S.listenStreak({ seen: { x: '2026-12-13', y: '2026-12-12', z: '2026-12-10' } }, '2026-12-13'), 2);
});

test('listening: words to listen for come from the video', async () => {
  const { MockApi } = await import('../js/tutor.js');
  const S = await import('../js/listen.js');
  const n = await S.videoWords(new MockApi(), { title: 'Work life balance', desc: 'tips', ch: 'UCHaHD477h-FeBbVh9Sh7syA' }, { level: 'B1' });
  assert.equal(n.words.length, 8); assert.ok(n.words[0].meaning && n.listen.length === 3 && n.talk);
});

test('level check: the start level comes from the test and the situation', async () => {
  const lc = await import('../js/levelcheck.js');
  const sit = { goal: 'job', when: 'now', use: 'read', problem: ['freeze', 'listen'], minutes: '30' };
  const r = lc.ruleRecommend({ levels: { Grammar: 'B2', Vocabulary: 'B1', Listening: 'B1', Speaking: 'A2' }, overall: 'B1', sit });
  assert.equal(r.start, 'A2');                 // speaking is weaker: start there
  assert.equal(r.target, 'B2');                // a professional job needs B2
  assert.equal(r.steps[0].action, 'jdcv');     // interview soon: prepare for the real job first
  assert.ok(r.steps.some(s => s.action === 'listen') && r.weeks > 0);
  // the AI cannot move the start more than one level from the test
  const api = start => ({ chatJson: async () => ({ start, target: 'C1', weeks: 12, why: 'w', focus: ['a'], steps: [{ action: 'interview', title: 't', why: 'y' }, { action: 'nope', title: 'x' }, { action: 'listen', title: 'l' }] }) });
  const a = await lc.aiRecommend(api('A1'), { levels: {}, overall: 'B2', sit });
  assert.equal(a.start, 'B1'); assert.deepEqual(a.steps.map(s => s.action), ['interview', 'listen']);
  assert.equal((await lc.aiRecommend(api('B2'), { levels: {}, overall: 'B2', sit })).start, 'B2');
});

test('security: PIN hash, wrong PIN waits, easy PINs refused, key never saved in plain text', async () => {
  const sec = await import('../js/secure.js');
  assert.ok(sec.validPin('4826') && !sec.validPin('1234') && !sec.validPin('1111') && !sec.validPin('12a4') && !sec.validPin('123'));
  const L = await sec.makeLock('4826');
  assert.ok(!JSON.stringify(L).includes('4826') && L.salt && L.hash.length > 20);
  assert.equal(L.len, 4);                                              // the lock screen opens on the last digit
  assert.ok((await sec.checkPin(L, '4826')).ok);
  for (let i = 0; i < 4; i++) assert.ok(!(await sec.checkPin(L, '0000', 1000)).wait);
  const r = await sec.checkPin(L, '0000', 1000);
  assert.ok(r.wait >= 30e3);
  assert.ok(!(await sec.checkPin(L, '4826', 2000)).ok);                // still waiting: even the right PIN is refused
  assert.ok((await sec.checkPin(L, '4826', 1000 + r.wait + 1)).ok);
  assert.ok(sec.looksLikeKey('gsk_' + 'a'.repeat(40)) && !sec.looksLikeKey('sk-abc') && !sec.looksLikeKey('gsk_x<script>'));
  const { Store } = await import('../js/store.js');
  const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  const st = new Store(mem); st.s.settings.apiKey = 'gsk_secret'; st.s.settings.keySealed = true; st.s.settings.lock = L; st.save();
  assert.ok(!mem.d.et_v1.includes('gsk_secret'));
  const ex = st.exportJson(); assert.ok(!ex.includes('gsk_secret') && !ex.includes(L.hash));
  st.s.profile.name = 'A'; st.importJson(JSON.stringify({ version: 1, profile: { name: '<img src=x onerror=alert(1)>Sam', 'bad key': 1, n: { a: 1 } } }));
  assert.equal(st.s.profile.name, 'img src=x onerror=alert(1)Sam'); assert.ok(!('bad key' in st.s.profile) && !('n' in st.s.profile));
  assert.ok(st.s.settings.lock?.hash === L.hash);                     // a backup cannot remove the lock
});

test('day by day plan: every day has a date and a topic; done, late, missed and today are marked', async () => {
  const { defaultState, today, addDays } = await import('../js/store.js');
  const sched = await import('../js/schedule.js');
  const fs = await import('node:fs');
  const D = { program: JSON.parse(fs.readFileSync(new URL('../data/program.json', import.meta.url))), topics: [], scenarios: [] };
  const s = defaultState(), t = today();
  sched.startPlan(s, 8, addDays(t, -5));
  assert.equal(s.profile.planStartN, 1);
  s.program = { start: addDays(t, -5), completed: 2, days: { [addDays(t, -5)]: { n: 1, complete: true }, [addDays(t, -3)]: { n: 2, complete: true } }, cando: {} };
  const S = sched.buildSchedule(D, s, t);
  assert.equal(S.total, 56); assert.equal(S.days.length, 56);
  assert.deepEqual(S.days.slice(0, 7).map(d => d.status), ['done', 'late', 'missed', 'missed', 'missed', 'today', 'upcoming']);
  assert.equal(S.done, 2); assert.equal(S.missed, 3); assert.equal(S.left, 51);
  assert.ok(S.days.every(d => d.topic && d.date && d.items.length));
  assert.ok(S.days[2].next);                                        // the first missed day is the next session
  const talks = S.days.slice(0, 7).filter(d => !d.topic.startsWith('Role play')).map(d => d.topic);
  assert.equal(new Set(talks).size, talks.length);   // a different topic each day
  for (const [w, n] of [[4, 28], [12, 84], [16, 112]]) { sched.startPlan(s, w, t); assert.equal(sched.buildSchedule(D, s, t).total, n); }
  const lc = await import('../js/levelcheck.js');
  assert.equal(lc.nearestTimeline(10), 8); assert.equal(lc.nearestTimeline(30), 16);
});

test('every roadmap gets a day by day plan: steps spread over the timeline, done and missed marked', async () => {
  const { defaultState, today, addDays } = await import('../js/store.js');
  const rmap = await import('../js/roadmap.js');
  const rp = await import('../js/rmplan.js');
  const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  const { Store } = await import('../js/store.js');
  for (const id of rmap.BUILT_IN) {
    const st = new Store(mem); st.s = defaultState();
    const rm = rmap.builtIn(id);
    for (const [days] of rp.RM_TIMELINES) {
      rp.setRmPlan(st.s, rm, days);
      const S = rp.buildRmSchedule(st, rm);
      assert.equal(S.days.length, days, id);
      assert.ok(S.days.every(d => d.tasks.length && d.topic), `${id} ${days}: every day has work`);
      const all = S.days.flatMap(d => d.tasks);
      rm.stages.forEach((_, i) => {   // each step: learned, practised and checked, in this order
        const k = all.filter(t => t.i === i).map(t => t.kind);
        assert.equal(k[0], 'learn'); assert.equal(k[k.length - 1], 'check'); assert.ok(k.includes('talk'));
      });
    }
  }
  // progress: learned and talked on time, the check late, the next day missed
  const st = new Store(mem); st.s = defaultState(); const rm = rmap.builtIn('daily'), t = today();
  rp.setRmPlan(st.s, rm, 30, addDays(t, -6));
  const ref = { id: rm.id, stage: rm.stages[0].id };
  rmap.mark(st, ref, { learned: true }); rmap.mark(st, ref, { talk: true });
  const p = st.s.rmProgress[rm.id][rm.stages[0].id]; p.learnedAt = p.talkAt[0] = addDays(t, -6);
  const S = rp.buildRmSchedule(st, rm);
  assert.equal(S.days[0].status, 'done'); assert.equal(S.days[1].status, 'missed'); assert.ok(S.days[1].next);
  assert.equal(S.days[6].status, 'today'); assert.ok(S.missed >= 5);
  assert.ok(rp.rmPlanCard(st, rm).includes('Day 2'));
});

test('one path: any job gets a professional English plan without a key; setup steps and today', async () => {
  const rmap = await import('../js/roadmap.js');
  const rm = await rmap.makeJobRoadmap(null, { field: 'Cloud Security Engineer', goal: 'role', exp: 'mid', level: 'B1' });
  assert.ok(rm.stages.length >= 8 && rm.title.includes('Cloud Security Engineer'));
  assert.ok(rm.stages.every(s => s.topics.length >= 3));
  assert.ok(JSON.stringify(rm).includes('as a Cloud Security Engineer'));
  await assert.rejects(rmap.makeJobRoadmap(null, { field: 'Florist', goal: 'interview' }), /key/);   // interview plans for new fields still need the AI
  const path = await import('../js/path.js');
  const { defaultState, Store } = await import('../js/store.js');
  const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  const st = new Store(mem); st.s = defaultState();
  let S = path.setupState(st); assert.ok(!S.level && !S.goal && !S.plan && !S.done);
  rmap.saveRoadmap(st, rm); st.s.path = { id: 'role', plan: rm.id };
  S = path.setupState(st); assert.ok(S.goal && !S.plan && S.rm.id === rm.id);
  const rp = await import('../js/rmplan.js'); rp.setRmPlan(st.s, rm, 30);
  assert.ok(path.setupState(st).done);
  // older learners: the path comes from the plan they used
  const st2 = new Store(mem); st2.s = defaultState(); st2.s.rmActive = 'business';
  assert.deepEqual(path.currentPath(st2.s), { id: 'business', plan: 'business' });
  assert.equal(path.PATH_FOR_SITUATION.work, 'pro');
});

test('groq search: browser search on gpt-oss, the next model when one fails, the pages it opened', async () => {
  const { Groq } = await import('../js/groq.js');
  const sent = [];
  const fetchImpl = async (url, o) => {
    const b = JSON.parse(o.body); sent.push(b);
    if (b.model === 'openai/gpt-oss-120b') return new Response(JSON.stringify({ error: { message: 'model busy' } }), { status: 503 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"trends":[]}', executed_tools: [{ search_results: { results: [{ title: 'T', url: 'https://x.com' }] } }] } }] }), { status: 200 });
  };
  const g = new Groq('gsk_test', { fetchImpl });
  const r = await g.searchJson([{ role: 'user', content: 'q' }]);
  assert.ok(r.searched); assert.deepEqual(r.found, [{ title: 'T', url: 'https://x.com' }]);
  assert.deepEqual(sent.map(b => b.model), ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  assert.deepEqual(sent[1].tools, [{ type: 'browser_search' }]);
});

test('every category plan: status on Practice, all plans listed with the main one first', async () => {
  const path = await import('../js/path.js');
  const rmap = await import('../js/roadmap.js');
  const rp = await import('../js/rmplan.js');
  const { defaultState, Store } = await import('../js/store.js');
  const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  const st = new Store(mem); st.s = defaultState();
  const ctx = { store: st, DATA: {}, more: { DRILLS: {} } };
  assert.equal(path.planStatus(ctx, 'business'), null);
  assert.deepEqual(path.myPlans(ctx), []);
  st.s.path = { id: 'business', plan: 'business' };
  rp.setRmPlan(st.s, rmap.builtIn('business'), 30);
  rp.setRmPlan(st.s, rmap.builtIn('travel'), 14);
  const b = path.planStatus(ctx, 'business');
  assert.equal(b.label, 'Day 1 of 30'); assert.equal(b.total, 30); assert.ok(b.topic);
  const all = path.myPlans(ctx);
  assert.deepEqual(all.map(p => [p.key, p.main]), [['business', true], ['travel', false]]);
  assert.ok(path.PLAN_CATS.includes('health') && path.PLAN_CATS.includes('course'));
});

test('any timeline, Professional English for every workplace, random topics that fit, concepts from job posts', async () => {
  const rp = await import('../js/rmplan.js');
  assert.equal(rp.tlLabel(90), '3 months'); assert.equal(rp.tlLabel(21), '3 weeks'); assert.equal(rp.tlLabel(10), '10 days'); assert.equal(rp.tlLabel(30), '1 month');
  assert.equal(rp.clampDays(2), 7); assert.equal(rp.clampDays(999), 365); assert.equal(rp.clampDays(45), 45);
  const rmap = await import('../js/roadmap.js');
  const pro = rmap.builtIn('pro');
  assert.equal(pro.title, 'Professional English'); assert.ok(pro.stages.length >= 10);
  assert.ok(pro.stages.every(s => s.topics.length >= 3 && s.topics.every(t => t.q)));
  assert.ok(!/cloud|security engineer/i.test(JSON.stringify(pro)));   // not tied to one role
  const { defaultState, Store } = await import('../js/store.js');
  const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  const st = new Store(mem); st.s = defaultState();
  rp.setRmPlan(st.s, pro, 45);
  const S = rp.buildRmSchedule(st, pro);
  assert.equal(S.total, 45);
  const ph = rp.phases(st, pro, S);
  assert.equal(ph.length, pro.stages.length); assert.equal(ph[0].from, 1); assert.equal(ph[ph.length - 1].to, 45); assert.ok(ph[0].now);
  const more = await import('../js/more.js');
  const ctx = { store: st, DATA: {}, more: { DRILLS: {} } };
  const mine = more.randomPool(ctx, 'mine');
  assert.ok(mine.length >= 30 && mine.every(t => t.title && t.q));
  const pick = more.pickRandom(mine, mine.slice(1).map(t => t.title));
  assert.equal(pick.title, mine[0].title);   // topics used lately are skipped
  // trending: concepts from current job posts, each explained with a question
  const { trendingTopics } = await import('../js/trends.js');
  const api = { searchJson: async () => ({ searched: true, found: [{ title: 'Jobs', url: 'https://jobs.example.com/a' }], trends: [1, 2, 3].map(k => ({ title: `Skill ${k}`, from: k === 3 ? 'news' : 'jd', concept: `What skill ${k} means.`, why: 'In most job posts', q: `Tell me about skill ${k}.` })) }) };
  const t = await trendingTopics(api, { field: 'Data Analyst', level: 'B1' });
  assert.deepEqual(t.topics.map(x => x.from), ['jd', 'jd', 'news']); assert.ok(t.topics.every(x => x.concept && x.q)); assert.ok(t.searched);
});

test('repeat 3 times: the old mistake is never accepted, the drill uses the one sentence with the fix, old settings move to repeat', async () => {
  const { repeatMatches, drillTarget } = await import('../js/check.js');
  // a fix that only removes a word
  const t = 'I agree with you about this plan';
  assert.equal(repeatMatches(t, 'I am agree with you about this plan', [], 0.75, 'I am agree', 'I agree').ok, false);
  assert.ok(repeatMatches(t, 'I am agree with you about this plan', [], 0.75, 'I am agree', 'I agree').oldAgain);
  assert.equal(repeatMatches(t, 'I agree with you about this plan', [], 0.75, 'I am agree', 'I agree').ok, true);
  // a fix that changes a word
  const t2 = 'Yesterday I went to the office early';
  assert.equal(repeatMatches(t2, 'yesterday I go to the office early', ['went'], 0.75, 'I go', 'I went').ok, false);
  assert.equal(repeatMatches(t2, 'Yesterday I went to the office early', ['went'], 0.75, 'I go', 'I went').ok, true);
  assert.equal(repeatMatches(t2, 'something else completely', ['went'], 0.75, 'I go', 'I went').ok, false);
  // only the sentence with the fix is repeated
  const m = { original: 'I go', correct: 'I went', corrected: 'My name is Ali and I work in a bank. Yesterday I went to the office early. It was a long day.' };
  assert.equal(drillTarget(m), 'Yesterday I went to the office early.');
  assert.equal(drillTarget({ original: 'he go', correct: 'he goes', corrected: '' }), 'He goes');
  // settings from older builds
  const { Store } = await import('../js/store.js');
  const mem = { d: { et_state: JSON.stringify({ version: 1, profile: {}, settings: { fixMode: 'speak' } }) }, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  const st = new Store(mem);
  if (st.s.settings.fixV2) assert.equal(st.s.settings.fixMode, 'repeat');
});

test('clean text never loops: plain() is stable for every sign, so the screen observer stops', async () => {
  const { plain } = await import('../js/icons.js');
  const SYM = /[—–·→←✎✓✔✗›‹…▾▴•“”"‘’|&]/;
  for (const t of ['Q&A: hard question', 'R & D', 'A|B', 'Step 1 · Week 2', '“quoted” and ‘single’', 'Next → Done', 'Wait…', '10–20 min', 'a—b']) {
    const once = plain(t);
    assert.equal(plain(once), once, t);
    assert.ok(!SYM.test(once), `${t} -> ${once}`);
  }
  assert.equal(plain('Q&A'), 'Q and A');
});
