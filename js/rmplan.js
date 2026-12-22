// Day by day plans for every roadmap (Daily conversation, Job interview, My job, Business, Presentations,
// Exams, Travel, Social, Doctor and needs, imported topics, JD and CV plans).
// The learner picks a timeline; the plan's steps (learn, practise each topic, check) are spread over the days.
import { escapeHtml as esc } from './check.js';
import { today, addDays } from './store.js';
import { daysView, niceDate } from './schedule.js';
import { stageTopics, stageState, stageView, roadmapView } from './roadmap.js';
import { warmUp } from './phrases.js';

const VARIANTS = ['with harder questions', 'as a longer talk', 'in a new situation', 'with your own examples'];
export const RM_TIMELINES = [[7, '1 week'], [14, '2 weeks'], [30, '1 month'], [60, '2 months'], [90, '3 months'], [180, '6 months']];
// any timeline the learner wants: a ready length or their own number of days weeks or months
export const TL_MIN = 7, TL_MAX = 365;
const UNITS = [['days', 1], ['weeks', 7], ['months', 30]];
export function tlLabel(d) {
  const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  return d % 30 === 0 ? n(d / 30, 'month') : d % 7 === 0 ? n(d / 7, 'week') : n(d, 'day');
}
export const clampDays = d => Math.max(TL_MIN, Math.min(TL_MAX, Math.round(+d || 0)));
export function tlPicker(id, presets, cur) {
  const own = !presets.some(p => p[0] === cur), u = cur % 30 === 0 ? 'months' : cur % 7 === 0 ? 'weeks' : 'days', uv = UNITS.find(x => x[0] === u)[1];
  return `<div class="chips wrap tlchips" id="${id}">${presets.map(([d, l]) => `<button data-d="${d}" class="${d === cur ? 'on' : ''}">${l}</button>`).join('')}<button data-own="1" class="${own ? 'on' : ''}">My own</button></div>
    <div class="tlown" id="${id}o" ${own ? '' : 'hidden'}><input type="number" inputmode="numeric" min="1" max="365" id="${id}n" value="${own ? cur / uv : ''}" aria-label="Number">
      <select id="${id}u" aria-label="Days weeks or months">${UNITS.map(([n]) => `<option value="${n}" ${n === u ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <p class="muted small tlend" id="${id}t">${tlLabel(cur)}. From today to ${esc(niceDate(addDays(today(), cur - 1)))}</p>`;
}
export function bindTlPicker(root, id, onPick) {
  const q = s => root.querySelector(s), chips = [...root.querySelectorAll(`#${id} button`)];
  const show = d => { q(`#${id}t`).textContent = `${tlLabel(d)}. From today to ${niceDate(addDays(today(), d - 1))}`; onPick(d); };
  const own = () => { const n = +q(`#${id}n`).value, k = UNITS.find(x => x[0] === q(`#${id}u`).value)[1]; if (n > 0) show(clampDays(n * k)); };
  chips.forEach(b => (b.onclick = () => {
    chips.forEach(x => x.classList.toggle('on', x === b));
    if (b.dataset.own) { q(`#${id}o`).hidden = false; q(`#${id}n`).focus(); return own(); }
    q(`#${id}o`).hidden = true; show(+b.dataset.d);
  }));
  q(`#${id}n`).oninput = own; q(`#${id}u`).onchange = own;
}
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
      items: ts.map(t => (t === main && t.kind === 'talk' ? 'Talk with Ava' : t.label)), itemDone: at.map(a => a !== null), group: titles.slice(0, 2).join(' and ') };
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
      ${tlPicker('rmtl', RM_TIMELINES, sug)}
      <button class="btn primary" id="rmmake" style="margin-top:10px">Make my day by day plan</button></section>`;
  }
  const nd = S.days.find(d => d.next);
  return `<section class="card aicard" id="rmplan"><div class="eyebrow">Day by day plan<span class="sep"></span>${S.total} days</div>
    <div><b style="display:block">${nd ? `Day ${nd.i}: ${esc(nd.topic)}` : 'Every day is done'}</b><span class="muted small">${S.done} done${S.missed ? `. ${S.missed} missed` : ''}. Ends ${esc(niceDate(S.end))}</span></div>
    <div class="schbar"><i style="width:${Math.round((S.done / S.total) * 100)}%"></i></div>
    <div class="btnrow" style="margin-top:12px"><button class="btn primary" id="rmopen">Open my plan</button>${nd ? `<button class="btn" id="rmstart">${nd.status === 'missed' ? 'Catch up' : `Start day ${nd.i}`}</button>` : ''}</div></section>`;
}
export function bindRmPlanCard(ctx, rm, again) {
  const v = ctx.view, q = s => v.querySelector(s);
  let days = suggestDays(rm);
  if (q('#rmtl')) bindTlPicker(v, 'rmtl', d => (days = d));
  if (q('#rmmake')) q('#rmmake').onclick = () => { setRmPlan(ctx.store.s, rm, days); ctx.store.save(); rmDaysView(ctx, rm, again); };
  if (q('#rmopen')) q('#rmopen').onclick = () => rmDaysView(ctx, rm, again);
  if (q('#rmstart')) q('#rmstart').onclick = () => startRmDay(ctx, rm, again);
}
export function startRmDay(ctx, rm, back) {
  const S = buildRmSchedule(ctx.store, rm), nd = S?.days.find(d => d.next);
  if (!nd) return back();
  const t = nd.tasks.find(x => doneAt(ctx.store, rm, x) === null) || nd.tasks[0];
  warmUp(ctx, () => stageView(ctx, rm, t.i, () => rmDaysView(ctx, rm, back)));   // phrases from earlier days first
}
// the whole roadmap at a glance: every step with its days, done, now or next
export function phases(st, rm, S) {
  const nd = S.days.find(d => d.next);
  return rm.stages.map((stg, i) => {
    const ds = S.days.filter(d => d.tasks.some(t => t.i === i)), a = ds[0]?.i || 0, b = ds[ds.length - 1]?.i || 0;
    const done = !!stageState(st, rm, i).passed, now = !done && nd && nd.tasks.some(t => t.i === i);
    return { i, title: stg.title, goal: stg.goal || '', from: a, to: b, done, now };
  });
}
export function phasesCard(st, rm, S) {
  const P = phases(st, rm, S), done = P.filter(p => p.done).length, k = Math.max(0, P.findIndex(p => p.now || !p.done));
  const rowOf = p => `<div class="prow ${p.done ? 'done' : ''} ${p.now ? 'now' : ''}">${p.done ? '<span class="pstep ok"><span class="tickc">✓</span></span>' : `<span class="pstep ${p.now ? '' : 'soft'}">${p.i + 1}</span>`}
      <div class="grow"><b>${esc(p.title)}${p.now ? '<span class="mainp">Now</span>' : ''}</b><span class="muted small">${p.from ? (p.from === p.to ? `Day ${p.from}` : `Days ${p.from} to ${p.to}`) : ''}${p.goal ? `. ${esc(p.goal)}` : ''}</span></div></div>`;
  const top = P.slice(k, k + 2), rest = P.filter(p => !top.includes(p));
  return `<section class="card roadmapc"><div class="eyebrow">Your roadmap</div><h2 class="h2">${rm.stages.length} steps in ${S.total} days</h2>
    <p class="muted small">${done} of ${P.length} steps done. Go step by step. Each step has its own days.</p>
    <div class="rmph">${top.map(rowOf).join('')}</div>
    ${rest.length ? `<details class="rmall"><summary>See all ${P.length} steps</summary><div class="rmph">${P.map(rowOf).join('')}</div></details>` : ''}</section>`;
}
export function rmDaysView(ctx, rm, back, opts = {}) {
  const st = ctx.store, S = buildRmSchedule(st, rm), again = () => rmDaysView(ctx, rm, back, opts);
  const P = rmPlanOf(st.s, rm), len = tlLabel(P.days);
  let pick = P.days;
  daysView(ctx, { eyebrow: `${rm.title}  ${len}`, title: 'Day by day plan', S, back,
    foot: 'A day is done when you finish its learn, practise and check steps.',
    extra: `${phasesCard(st, rm, S)}${opts.change ? `<button class="li solo" id="rmchange"><span class="ic">🧑‍💼</span><span class="grow"><b>Change my job title or goal</b><span class="muted small">${esc(opts.changeSub || 'Make a new plan for another role')}</span></span><span class="chev">›</span></button>` : ''}<button class="li solo" id="rmsteps"><span class="ic">🗺</span><span class="grow"><b>All ${rm.stages.length} steps of this plan</b><span class="muted small">${opts.freeLabel ? esc(opts.freeLabel) + ' and more' : 'Open any step and practise it'}</span></span><span class="chev">›</span></button>
      <details class="card tlcard"><summary><span class="grow schwh"><b>Change the timeline</b><span class="muted small">Now ${esc(len)}</span></span></summary>${tlPicker('rmtl2', RM_TIMELINES, P.days)}
      <p class="muted small">Your finished steps stay done. The new plan starts from today.</p><button class="btn" id="rmtlok">Use this timeline</button></details>`,
    bindExtra: v => {
      v.querySelector('#rmsteps').onclick = () => roadmapView(ctx, rm, again, opts);
      if (opts.change) v.querySelector('#rmchange').onclick = () => opts.change(again);
      bindTlPicker(v, 'rmtl2', d => (pick = d));
      v.querySelector('#rmtlok').onclick = () => { setRmPlan(st.s, rm, pick); st.save(); ctx.toast(`New plan: ${tlLabel(pick)}`, 2500); again(); };
    },
    onStart: () => startRmDay(ctx, rm, again),
    onShift: d => { P.start = d; st.save(); again(); } });
}
