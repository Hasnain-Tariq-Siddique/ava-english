// Homework (assigned daily, checked by the app, tracked) + Retell and Daily-narration drills.
import { escapeHtml as esc, fluency, normWords } from './check.js';
import { addDays, dayOf, today } from './store.js';
import { checkAnswer } from './tutor.js';

const $ = id => document.getElementById(id);
const THEMES = ['your daily routine', 'your job or studies', 'a problem you solved recently', 'your favourite place in your city',
  'your plans for this year', 'a person who helped you', 'the best day of your last month', 'how you use your phone every day'];

// ---------------------------------------------------------------- pure logic (unit-tested)
export function chooseHomework(dayIndex, topicTitle) {
  const rota = ['talk2', 'sentences', 'words', 'roleplay'];
  const a = rota[dayIndex % rota.length], b = rota[(dayIndex + 1) % rota.length];
  const make = type => ({
    talk2: { type, title: `2-minute talk: ${THEMES[dayIndex % THEMES.length]}`, detail: 'Speak for at least 90 seconds without stopping. Record it in one go.' },
    sentences: { type, title: `10 sentences: ${topicTitle || 'today\'s lesson'}`, detail: 'Write 10 of your own sentences using today\'s lesson. Each one is checked.' },
    words: { type, title: 'Use 5 of today\'s words while speaking', detail: 'Use them in any talk, drill or homework today. Done automatically.' },
    roleplay: { type, title: 'Do one role play', detail: 'Any role play in Practice, Role plays. It is marked done by itself.' },
  }[type]);
  return [make(a), make(b)].map((h, i) => ({ id: `${h.type}${i}`, ...h, status: 'pending', result: null }));
}

// Yesterday's unfinished tasks become "missed" — never carried over (no pile-up).
export function rollHomework(hw, d = today()) {
  for (const [day, tasks] of Object.entries(hw)) if (day < d) for (const t of tasks) if (t.status === 'pending') t.status = 'missed';
  return hw;
}

export function homeworkStreak(hw, d = today()) {
  const allDone = x => (hw[x] || []).length > 0 && hw[x].every(t => t.status === 'done');
  let cur = allDone(d) ? d : addDays(d, -1), n = 0;
  while (allDone(cur)) { n++; cur = addDays(cur, -1); }
  return n;
}

export function storyCoverage(story, text) {
  const said = ' ' + normWords(text).join(' ') + ' ';
  const hits = story.key_points.map(p => p.some(w => said.includes(' ' + w.toLowerCase() + ' ') || said.includes(' ' + w.toLowerCase())));
  return { got: hits.filter(Boolean).length, total: hits.length, missed: story.key_points.filter((_, i) => !hits[i]).map(p => p[0]) };
}

// ---------------------------------------------------------------- store helpers
export function todayHomework(ctx) {
  const s = ctx.store.s; s.homework ||= {};
  rollHomework(s.homework);
  if (!s.homework[today()]) {
    const plan = ctx.more?.todayPlan?.(ctx);
    s.homework[today()] = chooseHomework(ctx.store.sprintDay() - 1, plan?.topic?.title);
    ctx.store.save();
  }
  autoComplete(ctx);
  return s.homework[today()];
}

function autoComplete(ctx) {
  const s = ctx.store.s, tasks = s.homework[today()] || [];
  let changed = false;
  for (const t of tasks) {
    if (t.status !== 'pending') continue;
    if (t.type === 'words') {
      const ids = s.daily[today()]?.words || [];
      const used = ids.filter(id => (s.vocab[id]?.used || 0) > 0).length;
      if (used >= Math.min(5, ids.length || 5)) { t.status = 'done'; t.result = `${used} words used`; changed = true; }
    }
    if (t.type === 'roleplay' && (s.sessions || []).some(x => x.scenario && x.answers > 0 && dayOf(x.end || x.at) === today())) {
      t.status = 'done'; t.result = 'role play done'; changed = true;
    }
  }
  if (changed) { ctx.store.save(); ctx.addXp?.(20); }
}

