// The speaking roadmap. One guided session a day; a day only counts once its session is finished, so a
// missed day never skips content. Today's steps are frozen when first built, so the list doesn't change
// under the learner during the day.
//
// The road has no fixed end. Complete beginners get 4 Starter weeks first, everyone gets the 12 core
// weeks, and after that "Beyond" themes keep coming (round 2, 3, …) mixed with the learner's own field.
// The learner picks their own plan length (a target, not a wall), pace, goal, field and start level.
import { escapeHtml as esc } from './check.js';
import { today } from './store.js';

export const GOALS = {
  daily: { icon: '💬', title: 'Everyday confidence', ur: 'Rozmarra ki baat-cheet' },
  job: { icon: '💼', title: 'Job & interviews', ur: 'Naukri aur interview' },
  office: { icon: '🏢', title: 'Office & business', ur: 'Daftar aur karobar' },
  speaking: { icon: '🎤', title: 'Presentations & public speaking', ur: 'Logon ke saamne bolna' },
  study: { icon: '🏫', title: 'Studies & university', ur: 'Parhai aur university' },
  ielts: { icon: '🎓', title: 'IELTS speaking', ur: 'IELTS ki tayyari' },
  abroad: { icon: '✈️', title: 'Living abroad', ur: 'Bahar mulk rehna' },
};
const GOAL_FALLBACK = { speaking: 'office', study: 'ielts' };

export const LEVELS = {
  A1: { icon: '🌱', title: 'Starter', ur: 'Bilkul shuru se', sub: 'I know only a few English words' },
  A2: { icon: '🌿', title: 'Beginner', ur: 'Thori si English', sub: 'I understand simple sentences but find speaking hard' },
  B1: { icon: '🌳', title: 'Intermediate', ur: 'Guzara ho jata hai', sub: 'I can talk, but I stop often and make mistakes' },
  B2: { icon: '🏔', title: 'Upper-intermediate', ur: 'Achi English', sub: 'I speak well and want to sound natural' },
  C1: { icon: '🚀', title: 'Advanced', ur: 'Bohat achi English', sub: 'I want polished, professional, confident English' },
};
// where each level starts on the road (B2 and C1 skip the basics; anyone can go back)
const START_WEEK = { A1: 1, A2: 1, B1: 1, B2: 4, C1: 7 };
export function startWeekFor(level) { return START_WEEK[level] || 1; }

export const PACES = {
  light: { icon: '🐢', title: 'Light', ur: 'Aahista', min: 10, sub: 'About 10 min a day · Thora thora roz' },
  standard: { icon: '🚶', title: 'Normal', ur: 'Darmiyana', min: 20, sub: 'About 20 min a day · Behtareen balance' },
  intensive: { icon: '🚀', title: 'Intensive', ur: 'Tez', min: 30, sub: 'About 30 min a day · Jaldi aage' },
};

export const LENGTHS = [
  { w: 4, title: '1 month', ur: '1 mahina' }, { w: 8, title: '2 months', ur: '2 mahine' }, { w: 12, title: '3 months', ur: '3 mahine' },
  { w: 24, title: '6 months', ur: '6 mahine' }, { w: 0, title: 'No limit', ur: 'Koi had nahi' },
];
export function lengthTitle(w) { return (LENGTHS.find(x => x.w === w) || { title: `${w} weeks` }).title; }

export const FIELDS = [
  ['💻', 'Software & IT'], ['🩺', 'Medicine & health'], ['📈', 'Sales & marketing'], ['🏪', 'My own business'],
  ['🍎', 'Teaching'], ['🎧', 'Customer service'], ['⚙️', 'Engineering'], ['🏦', 'Banking & finance'],
  ['🧑‍💻', 'Freelancing & clients'], ['🎓', 'University studies'], ['🏨', 'Hotels & restaurants'], ['⚖️', 'Law'],
];

// ---------------------------------------------------------------- pure logic (unit-tested)
export function prog(s) {
  return (s.program ||= { start: '', completed: 0, days: {}, cando: {} });
}

// Day number for a date: frozen once a session was built that day, else next unfinished day. No upper end.
export function programDay(s, d = today()) {
  const p = prog(s);
  return p.days[d]?.n || p.completed + 1;
}

export function weekOf(n) { return Math.max(1, Math.ceil(n / 7)); }

