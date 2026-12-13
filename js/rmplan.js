// Day by day plans for every roadmap (Daily conversation, Job interview, My job, Business, Presentations,
// Exams, Travel, Social, Doctor and needs, imported topics, JD and CV plans).
// The learner picks a timeline; the plan's steps (learn, practise each topic, check) are spread over the days.
import { escapeHtml as esc } from './check.js';
import { today, addDays } from './store.js';
import { daysView, niceDate } from './schedule.js';
import { stageTopics, stageState, stageView, roadmapView } from './roadmap.js';

const VARIANTS = ['with harder questions', 'as a longer talk', 'in a new situation', 'with your own examples'];
export const RM_TIMELINES = [[14, '2 weeks'], [30, '1 month'], [60, '2 months'], [90, '3 months']];
export function suggestDays(rm) {
  const want = Math.max(14, Math.min(90, rm.stages.length * 4));
  return RM_TIMELINES.reduce((b, t) => (Math.abs(t[0] - want) < Math.abs(b[0] - want) ? t : b))[0];
}
export const rmPlanOf = (s, rm) => (s.rmPlans || {})[rm.id] || null;
export function setRmPlan(s, rm, days, start = today()) { (s.rmPlans ||= {})[rm.id] = { start, days }; }

// what each day holds: a stage gets its share of the days: learn first, then one topic a day, then the check
export function planTasks(st, rm, total) {
  const N = rm.stages.length, days = Array.from({ length: total }, () => []);
  const tk = (i, kind, j = 0) => {
    const stg = rm.stages[i], tops = stageTopics(st, rm, stg), t = tops.length ? tops[(j - 1 + tops.length) % tops.length] : null;
    const more = tops.length && j > tops.length ? ` ${VARIANTS[(j - tops.length - 1) % VARIANTS.length]}` : '';   // topics used up: the same topic in a new way
    return { i, kind, j, label: kind === 'learn' ? `Learn: ${stg.title}` : kind === 'check' ? `Check: ${stg.title}` : `Practise: ${t?.title || stg.title}${more}` };
  };
  if (total < N) {   // short timeline: some days hold more than one step
    rm.stages.forEach((_, i) => days[Math.floor((i * total) / N)].push(tk(i, 'learn'), tk(i, 'talk', 1), tk(i, 'check')));
    return days;
  }
  let d = 0;
  rm.stages.forEach((_, i) => {
    const k = Math.floor(total / N) + (i < total % N ? 1 : 0);
    if (k === 1) { days[d++].push(tk(i, 'learn'), tk(i, 'talk', 1), tk(i, 'check')); return; }
    if (k === 2) { days[d++].push(tk(i, 'learn'), tk(i, 'talk', 1)); days[d++].push(tk(i, 'talk', 2), tk(i, 'check')); return; }
    days[d++].push(tk(i, 'learn'), tk(i, 'talk', 1));
    for (let j = 2; j < k; j++) days[d++].push(tk(i, 'talk', j));
    days[d++].push(tk(i, 'talk', k), tk(i, 'check'));
  });
  return days;
}
// when a task was done ('' when it was done before dates were kept), or null when not done yet
function doneAt(st, rm, t) {
  const x = stageState(st, rm, t.i);
  if (t.kind === 'learn') return x.learned ? x.learnedAt || '' : null;
  if (t.kind === 'check') return x.passed ? x.passedAt || '' : null;
  if ((x.talks || 0) < t.j) return null;
  return (x.talkAt || [])[t.j - 1] || '';
}

export function buildRmSchedule(st, rm, now = today()) {
  const P = rmPlanOf(st.s, rm); if (!P) return null;
  const tasks = planTasks(st, rm, P.days);
  let nextFound = false;
  const days = tasks.map((ts, k) => {
    const i = k + 1, date = addDays(P.start, k), at = ts.map(t => doneAt(st, rm, t));
    const done = ts.length && at.every(a => a !== null), fin = done ? at.reduce((m, a) => (a > m ? a : m), '') : null;
    const status = done ? (fin && fin > date ? 'late' : 'done') : date < now ? 'missed' : date === now ? 'today' : 'upcoming';
    const next = !done && !nextFound && ts.length > 0; if (next) nextFound = true;
    const main = ts.find(t => t.kind === 'talk') || ts[0];
    const titles = [...new Set(ts.map(t => rm.stages[t.i].title))];
    return { i, date, status, next, finished: fin || '', tasks: ts, topic: main ? main.label.replace(/^Practise: /, '') : 'Free practice',
      items: ts.map(t => (t === main && t.kind === 'talk' ? 'Talk with Ava' : t.label)), group: titles.slice(0, 2).join(' and ') };
  });
  const c = k => days.filter(d => d.status === k).length;
  return { days, total: P.days, start: P.start, end: addDays(P.start, P.days - 1), done: c('done') + c('late'), missed: c('missed'), left: c('today') + c('upcoming') };
}