export function homeworkCard(ctx) {
  const tasks = todayHomework(ctx), s = ctx.store.s;
  const done = tasks.filter(t => t.status === 'done').length;
  const all = Object.values(s.homework).flat();
  return `<div class="card"><div class="row"><div class="grow"><h2>📝 Homework</h2><div class="muted small">${done} of ${tasks.length} done today${homeworkStreak(s.homework) ? `. ${homeworkStreak(s.homework)} day streak` : ''}</div></div></div>
    ${tasks.map((t, i) => `<button class="task ${t.status === 'done' ? 'done' : ''}" data-hw="${i}"><span class="tick">${t.status === 'done' ? '✓' : ''}</span><span class="grow">${esc(t.title)}${t.result ? `<br><span class="muted small">${esc(t.result)}</span>` : ''}</span><span class="muted">›</span></button>`).join('')}</div>`;
}

export function bindHomework(ctx, root) {
  const tasks = todayHomework(ctx);
  root.querySelectorAll('[data-hw]').forEach(b => (b.onclick = () => openHomework(ctx, tasks[+b.dataset.hw])));
}

function finish(ctx, t, result) {
  t.status = 'done'; t.result = result; ctx.store.save(); ctx.addXp?.(20);
  ctx.toast('Homework done ✓', 2500);
}

// ---------------------------------------------------------------- homework screens
async function openHomework(ctx, t) {
  if (t.status === 'done') return ctx.toast('Already done ✓');
  if (t.type === 'roleplay') return ctx.more.roleplays(ctx);
  if (t.type === 'words') return ctx.more.wordsView(ctx);
  if (t.type === 'talk2') return talkTwo(ctx, t);
  if (t.type === 'sentences') return sentences(ctx, t);
}

function shell(ctx, title, body) {
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Home</button><h1>${esc(title)}</h1>${body}`;
  $('bk').onclick = () => { ctx.stopListening?.(); ctx.go('home'); };
  ctx.setCleanup(() => ctx.stopListening?.());
  window.scrollTo(0, 0);
}

async function talkTwo(ctx, t) {
  shell(ctx, '📝 2-minute talk', `<div class="card"><p class="big">${esc(t.title.replace('2-minute talk: ', ''))}</p><p class="muted small">${esc(t.detail)} Ideas: what, when, who, why, how you felt.</p></div>
    <div class="card center"><div class="timer" id="t">0:00</div><div class="state" id="s"></div><div id="r" class="small" style="text-align:left"></div>
    <button class="btn primary" id="go">🎙 Start</button><button class="btn" id="done" hidden>I'm done</button></div>`);
  $('go').onclick = async () => {
    $('go').hidden = true; $('done').hidden = false; $('done').onclick = () => ctx.finishListening?.();
    const t0 = performance.now();
    const tick = setInterval(() => { if (!$('t')) return clearInterval(tick); const s = (performance.now() - t0) / 1000; $('t').textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; $('t').style.color = s >= 90 ? 'var(--ok)' : ''; }, 250);
    const r = await ctx.listenOnce({ status: $('s'), maxS: 150, pauseMs: 4000 });
    clearInterval(tick);
    if (!r || !$('r')) return;
    $('done').hidden = true;
    const f = fluency(r.words || []), secs = r.speechMs / 1000;
    const ok = secs >= 90;
    $('r').innerHTML = `${ok ? '<b class="good">✓ Done!</b>' : `<b class="bad">${Math.round(secs)} seconds. Aim for 90 seconds.</b>`} ${Math.round(f.wpm || 0)} words a minute · ${f.fillersPerMin?.toFixed(1) ?? 0} fillers a minute · ${f.longPauses || 0} long pauses<br><span class="muted">Checking grammar…</span>`;
    try {
      const c = await checkAnswer(ctx.api(), ctx.S().checkModel, r.text, t.title);
      if (c.mistakes.length) ctx.store.addMistakes(null, c.mistakes);
      $('r').innerHTML += `<br>${c.mistakes.length ? c.mistakes.map(m => `<span class="strike">${esc(m.original)}</span>&nbsp; <span class="good">${esc(m.correct)}</span>`).join('<br>') + '<br><span class="muted">Saved for practice.</span>' : '<span class="good">No clear mistakes.</span>'}`;
    } catch {}
    if (ok) finish(ctx, t, `${Math.round(secs)} seconds spoken, ${Math.round(f.wpm || 0)} words a minute`);
    else { $('go').hidden = false; $('go').textContent = '🎙 Try again'; }
  };
}

