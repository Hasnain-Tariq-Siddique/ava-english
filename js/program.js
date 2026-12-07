// The 12-week program: one guided session a day. A day only counts once its session is finished,
// so a missed day never skips content. Today's steps are frozen when first built, so the list
// doesn't change under the learner during the day.
import { escapeHtml as esc } from './check.js';
import { today } from './store.js';

export const CHECKPOINTS = [1, 14, 28, 42, 56, 70, 84];
export const TOTAL_DAYS = 84;
export const GOALS = {
  daily: { icon: '💬', title: 'Everyday confidence', ur: 'Rozmarra ki baat-cheet' },
  job: { icon: '💼', title: 'Job & interviews', ur: 'Naukri aur interview' },
  office: { icon: '🏢', title: 'Office & business', ur: 'Daftar aur karobar' },
  ielts: { icon: '🎓', title: 'IELTS speaking', ur: 'IELTS ki tayyari' },
  abroad: { icon: '✈️', title: 'Living abroad', ur: 'Bahar mulk rehna' },
};

// Each learner sets their own speed. A slow learner can repeat a week; a fast one can do the next day
// right away or jump ahead to any week.
export const PACES = {
  light: { icon: '🐢', title: 'Light', ur: 'Aahista', min: 10, sub: 'About 10 min a day · Thora thora roz' },
  standard: { icon: '🚶', title: 'Normal', ur: 'Darmiyana', min: 20, sub: 'About 20 min a day · Behtareen balance' },
  intensive: { icon: '🚀', title: 'Intensive', ur: 'Tez', min: 30, sub: 'About 30 min a day · Jaldi aage' },
};

// ---------------------------------------------------------------- pure logic (unit-tested)
export function prog(s) {
  return (s.program ||= { start: '', completed: 0, days: {}, cando: {} });
}

// Day number for a date: frozen once a session was built that day, else next unfinished day.
export function programDay(s, d = today()) {
  const p = prog(s);
  return p.days[d]?.n || Math.min(p.completed + 1, TOTAL_DAYS + 7);
}

export function weekOf(n) { return Math.min(12, Math.ceil(n / 7)); }

export function buildSteps({ n, week, goal = 'daily', hasPlacement = true, due = 0, pace = 'standard' }) {
  const di = (n - 1) % 7, steps = [];
  const sc = week.scenarios[goal] || week.scenarios.default;
  const add = (id, kind, title, sub, min, icon, ref = null) => steps.push({ id, kind, title, sub, min, icon, ref });
  if (n === 1 && !hasPlacement) add('level', 'level', 'Find your level', 'Short speaking test · Apna level jaanein', 5, '🎯');
  if (CHECKPOINTS.includes(n)) add('bench', 'bench', n === 1 ? 'Record your "before" voice' : `Check-up: day ${n} recording`,
    'Same 3 questions — hear your progress · Apni taraqqi sunein', 4, '📍', n);
  if (due > 0 && n > 1) add('review', 'review', `Fix ${due} past mistake${due > 1 ? 's' : ''}`, 'Say them right, then your own sentence', 3, '🔁');
  if (n > 1 || hasPlacement) {
    const learn = [['lesson', 0], ['words'], ['drill', 'chunks'], ['lesson', 1], ['words'], ['drill', 'chunks'], null][di];
    if (learn?.[0] === 'lesson' && week.lessons[learn[1]]) add('lesson', 'lesson', 'Lesson', 'Short rule + speaking practice', 5, '📘', week.lessons[learn[1]]);
    else if (learn?.[0] === 'words' || (learn?.[0] === 'lesson')) add('words', 'words', 'Words of the day', 'Learn them, then use them when you talk', 3, '🔤');
    else if (learn?.[0] === 'drill') add('chunks', 'drill', 'Phrases of the day', 'Ready-made phrases natives use', 3, '🧩', 'chunks');
    if (di !== 6) {
      let dr = week.drills[di % week.drills.length];
      if (dr === 'chunks' && steps.some(x => x.id === 'chunks')) dr = week.drills.find(x => x !== 'chunks') || 'quick_fire';
      add('drill', 'drill', null, null, 3, null, dr);
    }
  }
  if (pace === 'light') { const i = steps.findIndex(x => x.id === 'drill'); if (i >= 0) steps.splice(i, 1); }   // keep the learning step, drop the extra drill
  if (pace === 'intensive' && di !== 6) {
    const used = steps.filter(x => x.kind === 'drill').map(x => x.ref);
    const ex = [...week.drills, 'quick_fire', 'shadowing', 'urdu'].find(x => !used.includes(x));
    if (ex) add('drill2', 'drill', null, null, 3, null, ex);
  }
  const talkMin = { light: 5, standard: 6, intensive: 8 }[pace] || 6;
  if (di === 6) add('check', 'check', `Weekly check: ${week.title}`, week.canDo, 5, '✅');
  else if (di === 2 || di === 5) add('roleplay', 'roleplay', null, 'Role-play · Asal situation ki practice', 5, '🎭', sc[(di === 5 ? 1 : 0) % sc.length]);
  else add('talk', 'talk', `Talk: ${week.title}`, week.talks[di], talkMin, '🗣');
  return steps;
}