// the card on every roadmap screen
export function rmPlanCard(st, rm) {
  const S = buildRmSchedule(st, rm);
  if (!S) {
    const sug = suggestDays(rm);
    return `<section class="card aicard" id="rmplan"><div class="eyebrow">Day by day plan</div><h2 class="h2">Choose your timeline</h2>
      <p class="muted small">Ava spreads all ${rm.stages.length} steps of this plan over the days, one topic each day, and shows what you finished and what you missed.</p>
      <div class="chips" id="rmtl">${RM_TIMELINES.map(([d, l]) => `<button data-d="${d}" class="${d === sug ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="btn primary" id="rmmake" style="margin-top:10px">Make my day by day plan</button></section>`;
  }
  const nd = S.days.find(d => d.next);
  return `<section class="card aicard" id="rmplan"><div class="eyebrow">Day by day plan  ${S.total} days</div>
    <div><b style="display:block">${nd ? `Day ${nd.i}: ${esc(nd.topic)}` : 'Every day is done'}</b><span class="muted small">${S.done} done${S.missed ? `. ${S.missed} missed` : ''}. Ends ${esc(niceDate(S.end))}</span></div>
    <div class="schbar"><i style="width:${Math.round((S.done / S.total) * 100)}%"></i></div>
    <div class="btnrow" style="margin-top:12px"><button class="btn primary" id="rmopen">Open my plan</button>${nd ? `<button class="btn" id="rmstart">${nd.status === 'missed' ? 'Catch up' : `Start day ${nd.i}`}</button>` : ''}</div></section>`;
}
export function bindRmPlanCard(ctx, rm, again) {
  const v = ctx.view, q = s => v.querySelector(s);
  let days = suggestDays(rm);
  v.querySelectorAll('#rmtl [data-d]').forEach(b => (b.onclick = () => { days = +b.dataset.d; v.querySelectorAll('#rmtl [data-d]').forEach(x => x.classList.toggle('on', x === b)); }));
  if (q('#rmmake')) q('#rmmake').onclick = () => { setRmPlan(ctx.store.s, rm, days); ctx.store.save(); rmDaysView(ctx, rm, again); };
  if (q('#rmopen')) q('#rmopen').onclick = () => rmDaysView(ctx, rm, again);
  if (q('#rmstart')) q('#rmstart').onclick = () => startRmDay(ctx, rm, again);
}
export function startRmDay(ctx, rm, back) {
  const S = buildRmSchedule(ctx.store, rm), nd = S?.days.find(d => d.next);
  if (!nd) return back();
  const t = nd.tasks.find(x => doneAt(ctx.store, rm, x) === null) || nd.tasks[0];
  stageView(ctx, rm, t.i, () => rmDaysView(ctx, rm, back));
}
export function rmDaysView(ctx, rm, back, opts = {}) {
  const st = ctx.store, S = buildRmSchedule(st, rm), again = () => rmDaysView(ctx, rm, back, opts);
  const P = rmPlanOf(st.s, rm), len = (RM_TIMELINES.find(t => t[0] === P.days) || [, P.days % 7 ? `${P.days} days` : `${P.days / 7} weeks`])[1];
  daysView(ctx, { eyebrow: `${rm.title}  ${len}`, title: 'Day by day plan', S, back,
    foot: 'A day is done when you finish its learn, practise and check steps.',
    extra: `<button class="li solo" id="rmsteps"><span class="ic">🗺</span><span class="grow"><b>All ${rm.stages.length} steps of this plan</b><span class="muted small">${opts.freeLabel ? esc(opts.freeLabel) + ' and more' : 'Open any step and practise it'}</span></span><span class="chev">›</span></button>
      <div class="card"><div class="lbl2" style="margin-top:0">Change the timeline</div><div class="chips" id="rmtl2">${RM_TIMELINES.map(([d, l]) => `<button data-d="${d}" class="${d === P.days ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted small" style="margin-bottom:0">Your finished steps stay done. The plan starts again from today.</p></div>`,
    bindExtra: v => {
      v.querySelector('#rmsteps').onclick = () => roadmapView(ctx, rm, again, opts);
      v.querySelectorAll('#rmtl2 [data-d]').forEach(b => (b.onclick = () => { setRmPlan(st.s, rm, +b.dataset.d); st.save(); again(); }));
    },
    onStart: () => startRmDay(ctx, rm, again),
    onShift: d => { P.start = d; st.save(); again(); } });
}
