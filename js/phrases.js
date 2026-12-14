// Learn by speaking: every phrase of a lesson is said out loud and checked, then saved to a phrase deck
// that comes back on spaced days (1, 3, 7, 14, 30) as a short warm up before the next plan day.
import { escapeHtml as esc, repeatMatches, normWords } from './check.js';
import { today, addDays } from './store.js';

const STEPS = [1, 3, 7, 14, 30];
export const SAY_OK = 0.75;
// a lesson phrase may be a plain string (older lessons) or { text, meaning }
export const asPhrase = p => (typeof p === 'string' ? { text: p, meaning: '' } : { text: String(p?.text || p?.say || ''), meaning: String(p?.meaning || '') });
// meanings in the learner's own language help beginners and lower intermediate learners
export const showMeaning = level => ['A1', 'A2', 'B1'].includes(level);
const keyOf = t => normWords(t).join(' ');

export function addPhrases(s, list, from = {}, d = today()) {
  const deck = (s.phrases ||= {});
  let n = 0;
  for (const raw of list) {
    const p = asPhrase(raw), k = keyOf(p.text);
    if (!k || deck[k]) continue;
    deck[k] = { text: p.text, meaning: p.meaning, rm: from.rm || '', stage: from.stage || '', step: 0, due: addDays(d, 1), added: d, ok: 0 };
    n++;
  }
  const keys = Object.keys(deck);
  if (keys.length > 400) keys.sort((a, b) => deck[a].added.localeCompare(deck[b].added)).slice(0, keys.length - 400).forEach(k => delete deck[k]);
  return n;
}
export function duePhrases(s, d = today(), n = 5) {
  return Object.entries(s.phrases || {}).filter(([, p]) => p.due <= d && p.step < STEPS.length)
    .sort((a, b) => a[1].due.localeCompare(b[1].due)).slice(0, n).map(([key, p]) => ({ key, ...p }));
}
export function reviewPhrase(s, key, passed, d = today()) {
  const p = (s.phrases || {})[key]; if (!p) return;
  p.step = passed ? p.step + 1 : 0;
  if (passed) p.ok = (p.ok || 0) + 1;
  p.due = addDays(d, STEPS[Math.min(p.step, STEPS.length - 1)]);
  if (p.step >= STEPS.length) p.due = '9999-12-31';   // learned for good
}
export const phraseStats = s => { const all = Object.values(s.phrases || {}); return { all: all.length, learned: all.filter(p => p.step >= 3).length }; };
export const saidRight = (target, said) => repeatMatches(target, said, [], SAY_OK);
// the sentences of a longer answer, short enough to say in one breath
export function chunks(text, max = 4) {
  return String(text || '').split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => normWords(x).length >= 3).slice(0, max);
}

