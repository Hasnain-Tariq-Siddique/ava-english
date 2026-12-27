// build 59: quick answers and interrupting Ava by voice
import test from 'node:test';
import assert from 'node:assert/strict';
import { Segmenter, FRAME, SR, looksDone, stripEcho } from '../js/vad.js';

let ph = 0;
const tone = amp => Float32Array.from({ length: FRAME }, () => { ph += 2 * Math.PI * 220 / SR; return amp * Math.sin(ph) * Math.SQRT2; });
const run = (s, amp, ms) => { const out = []; for (let t = 0; t < ms; t += 30) { const r = s.process(tone(amp)); if (r) out.push({ ...r, at: t }); } return out; };

test('a short pause gives the words early, and a finished sentence ends the turn sooner', () => {
  const s = new Segmenter({ endSilenceMs: 1500, maybeMs: 450 });
  run(s, 0.1, 2000);
  const m = run(s, 0.0005, 480).find(r => r.type === 'maybe');
  assert.ok(m && m.audio.length > SR);
  s.endSoon(m.id, 750);
  const e = run(s, 0.0005, 1500).find(r => r.type === 'end');
  assert.ok(e.at < 330, 'ends about 750 ms after the last word'); assert.equal(e.spec, m.id);
});
test('without a finished sentence the full waiting time stays', () => {
  const s = new Segmenter({ endSilenceMs: 1500, maybeMs: 450 });
  run(s, 0.1, 2000); const e = run(s, 0.0005, 2000).find(r => r.type === 'end');
  assert.ok(e.at >= 1440);
});
test('talking on makes the early words invalid', () => {
  const s = new Segmenter({ endSilenceMs: 1500, maybeMs: 450 });
  run(s, 0.1, 2000); const m = run(s, 0.0005, 600).find(r => r.type === 'maybe');
  run(s, 0.1, 600); s.endSoon(m.id, 750);
  const r = run(s, 0.0005, 2000);
  assert.equal(r.filter(x => x.type === 'maybe').length, 1); assert.ok(r.find(x => x.type === 'end').spec !== m.id);
  assert.ok(r.find(x => x.type === 'end').at >= 1440);
});
test("Ava's own echo does not interrupt her, a louder learner does", () => {
  const s = new Segmenter(); s.mode = 'ava';
  assert.equal(run(s, 0.05, 6000).length, 0);
  const st = run(s, 0.15, 600).find(r => r.type === 'start');
  assert.ok(st && st.at <= 300);
});
test('no echo (headphones): a normal voice interrupts', () => {
  const s = new Segmenter(); s.mode = 'ava';
  run(s, 0.0005, 1500); assert.ok(run(s, 0.03, 600).some(r => r.type === 'start'));
});
test('a false interruption makes it less sensitive', () => {
  const s = new Segmenter(); s.mode = 'ava';
  run(s, 0.02, 1500); assert.ok(run(s, 0.06, 600).some(r => r.type === 'start'));
  s.reset(); s.falseCut(); assert.ok(!run(s, 0.06, 900).some(r => r.type === 'start'));
});
test('listening to Ava does not make the room look noisy', () => {
  const s = new Segmenter(); s.mode = 'ava'; run(s, 0.08, 8000); s.mode = 'talk';
  assert.ok(run(s, 0.03, 600).some(r => r.type === 'start'));
});
test('finished or not', () => {
  for (const t of ['I went to the market yesterday.', 'Do you like tea?', '昨日は市場に行きました。', 'ذهبت إلى السوق أمس.']) assert.ok(looksDone(t), t);
  for (const t of ['I went there because', 'I went there because.', 'And then I...', 'Yes.', 'I like to.', '', 'My plan is, um.']) assert.ok(!looksDone(t), t);
});
test("Ava's words are taken out of what the microphone caught", () => {
  const ava = 'That sounds great! What did you do after work?';
  assert.equal(stripEcho('What did you do after work?', ava), '');
  assert.equal(stripEcho('sounds great what did wait I have a question', ava), 'wait I have a question');
  assert.equal(stripEcho('Wait, please stop.', ava), 'Wait, please stop.');
  assert.equal(stripEcho('What did I say?', ava), 'What did I say?');
});
