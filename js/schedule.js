// The whole plan, day by day: when a learner picks a timeline (1 to 4 months or more), every day of it gets
// a date and its own topic and activities straight away. Days are marked Done, Done late, Missed, Today
// or Upcoming from what the learner really finished.
import { escapeHtml as esc } from './check.js';
import { today, addDays } from './store.js';
import { weekAt, weekOf, buildSteps, programDay, prog, fieldScenarios, lengthTitle, todaySession } from './program.js';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const niceDate = iso => { const d = new Date(iso + 'T12:00:00'); return `${WD[d.getDay()]} ${d.getDate()} ${MO[d.getMonth()]}`; };

// a new timeline starts today from the learner's next unfinished day
export function startPlan(s, weeks, d = today()) {
  const pr = s.profile;
  pr.planWeeks = weeks; pr.planAck = 0; pr.planStart = d; pr.planStartN = programDay(s, d);
}
export function planStartOf(s) {
  const pr = s.profile, p = prog(s);
  return { date: pr.planStart || p.start || today(), n: pr.planStartN || (pr.startWeek ? (pr.startWeek - 1) * 7 + 1 : 1) };
}

// what each program day contains, in words
function dayItems(D, s, n) {
  const pr = s.profile, week = weekAt(D.program, weekOf(n), pr), di = (n - 1) % 7;
  const steps = buildSteps({ n, week, goal: pr.goal || 'daily', hasPlacement: true, due: 0, pace: pr.pace || 'standard', field: pr.field || '' });
  const scen = ref => (/^F\d$/.test(ref || '') ? fieldScenarios(pr.field)[+ref.slice(1)] : (D.scenarios || []).find(x => x.id === ref));
  const items = steps.map(st => {
    switch (st.kind) {
      case 'lesson': return `Lesson: ${(D.topics || []).find(t => t.id === st.ref)?.title || 'grammar'}`;
      case 'words': return 'Words of the day';
      case 'drill': return st.ref === 'chunks' ? 'Phrases of the day' : (D.drills?.[st.ref]?.title || 'Speaking drill');
      case 'roleplay': return `Role play: ${scen(st.ref)?.title || 'real situation'}`;
      case 'talk': return 'Talk with Ava';
      case 'check': return 'Weekly check';
      case 'bench': return 'Progress recording';
      case 'review': return 'Fix past mistakes';
      default: return st.title || '';
    }
  }).filter(Boolean);
  const main = steps.find(x => ['check', 'roleplay', 'talk'].includes(x.kind));
  const topic = main?.kind === 'check' ? `Weekly check: ${week.title}` : main?.kind === 'roleplay' ? `Role play: ${scen(main.ref)?.title || week.title}`
    : week.talks?.[di] || week.title;
  return { week, topic, items: items.filter(x => x !== topic) };
}

// the full schedule with each day's status
export function buildSchedule(D, s, now = today()) {
  const pr = s.profile, p = prog(s), st = planStartOf(s);
  const total = (pr.planWeeks ?? 12) ? (pr.planWeeks ?? 12) * 7 : 84;   // no limit: show the next 12 weeks
  const doneOn = {};   // program day -> the date it was finished
  for (const [k, v] of Object.entries(p.days || {})) if (v?.complete && v.n && (!doneOn[v.n] || k.slice(0, 10) < doneOn[v.n])) doneOn[v.n] = k.slice(0, 10);
  const next = programDay(s, now);
  const days = [];
  for (let i = 1; i <= total; i++) {
    const n = st.n + i - 1, date = addDays(st.date, i - 1), it = dayItems(D, s, n);
    const fin = doneOn[n];
    const status = fin ? (fin > date ? 'late' : 'done') : date < now ? 'missed' : date === now ? 'today' : 'upcoming';
    days.push({ i, n, date, status, next: n === next, finished: fin || '', ...it });
  }
  const c = k => days.filter(d => d.status === k).length;
  return { days, total, start: st.date, end: addDays(st.date, total - 1), done: c('done') + c('late'), missed: c('missed'), left: c('today') + c('upcoming'), next };
}

const chips = (items, done = []) => `<span class="schitems">${items.map((x, k) => `<span class="${done[k] ? 'idone' : ''}">${esc(x)}</span>`).join('')}</span>`;
const LABEL = { done: 'Done', late: 'Done late', missed: 'Missed', today: 'Today', upcoming: '' };
const PILL = { done: 'okp', late: 'okp', missed: 'badp', today: '', upcoming: '' };

