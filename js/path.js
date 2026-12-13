// One clear path for every learner: 1 level, 2 goal (any job or domain too), 3 a day by day plan.
// After that Home shows one Today card from that plan. Everything else in the app is extra practice.
import { escapeHtml as esc } from './check.js';
import * as rmap from './roadmap.js';
import { RM_TIMELINES, rmPlanOf, setRmPlan, buildRmSchedule, rmDaysView, startRmDay } from './rmplan.js';
import { startPlan, buildSchedule, scheduleView } from './schedule.js';
import { todaySession, setGoal } from './program.js';
import { EXPS } from './career.js';
import { LANGS, langOf } from './langs.js';
import { importApplication } from './interview.js';

export const PATHS = [
  { id: 'role', icon: '🧑‍💼', title: 'English for my job', sub: 'Any job or domain. Ava builds a plan for your real work', field: true, goal: 'office' },
  { id: 'interview', icon: '💼', title: 'Get a job', sub: 'Interview preparation for your role, with your JD and CV', field: true, goal: 'job' },
  { id: 'business', icon: '🤝', title: 'Business and clients', sub: 'From small talk to closing a deal', goal: 'office' },
  { id: 'present', icon: '📊', title: 'Meetings and presentations', sub: 'Present ideas and lead meetings', goal: 'speaking' },
  { id: 'daily', icon: '💬', title: 'Everyday English', sub: 'A daily course from your level', goal: 'daily' },
  { id: 'exams', icon: '🎓', title: 'Exams and study', sub: 'IELTS speaking and university', goal: 'ielts' },
  { id: 'travel', icon: '✈️', title: 'Travel and abroad', sub: 'Airport hotel and a new country', goal: 'abroad' },
  { id: 'social', icon: '🎉', title: 'Friends and social life', sub: 'Small talk and making friends', goal: 'daily' },
];
export const pathOf = id => PATHS.find(p => p.id === id);
// the level check asks what English is for; this is the matching path
export const PATH_FOR_SITUATION = { job: 'interview', work: 'role', business: 'business', study: 'exams', abroad: 'travel', daily: 'daily' };

// learners from before the path: take it from the plan they were using
export function currentPath(s) {
  if (s.path?.id) return s.path;
  const id = s.rmActive;
  if (id) {
    if (rmap.BUILT_IN.includes(id)) return { id: pathOf(id) ? id : 'daily', plan: pathOf(id) ? id : null };
    const rm = (s.roadmaps || []).find(r => r.id === id);
    if (rm?.app || rm?.job?.goal === 'interview') return { id: 'interview', plan: id };
    if (rm?.job) return { id: 'role', plan: id };
  }
  return null;
}
export function planRm(st) {
  const p = currentPath(st.s);
  if (!p || p.id === 'daily') return null;
  return p.plan ? rmap.findRoadmap(st, p.plan) : null;
}
export function setupState(st) {
  const s = st.s, p = currentPath(s), rm = planRm(st);
  const level = s.assessments.some(a => ['placement', 'levelup', 'manual'].includes(a.kind));
  const goal = !!p && (p.id === 'daily' || !!rm);
  const plan = goal && (p.id === 'daily' ? !!s.profile.planStart : !!rmPlanOf(s, rm));
  return { level, goal, plan, done: goal && plan, path: p, rm };
}

// ---------------------------------------------------------------- choosing and making the plan
function view(ctx, html) { ctx.view.innerHTML = html; window.scrollTo(0, 0); }

export function choosePath(ctx, back, opts = {}) {
  const cur = currentPath(ctx.store.s)?.id;
  view(ctx, `${back ? '<button class="back" id="bk">‹ Back</button>' : ''}<div class="eyebrow">Step 2 of 3</div><h1>What do you need English for?</h1>
    <p class="lead">Pick one main goal. Ava makes your plan for it. You can practise everything else too.</p>
    <div class="list">${PATHS.map(p => `<button class="li ${p.id === cur ? 'sel' : ''}" data-p="${p.id}"><span class="ic">${p.icon}</span><span class="grow"><b>${esc(p.title)}</b><span class="muted small">${esc(p.sub)}</span></span><span class="chev">›</span></button>`).join('')}</div>`);
  if (back) ctx.view.querySelector('#bk').onclick = back;
  ctx.view.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => makePlan(ctx, b.dataset.p, { back: () => choosePath(ctx, back, opts), ...opts })));
}

