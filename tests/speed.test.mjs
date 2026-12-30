// build 63: less waiting before Ava answers
import test from 'node:test';
import assert from 'node:assert/strict';
import { oggOpus, encodeOpus } from '../js/opus.js';
import { Groq, Gemini } from '../js/groq.js';

const J = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
test('the small sound file is a valid Ogg: page marks, order, end, length', () => {
  const b = oggOpus(Array.from({ length: 120 }, (_, i) => new Uint8Array(i % 7 ? 80 : 300).fill(i)), { skip: 312, samples48: 120 * 960 - 500 });
  const v = new DataView(b.buffer), pages = [];
  for (let o = 0; o < b.length;) {
    assert.equal(String.fromCharCode(...b.slice(o, o + 4)), 'OggS');
    const n = b[o + 26], size = b.slice(o + 27, o + 27 + n).reduce((a, x) => a + x, 0);
    pages.push({ flags: b[o + 5], seq: v.getUint32(o + 18, true), gran: v.getUint32(o + 6, true) }); o += 27 + n + size;
  }
  assert.deepEqual(pages.map(p => p.seq), [0, 1, 2, 3, 4]);
  assert.equal(pages[0].flags, 2); assert.equal(pages.at(-1).flags, 4); assert.equal(pages.at(-1).gran, 120 * 960 - 500 + 312);
});
test('without an encoder the plain WAV is sent', async () => {
  assert.equal(await encodeOpus(new Float32Array(1600)), null);
  let name; const g = new Groq('k', { fetchImpl: async (u, o) => (u.endsWith('/models') ? J({ data: [{ id: 'whisper-large-v3' }, { id: 'llama-3.3-70b-versatile' }] }) : (name = o.body.get('file').name, J({ text: 'Hello there', segments: [] }))) });
  assert.equal((await g.transcribe(new Float32Array(1600))).text, 'Hello there'); assert.equal(name, 'speech.wav');
});
test('the connection is opened early, but not again and again', async () => {
  let n = 0; const g = new Groq('k', { fetchImpl: async () => (n++, J({ data: [{ id: 'llama-3.3-70b-versatile' }] })) });
  g.warm(); g.warm(); await new Promise(r => setTimeout(r, 20)); assert.equal(n, 1);
});
test('Google: no thinking while talking; a model that needs it is asked once and remembered', async () => {
  const sent = []; let must = false;
  const g = new Gemini('AIza', { fetchImpl: async (u, o) => {
    if (u.endsWith('/models')) return J({ data: [{ id: 'models/gemini-3-flash' }] });
    const b = JSON.parse(o.body); sent.push(b.reasoning_effort); assert.ok(!('fast' in b));
    if (must && b.reasoning_effort === 'none') return J({ error: { message: 'This model only works in thinking mode.' } }, 400);
    return J({ choices: [{ message: { content: '{"a":1}' } }] });
  } });
  await g.transcribe(new Float32Array(1600)); await g.chatJson([]); assert.deepEqual(sent, ['none', 'low']);
  must = true; sent.length = 0; await g.transcribe(new Float32Array(1600)); await g.transcribe(new Float32Array(1600));
  assert.deepEqual(sent, ['none', 'low', 'low']);
});