// one phrase at a time: hear it, say it, see what was missing. Skip opens after 2 tries.
export function sayDrill(ctx, { eyebrow = 'Say it', title, intro = '', items, meanings = true, onDone, back }) {
  const list = items.map(asPhrase).filter(p => p.text);
  const res = [];
  let i = 0, tries = 0, typed = false;
  const say = t => { ctx.voice.stop(); ctx.voice.rate = Math.min(ctx.S().rate, 0.95); ctx.voice.pick(ctx.S().voiceURI); ctx.voice.say(t); };
  const finish = () => onDone(res);
  const draw = () => {
    if (i >= list.length) return finish();
    const p = list[i];
    ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><div class="eyebrow">${esc(eyebrow)}<span class="sep"></span>${i + 1} of ${list.length}</div><h1>${esc(title)}</h1>
      ${intro && i === 0 ? `<p class="lead">${esc(intro)}</p>` : ''}
      <div class="schbar"><i style="width:${Math.round((i / list.length) * 100)}%"></i></div>
      <div class="card sayc"><p class="sayt">${esc(p.text)}</p>${meanings && p.meaning ? `<p class="muted sayu">${esc(p.meaning)}</p>` : ''}
        <button class="btn small" id="hear">🔊 Hear it</button></div>
      <button class="btn primary big" id="rec">🎙 Say it now</button>
      <div id="tbx" ${typed ? '' : 'hidden'}><input id="ta" placeholder="Type it here if the mic does not work"><button class="btn" id="tsend">Check</button></div>
      <p class="muted center" id="status">${tries ? `Try ${tries + 1}. Say the full sentence.` : 'Listen first, then say the full sentence.'}</p><div id="res"></div>
      <button class="btn ghost" id="skip" ${tries >= 2 ? '' : 'hidden'}>Skip this one</button>`;
    ctx.view.querySelector('#bk').onclick = () => { ctx.stopListening?.(); ctx.voice.stop(); back(); };
    ctx.view.querySelector('#hear').onclick = () => say(p.text);
    ctx.view.querySelector('#skip').onclick = () => { res.push({ ...p, ok: false }); i++; tries = 0; draw(); };
    const check = said => {
      const r = saidRight(p.text, said || '');
      const box = ctx.view.querySelector('#res'); if (!box) return;
      if (r.ok) {
        box.innerHTML = `<div class="card passcard"><b>Well said</b><p class="muted small">You said: ${esc(said)}</p></div>`;
        res.push({ ...p, ok: true }); ctx.feat?.addXp?.(ctx, 2, 'say');
        setTimeout(() => { if (ctx.view.contains(box)) { i++; tries = 0; draw(); } }, 1100);
        return;
      }
      tries++;
      const miss = r.missing.slice(0, 5);
      box.innerHTML = `<div class="card failcard"><b>Almost. Say it again</b><p class="muted small">You said: ${esc(said || 'nothing I could hear')}</p>${miss.length ? `<p class="small">Missing words: <b>${esc(miss.join(', '))}</b></p>` : ''}</div>`;
      ctx.view.querySelector('#status').textContent = `Try ${tries + 1}. Hear it once more, then say the full sentence.`;
      if (tries >= 2) ctx.view.querySelector('#skip').hidden = false;
      say(p.text);
    };
    ctx.view.querySelector('#rec').onclick = async () => {
      const b = ctx.view.querySelector('#rec'); b.disabled = true;
      const t = await ctx.listenOnce({ status: ctx.view.querySelector('#status'), pauseMs: 1400, maxS: 25 });
      if (!ctx.view.contains(b)) return;
      b.disabled = false;
      if (!t) { typed = true; ctx.view.querySelector('#tbx').hidden = false; return; }   // no mic: typing still checks the words
      check(t.text);
    };
    ctx.view.querySelector('#tsend').onclick = () => check(ctx.view.querySelector('#ta').value.trim());
    window.scrollTo(0, 0);
    if (i === 0 || tries === 0) say(p.text);
  };
  draw();
}

// before a plan day: say 3 phrases from earlier steps that are due today
export function warmUp(ctx, next) {
  const s = ctx.store.s, due = duePhrases(s, today(), 3);
  if (due.length < 2 || s.warmDay === today()) return next();
  sayDrill(ctx, { eyebrow: 'Warm up', title: 'Phrases from before', intro: 'Say these again so you never forget them. It takes one minute.',
    items: due, meanings: showMeaning(ctx.store.level()), back: () => { s.warmDay = today(); ctx.store.save(); next(); },
    onDone: res => {
      res.forEach((r, k) => reviewPhrase(s, due[k].key, r.ok));
      s.warmDay = today(); ctx.store.save();
      ctx.toast(`${res.filter(r => r.ok).length} of ${res.length} phrases said well`, 2500);
      next();
    } });
}

// all phrases due today, any time from the Today list
export function reviewPhrases(ctx, back) {
  const s = ctx.store.s, due = duePhrases(s, today(), 8);
  if (!due.length) { ctx.toast('No phrases to say today', 2500); return back(); }
  sayDrill(ctx, { eyebrow: 'Phrases', title: 'Say them again', intro: 'Phrases from your lessons come back on day 1, 3, 7, 14 and 30.',
    items: due, meanings: showMeaning(ctx.store.level()), back,
    onDone: res => {
      res.forEach((r, k) => reviewPhrase(s, due[k].key, r.ok));
      s.warmDay = today(); ctx.store.save();
      ctx.toast(`${res.filter(r => r.ok).length} of ${res.length} phrases said well`, 2500);
      back();
    } });
}
