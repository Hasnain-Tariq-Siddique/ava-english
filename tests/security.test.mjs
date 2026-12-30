// build 60: security
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { cleanData, Store } from '../js/store.js';
import { extractJson } from '../js/groq.js';

const X = '<img src=x onerror=alert(1)>';
test('no HTML gets in from a backup file or an AI answer', () => {
  const m = new Map(), s = new Store({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) });
  s.importJson(JSON.stringify({ version: 1, profile: { name: 'A' + X, situation: { goal: X } }, xp: 5, sessions: [{ at: 'x', answers: X, lines: [{ who: 'me', text: X }] }],
    days: { [X]: { answers: X } }, badges: { [X]: X }, roadmaps: [{ id: X }] }));
  assert.ok(!/[<>]/.test(JSON.stringify(s.s)));
  assert.ok(!/[<>]/.test(JSON.stringify(extractJson(`{"score":"${X}","a":[{"b":"${X}"}]}`))));
});
test('odd names and endless nesting are dropped', () => {
  const o = cleanData(JSON.parse('{"__proto__":{"x":1},"constructor":1,"ok":2}'));
  assert.deepEqual(Object.keys(o), ['ok']);
  assert.equal({}.x, undefined);
  let deep = 1; for (let i = 0; i < 5000; i++) deep = [deep];
  assert.ok(cleanData(deep));
});
test('the page allows only its own code files', () => {
  const html = readFileSync('index.html', 'utf8'), csp = html.match(/Content-Security-Policy" content="([^"]+)/)[1];
  assert.equal(csp.match(/script-src ([^;]+)/)[1], "'self'");
  assert.match(csp, /object-src 'none'/);
  assert.ok(!/<script(?![^>]*src=)/.test(html));
  for (const f of readdirSync('js')) assert.ok(!/\son(click|error|load|input|change|submit)=["']/.test(readFileSync('js/' + f, 'utf8')), f);
});