async function sentences(ctx, t) {
  shell(ctx, '📝 10 sentences', `<div class="card"><p>${esc(t.title.replace('10 sentences: ', 'Lesson: '))}</p><p class="muted small">One sentence per line. Use the lesson's grammar and your own life.</p>
    <textarea id="txt" rows="11" placeholder="1. ...&#10;2. ..."></textarea><button class="btn primary" id="chk" style="margin-top:8px">Check my sentences</button></div><div id="out"></div>`);
  $('chk').onclick = async () => {
    const lines = $('txt').value.split('\n').map(l => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(l => normWords(l).length >= 4);
    if (lines.length < 10) return ctx.toast(`Write 10 sentences of at least 4 words (you have ${lines.length}).`, 3500);
    $('chk').disabled = true; $('chk').textContent = 'Checking…';
    let ok = 0; const rows = [];
    for (const l of lines.slice(0, 12)) {
      try {
        const c = await checkAnswer(ctx.api(), ctx.S().checkModel, l, t.title);
        if (!c.mistakes.length) ok++; else ctx.store.addMistakes(null, c.mistakes);
        rows.push(c.mistakes.length ? `<p class="small">✗ ${esc(l)}<br>${c.mistakes.map(m => `<span class="strike">${esc(m.original)}</span>&nbsp; <span class="good">${esc(m.correct)}</span>`).join(' · ')}</p>` : `<p class="small good">✓ ${esc(l)}</p>`);
      } catch (e) { rows.push(`<p class="small">${esc(l)}, not checked (${esc(e.message)})</p>`); }
    }
    $('out').innerHTML = `<div class="card"><h2>${ok} of ${lines.length} correct</h2>${rows.join('')}</div>`;
    $('chk').disabled = false; $('chk').textContent = 'Check again';
    if (ok >= 8) finish(ctx, t, `${ok} of ${lines.length} sentences correct`);
    else ctx.toast('Fix the marked sentences and check again (8 correct needed).', 3500);
  };
}

// ---------------------------------------------------------------- retell drill
export async function retell(ctx, stories, back) {
  const lv = ['A1', 'A2', 'B1', 'B2', 'C1'].indexOf(ctx.store.level());
  const pool = stories.filter(s => ['A1', 'A2', 'B1', 'B2', 'C1'].indexOf(s.level) <= lv + 1);
  const st = pool[Math.floor(Math.random() * pool.length)] || stories[0];
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>🎧 Retell</h1>
    <div class="card"><p>Listen to a short story (about 1 minute). Then tell it again in your own words.</p><p class="muted small">You can listen twice. The text is hidden, this trains listening.</p>
    <div class="row"><button class="btn primary" id="play">▶ Listen</button><button class="btn" id="show">Show text</button></div><p class="small" id="txt" hidden>${esc(st.text)}</p></div>
    <div class="card center"><div class="state" id="s"></div><div id="r" class="small" style="text-align:left"></div><button class="btn primary" id="go" disabled>🎙 Retell now</button><button class="btn" id="done" hidden>I'm done</button></div>`;
  $('bk').onclick = () => { ctx.stopListening?.(); ctx.voice.stop(); back(); };
  ctx.setCleanup(() => ctx.stopListening?.());
  let plays = 0;
  $('play').onclick = () => { if (plays >= 2) return ctx.toast('Twice is enough, now retell!'); plays++; ctx.voice.stop(); ctx.voice.say(st.text); $('go').disabled = false; };
  $('show').onclick = () => ($('txt').hidden = !$('txt').hidden);
  $('go').onclick = async () => {
    ctx.voice.stop(); $('go').hidden = true; $('done').hidden = false; $('done').onclick = () => ctx.finishListening?.();
    const r = await ctx.listenOnce({ status: $('s'), maxS: 150, pauseMs: 3500 });
    if (!r || !$('r')) return;
    $('done').hidden = true;
    const cov = storyCoverage(st, r.text), f = fluency(r.words || []);
    ctx.store.addDrill('retell', Math.round((cov.got / cov.total) * 100), { story: st.id });
    $('r').innerHTML = `<b>${cov.got} of ${cov.total} key points</b> · ${Math.round(f.wpm || 0)} words a minute · ${f.longPauses || 0} long pauses${cov.missed.length ? `<br><span class="muted">Missed: ${esc(cov.missed.join(', '))}</span>` : ''}<br>You said: “${esc(r.text)}”`;
    try {
      const c = await checkAnswer(ctx.api(), ctx.S().checkModel, r.text, 'Retell the story');
      if (c.mistakes.length) { ctx.store.addMistakes(null, c.mistakes); $('r').innerHTML += '<br>' + c.mistakes.map(m => `<span class="strike">${esc(m.original)}</span>&nbsp; <span class="good">${esc(m.correct)}</span>`).join('<br>'); }
    } catch {}
    $('txt').hidden = false;
  };
}

// ---------------------------------------------------------------- daily narration (2 minutes)
const NARR = ['Describe your day yesterday, from morning to night.', 'Describe your plan for tomorrow and why.',
  'Describe a problem at work or home and how you will solve it.', 'Describe the last weekend: where you went and what you did.'];

export async function narration(ctx, back) {
  const prompt = NARR[new Date().getDate() % NARR.length];
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>🗓 Daily narration</h1>
    <div class="card"><p class="big">${esc(prompt)}</p><p class="muted small">Talk for 2 minutes. Use linkers: first, then, after that, because, so, finally.</p></div>
    <div class="card center"><div class="timer" id="t">2:00</div><div class="state" id="s"></div><div id="r" class="small" style="text-align:left"></div>
    <button class="btn primary" id="go">🎙 Start</button><button class="btn" id="done" hidden>I'm done</button></div>`;
  $('bk').onclick = () => { ctx.stopListening?.(); back(); };
  ctx.setCleanup(() => ctx.stopListening?.());
  $('go').onclick = async () => {
    $('go').hidden = true; $('done').hidden = false; $('done').onclick = () => ctx.finishListening?.();
    const t0 = performance.now();
    const tick = setInterval(() => { if (!$('t')) return clearInterval(tick); const left = Math.max(0, 120 - (performance.now() - t0) / 1000); $('t').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; if (left <= 0) { clearInterval(tick); ctx.finishListening?.(); } }, 250);
    const r = await ctx.listenOnce({ status: $('s'), maxS: 125, pauseMs: 4000 });
    clearInterval(tick);
    if (!r || !$('r')) return;
    $('done').hidden = true;
    const f = fluency(r.words || []);
    const linkers = ['first', 'then', 'after', 'because', 'so', 'finally', 'but', 'also', 'however', 'later'].filter(w => normWords(r.text).includes(w));
    ctx.store.addDrill('narration', Math.round(r.speechMs / 1000), { wpm: f.wpm });
    $('r').innerHTML = `<b>${Math.round(r.speechMs / 1000)} seconds spoken</b> · ${Math.round(f.wpm || 0)} words a minute · longest run ${Math.round(f.longestRunS || 0)} seconds · linkers used: ${linkers.length ? esc(linkers.join(', ')) : 'none, try “first, then, because”'}`;
    try {
      const c = await checkAnswer(ctx.api(), ctx.S().checkModel, r.text, prompt);
      if (c.mistakes.length) { ctx.store.addMistakes(null, c.mistakes); $('r').innerHTML += '<br>' + c.mistakes.map(m => `<span class="strike">${esc(m.original)}</span>&nbsp; <span class="good">${esc(m.correct)}</span>`).join('<br>'); }
    } catch {}
    $('go').hidden = false; $('go').textContent = '🎙 Again';
  };
}
