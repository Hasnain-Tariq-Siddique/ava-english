// One clear path for every learner: 1 level, 2 goal (any job or domain too), 3 a day by day plan.
// After that Home shows one Today card from that plan. Everything else in the app is extra practice.
import { escapeHtml as esc } from './check.js';
import { svg } from './icons.js';
import * as rmap from './roadmap.js';
import { RM_TIMELINES, rmPlanOf, setRmPlan, buildRmSchedule, rmDaysView, startRmDay, tlPicker, bindTlPicker, tlLabel, suggestDays } from './rmplan.js';
import { trendingTopics, withTrends, trendOld } from './trends.js';
import { startPlan, buildSchedule, scheduleView } from './schedule.js';
import { todaySession, setGoal } from './program.js';
import { EXPS } from './career.js';
import { LANGS, langOf } from './langs.js';
import { importApplication } from './interview.js';

export const PATHS = [
  { id: 'pro', icon: '💼', title: 'Professional English', sub: 'For any job and any workplace. No job title needed', goal: 'office' },
  { id: 'role', icon: '🏢', title: 'English for my exact job', sub: 'Type your job title. Ava adds its real situations and current topics', field: true, goal: 'office' },
  { id: 'interview', icon: '🎯', title: 'Get a job', sub: 'Interview preparation for your role, with your JD and CV', field: true, goal: 'job' },
  { id: 'business', icon: '🤝', title: 'Business and clients', sub: 'From small talk to closing a deal', goal: 'office' },
  { id: 'present', icon: '📊', title: 'Meetings and presentations', sub: 'Present ideas and lead meetings', goal: 'speaking' },
  { id: 'daily', icon: '💬', title: 'Everyday English', sub: 'A daily course from your level', goal: 'daily' },
  { id: 'exams', icon: '🎓', title: 'Exams and study', sub: 'IELTS speaking and university', goal: 'ielts' },
  { id: 'travel', icon: '✈️', title: 'Travel and abroad', sub: 'Airport hotel and a new country', goal: 'abroad' },
  { id: 'social', icon: '🎉', title: 'Friends and social life', sub: 'Small talk and making friends', goal: 'daily' },
];
export const pathOf = id => PATHS.find(p => p.id === id);
// the level check asks what English is for; this is the matching path
export const PATH_FOR_SITUATION = { job: 'interview', work: 'pro', business: 'business', study: 'exams', abroad: 'travel', daily: 'daily' };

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
    <input id="role" maxlength="60" value="${esc(pr.field || '')}" placeholder="For example Nurse or Electrician">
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
  if (path.field && !days && !weeks && !direct) return jobSetup(ctx, { goal: id, back, main });
  if (path.field && !s.profile.field) return askRole(ctx, path, back, () => makePlan(ctx, id, { back, days, weeks, direct, main }));
  if (main) setGoal(ctx, path.goal);
  const after = main ? () => ctx.go('home') : back;
  if (id === 'daily') {
    s.path = { id, plan: null, at: new Date().toISOString() }; s.rmActive = null;
    const wk = weeks || (days ? Math.max(1, Math.round(days / 7)) : 0);
    if (wk) startPlan(s, wk); st.save();
    return wk ? scheduleView(ctx, { back: () => ctx.go('home') }) : timelineView(ctx, null, back);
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

const COURSE_TL = [[7, '1 week'], [14, '2 weeks'], [28, '1 month'], [56, '2 months'], [84, '3 months'], [112, '4 months'], [182, '6 months']];
export function timelineView(ctx, rm, back, { done = () => ctx.go('home'), opts: extra = {} } = {}) {
  const presets = rm ? RM_TIMELINES : COURSE_TL;
  let days = rm ? suggestDays(rm) : 56;
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">${rm ? esc(rm.title) : 'Everyday English course'}</div><h1>Choose your timeline</h1>
    <p class="lead">How long do you have? Pick a length or type your own. Ava gives every day its own topic and shows what you finished and what you missed.</p>
    <section class="card">${tlPicker('tl', presets, days)}${rm ? `<p class="muted small" id="tlper"></p>` : ''}</section>
    <button class="btn primary big" id="ok" style="margin-top:6px">Start today</button>`);
  const q = x => ctx.view.querySelector(x);
  const per = () => { if (rm) q('#tlper').textContent = `${rm.stages.length} steps. About ${Math.max(1, Math.round(days / rm.stages.length))} day${Math.round(days / rm.stages.length) > 1 ? 's' : ''} for each step.`; };
  q('#bk').onclick = back;
  bindTlPicker(ctx.view, 'tl', d => { days = d; per(); }); per();
  q('#ok').onclick = () => {
    const s = ctx.store.s;
    if (rm) { setRmPlan(s, rm, days); ctx.store.save(); return rmDaysView(ctx, rm, done, extra); }
    startPlan(s, Math.max(1, Math.round(days / 7))); ctx.store.save(); scheduleView(ctx, { back: done });
  };
}

// ---------------------------------------------------------------- Home
const tick = on => (on ? '<span class="pstep ok"><span class="tickc">✓</span></span>' : '');
export function homeCard(ctx) {
  const st = ctx.store, S = setupState(st);
  if (!S.done) {
    const lv = st.level(), placed = st.s.assessments.some(a => a.kind === 'placement');
    const now = !S.level && !placed ? 1 : !S.goal ? 2 : 3;   // only the step to do next is bright
    const row = (n, on, title, sub) => `<div class="prow ${on ? 'done' : ''}">${on ? tick(true) : `<span class="pstep${n === now ? '' : ' soft'}">${n}</span>`}<div class="grow"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></div></div>`;
    const nextBtn = !S.level && !placed ? ['lvl', 'Start the level check'] : !S.goal ? ['goal', 'Choose your goal'] : ['plan', 'Make my day by day plan'];
    return `<section class="card hero2card" id="pathcard"><div class="eyebrow">Start here</div><h2 class="h2">Your path in 3 steps</h2>
      ${row(1, S.level || placed, 'Find your level', placed || S.level ? `Your level is ${lv}` : '12 minute level check. Ava says where to start')}
      ${row(2, S.goal, 'Choose your goal', S.goal ? (S.rm && S.rm.title !== pathOf(S.path.id)?.title ? `${pathOf(S.path.id)?.title || ''}: ${S.rm.title}` : pathOf(S.path.id)?.title || S.rm?.title || '') : 'Any job or domain, interviews, business and more')}
      ${row(3, S.plan, 'Your day by day plan', 'Pick a timeline. Every day gets its own topic')}
      <button class="btn primary big" id="pathgo" data-n="${nextBtn[0]}" style="margin-top:12px">${nextBtn[1]}</button>
      ${!S.level && !placed ? '<button class="linkbtn wide" id="pathskip">Skip the test</button>' : ''}</section>`;
  }
  const title = S.rm ? S.rm.title : 'Everyday English';
  let d, R;
  if (S.rm) { R = buildRmSchedule(st, S.rm); d = R.days.find(x => x.next); }
  else { R = buildSchedule({ ...ctx.DATA, drills: ctx.more?.DRILLS }, st.s); d = R.days.find(x => x.next); }
  const pct = Math.round((R.done / R.total) * 100);
  const label = !d ? '' : d.itemDone?.some(Boolean) ? `Continue day ${d.i}` : d.status === 'missed' ? `Catch up: day ${d.i}` : `Start day ${d.i}`;
  // the voice hero: what you learn today, then one big round talk button
  const what = d ? (d.items.find(x => /^Learn: /.test(x)) || '').replace(/^Learn: /, '') || d.topic : '';
  return `<section class="card hero2card" id="todaycard">
    <div class="row"><div class="eyebrow grow">${d ? `Day ${d.i} of ${R.total}${what !== d.topic ? `. ${esc(d.topic)}` : ''}` : 'Plan done'}</div><button class="linkbtn" id="pathchange">Change goal</button></div>
    ${d ? `<h2 class="h2 vtitle">${esc(what)}</h2>
      <p class="muted small vsub">${esc(title)}. ${pct}% done${R.missed ? `. ${R.missed} missed` : ''}</p>
      <button class="vgo" id="todaygo" aria-label="${label}"><span class="vring" style="--p:${pct}"><span class="vcore">${svg('mic', 34)}</span></span><b>${label}</b></button>
      <div class="schitems vitems">${d.items.map((x, k) => (x === 'Learn: ' + what ? '' : `<span class="${d.itemDone?.[k] ? 'idone' : ''}">${esc(x)}</span>`)).join('')}</div>`
    : '<h2 class="h2 vtitle">' + esc(title) + '</h2><p class="good">You finished this plan. Choose a new goal or a longer timeline.</p>'}
    <button class="linkbtn" id="todayplan">See my full day by day plan</button></section>`;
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
export const PLAN_CATS = ['pro', 'role', 'interview', 'business', 'present', 'course', 'daily', 'social', 'travel', 'health', 'exams'];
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
    if (rm && rmPlanOf(s, rm)) return rmDaysView(ctx, rm, back, { ...opts, ...jobOpts(ctx, rm) });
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
export function openMine(ctx, p, back) { return p.rm ? rmDaysView(ctx, p.rm, back, jobOpts(ctx, p.rm)) : scheduleView(ctx, { back }); }
export function startMine(ctx, p, back) {
  if (p.rm) return startRmDay(ctx, p.rm, back);
  const t = todaySession(ctx); (t.steps.find(x => !x.done) || t.steps[0]).go();
}

// ---------------------------------------------------------------- job plan: one screen for title, goal, JD and CV, timeline
// then Ava builds the plan with the topics asked now (web search) and shows the roadmap
const JOB_EXAMPLES = ['Cloud Security Engineer', 'Software Developer', 'Data Analyst', 'Nurse', 'Accountant', 'Sales Manager', 'Teacher', 'Customer Support', 'Project Manager', 'Graphic Designer'];
let JD = null;   // the setup being filled in
export function jobSetup(ctx, { goal = 'role', back = () => ctx.go('home'), main = true, days } = {}) {
  const st = ctx.store, s = st.s, pr = s.profile;
  if (!JD || JD.goal !== goal && !JD.keep) JD = { goal, field: pr.field || '', exp: pr.jobExp || 'mid', app: null, days: days || 90 };
  else if (days) JD.days = days;
  JD.keep = false;
  const D = JD, apps = (s.roadmaps || []).filter(r => r.app), app = D.app && apps.find(r => r.id === D.app);
  const hasKey = !!ctx.S().apiKey || /[?&]mock=1/.test(location.search);
  const choice = (k, icon, t, sub) => `<button class="li ${D.goal === k ? 'sel' : ''}" data-g="${k}"><span class="ic">${icon}</span><span class="grow"><b>${t}</b><span class="muted small">${sub}</span></span></button>`;
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Job plan</div><h1>Your job and your goal</h1>
    <p class="lead">Ava builds a plan for your exact job, with the topics people ask about now.</p>
    <section class="card"><div class="stepttl"><span class="pstep">1</span><b>Your job title</b></div>
      <input id="role" maxlength="60" value="${esc(D.field)}" placeholder="For example Nurse or Electrician">
      <div class="chips wrap" id="ex" style="margin-top:10px">${JOB_EXAMPLES.map(x => `<button data-x="${x}" class="${x === D.field ? 'on' : ''}">${x}</button>`).join('')}</div>
      <div class="lbl2">Your experience</div><div class="chips wrap" id="xp">${EXPS.map(e => `<button data-e="${e.id}" class="${e.id === D.exp ? 'on' : ''}">${esc(e.title)}</button>`).join('')}</div></section>
    <section class="card"><div class="stepttl"><span class="pstep">2</span><b>What do you need</b></div>
      <div class="list flat">${choice('role', '🧑‍💼', 'English at work', 'Meetings, calls, updates and the real situations of this job')}${choice('interview', '🎯', 'Get this job', 'Interview preparation with the questions asked now')}</div></section>
    ${D.goal === 'interview' ? `<section class="card"><div class="stepttl"><span class="pstep">3</span><b>Your JD and CV</b><span class="tlp" style="margin-left:auto">Optional</span></div>
      <p class="muted small">Add the job post and the CV you sent. Ava finds your strengths, your gaps and the questions this interview will ask.</p>
      ${app ? `<div class="prow done"><span class="pstep ok"><span class="tickc">✓</span></span><div class="grow"><b>${esc(app.title)}</b><span class="muted small">Your plan uses this JD and CV</span></div></div><button class="btn small" id="noapp">Do not use it</button>`
        : `<button class="btn" id="addjd">📄 Add JD and CV</button>${apps.length ? `<div class="lbl2">Or use one you added</div><div class="chips wrap">${apps.map((r, i) => `<button data-a="${i}">${esc(r.app?.role || r.title)}</button>`).join('')}</div>` : ''}`}</section>` : ''}
    <section class="card"><div class="stepttl"><span class="pstep">${D.goal === 'interview' ? 4 : 3}</span><b>Your timeline</b></div>
      <p class="muted small">How long do you have? Choose a length or type your own.</p>${tlPicker('jtl', RM_TIMELINES, D.days)}</section>
    ${hasKey ? '' : '<div class="card note"><b>Add your free key for topics from the web</b><p class="muted small">Without a key Ava uses its built-in plan. With the key Ava adds the topics asked now for your job.</p></div>'}
    <button class="btn primary big" id="build">Build my plan</button>`);
  const q = x => ctx.view.querySelector(x), again = () => { D.keep = true; jobSetup(ctx, { goal: D.goal, back, main }); };
  const keep = () => { D.field = q('#role').value.trim().replace(/[<>]/g, '').slice(0, 60); };
  q('#bk').onclick = () => { JD = null; back(); };
  q('#role').oninput = keep;
  ctx.view.querySelectorAll('#ex [data-x]').forEach(b => (b.onclick = () => { q('#role').value = b.dataset.x; keep(); ctx.view.querySelectorAll('#ex [data-x]').forEach(x => x.classList.toggle('on', x === b)); }));
  ctx.view.querySelectorAll('#xp [data-e]').forEach(b => (b.onclick = () => { D.exp = b.dataset.e; ctx.view.querySelectorAll('#xp [data-e]').forEach(x => x.classList.toggle('on', x === b)); }));
  ctx.view.querySelectorAll('[data-g]').forEach(b => (b.onclick = () => { keep(); D.goal = b.dataset.g; again(); }));
  bindTlPicker(ctx.view, 'jtl', d => (D.days = d));
  if (q('#addjd')) q('#addjd').onclick = () => {
    keep(); const d = (s.appDraft ||= { role: '', company: '', jd: '', cv: s.lastCv || '' }); if (!d.role) d.role = D.field;
    importApplication(ctx, again, rm => { D.app = rm.id; if (!D.field) D.field = rm.app?.role || ''; again(); });
  };
  if (q('#noapp')) q('#noapp').onclick = () => { D.app = null; again(); };
  ctx.view.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => { keep(); D.app = apps[+b.dataset.a].id; again(); }));
  q('#build').onclick = () => {
    keep();
    if (D.field.length < 2 && !app) { ctx.toast('Type your job title first', 3000); return q('#role').focus(); }
    if (D.field) pr.field = D.field; pr.jobExp = D.exp; st.save();
    buildJobPlan(ctx, { ...D, app: D.goal === 'interview' ? app : null }, { back: again, main, outerBack: back });
  };
}