// check-up recordings: day 1, then every 14 days, for as long as the learner keeps going
export function isCheckpoint(n) { return n === 1 || n % 14 === 0; }
export function checkpointFor(day) { return day < 14 ? 1 : Math.floor(day / 14) * 14; }
export function nextCheckpoint(day) { return day < 14 ? 14 : (Math.floor(day / 14) + 1) * 14; }

const PHASE_STARTER = { id: 'starter', title: 'Starter', ur: 'Shuruaat', aim: 'Your first English sentences — slow, simple, with lots of help.' };
const phaseBeyond = r => ({ id: 'beyond', title: r > 1 ? `Beyond · round ${r}` : 'Beyond', ur: 'Aage se aage',
  aim: 'Real-world speaking skills mixed with your own field. No end — keep growing.' });

// Week k of this learner's road (k starts at 1). Works for any k.
export function weekAt(P, k, profile = {}) {
  const st = profile.starter ? P.starter.length : 0, core = P.weeks.length;
  if (k <= st) return { ...P.starter[k - 1], week: k, kind: 'starter', phase: PHASE_STARTER, round: 1 };
  if (k - st <= core) {
    const w = P.weeks[k - st - 1];
    return { ...w, week: k, core: w.week, kind: 'core', phase: P.phases.find(p => p.weeks.includes(w.week)), round: 1 };
  }
  const i = k - st - core - 1, L = P.beyond.length, round = Math.floor(i / L) + 1;
  return { ...P.beyond[i % L], week: k, kind: 'beyond', phase: phaseBeyond(round), round };
}

// Role-plays for ANY field or profession the learner types — built from templates, so they work offline
// and instantly; the AI plays the part with real field knowledge.
export function fieldScenarios(field) {
  const f = String(field || '').trim() || 'your work';
  const S = (i, icon, title, role, goal, opener) => ({ id: `F${i}`, icon, title, role, goal, opener, field: f });
  return [
    S(0, '🤝', 'Explain what you do', `a friendly person at a networking event, curious about the learner's work or studies in ${f}. Ask simple, interested questions: what they do, a normal day, what they like and find hard.`,
      `Explain clearly what you do in ${f}.`, 'Hi, nice to meet you! So, what do you do?'),
    S(1, '💼', `Job interview: ${f}`, `an experienced interviewer hiring for a ${f} role. Ask realistic interview questions for this field one at a time, including at least one field-specific or technical question. React naturally and ask for examples.`,
      'Answer interview questions with clear, real examples.', `Thanks for coming in. Tell me a little about yourself and your experience in ${f}.`),
    S(2, '🗓', 'Team meeting update', `the learner's team lead in ${f}, running a short weekly meeting. Ask for a progress update, one problem, and next steps; ask natural follow-up questions using real ${f} vocabulary.`,
      'Give a clear update: what is done, one problem, the next step.', "Okay, let's start. What have you been working on this week?"),
    S(3, '😟', 'A difficult client', `a client, customer or patient who is unhappy with a service in ${f}. Be a bit impatient but reasonable; calm down when the learner is polite, explains and offers a solution.`,
      'Stay calm, apologise, explain and offer a solution.', "Hi. I need to talk to you — I'm not happy about what happened."),
    S(4, '🧑‍🎓', 'Teach a beginner', `a new junior colleague or student who knows nothing about ${f}. Ask "why?" and "how?" questions and say honestly when something is unclear.`,
      `Explain an important idea from ${f} simply.`, `Hi! I'm new here. What is the most important thing I should understand about ${f}?`),
    S(5, '💡', 'Pitch an idea to your boss', `a busy senior manager in ${f}. Listen to the learner's idea, ask about cost, time and risks, and push back once before deciding.`,
      'Present an idea and defend it with reasons.', "You wanted to see me? I've got five minutes. What's your idea?"),
    S(6, '📞', 'A professional phone call', `a professional contact in ${f} on the phone (a supplier, partner or another department). Discuss a request, ask for details, and agree next steps.`,
      'Handle a work call clearly from start to finish.', 'Hello, Sam speaking. How can I help you?'),
    S(7, '🎤', 'Questions after your talk', `an audience member at a small ${f} event. First ask the learner to present a topic of their choice in a few sentences, then ask three thoughtful questions, one at a time.`,
      'Present a topic and answer questions confidently.', "Hi! I heard you're giving a short talk today. What's your topic? Go ahead, I'm listening."),
  ];
}

