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
// recall: for reviews. The learner sees the meaning (or only hears the phrase) and says the English from memory.
// Looking at the English first still lets them practise, but it does not count as remembered.
export function sayDrill(ctx, { eyebrow = 'Say it', title, intro = '', items, meanings = true, recall = false, onDone, back }) {
  const list = items.map(asPhrase).filter(p => p.text);
  const res = [];
  let i = 0, tries = 0, typed = false, shown = false;
  const say = t => { ctx.voice.stop(); ctx.voice.rate = Math.min(ctx.S().rate, 0.95); ctx.voice.pick(ctx.S().voiceURI); ctx.voice.say(t); };
  const finish = () => onDone(res);
  const q = s => ctx.view.querySelector(s);
  const draw = () => {
    if (i >= list.length) return finish();
    const p = list[i], fromMeaning = recall && meanings && !!p.meaning, hidden = recall && !shown;
    const ask = fromMeaning ? 'How do you say this in English?' : 'Listen and say what you hear';
    ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><div class="eyebrow">${esc(eyebrow)}<span class="sep"></span>${i + 1} of ${list.length}</div><h1>${esc(title)}</h1>
      ${intro && i === 0 && !tries ? `<p class="lead">${esc(intro)}</p>` : ''}
      <div class="schbar"><i style="width:${Math.round((i / list.length) * 100)}%"></i></div>
      <div class="card sayc">${hidden ? `<p class="muted small sayask">${ask}</p>${fromMeaning ? `<p class="sayt">${esc(p.meaning)}</p>` : '<p class="sayt sayhid">• • •</p>'}
          <div class="btnrow center">${fromMeaning ? '' : '<button class="btn small" id="hear">🔊 Hear it again</button>'}<button class="btn small ghost" id="show">Show the English</button></div>`
        : `<p class="sayt">${esc(p.text)}</p>${meanings && p.meaning ? `<p class="muted sayu">${esc(p.meaning)}</p>` : ''}<button class="btn small" id="hear">🔊 Hear it</button>`}</div>
      <button class="btn primary big" id="rec">🎙 Say it now</button>
      <div id="tbx" ${typed ? '' : 'hidden'}><input id="ta" placeholder="Type it here if the mic does not work"><button class="btn" id="tsend">Check</button></div>
      <p class="muted center" id="status">${tries ? `Try ${tries + 1}. Say the full sentence.` : hidden ? (fromMeaning ? 'Say it from memory. It is fine to make mistakes.' : 'Say the full sentence you heard.') : 'Listen first, then say the full sentence.'}</p><div id="res"></div>
      <button class="btn ghost" id="skip" ${tries >= 2 ? '' : 'hidden'}>Skip this one</button>`;
    q('#bk').onclick = () => { ctx.stopListening?.(); ctx.voice.stop(); back(); };
    if (q('#hear')) q('#hear').onclick = () => say(p.text);
    if (q('#show')) q('#show').onclick = () => { shown = true; draw(); say(p.text); };
    q('#skip').onclick = () => { res.push({ ...p, ok: false }); next(); };
    const next = () => { i++; tries = 0; shown = false; draw(); };
    const check = said => {
      const r = saidRight(p.text, said || '');
      const box = q('#res'); if (!box) return;
      if (r.ok) {
        const counted = !recall || !shown && !tries;   // a review counts only when said from memory the first time
        box.innerHTML = `<div class="card passcard"><b>${counted && recall ? 'Well remembered' : 'Well said'}</b>${hidden ? `<p class="sayt small">${esc(p.text)}</p>` : ''}<p class="muted small">You said: ${esc(said)}</p></div>`;
        res.push({ ...p, ok: counted }); ctx.feat?.addXp?.(ctx, counted ? 3 : 1, 'say');
        setTimeout(() => { if (ctx.view.contains(box)) next(); }, hidden ? 2000 : 1500);
        return;
      }
      tries++;
      if (recall && !shown) { shown = true; draw(); say(p.text); return showMiss(said, r, true); }   // not remembered: show it, then say it
      showMiss(said, r, false);
      say(p.text);
    };
    const showMiss = (said, r, first) => {
      const box = q('#res'), miss = r.missing.slice(0, 5);
      box.innerHTML = `<div class="card failcard"><b>${first ? 'Here it is. Now say it' : 'Almost. Say it again'}</b><p class="muted small">You said: ${esc(said || 'nothing I could hear')}</p>${miss.length && !first ? `<p class="small">Missing words: <b>${esc(miss.join(', '))}</b></p>` : ''}</div>`;
      q('#status').textContent = `Try ${tries + 1}. Hear it once more, then say the full sentence.`;
      if (tries >= 2) q('#skip').hidden = false;
    };
    q('#rec').onclick = async () => {
      const b = q('#rec'); b.disabled = true;
      const t = await ctx.listenOnce({ status: q('#status'), pauseMs: 1400, maxS: 25 });
      if (!ctx.view.contains(b)) return;
      b.disabled = false;
      if (!t) { typed = true; q('#tbx').hidden = false; return; }   // no mic: typing still checks the words
      check(t.text);
    };
    q('#tsend').onclick = () => check(q('#ta').value.trim());
    window.scrollTo(0, 0);
    if (!tries && (!recall || shown || !(meanings && p.meaning)) && !(recall && shown)) say(p.text);   // listen mode plays it, meaning mode does not give it away
  };
  draw();
}

// before a plan day: say 3 phrases from earlier steps that are due today
export function warmUp(ctx, next) {
  const s = ctx.store.s, due = duePhrases(s, today(), 3);
  if (due.length < 2 || s.warmDay === today()) return next();
  sayDrill(ctx, { eyebrow: 'Warm up', title: 'Phrases from before', intro: 'Say these again so you never forget them. It takes one minute.',
    items: due, meanings: showMeaning(ctx.store.level()), recall: true, back: () => { s.warmDay = today(); ctx.store.save(); next(); },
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
    items: due, meanings: showMeaning(ctx.store.level()), recall: true, back,
    onDone: res => {
      res.forEach((r, k) => reviewPhrase(s, due[k].key, r.ok));
      s.warmDay = today(); ctx.store.save();
      ctx.toast(`${res.filter(r => r.ok).length} of ${res.length} phrases said well`, 2500);
      back();
    } });
}

// ---------------------------------------------------------------- sentence patterns
export const fillFrame = (frame, w) => frame.replace('___', w);
// the learner's own sentence keeps the fixed words of the frame, in order, with their own words in the gap
export function patternOk(frame, said) {
  const [a, b = ''] = frame.split('___'), A = normWords(a), B = normWords(b), W = normWords(said);
  const at = (part, from) => { if (!part.length) return from; for (let k = from; k + part.length <= W.length; k++) if (part.every((x, j) => W[k + j] === x)) return k; return -1; };
  const i = at(A, 0); if (i < 0) return { ok: false, gap: '' };
  const start = i + A.length, j = B.length ? at(B, start + 1) : W.length;
  if (j < 0 || j <= start) return { ok: false, gap: '' };
  return { ok: true, gap: W.slice(start, j).join(' ') };
}
export function patternDrill(ctx, { patterns, meanings = true, onDone, back }) {
  const out = [];
  const step = k => {
    if (k >= patterns.length) return onDone(out);
    const p = patterns[k], again = () => step(k);
    ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Sentence pattern<span class="sep"></span>${k + 1} of ${patterns.length}</div><h1>${esc(p.frame.replace('___', '_____'))}</h1>
      ${meanings ? `<p class="lead">${esc(p.meaning.replace('___', '_____'))}</p>` : ''}
      <div class="card"><p class="muted small" style="margin-top:0">One pattern, many sentences. Learn the pattern once, then put any words in the gap.</p>
        ${p.swaps.map(w => `<p class="patl">${esc(p.frame.split('___')[0])}<b>${esc(w)}</b>${esc(p.frame.split('___')[1] || '')}</p>`).join('')}</div>
      <button class="btn primary" id="go">Say the ${p.swaps.length} sentences</button>`;
    ctx.view.querySelector('#bk').onclick = back;
    ctx.view.querySelector('#go').onclick = () => sayDrill(ctx, { eyebrow: 'Sentence pattern', title: p.frame.replace('___', '_____'),
      items: p.swaps.map(w => ({ text: fillFrame(p.frame, w), meaning: meanings ? fillFrame(p.meaning, w) : '' })), meanings, back: again,
      onDone: res => own(k, p, res.filter(r => r.ok).length) });
  };
  const own = (k, p, said) => {
    let tries = 0;
    ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Your own sentence</div><h1>${esc(p.frame.replace('___', '_____'))}</h1>
      <p class="lead">Now use the pattern with your own words. Say something true about you or your work.</p>
      ${meanings ? `<p class="muted">${esc(p.meaning.replace('___', '_____'))}</p>` : ''}
      <button class="btn primary big" id="rec">🎙 Say my sentence</button>
      <p class="muted center" id="status"></p><div id="res"></div><button class="btn ghost" id="skip" hidden>Skip this one</button>`;
    const q = s => ctx.view.querySelector(s);
    q('#bk').onclick = () => { ctx.stopListening?.(); step(k); };
    q('#skip').onclick = () => { out.push({ frame: p.frame, said, own: '' }); step(k + 1); };
    q('#rec').onclick = async () => {
      q('#rec').disabled = true;
      const t = await ctx.listenOnce({ status: q('#status'), pauseMs: 1500, maxS: 25 });
      if (!q('#rec')) return;
      q('#rec').disabled = false;
      if (!t) return;
      const r = patternOk(p.frame, t.text);
      if (r.ok) {
        q('#res').innerHTML = `<div class="card passcard"><b>Your own sentence. Great</b><p>${esc(t.text)}</p></div>`;
        q('#status').textContent = ''; ctx.feat?.addXp?.(ctx, 5, 'pattern');
        out.push({ frame: p.frame, said, own: t.text });
        setTimeout(() => { if (q('#res')) step(k + 1); }, 1800);
        return;
      }
      tries++;
      q('#res').innerHTML = `<div class="card failcard"><b>Use the pattern</b><p class="muted small">You said: ${esc(t.text || 'nothing I could hear')}</p><p class="small">Start with <b>${esc(p.frame.split('___')[0].trim() || p.frame)}</b> and put your words in the gap.</p></div>`;
      if (tries >= 2) q('#skip').hidden = false;
    };
  };
  step(0);
}