async function buildJobPlan(ctx, D, { back, main, outerBack }) {
  const st = ctx.store, s = st.s, field = D.app?.app?.role || D.field;
  const steps = [['plan', `Your plan for ${field}`], ['trend', 'The topics asked now, found on the web'], ['days', `Your ${tlLabel(D.days)} day by day plan`]];
  view(ctx, `<div class="eyebrow">Job plan</div><h1>Ava is building your plan</h1><p class="lead">${esc(field)}. This takes up to a minute.</p>
    <section class="card" id="bsteps">${steps.map(([k, t], i) => `<div class="prow" id="b_${k}"><span class="pstep soft">${i + 1}</span><div class="grow"><b>${esc(t)}</b><span class="muted small" id="bs_${k}">Waiting</span></div></div>`).join('')}</section><div id="berr"></div>`);
  const mark = (k, msg, ok = true) => { const r = ctx.view.querySelector('#b_' + k); if (!r) return; ctx.view.querySelector('#bs_' + k).textContent = msg; if (ok) { r.classList.add('done'); r.querySelector('.pstep').outerHTML = '<span class="pstep ok"><span class="tickc">✓</span></span>'; } };
  let api = null; try { api = ctx.api(); } catch {}
  let rm;
  try {
    mark('plan', 'Working on it', false);
    if (D.app) rm = D.app;
    else {
      const pid = rmap.jobPlanId(field, D.goal, D.exp);
      rm = (s.roadmaps || []).find(r => r.id === pid) || await rmap.buildJobRoadmap(api, { field, goal: D.goal, exp: D.exp, level: st.level(), lang: LANGS[langOf(s)].name, model: ctx.S().chatModel });
    }
    mark('plan', `${rm.stages.length} steps made for this job`);
  } catch (e) {
    if (!ctx.view.querySelector('#berr')) return;
    ctx.view.querySelector('#berr').innerHTML = `<div class="card"><p>${esc(e.message)}</p><div class="btnrow"><button class="btn primary" id="again">Try again</button><button class="btn" id="pro">Use Professional English</button></div></div>`;
    ctx.view.querySelector('#again').onclick = () => buildJobPlan(ctx, D, { back, main, outerBack });
    ctx.view.querySelector('#pro').onclick = () => openPlan(ctx, 'pro', outerBack);
    return;
  }
  if (api && trendOld(rm)) {
    mark('trend', 'Searching', false);
    try { const t = await trendingTopics(api, { field, goal: D.goal, level: st.level() }); rm = withTrends(rm, t); mark('trend', `${t.topics.length} topics ${t.searched ? 'found on the web' : 'from what Ava knows. Not checked on the web'}`); }
    catch { mark('trend', 'Not found right now. You can add them later from the plan', false); }
  } else mark('trend', api ? 'Already in your plan' : 'Add your free key to get them', !!api);
  rmap.saveRoadmap(st, rm);
  setRmPlan(s, rm, D.days); st.save();
  if (main || !currentPath(s)) usePlan(ctx, D.goal, rm);
  JD = null;
  mark('days', `${D.days} days. Day 1 is today`);
  setTimeout(() => rmDaysView(ctx, rm, main ? () => ctx.go('home') : outerBack, jobOpts(ctx, rm)), 700);
}
export const jobOpts = (ctx, rm) => (rm.job || rm.app ? { change: again => jobSetup(ctx, { goal: rm.app || rm.job?.goal === 'interview' ? 'interview' : 'role', back: again, main: true }), changeSub: 'A new plan for another role, goal or JD' } : {});

// onboarding: make the chosen plan on the chosen timeline without more screens, then Home shows Today.
// Plans for an exact job need the job title (and maybe a JD and CV), so they open the job setup with the timeline set.
export function quickStart(ctx, id, days) {
  const st = ctx.store, s = st.s, p = pathOf(id) || pathOf('pro');
  setGoal(ctx, p.goal);
  if (p.field) return jobSetup(ctx, { goal: p.id, days, back: () => ctx.go('home') });
  if (p.id === 'daily') {
    s.path = { id: 'daily', plan: null, at: new Date().toISOString() }; s.rmActive = null;
    startPlan(s, Math.max(1, Math.round(days / 7))); st.save();
    return ctx.go('home');
  }
  const rm = rmap.builtIn(p.id);
  usePlan(ctx, p.id, rm); setRmPlan(s, rm, days); st.save();
  ctx.go('home');
}