// ---------------------------------------------------------------- state helpers
export function todaySession(ctx) {
  const s = ctx.store.s, p = prog(s), d = today(), P = ctx.DATA.program;
  if (!p.start) p.start = d;
  if (!p.days[d]) {
    const n = programDay(s, d), week = P.weeks[weekOf(n) - 1];
    p.days[d] = { n, since: p.nextSince || new Date(d + 'T00:00:00').toISOString(), steps: buildSteps({ n, week, goal: s.profile.goal || 'daily',
      hasPlacement: s.assessments.some(a => a.kind === 'placement'), due: ctx.store.dueMistakes().length, pace: s.profile.pace || 'standard' }) };
    delete p.nextSince;
    ctx.store.save();
  }
  const day = p.days[d], week = P.weeks[weekOf(day.n) - 1];
  const steps = day.steps.map(st => decorate(ctx, st, week, day.n));
  const done = steps.filter(x => x.done).length;
  if (done === steps.length && !day.complete) { day.complete = true; p.completed = Math.max(p.completed, day.n); ctx.store.save(); ctx.addXp?.(30); }
  return { n: day.n, week, steps, done, complete: done === steps.length };
}

function scenarioById(ctx, id) { return ctx.DATA.scenarios.find(x => x.id === id); }

export function talkScenario(week, n) {
  return { id: `w${week.week}d${n}`, title: `Day ${n}: ${week.title}`, icon: '🗣', opener: week.talks[(n - 1) % 7],
    role: `Ava, a warm, curious English speaking coach chatting with the learner about "${week.title}". Ask one short follow-up question at a time about the learner's own life and opinions. Keep your turns to 1-3 sentences so the learner speaks most.`,
    goal: week.canDo };
}
export function checkScenario(week) {
  return { id: `check${week.week}`, title: `Weekly check: ${week.title}`, icon: '✅', opener: `Time for this week's check. ${week.check}`,
    role: `Ava, an encouraging English examiner. The learner is trying to show this skill: "${week.canDo}". Let them speak at length; ask 2-3 follow-up questions that test the skill. After about 4 answers, tell them honestly in 2 sentences whether they showed the skill and one thing to improve.`,
    goal: week.canDo };
}

function decorate(ctx, st, week, n) {
  const s = ctx.store.s, d = today(), D = ctx.DATA;
  const day = prog(s).days[d];
  const since = day.since || new Date(d + 'T00:00:00').toISOString(), after = at => !!at && at >= since;
  const talkedAs = title => (s.sessions || []).some(x => after(x.at) && x.scenario === title && x.answers >= 3);
  const drillToday = kind => s.drills.some(x => x.kind === kind && after(x.at));
  const o = { ...st };
  switch (st.kind) {
    case 'level': o.done = s.assessments.some(a => a.kind === 'placement'); o.go = () => ctx.more.placement(ctx); break;
    case 'bench': o.done = s.benchmarks.filter(b => b.day === st.ref).length >= (D.benchmark.prompts || []).length; o.go = () => ctx.more.benchmark(ctx); break;
    case 'review': o.done = ctx.store.dueMistakes().length === 0; o.go = () => ctx.practiceCards(); break;
    case 'lesson': {
      const t = (D.topics || []).find(x => x.id === st.ref);
      o.title = `Lesson: ${t?.title || 'grammar'}`; o.done = after(s.lessons[st.ref]?.at); o.go = () => ctx.more.lesson(ctx, t); break;
    }
    case 'words': o.done = (day.marks || []).includes('words'); o.go = () => { mark(ctx, 'words'); ctx.more.wordsView(ctx); }; break;
    case 'drill': {
      const dr = ctx.more.DRILLS[st.ref];
      if (st.id !== 'chunks') { o.title = dr.title; o.sub = dr.sub; o.icon = dr.icon; }
      o.done = st.ref === 'roleplay' ? (s.sessions || []).some(x => after(x.at) && x.scenario) : drillToday(dr.kind);
      o.go = () => dr.run(ctx); break;
    }
    case 'roleplay': {
      const sc = scenarioById(ctx, st.ref) || D.scenarios[0];
      o.title = `Role-play: ${sc.title}`; o.icon = sc.icon; o.done = talkedAs(sc.title); o.go = () => ctx.talk({ scenario: sc }); break;
    }
    case 'talk': { const sc = talkScenario(week, n); o.done = talkedAs(sc.title); o.go = () => ctx.talk({ scenario: sc }); break; }
    case 'check': { const sc = checkScenario(week); o.done = talkedAs(sc.title); o.go = () => ctx.talk({ scenario: sc }); break; }
  }
  return o;
}