export function buildSteps({ n, week, goal = 'daily', hasPlacement = true, due = 0, pace = 'standard', field = '' }) {
  const di = (n - 1) % 7, steps = [];
  const sc = week.scenarios[goal] || week.scenarios[GOAL_FALLBACK[goal]] || week.scenarios.default;
  const add = (id, kind, title, sub, min, icon, ref = null) => steps.push({ id, kind, title, sub, min, icon, ref });
  if (n === 1 && !hasPlacement) add('level', 'level', 'Find your level', 'Short speaking test · Apna level jaanein', 5, '🎯');
  if (isCheckpoint(n)) add('bench', 'bench', n === 1 ? 'Record your "before" voice' : `Check-up: day ${n} recording`,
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
  // role-plays: the goal's scenario mid-week; the learner's own field at the end of the week (and both
  // days once past the core weeks)
  const fieldRef = i => `F${(week.week * 2 + i) % 8}`;
  if (di === 6) add('check', 'check', `Weekly check: ${week.title}`, week.canDo, 5, '✅');
  else if (di === 2) add('roleplay', 'roleplay', null, 'Role-play · Asal situation ki practice', 5, '🎭', field && week.kind === 'beyond' ? fieldRef(0) : sc[0]);
  else if (di === 5) add('roleplay', 'roleplay', null, field ? `Your field · ${field}` : 'Role-play · Asal situation ki practice', 5, '🎭', field ? fieldRef(1) : sc[1 % sc.length]);
  else add('talk', 'talk', `Talk: ${week.title}`, week.talks[di], talkMin, '🗣');
  return steps;
}

// ---------------------------------------------------------------- state helpers
function profileOf(ctx) { return ctx.store.s.profile; }
export function currentWeek(ctx, n = programDay(ctx.store.s)) { return weekAt(ctx.DATA.program, weekOf(n), profileOf(ctx)); }

export function todaySession(ctx) {
  const s = ctx.store.s, p = prog(s), d = today(), P = ctx.DATA.program;
  if (!p.start) p.start = d;
  if (!p.days[d]) {
    const n = programDay(s, d), week = weekAt(P, weekOf(n), s.profile);
    p.days[d] = { n, since: p.nextSince || new Date(d + 'T00:00:00').toISOString(), steps: buildSteps({ n, week, goal: s.profile.goal || 'daily',
      hasPlacement: s.assessments.some(a => a.kind === 'placement') || s.profile.startLevel === 'A1',  due: ctx.store.dueMistakes().length, pace: s.profile.pace || 'standard', field: s.profile.field || '' }) };
    delete p.nextSince;
    ctx.store.save();
  }
  const day = p.days[d], week = weekAt(P, weekOf(day.n), s.profile);
  const steps = day.steps.map(st => decorate(ctx, st, week, day.n));
  const done = steps.filter(x => x.done).length;
  if (done === steps.length && !day.complete) { day.complete = true; p.completed = Math.max(p.completed, day.n); ctx.store.save(); ctx.addXp?.(30); }
  return { n: day.n, week, steps, done, complete: done === steps.length };
}

export function scenarioFor(ctx, ref) {
  if (/^F\d$/.test(ref || '')) return fieldScenarios(profileOf(ctx).field)[+ref.slice(1)];
  return ctx.DATA.scenarios.find(x => x.id === ref) || ctx.DATA.scenarios[0];
}

export function talkScenario(week, n, field = '') {
  return { id: `w${week.week}d${n}`, title: `Day ${n}: ${week.title}`, icon: '🗣', opener: week.talks[(n - 1) % 7],
    role: `Ava, a warm, curious English speaking coach chatting with the learner about "${week.title}". Ask one short follow-up question at a time about the learner's own life and opinions.${field ? ` The learner's field is ${field}: connect the topic to it now and then.` : ''} Keep your turns to 1-3 sentences so the learner speaks most.`,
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
      const sc = scenarioFor(ctx, st.ref);
      o.title = `Role-play: ${sc.title}`; o.icon = sc.icon; o.done = talkedAs(sc.title); o.go = () => ctx.talk({ scenario: sc }); break;
    }
    case 'talk': { const sc = talkScenario(week, n, s.profile.field); o.done = talkedAs(sc.title); o.go = () => ctx.talk({ scenario: sc }); break; }
    case 'check': { const sc = checkScenario(week); o.done = talkedAs(sc.title); o.go = () => ctx.talk({ scenario: sc }); break; }
  }
  return o;
}

