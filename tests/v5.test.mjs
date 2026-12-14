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