// the job: any title, with experience
function askRole(ctx, path, back, done) {
  const pr = ctx.store.s.profile; let exp = pr.jobExp || 'mid';
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">${esc(path.title)}</div><h1>Your job or the job you want</h1>
    <p class="lead">Type any role in any field. Ava builds the plan around its real work and words.</p>
    <input id="role" maxlength="60" value="${esc(pr.field || '')}" placeholder="For example Cloud Security Engineer">
    <div class="chips wrap" id="ex" style="margin-top:8px">${['Cloud Security Engineer', 'Software Developer', 'Data Analyst', 'Nurse', 'Accountant', 'Sales Manager', 'Teacher', 'Customer Support'].map(x => `<button data-x="${x}">${x}</button>`).join('')}</div>
    <div class="sect">Your experience</div><div class="chips" id="xp">${EXPS.map(e => `<button data-e="${e.id}" class="${e.id === exp ? 'on' : ''}">${esc(e.title)}</button>`).join('')}</div>
    <button class="btn primary big" id="ok" style="margin-top:18px">Make my plan</button>`);
  const q = s => ctx.view.querySelector(s);
  q('#bk').onclick = back;
  ctx.view.querySelectorAll('#ex [data-x]').forEach(b => (b.onclick = () => (q('#role').value = b.dataset.x)));
  ctx.view.querySelectorAll('#xp [data-e]').forEach(b => (b.onclick = () => { exp = b.dataset.e; ctx.view.querySelectorAll('#xp [data-e]').forEach(x => x.classList.toggle('on', x === b)); }));
  q('#ok').onclick = () => {
    const f = q('#role').value.trim().replace(/[<>]/g, '').slice(0, 60);
    if (f.length < 2) { ctx.toast('Type your job or the job you want', 3000); return q('#role').focus(); }
    pr.field = f; pr.jobExp = exp; ctx.store.save(); done();
  };
}

// make (or reuse) the plan for a path, then the timeline, then the day by day plan
export async function makePlan(ctx, id, { back = () => ctx.go('home'), days, weeks, direct, main = true } = {}) {
  const st = ctx.store, s = st.s, path = pathOf(id) || pathOf('daily');
  if (path.field && !s.profile.field) return askRole(ctx, path, back, () => makePlan(ctx, id, { back, days, weeks, direct, main }));
  if (main) setGoal(ctx, path.goal);
  const after = main ? () => ctx.go('home') : back;
  if (id === 'daily') {
    s.path = { id, plan: null, at: new Date().toISOString() }; s.rmActive = null;
    if (weeks) startPlan(s, weeks); st.save();
    return weeks ? scheduleView(ctx, { back: () => ctx.go('home') }) : timelineView(ctx, null, back);
  }
  if (id === 'interview' && !direct && !days && !weeks) return interviewStart(ctx, back, main);
  let rm;
  if (path.field) {
    const goal = id === 'role' ? 'role' : 'interview', exp = s.profile.jobExp || 'mid', pid = rmap.jobPlanId(s.profile.field, goal, exp);
    rm = (s.roadmaps || []).find(r => r.id === pid);
    if (!rm) {
      view(ctx, `<div class="eyebrow">${esc(path.title)}</div><h1>${esc(s.profile.field)}</h1><div class="card center muted" id="mk">Ava is building your plan for this job…</div>`);
      try {
        let api = null; try { api = ctx.api(); } catch {}
        rm = await rmap.makeJobRoadmap(api, { field: s.profile.field, goal, exp, level: st.level(), lang: LANGS[langOf(s)].name, model: ctx.S().chatModel });
      } catch (e) {
        if (!ctx.view.querySelector('#mk')) return;
        ctx.view.querySelector('#mk').innerHTML = `<p>${esc(e.message)}</p><div class="btnrow"><button class="btn" id="again">Try again</button><button class="btn" id="other">Choose another goal</button></div>`;
        ctx.view.querySelector('#again').onclick = () => makePlan(ctx, id, { back, days, weeks, direct, main });
        ctx.view.querySelector('#other').onclick = () => choosePath(ctx, back);
        return;
      }
      rmap.saveRoadmap(st, rm);
    }
  } else rm = rmap.builtIn(id);
  if (main || !currentPath(s)) usePlan(ctx, id, rm);
  if (days || weeks) { setRmPlan(s, rm, days || weeks * 7); st.save(); return rmDaysView(ctx, rm, after); }
  if (rmPlanOf(s, rm)) return rmDaysView(ctx, rm, after);
  timelineView(ctx, rm, back, { done: after });
}
function usePlan(ctx, id, rm) { const s = ctx.store.s; s.path = { id, plan: rm.id, at: new Date().toISOString() }; s.rmActive = rm.id; ctx.store.save(); }

// interview: a real application (JD and CV) or the job title
function interviewStart(ctx, back, main = true) {
  const st = ctx.store, apps = (st.s.roadmaps || []).filter(r => r.app);
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Get a job</div><h1>How do you want to prepare?</h1>
    <div class="list">
      <button class="li" id="jd"><span class="ic">📄</span><span class="grow"><b>For a job I applied for</b><span class="muted small">Import the job description and your CV. Ava finds what the interview tests and your gaps</span></span><span class="chev">›</span></button>
      <button class="li" id="title"><span class="ic">💼</span><span class="grow"><b>For my job title</b><span class="muted small">${esc(st.s.profile.field || 'Your role')}: a full interview plan</span></span><span class="chev">›</span></button>
      ${apps.map((r, i) => `<button class="li" data-a="${i}"><span class="ic">📄</span><span class="grow"><b>${esc(r.title)}</b><span class="muted small">Use this application</span></span><span class="chev">›</span></button>`).join('')}</div>`);
  const again = () => interviewStart(ctx, back, main), after = main ? () => ctx.go('home') : back;
  const use = rm => { if (main || !currentPath(st.s)) usePlan(ctx, 'interview', rm); };
  ctx.view.querySelector('#bk').onclick = back;
  ctx.view.querySelector('#jd').onclick = () => importApplication(ctx, again, rm => { use(rm); timelineView(ctx, rm, again, { done: after }); });
  ctx.view.querySelector('#title').onclick = () => makePlan(ctx, 'interview', { back: again, direct: true, main });
  ctx.view.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => { const rm = apps[+b.dataset.a]; use(rm); rmPlanOf(st.s, rm) ? rmDaysView(ctx, rm, after) : timelineView(ctx, rm, again, { done: after }); }));
}