// fast learners: finish today's session, then start the next program day straight away
export function startNextDay(ctx) {
  const p = prog(ctx.store.s), d = today();
  if (p.days[d]) { p.days[`${d}#${Date.now()}`] = p.days[d]; delete p.days[d]; }
  p.nextSince = new Date().toISOString();
  ctx.store.save();
}
// slow or fast: move the plan to the start of any week (repeat or skip)
export function jumpToWeek(ctx, k) {
  const p = prog(ctx.store.s), d = today();
  p.completed = (k - 1) * 7;
  const day = p.days[d];
  if (day && !day.complete) { delete p.days[d]; p.nextSince = day.since; }
  ctx.store.save();
}
export function setPace(ctx, pace) {
  const s = ctx.store.s, p = prog(s), d = today();
  s.profile.pace = pace; s.profile.goalMin = PACES[pace].min;
  const day = p.days[d];
  if (day && !day.complete) { delete p.days[d]; p.nextSince = day.since; }   // rebuild today's steps at the new pace
  ctx.store.save();
}

function mark(ctx, id) {
  const day = prog(ctx.store.s).days[today()];
  if (day) { (day.marks ||= []).includes(id) || day.marks.push(id); ctx.store.save(); }
}

// ---------------------------------------------------------------- UI pieces
export function sessionCard(ctx) {
  const t = todaySession(ctx), next = t.steps.find(x => !x.done), P = ctx.DATA.program;
  const phase = P.phases.find(p => p.weeks.includes(t.week.week));
  const mins = t.steps.filter(x => !x.done).reduce((a, x) => a + x.min, 0);
  return { t, next, html: `<div class="today">
    <div class="row"><div class="grow"><div class="muted small">${esc(phase.title)} · Week ${t.week.week} of 12 · Day ${((t.n - 1) % 7) + 1} of 7</div>
      <h2 style="margin:2px 0 0">${esc(t.week.title)}</h2><div class="ur" style="margin-top:0">${esc(t.week.ur)}</div></div>
      <div class="pct">${t.done}/${t.steps.length}</div></div>
    <div class="segbar">${t.steps.map(x => `<span class="${x.done ? 'on' : ''}"></span>`).join('')}</div>
    <button class="bigtalk" id="go"><span class="orb mini"></span>
      <span class="t">${t.complete ? 'Free talk with Ava' : t.done ? 'Continue today\'s session' : 'Start today\'s session'}</span>
      <span class="s">${t.complete ? 'Today\'s session is done 🎉 · Aaj ka kaam mukammal' : `Next: ${esc(next.title)} · about ${mins} min left`}</span></button>
    <div class="list">${t.steps.map((x, i) => `<button class="li step ${x.done ? 'done' : ''}" data-step="${i}"><span class="ic">${x.done ? '✓' : x.icon}</span>
      <span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.sub || '')}</span></span><span class="muted small">${x.min}m</span></button>`).join('')}</div>
    ${t.complete && t.n < TOTAL_DAYS ? `<button class="li solo" id="nextday"><span class="ic">🚀</span><span class="grow"><b>Want more? Start day ${t.n + 1} now</b><span class="muted small">Agla din abhi shuru karein — jaldi seekhne walon ke liye</span></span><span class="chev">›</span></button>` : ''}</div>` };
}