function rebuildToday(ctx) {
  const p = prog(ctx.store.s), day = p.days[today()];
  if (day && !day.complete) { delete p.days[today()]; p.nextSince = day.since; }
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
  prog(ctx.store.s).completed = (k - 1) * 7;
  rebuildToday(ctx); ctx.store.save();
}
export function setPace(ctx, pace) {
  const s = ctx.store.s;
  s.profile.pace = pace; s.profile.goalMin = PACES[pace].min;
  rebuildToday(ctx); ctx.store.save();
}
export function setGoal(ctx, goal) { ctx.store.s.profile.goal = goal; rebuildToday(ctx); ctx.store.save(); }
export function setField(ctx, field) { ctx.store.s.profile.field = String(field || '').trim().slice(0, 60); rebuildToday(ctx); ctx.store.save(); }
// changing level: Starter adds 4 easy weeks at the start of the road; keep the learner on the same content
export function setLevel(ctx, lv) {
  const s = ctx.store.s, p = prog(s), was = !!s.profile.starter, now = lv === 'A1';
  s.profile.startLevel = lv; s.profile.starter = now;
  const fresh = !Object.values(p.days).some(d => d.complete);
  if (fresh) { s.profile.startWeek = startWeekFor(lv); p.completed = (s.profile.startWeek - 1) * 7; }   // nothing done yet → start where this level starts
  else if (was !== now) p.completed = Math.max(0, p.completed + (now ? 1 : -1) * (ctx.DATA.program?.starter?.length || 4) * 7);
  if (now && s.settings.rate > 0.9) s.settings.rate = 0.85;   // a slower voice for complete beginners
  if (was && !now && s.settings.rate === 0.85) s.settings.rate = 1;
  rebuildToday(ctx); ctx.store.save();
}

function mark(ctx, id) {
  const day = prog(ctx.store.s).days[today()];
  if (day) { (day.marks ||= []).includes(id) || day.marks.push(id); ctx.store.save(); }
}

// plan length: a personal target. Weeks are counted from where the learner started on the road.
export function planInfo(s) {
  const p = prog(s), start = s.profile.startWeek || 1, total = s.profile.planWeeks ?? 12;
  const doneWeeks = Math.max(0, Math.floor((p.completed - (start - 1) * 7) / 7));
  return { start, total, doneWeeks, finished: total > 0 && doneWeeks >= total };
}