// shared screen for any day by day plan
export function daysView(ctx, { eyebrow, title, S, back, next, nextLabel, onStart, onShift, extra = '', foot = '', bindExtra }) {
  const nd = S.days.find(d => d.next), pct = Math.round((S.done / S.total) * 100);
  const weeks = [];
  for (const d of S.days) { const k = Math.ceil(d.i / 7); (weeks[k - 1] ||= { k, title: d.group || '', days: [] }).days.push(d); }
  const curWeek = Math.ceil((nd || S.days.find(d => d.status === 'today') || S.days[0]).i / 7);
  ctx.view.innerHTML = `${back ? '<button class="back" id="bk">‹ Back</button>' : ''}<div class="eyebrow">${esc(eyebrow).split('  ').join('<span class="sep"></span>')}</div>
    <h1>${esc(title)}</h1><p class="muted" style="margin-top:-4px">${esc(niceDate(S.start))} to ${esc(niceDate(S.end))}. ${S.total} days, one topic each day.</p>
    <section class="card hero2card"><div class="tiles3"><div><b>${S.done}</b><span>Days done</span></div><div><b class="${S.missed ? 'badt' : ''}">${S.missed}</b><span>Missed</span></div><div><b>${S.left}</b><span>Days left</span></div></div>
      <div class="schbar"><i style="width:${pct}%"></i></div>
      ${nd ? `<div class="schnext"><div class="eyebrow">Next<span class="sep"></span>Day ${nd.i}</div><b>${esc(nd.topic)}</b>${chips(nd.items, nd.itemDone)}</div>
        <button class="btn primary" id="startday">${nd.status === 'missed' ? `Catch up: start day ${nd.i}` : (nd.itemDone?.some(Boolean) ? `Continue day ${nd.i}` : `Start day ${nd.i}`)}</button>` : '<p><b>Every day is done. Great work.</b></p>'}
      ${S.missed ? `<p class="muted small" style="margin-bottom:0">You missed ${S.missed} day${S.missed > 1 ? 's' : ''}. Do one extra day to catch up, or move the rest of the plan to start today.</p><button class="btn" id="shift">Move my plan to today</button>` : ''}</section>
    ${extra}
    ${next ? `<button class="btn primary big" id="nextbtn" style="margin:4px 0 14px">${esc(nextLabel || 'Continue')}</button>` : ''}
    ${weeks.map(w => `<details class="card schweek" ${w.k === curWeek ? 'open' : ''}><summary><span class="grow schwh"><span class="schwk">Week ${w.k}</span><b>${esc(w.title)}</b></span>
        <span class="pill">${w.days.filter(d => d.status === 'done' || d.status === 'late').length} of ${w.days.length}</span></summary>
      ${w.days.map(d => `<div class="schday ${d.status}${d.next ? ' isnext' : ''}"><div class="schdate"><b>Day ${d.i}</b><span>${esc(niceDate(d.date))}</span></div>
        <div class="grow"><b>${esc(d.topic)}</b>${chips(d.items, d.status === 'done' || d.status === 'late' ? d.items.map(() => true) : d.itemDone)}</div>
        ${LABEL[d.status] ? `<span class="pill ${PILL[d.status]}">${LABEL[d.status]}</span>` : ''}</div>`).join('')}</details>`).join('')}
    <p class="muted small">${esc(foot || 'A day is done when you finish all its steps.')}</p>`;
  const $ = id => ctx.view.querySelector('#' + id);
  if ($('bk')) $('bk').onclick = back;
  if ($('nextbtn')) $('nextbtn').onclick = next;
  if ($('startday')) $('startday').onclick = () => onStart(nd);
  if ($('shift')) $('shift').onclick = () => { onShift(addDays(today(), -((nd?.i || 1) - 1))); ctx.toast('Your plan now starts today'); };   // the next day becomes today; the end moves later
  bindExtra?.(ctx.view);
  window.scrollTo(0, 0);
}

export function scheduleView(ctx, { back, next, nextLabel } = {}) {
  const s = ctx.store.s, D = { ...ctx.DATA, drills: ctx.more?.DRILLS }, S = buildSchedule(D, s), pr = s.profile;
  S.days.forEach(d => (d.group = d.week.title));
  const again = () => scheduleView(ctx, { back, next, nextLabel });
  daysView(ctx, { eyebrow: `Your daily course  ${pr.planWeeks ? lengthTitle(pr.planWeeks) : 'No limit'}`, title: 'Day by day plan', S, back, next, nextLabel,
    foot: 'A day is done when you finish all its steps. You can change the length in Me at any time.',
    onStart: () => { const t = todaySession(ctx); (t.steps.find(x => !x.done) || t.steps[0]).go(); },
    onShift: d => { pr.planStart = d; pr.planMoved = (pr.planMoved || 0) + 1; ctx.store.save(); again(); } });
}