export function bindSession(ctx, root, sc) {
  root.querySelector('#go').onclick = () => (sc.next ? sc.next.go() : ctx.go('talk'));
  root.querySelectorAll('[data-step]').forEach(b => (b.onclick = () => sc.t.steps[+b.dataset.step].go()));
  const nd = root.querySelector('#nextday');
  if (nd) nd.onclick = () => { startNextDay(ctx); ctx.toast(`Day ${sc.t.n + 1} started 🚀`, 2500); ctx.go('home'); };
}

// after a weekly check: "Can you do this now?" Not yet → repeat the week or move on (learner decides).
function candoAt(v) { return !v ? '' : typeof v === 'string' ? '9999' : v.at; }
export function candoValue(v) { return typeof v === 'string' ? v : v?.v; }
export function candoCard(ctx) {
  const s = ctx.store.s, p = prog(s), P = ctx.DATA.program;
  const w = P.weeks.find(w => (s.sessions || []).some(x => x.scenario === `Weekly check: ${w.title}` && x.at > candoAt(p.cando[w.week])));
  if (!w) return '';
  return `<div class="card upd" id="cando" data-w="${w.week}"><b>Week ${w.week} goal — can you do this now?</b><p class="small">${esc(w.canDo)}</p>
    <p class="ur">Kya ab aap ye kar sakte hain?</p><button class="btn primary" data-v="yes">Yes, I can ✓ · Haan</button>
    <div class="seg" style="margin-top:8px"><button data-v="repeat">Not yet — repeat week<br><small>Hafta dobara</small></button><button data-v="notyet">Not yet — move on<br><small>Aage chalein</small></button></div></div>`;
}
export function bindCando(ctx, root, rerender) {
  const c = root.querySelector('#cando'); if (!c) return;
  c.querySelectorAll('[data-v]').forEach(b => (b.onclick = () => {
    const w = +c.dataset.w, v = b.dataset.v;
    prog(ctx.store.s).cando[w] = { v, at: new Date().toISOString() };
    if (v === 'repeat') jumpToWeek(ctx, w); else ctx.store.save();
    ctx.toast(v === 'yes' ? 'Great — goal reached! 🎉' : v === 'repeat' ? `Week ${w} starts again with your next session · Hafta dobara shuru` : 'No problem — it comes back in your talks · Practice jaari rahegi', 4000);
    rerender();
  }));
}

