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

test('twelve languages, each with speech and voice codes; levels per language', () => {
  assert.equal(Object.keys(LANGS).length, 12);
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
  assert.match(p, /English meaning in brackets/);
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