const WEEKS = [[4, '1 month'], [8, '2 months'], [12, '3 months'], [16, '4 months']];
export function timelineView(ctx, rm, back, { done = () => ctx.go('home'), opts: extra = {} } = {}) {
  const opts = rm ? RM_TIMELINES : WEEKS.map(([w, l]) => [w * 7, l]);
  let days = rm ? Math.min(90, Math.max(14, rm.stages.length * 4)) : 56;
  days = opts.reduce((b, t) => (Math.abs(t[0] - days) < Math.abs(b[0] - days) ? t : b))[0];
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">${rm ? esc(rm.title) : 'Everyday English course'}</div><h1>Choose your timeline</h1>
    <p class="lead">${rm ? `${esc(rm.title)}: ${rm.stages.length} steps.` : 'Everyday English daily course.'} Ava gives every day its own topic and shows what you finished and what you missed.</p>
    <div class="list">${opts.map(([d, l]) => `<button class="li ${d === days ? 'sel' : ''}" data-d="${d}"><span class="ic">📅</span><span class="grow"><b>${l}</b><span class="muted small">${d} days${rm ? (n => `, about ${n} day${n === 1 ? '' : 's'} a step`)(Math.max(1, Math.round(d / rm.stages.length))) : ''}</span></span></button>`).join('')}</div>
    <button class="btn primary big" id="ok" style="margin-top:16px">Start today</button>`);
  const q = s => ctx.view.querySelector(s);
  q('#bk').onclick = back;
  ctx.view.querySelectorAll('[data-d]').forEach(b => (b.onclick = () => { days = +b.dataset.d; ctx.view.querySelectorAll('[data-d]').forEach(x => x.classList.toggle('sel', x === b)); }));
  q('#ok').onclick = () => {
    const s = ctx.store.s;
    if (rm) { setRmPlan(s, rm, days); ctx.store.save(); return rmDaysView(ctx, rm, done, extra); }
    startPlan(s, days / 7); ctx.store.save(); scheduleView(ctx, { back: done });
  };
}

// ---------------------------------------------------------------- Home
const tick = on => (on ? '<span class="pstep ok"><span class="tickc">✓</span></span>' : '');
export function homeCard(ctx) {
  const st = ctx.store, S = setupState(st);
  if (!S.done) {
    const lv = st.level(), placed = st.s.assessments.some(a => a.kind === 'placement');
    const row = (n, on, title, sub) => `<div class="prow ${on ? 'done' : ''}">${on ? tick(true) : `<span class="pstep">${n}</span>`}<div class="grow"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></div></div>`;
    const nextBtn = !S.level && !placed ? ['lvl', 'Start the level check'] : !S.goal ? ['goal', 'Choose your goal'] : ['plan', 'Make my day by day plan'];
    return `<section class="card hero2card" id="pathcard"><div class="eyebrow">Start here</div><h2 class="h2">Your path in 3 steps</h2>
      ${row(1, S.level || placed, 'Find your level', placed || S.level ? `Your level is ${lv}` : '12 minute level check. Ava says where to start')}
      ${row(2, S.goal, 'Choose your goal', S.goal ? pathOf(S.path.id).title + (S.rm ? `: ${S.rm.title}` : '') : 'Any job or domain, interviews, business and more')}
      ${row(3, S.plan, 'Your day by day plan', 'Pick a timeline. Every day gets its own topic')}
      <button class="btn primary big" id="pathgo" data-n="${nextBtn[0]}" style="margin-top:12px">${nextBtn[1]}</button>
      ${!S.level && !placed ? '<button class="linkbtn" id="pathskip" style="margin-top:8px">Skip the test and choose my goal</button>' : ''}</section>`;
  }
  const title = S.rm ? S.rm.title : 'Everyday English';
  let d, R;
  if (S.rm) { R = buildRmSchedule(st, S.rm); d = R.days.find(x => x.next); }
  else { R = buildSchedule({ ...ctx.DATA, drills: ctx.more?.DRILLS }, st.s); d = R.days.find(x => x.next); }
  return `<section class="card hero2card" id="todaycard"><div class="row"><div class="eyebrow grow">Today</div><button class="linkbtn" id="pathchange">Change goal</button></div>
    <h2 class="h2">${esc(title)}</h2>
    <p class="muted small" style="margin:2px 0 8px">${d ? `Day ${d.i} of ${R.total}` : 'Every day done'}. ${R.done} done${R.missed ? `. ${R.missed} missed` : ''}</p>
    <div class="schbar"><i style="width:${Math.round((R.done / R.total) * 100)}%"></i></div>
    ${d ? `<div class="schnext"><b>${esc(d.topic)}</b><span class="schitems">${d.items.map(x => `<span>${esc(x)}</span>`).join('')}</span></div>
      <button class="btn primary big" id="todaygo">${d.status === 'missed' ? `Catch up: day ${d.i}` : `Start day ${d.i}`}</button>` : '<p class="good">You finished this plan. Choose a new goal or a longer timeline.</p>'}
    <button class="linkbtn" id="todayplan" style="margin-top:10px">See my full day by day plan</button></section>`;
}
export function bindHomeCard(ctx) {
  const st = ctx.store, q = s => ctx.view.querySelector(s), home = () => ctx.go('home'), S = setupState(st);
  if (q('#pathgo')) q('#pathgo').onclick = () => {
    const n = q('#pathgo').dataset.n;
    if (n === 'lvl') return ctx.more.placement(ctx);
    if (n === 'goal') return choosePath(ctx, home);
    if (S.path?.id === 'daily') return timelineView(ctx, null, home);
    timelineView(ctx, S.rm, home);
  };
  if (q('#pathskip')) q('#pathskip').onclick = () => choosePath(ctx, home);
  if (q('#pathchange')) q('#pathchange').onclick = () => choosePath(ctx, home);
  if (q('#todayplan')) q('#todayplan').onclick = () => (S.rm ? rmDaysView(ctx, S.rm, home) : scheduleView(ctx, { back: home }));
  if (q('#todaygo')) q('#todaygo').onclick = () => {
    if (S.rm) return startRmDay(ctx, S.rm, home);
    const t = todaySession(ctx); (t.steps.find(x => !x.done) || t.steps[0]).go();
  };
}

// ---------------------------------------------------------------- every category has its own plan
// course = the Everyday English daily course; the other ids are roadmaps (role and interview need the job)
export const PLAN_CATS = ['role', 'interview', 'business', 'present', 'course', 'daily', 'social', 'travel', 'health', 'exams'];
function catRm(st, cat) {
  const s = st.s, p = s.profile;
  if (cat === 'role') return p.field ? (s.roadmaps || []).find(r => r.id === rmap.jobPlanId(p.field, 'role', p.jobExp || 'mid')) || null : null;
  if (cat === 'interview') {
    const all = (s.roadmaps || []).filter(r => r.app || r.job?.goal === 'interview');
    return all.find(r => rmPlanOf(s, r)) || all[0] || null;
  }
  return rmap.builtIn(cat);
}
export function planStatus(ctx, cat) {
  const st = ctx.store, s = st.s;
  let R = null;
  if (cat === 'course') R = s.profile.planStart ? buildSchedule({ ...ctx.DATA, drills: ctx.more?.DRILLS }, s) : null;
  else { const rm = catRm(st, cat); R = rm && rmPlanOf(s, rm) ? buildRmSchedule(st, rm) : null; }
  if (!R) return null;
  const d = R.days.find(x => x.next);
  return { label: d ? `Day ${d.i} of ${R.total}` : 'Finished', missed: R.missed, done: R.done, total: R.total, topic: d?.topic || '' };
}
export function openPlan(ctx, cat, back, opts = {}) {
  const st = ctx.store, s = st.s;
  if (cat === 'course') {
    if (s.profile.planStart) return scheduleView(ctx, { back });
    if (!currentPath(s)) { s.path = { id: 'daily', plan: null, at: new Date().toISOString() }; s.rmActive = null; ctx.store.save(); }
    return timelineView(ctx, null, back, { done: back });
  }
  if (cat === 'role' || cat === 'interview') {
    const rm = catRm(st, cat);
    if (rm && rmPlanOf(s, rm)) return rmDaysView(ctx, rm, back, opts);
    return makePlan(ctx, cat, { back, main: !currentPath(s) });
  }
  const rm = rmap.builtIn(cat);
  if (rmPlanOf(s, rm)) return rmDaysView(ctx, rm, back, opts);
  if (!currentPath(s) && pathOf(cat) && cat !== 'daily') usePlan(ctx, cat, rm);
  timelineView(ctx, rm, back, { done: back, opts });
}
// all plans the learner follows, the main one first
export function myPlans(ctx) {
  const st = ctx.store, s = st.s, main = setupState(st), out = [];
  if (s.profile.planStart) { const R = buildSchedule({ ...ctx.DATA, drills: ctx.more?.DRILLS }, s); out.push({ key: 'course', title: 'Everyday English course', icon: '📚', R, main: main.path?.id === 'daily' }); }
  const seen = new Set();
  for (const id of Object.keys(s.rmPlans || {})) {
    const rm = rmap.findRoadmap(st, id); if (!rm || seen.has(id)) continue; seen.add(id);
    out.push({ key: id, rm, title: rm.title, icon: rm.icon || '🗺', R: buildRmSchedule(st, rm), main: main.rm?.id === id });
  }
  return out.sort((a, b) => b.main - a.main);
}
export function openMine(ctx, p, back) { return p.rm ? rmDaysView(ctx, p.rm, back) : scheduleView(ctx, { back }); }
export function startMine(ctx, p, back) {
  if (p.rm) return startRmDay(ctx, p.rm, back);
  const t = todaySession(ctx); (t.steps.find(x => !x.done) || t.steps[0]).go();
}