export function pacePicker(ctx, onDone) {
  const cur = ctx.store.s.profile.pace || 'standard';
  ctx.view.innerHTML = `<h1>Your pace</h1><p class="muted">Har koi apni raftaar se seekhta hai. Change it any time — your progress stays.</p>
    <div class="list">${Object.entries(PACES).map(([k, x]) => `<button class="li ${cur === k ? 'sel' : ''}" data-p="${k}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)} · ${esc(x.ur)}</b><span class="muted small">${esc(x.sub)}</span></span></button>`).join('')}</div>
    <p class="muted small" style="margin-top:12px">Light: fewer steps a day. Intensive: an extra drill and longer talks. Any pace: finish early and tap “Start the next day now”.</p>`;
  ctx.view.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => { setPace(ctx, b.dataset.p); onDone(); }));
  window.scrollTo(0, 0);
}

export function goalPicker(ctx, onDone) {
  ctx.view.innerHTML = `<h1>What is your goal?</h1><p class="muted">Aap English kis liye seekh rahe hain? Your 12-week plan and role-plays follow this.</p>
    <div class="list">${Object.entries(GOALS).map(([k, g]) => `<button class="li ${ctx.store.s.profile.goal === k ? 'sel' : ''}" data-g="${k}"><span class="ic">${g.icon}</span><span class="grow"><b>${esc(g.title)}</b><span class="muted small">${esc(g.ur)}</span></span></button>`).join('')}</div>`;
  ctx.view.querySelectorAll('[data-g]').forEach(b => (b.onclick = () => {
    ctx.store.s.profile.goal = b.dataset.g;
    const day = prog(ctx.store.s).days[today()];
    if (day && !day.steps.some(x => x.done)) delete prog(ctx.store.s).days[today()];   // rebuild today's role-play for the new goal
    ctx.store.save(); onDone();
  }));
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- journey (progress tab)
export function journeyCard(ctx) {
  const s = ctx.store.s, n = programDay(s), w = weekOf(n);
  const pct = Math.min(100, Math.round((prog(s).completed / TOTAL_DAYS) * 100));
  return `<div class="card"><div class="row"><div class="grow"><h2 style="margin:0">Your 12-week journey</h2>
      <div class="muted small">Week ${w} · ${prog(s).completed} of ${TOTAL_DAYS} sessions done · goal: ${esc((GOALS[s.profile.goal] || GOALS.daily).title)}</div></div><span class="pill">${pct}%</span></div>
    <div class="weeks">${Array.from({ length: 12 }, (_, i) => `<span class="${i + 1 < w ? 'on' : i + 1 === w ? 'cur' : ''}">${i + 1}</span>`).join('')}</div>
    <button class="btn" id="roadmap">See the full roadmap · Poora naqsha</button></div>`;
}

export function roadmap(ctx, back) {
  const s = ctx.store.s, P = ctx.DATA.program, w = weekOf(programDay(s)), p = prog(s);
  const start = s.assessments.find(a => a.kind === 'placement')?.result?.cefr || s.profile.startLevel || '—';
  ctx.view.innerHTML = `<button class="btn ghost small" id="bk">← Back</button><h1>Your roadmap</h1>
    <p class="muted">12 weeks · one short session a day. A day counts only when you finish it, so you never miss content.<br><span class="ur">Roz ka session mukammal karein — 3 mahine mein aap ki English agle level par.</span></p>
    <div class="grid2"><div class="card"><div class="muted small">Start level</div><div class="stat">${esc(start)}</div></div>
      <div class="card"><div class="muted small">Level now</div><div class="stat">${esc(ctx.store.level())}</div></div></div>
    <button class="li solo" id="goal"><span class="ic">${(GOALS[s.profile.goal] || GOALS.daily).icon}</span><span class="grow"><b>Goal: ${esc((GOALS[s.profile.goal] || GOALS.daily).title)}</b><span class="muted small">Tap to change · Badalne ke liye tap karein</span></span><span class="chev">›</span></button>
    <button class="li solo" id="pace"><span class="ic">${(PACES[s.profile.pace] || PACES.standard).icon}</span><span class="grow"><b>Pace: ${esc((PACES[s.profile.pace] || PACES.standard).title)}</b><span class="muted small">${esc((PACES[s.profile.pace] || PACES.standard).sub)}</span></span><span class="chev">›</span></button>
    <p class="muted small" style="margin-top:12px">Tap any week to repeat it or jump to it · Kisi bhi hafte par tap karke wahan jaayein</p>
    ${P.phases.map(ph => `<h2 class="sect">${esc(ph.title)} · ${esc(ph.ur)} <span class="muted small">— ${esc(ph.aim)}</span></h2><div class="list">
      ${ph.weeks.map(k => { const wk = P.weeks[k - 1], st = candoValue(p.cando[k]) === 'yes' ? '✓' : k < w ? '↻' : k === w ? '▶' : String(k);
        return `<button class="li ${k === w ? 'sel' : ''}" data-k="${k}"><span class="ic">${st}</span><span class="grow"><b>Week ${k}: ${esc(wk.title)}</b><span class="muted small">${esc(wk.canDo)}</span></span><span class="chev">›</span></button>`; }).join('')}</div>`).join('')}
    <p class="muted small" style="margin-top:14px">✓ goal reached · ↻ keep practising (it comes back in your talks) · 📍 check-up recordings on days ${CHECKPOINTS.join(', ')}</p>`;
  ctx.view.querySelector('#bk').onclick = back;
  ctx.view.querySelector('#goal').onclick = () => goalPicker(ctx, () => roadmap(ctx, back));
  ctx.view.querySelector('#pace').onclick = () => pacePicker(ctx, () => roadmap(ctx, back));
  ctx.view.querySelectorAll('[data-k]').forEach(b => (b.onclick = () => {
    const k = +b.dataset.k;
    if (k === w) return ctx.toast(`You are in week ${k} now · Aap abhi isi hafte mein hain`);
    if (!confirm(k < w ? `Go back and repeat week ${k}? Your progress and history stay saved.` : `Skip ahead to week ${k}? You can come back any time.`)) return;
    jumpToWeek(ctx, k); ctx.toast(`Week ${k} starts with your next session`, 3000); roadmap(ctx, back);
  }));
  window.scrollTo(0, 0);
}