// ---------------------------------------------------------------- UI pieces
export function sessionCard(ctx) {
  const t = todaySession(ctx), next = t.steps.find(x => !x.done);
  const mins = t.steps.filter(x => !x.done).reduce((a, x) => a + x.min, 0);
  const pct = Math.round((t.done / t.steps.length) * 100);
  return { t, next, html: `<section class="card today">
    <div class="row"><div class="grow"><div class="eyebrow">${esc(t.week.phase.title)} · Week ${t.week.week} · Day ${((t.n - 1) % 7) + 1}/7</div>
      <h2 class="h2">${esc(t.week.title)}</h2><div class="ur">${esc(t.week.ur)}</div></div>
      <div class="ring-s" style="--p:${pct}"><span>${t.done}/${t.steps.length}</span></div></div>
    <button class="btn primary big" id="go"><span>${t.complete ? '🎙 Free talk with Ava' : t.done ? '▶ Continue today\'s session' : '▶ Start today\'s session'}</span>
      <small>${t.complete ? 'Today is done 🎉 · Aaj ka kaam mukammal' : `Next: ${esc(next.title)} · about ${mins} min`}</small></button>
    <div class="steps">${t.steps.map((x, i) => `<button class="step ${x.done ? 'done' : ''} ${x === next ? 'next' : ''}" data-step="${i}"><span class="sic">${x.done ? '✓' : x.icon}</span>
      <span class="grow"><b>${esc(x.title)}</b><span class="sub">${esc(x.sub || '')}</span></span><span class="min">${x.min} min</span></button>`).join('')}</div>
    ${t.complete ? `<button class="btn soft" id="nextday">🚀 Want more? Start day ${t.n + 1} now<small>Agla din abhi — jaldi seekhne walon ke liye</small></button>` : ''}</section>` };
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
  const s = ctx.store.s, p = prog(s), P = ctx.DATA.program, cur = weekOf(programDay(s));
  let w = null;
  for (let k = Math.max(1, cur - 3); k <= cur && !w; k++) {
    const wk = weekAt(P, k, s.profile);
    if ((s.sessions || []).some(x => x.scenario === `Weekly check: ${wk.title}` && x.at > candoAt(p.cando[k]))) w = wk;
  }
  if (!w) return '';
  return `<section class="card accent" id="cando" data-w="${w.week}"><div class="eyebrow">Week ${w.week} goal</div><h2 class="h2">Can you do this now?</h2><p>${esc(w.canDo)}</p>
    <p class="ur">Kya ab aap ye kar sakte hain?</p><button class="btn primary" data-v="yes">Yes, I can ✓ · Haan</button>
    <div class="seg" style="margin-top:10px"><button data-v="repeat">Not yet — repeat week<small>Hafta dobara</small></button><button data-v="notyet">Not yet — move on<small>Aage chalein</small></button></div></section>`;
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

// plan target reached → celebrate and let the learner choose how far to go next
export function planDoneCard(ctx) {
  const s = ctx.store.s, pi = planInfo(s);
  if (!pi.finished || s.profile.planAck === pi.total) return '';
  return `<section class="card accent center" id="plandone"><div style="font-size:44px">🏆</div><h2 class="h2">You finished your ${esc(lengthTitle(pi.total))} plan!</h2>
    <p>Amazing work. Your road keeps going — choose what's next.</p><p class="ur">Mubarak ho! Ab aage kitna chalna hai?</p>
    <button class="btn primary" data-ext="4">Add 1 more month</button><button class="btn" data-ext="0">Keep going — no limit</button></section>`;
}
export function bindPlanDone(ctx, root, rerender) {
  root.querySelectorAll('[data-ext]').forEach(b => (b.onclick = () => {
    const pr = ctx.store.s.profile, add = +b.dataset.ext;
    pr.planWeeks = add ? (pr.planWeeks || 0) + add : 0; pr.planAck = 0; ctx.store.save();
    ctx.toast(add ? 'One more month added 💪' : 'No limit — keep growing 🚀', 3000); rerender();
  }));
}

// ---------------------------------------------------------------- pickers (one decision per screen)
function picker(ctx, { title, sub, items, cur, onPick, back }) {
  ctx.view.innerHTML = `${back ? '<button class="back" id="bk">‹ Back</button>' : ''}<h1>${esc(title)}</h1><p class="lead">${sub}</p>
    <div class="list">${items.map(([k, icon, t, s2]) => `<button class="li ${cur === k ? 'sel' : ''}" data-k="${esc(String(k))}"><span class="ic">${icon}</span><span class="grow"><b>${esc(t)}</b><span class="muted small">${esc(s2 || '')}</span></span>${cur === k ? '<span class="tickc">✓</span>' : '<span class="chev">›</span>'}</button>`).join('')}</div>`;
  if (back) ctx.view.querySelector('#bk').onclick = back;
  ctx.view.querySelectorAll('[data-k]').forEach(b => (b.onclick = () => onPick(b.dataset.k)));
  window.scrollTo(0, 0);
}
export function pacePicker(ctx, onDone) {
  picker(ctx, { title: 'Your pace', sub: 'Har koi apni raftaar se seekhta hai. Change it any time — your progress stays.', back: onDone,
    items: Object.entries(PACES).map(([k, x]) => [k, x.icon, `${x.title} · ${x.ur}`, x.sub]), cur: ctx.store.s.profile.pace || 'standard',
    onPick: k => { setPace(ctx, k); onDone(); } });
}
export function goalPicker(ctx, onDone, back = onDone) {
  picker(ctx, { title: 'What is your goal?', sub: 'Aap English kis liye seekh rahe hain? Your role-plays follow this.', back: ctx.store.s.profile.goal ? back : null,
    items: Object.entries(GOALS).map(([k, g]) => [k, g.icon, g.title, g.ur]), cur: ctx.store.s.profile.goal,
    onPick: k => { setGoal(ctx, k); onDone(); } });
}
export function levelPicker(ctx, onDone) {
  picker(ctx, { title: 'Your English level', sub: 'Ava speaks at your level — slower and simpler, or faster and richer.', back: onDone,
    items: Object.entries(LEVELS).map(([k, x]) => [k, x.icon, `${x.title} · ${x.ur}`, x.sub]), cur: ctx.store.s.profile.startLevel || 'B1',
    onPick: k => { setLevel(ctx, k); ctx.toast(`Level set: ${LEVELS[k].title}`); onDone(); } });
}
export function lengthPicker(ctx, onDone) {
  const pr = ctx.store.s.profile;
  picker(ctx, { title: 'How long is your plan?', sub: 'Pick a target. When you reach it you can add more — the road never ends.', back: onDone,
    items: LENGTHS.map(x => [String(x.w), x.w ? '📅' : '♾', `${x.title} · ${x.ur}`, x.w ? `${x.w} weeks of daily sessions` : 'Keep going as long as you like']),
    cur: String(pr.planWeeks ?? 12), onPick: k => { pr.planWeeks = +k; pr.planAck = 0; ctx.store.save(); onDone(); } });
}
export function fieldPicker(ctx, onDone) {
  const cur = ctx.store.s.profile.field || '';
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>Your field</h1>
    <p class="lead">Kis field ki English bolni hai? Ava will practise real situations from your work or studies — any field.</p>
    <label for="fd">Type your field or job · Apni field likhein</label>
    <div class="row"><input id="fd" class="grow" maxlength="60" value="${esc(cur)}" placeholder="e.g. Nurse, Web developer, Shopkeeper"><button class="btn primary small" id="ok">Save</button></div>
    <div class="sect">Or pick one</div><div class="chips">${FIELDS.map(([i, t]) => `<button data-f="${esc(t)}" class="${cur === t ? 'on' : ''}">${i} ${esc(t)}</button>`).join('')}</div>
    ${cur ? '<button class="btn ghost" id="clr" style="margin-top:16px">Remove my field</button>' : ''}`;
  const $ = id => ctx.view.querySelector('#' + id);
  const save = f => { setField(ctx, f); ctx.toast(f ? `Field: ${f} ✓` : 'Field removed'); onDone(); };
  $('bk').onclick = onDone;
  $('ok').onclick = () => { const v = $('fd').value.trim(); if (v.length < 2) return $('fd').focus(); save(v); };
  $('fd').onkeydown = e => e.key === 'Enter' && $('ok').click();
  ctx.view.querySelectorAll('[data-f]').forEach(b => (b.onclick = () => save(b.dataset.f)));
  if ($('clr')) $('clr').onclick = () => save('');
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- journey (progress tab)
export function journeyCard(ctx) {
  const s = ctx.store.s, P = ctx.DATA.program, k = weekOf(programDay(s)), pi = planInfo(s), w = weekAt(P, k, s.profile);
  const end = pi.total ? pi.start + pi.total - 1 : Math.max(pi.start + 11, k + 4);
  const from = Math.max(pi.start, end - 23);
  const cells = Array.from({ length: end - from + 1 }, (_, i) => from + i);
  return `<section class="card"><div class="row"><div class="grow"><div class="eyebrow">Your road · ${esc(w.phase.title)}</div><h2 class="h2">Week ${k}: ${esc(w.title)}</h2>
      <div class="muted small">${pi.total ? `${Math.min(pi.doneWeeks, pi.total)} of ${pi.total} weeks done` : `${pi.doneWeeks} weeks done · no limit`} · ${Math.max(0, prog(s).completed - (pi.start - 1) * 7)} sessions done</div></div>
      ${pi.total ? `<span class="pill">${Math.min(100, Math.round((pi.doneWeeks / pi.total) * 100))}%</span>` : '<span class="pill">♾</span>'}</div>
    <div class="weeks">${cells.map(i => `<span class="${i < k ? 'on' : i === k ? 'cur' : ''}">${i}</span>`).join('')}</div>
    <button class="btn" id="roadmap">🗺 See the full roadmap · Poora naqsha</button></section>`;
}

export function roadmap(ctx, back) {
  const s = ctx.store.s, P = ctx.DATA.program, cur = weekOf(programDay(s)), p = prog(s), pr = s.profile;
  const start = s.assessments.find(a => a.kind === 'placement')?.result?.cefr || pr.startLevel || '—';
  const st = pr.starter ? P.starter.length : 0;
  const lastShown = Math.max(st + P.weeks.length + P.beyond.length, cur + 2);
  const groups = [];
  for (let k = 1; k <= lastShown; k++) {
    const wk = weekAt(P, k, pr), g = groups[groups.length - 1];
    if (!g || g.phase.title !== wk.phase.title) groups.push({ phase: wk.phase, weeks: [wk] }); else g.weeks.push(wk);
  }
  const row = (icon, id, title, sub) => `<button class="li" id="${id}"><span class="ic">${icon}</span><span class="grow"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></span><span class="chev">›</span></button>`;
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>Your roadmap</h1>
    <p class="lead">One short session a day. A day counts only when you finish it, so you never miss content. Your road has no end — set your own target, speed and direction.<span class="ur">Apni raftaar, apna maqsad, apni field — jitna chahein aage jaayein.</span></p>
    <div class="grid2"><div class="card stat-c"><div class="muted small">Start level</div><div class="stat">${esc(start)}</div></div>
      <div class="card stat-c"><div class="muted small">Level now</div><div class="stat">${esc(ctx.store.level())}</div></div></div>
    <div class="sect">Make it yours · Apne hisaab se</div><div class="list">
      ${row((LEVELS[pr.startLevel] || LEVELS.B1).icon, 'lvl', `Level: ${(LEVELS[pr.startLevel] || LEVELS.B1).title}`, 'How Ava speaks to you')}
      ${row((GOALS[pr.goal] || GOALS.daily).icon, 'goal', `Goal: ${(GOALS[pr.goal] || GOALS.daily).title}`, 'Your role-plays follow this')}
      ${row('🧑‍💼', 'field', pr.field ? `Field: ${pr.field}` : 'Add your field or job', 'Real situations from your work or studies')}
      ${row((PACES[pr.pace] || PACES.standard).icon, 'pace', `Pace: ${(PACES[pr.pace] || PACES.standard).title}`, (PACES[pr.pace] || PACES.standard).sub)}
      ${row(pr.planWeeks === 0 ? '♾' : '📅', 'len', `Plan: ${lengthTitle(pr.planWeeks ?? 12)}`, 'Your target — extend any time')}</div>
    <p class="muted small" style="margin-top:16px">Tap any week to repeat it or jump to it · Kisi bhi hafte par tap karke wahan jaayein</p>
    ${groups.map(g => `<div class="sect">${esc(g.phase.title)} · ${esc(g.phase.ur)}<span class="muted small" style="display:block;font-weight:400">${esc(g.phase.aim)}</span></div><div class="list">
      ${g.weeks.map(wk => { const k = wk.week, mk = candoValue(p.cando[k]) === 'yes' ? '✓' : k < cur ? '↻' : k === cur ? '▶' : String(k);
        return `<button class="li ${k === cur ? 'sel' : ''}" data-k="${k}"><span class="ic ${k < cur ? 'done' : ''}">${mk}</span><span class="grow"><b>Week ${k}: ${esc(wk.title)}</b><span class="muted small">${esc(wk.canDo)}</span></span><span class="chev">›</span></button>`; }).join('')}</div>`).join('')}
    <div class="card center" style="margin-top:14px"><b>♾ And it keeps going</b><p class="muted small">After these, the Beyond themes come round again — Ava talks at your current level and mixes in your field. There is no last week.</p></div>
    <p class="muted small" style="margin-top:14px">✓ goal reached · ↻ keep practising (it comes back in your talks) · 📍 a check-up recording on day 1 and every 14 days</p>`;
  const $ = id => ctx.view.querySelector('#' + id), again = () => roadmap(ctx, back);
  $('bk').onclick = back;
  $('lvl').onclick = () => levelPicker(ctx, again);
  $('goal').onclick = () => goalPicker(ctx, again);
  $('field').onclick = () => fieldPicker(ctx, again);
  $('pace').onclick = () => pacePicker(ctx, again);
  $('len').onclick = () => lengthPicker(ctx, again);
  ctx.view.querySelectorAll('[data-k]').forEach(b => (b.onclick = () => {
    const k = +b.dataset.k;
    if (k === cur) return ctx.toast(`You are in week ${k} now · Aap abhi isi hafte mein hain`);
    if (!confirm(k < cur ? `Go back and repeat week ${k}? Your progress and history stay saved.` : `Skip ahead to week ${k}? You can come back any time.`)) return;
    jumpToWeek(ctx, k); ctx.toast(`Week ${k} starts with your next session`, 3000); again();
  }));
  window.scrollTo(0, 0);
}
