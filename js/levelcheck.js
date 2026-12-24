// Level check, part 2: the learner's situation, then the AI recommends where to start and what to do first.
// The test scores say what the learner knows; the situation says what they need. Together they decide
// the start level, the target, the daily time and the first steps in this app.
// Without a key a simple rule makes the same kind of recommendation.
import { escapeHtml as esc, safeTag } from './check.js';
import { RM_TIMELINES, tlPicker, bindTlPicker } from './rmplan.js';

const $ = id => document.getElementById(id);
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const Q = {
  goal: { t: 'What do you need English for most?', o: [['job', 'Get a job'], ['work', 'Do better in my current job'], ['business', 'Business and clients'], ['study', 'Study or IELTS'], ['abroad', 'Living abroad'], ['daily', 'Daily life and confidence']] },
  when: { t: 'When do you need it?', o: [['now', 'Interview or need in under 1 month'], ['soon', 'In 1 to 3 months'], ['later', 'In 3 to 6 months'], ['norush', 'No rush']] },
  use: { t: 'How much do you use English now?', o: [['never', 'Almost never'], ['read', 'I read it but rarely speak'], ['some', 'I speak it sometimes'], ['daily', 'Every day at work or study']] },
  problem: { t: 'What is your biggest problem?', multi: true, o: [['freeze', 'I freeze or stop when speaking'], ['grammar', 'Grammar mistakes'], ['words', 'I do not know enough words'], ['listen', 'Fast speech is hard to understand'], ['pron', 'Pronunciation'], ['interview', 'Interview nerves'], ['formal', 'Professional and formal English']] },
  minutes: { t: 'How much time can you give every day?', o: [['10', '10 minutes'], ['20', '20 minutes'], ['30', '30 minutes'], ['45', '45 minutes or more']] },
};
// what each first step opens in the app
export const ACTIONS = {
  course: 'Daily course', level: 'Level path and level-up test', interview: 'Job interview plan', jdcv: 'Import JD and CV',
  listen: 'Daily listening', talk: 'Free talk with Ava', mistakes: 'Fix my mistakes', work: 'Work talk role plays',
};

// rule based recommendation (no key needed, also the safety net for the AI answer)
export function ruleRecommend({ levels, overall, sit }) {
  const vals = Object.values(levels || {}).filter(Boolean);
  const speak = levels?.Speaking;
  let i = LV.indexOf(overall); if (i < 0) i = 2;
  if (speak && LV.indexOf(speak) < i) i = LV.indexOf(speak);          // start from the weaker speaking level
  if (sit.use === 'never' && i > 1) i--;                               // little real use: one step easier
  const start = LV[Math.max(0, Math.min(4, i))];
  const pro = ['job', 'work', 'business'].includes(sit.goal);
  const target = pro ? (LV.indexOf(start) >= 3 ? 'C1' : 'B2') : (LV.indexOf(start) >= 2 ? 'B2' : 'B1');
  const gap = Math.max(0, LV.indexOf(target) - LV.indexOf(start));
  const mins = +sit.minutes || 20, perLevel = mins >= 30 ? 8 : mins >= 20 ? 11 : 15;
  const first = [];
  if (sit.goal === 'job' && sit.when === 'now') first.push('jdcv', 'interview');
  if (LV.indexOf(start) <= 1) first.push('course');
  if (sit.goal === 'job') first.push('interview');
  if (['work', 'business'].includes(sit.goal)) first.push('work');
  if ((sit.problem || []).includes('listen') || (sit.problem || []).includes('words')) first.push('listen');
  if ((sit.problem || []).includes('freeze')) first.push('talk');
  first.push('level', 'listen', 'course');
  const steps = [...new Set(first)].slice(0, 4).map(a => ({ action: a, title: ACTIONS[a], why: '' }));
  return { start, target, weeks: Math.max(2, gap * perLevel), minutes: mins, why: `Your answers show ${overall}${speak && speak !== overall ? ` overall and ${speak} in speaking` : ''}. Start at ${start} so you build real speaking confidence, then move up with level-up tests.`,
    focus: (sit.problem || []).slice(0, 3).map(p => Q.problem.o.find(o => o[0] === p)?.[1]).filter(Boolean), steps, vals: vals.length };
}

export async function aiRecommend(api, { levels, overall, sit, field, model }) {
  const rule = ruleRecommend({ levels, overall, sit });
  const lab = (k, v) => (Q[k].o.find(o => o[0] === v) || [, v])[1];
  const j = await api.chatJson([
    { role: 'system', content: `You are an expert English speaking coach. Using a learner's placement results and their situation, recommend where to start and the first steps. The app has these actions: ${Object.entries(ACTIONS).map(([k, v]) => `${k} (${v})`).join(', ')}. Return JSON only: {"start":"A1|A2|B1|B2|C1","target":"the level they need for their goal","weeks":number of weeks to reach the target with their daily time,"why":"2 short sentences: why this start level, honest and encouraging","focus":["the 3 most important skills to work on first"],"steps":[{"action":"one of the action ids","title":"short step title","why":"one sentence, specific to them"}]} with 3 or 4 steps in the best order. For getting a professional job the target is usually B2, C1 for senior roles. If the interview is soon, put interview preparation first.` },
    { role: 'user', content: `Placement: overall ${overall}; ${Object.entries(levels).map(([k, v]) => `${k} ${v || 'not tested'}`).join('; ')}\nGoal: ${lab('goal', sit.goal)}\nJob or field: ${safeTag(field || 'not given')}\nNeeded: ${lab('when', sit.when)}\nUses English now: ${lab('use', sit.use)}\nBiggest problems: ${(sit.problem || []).map(p => lab('problem', p)).join(', ') || 'not given'}\nDaily time: ${sit.minutes} minutes` }],
  { model, temperature: 0.3, maxTokens: 900 });
  const ok = l => LV.includes(l);
  // the AI may move the start one level from the test result, never more
  const oi = LV.indexOf(overall);
  let si = ok(j.start) ? LV.indexOf(j.start) : LV.indexOf(rule.start);
  if (oi >= 0) si = Math.max(oi - 1, Math.min(oi + 1, si));
  const steps = (j.steps || []).filter(s => ACTIONS[s.action]).map(s => ({ action: s.action, title: String(s.title || ACTIONS[s.action]).slice(0, 60), why: String(s.why || '') })).slice(0, 4);
  const start = LV[Math.min(4, si)];
  return { start, target: ok(j.target) ? j.target : rule.target, weeks: Math.max(1, Math.min(104, Math.round(+j.weeks || rule.weeks))), minutes: rule.minutes,
    why: start === j.start ? String(j.why || rule.why) : `Your test showed ${overall}. Start at ${start}, then move up with level-up tests as your speaking grows.`, focus: (j.focus || []).map(String).slice(0, 3), steps: steps.length >= 2 ? steps : rule.steps, ai: true };
}

// ---------------------------------------------------------------- screens
function view(ctx, html) { ctx.view.innerHTML = html; window.scrollTo(0, 0); }

// the situation questions, one screen; resolves with the answers
export function situationView(ctx) {
  const p = ctx.store.s.profile, sit = { goal: p.goal === 'job' ? 'job' : '', when: '', use: '', problem: [], minutes: String(p.goalMin >= 45 ? 45 : p.goalMin >= 30 ? 30 : p.goalMin >= 20 ? 20 : 10), ...(p.situation || {}) };
  return new Promise(done => {
    view(ctx, `<button class="back" id="lcb">‹ Back</button><div class="eyebrow">Level check<span class="sep"></span>Part 1 of 2</div><h1>Your situation</h1>
      <p class="lead">Five quick questions. Ava uses them with your test results to recommend where you should start.</p>
      ${Object.entries(Q).map(([k, q]) => `<div class="sect">${esc(q.t)}${q.multi ? ' <span class="muted small">Choose any</span>' : ''}</div><div class="chips wrap" data-k="${k}">${q.o.map(([v, l]) => `<button data-v="${v}" class="${(q.multi ? sit[k].includes(v) : sit[k] === v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`).join('')}
      <div class="sect">Your job or the job you want</div><input id="field" value="${esc(p.field || '')}" placeholder="For example Cloud Engineer">
      <button class="btn primary big" id="next" style="margin-top:18px">Next: the test</button>`);
    ctx.view.querySelector('#lcb').onclick = () => ctx.go('home');   // leave the check without answering
    ctx.view.querySelectorAll('[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => (b.onclick = () => {
      const k = g.dataset.k;
      if (Q[k].multi) { sit[k] = sit[k].includes(b.dataset.v) ? sit[k].filter(x => x !== b.dataset.v) : [...sit[k], b.dataset.v]; b.classList.toggle('on'); }
      else { sit[k] = b.dataset.v; g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }
    })));
    $('next').onclick = () => {
      const miss = ['goal', 'when', 'use'].find(k => !sit[k]);
      if (miss) {   // take the learner to the question they missed and mark it
        const g = ctx.view.querySelector(`[data-k="${miss}"]`), head = g?.previousElementSibling;
        (head || g)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); g?.classList.add('need'); setTimeout(() => g?.classList.remove('need'), 1600);
        return ctx.toast('Please answer: ' + Q[miss].t, 3000);
      }
      const f = $('field').value.trim().slice(0, 60);
      if (f) p.field = f;
      p.situation = sit; ctx.store.save();
      done(sit);
    };
  });
}

export const TIMELINES = [[4, '1 month'], [8, '2 months'], [12, '3 months'], [16, '4 months']];
export const nearestTimeline = w => TIMELINES.reduce((b, t) => (Math.abs(t[0] - w) < Math.abs(b[0] - w) ? t : b))[0];
export function recommendationView(ctx, { levels, measured, rec, onStart, go, showPlan }) {
  let days = Math.max(7, Math.min(365, Math.round((rec.weeks || 12) * 7)));
  view(ctx, `<div class="eyebrow">Level check<span class="sep"></span>Your result</div>
    <div class="row"><span class="lvbig">${rec.start}</span><div class="grow"><h1 style="margin:0">Start at ${rec.start}</h1><p class="muted small" style="margin:2px 0 0">Your test showed ${measured}. Goal level ${rec.target}</p></div></div>
    <section class="card hero2card"><div class="eyebrow">${rec.ai ? 'Ava recommends' : 'Recommended for you'}</div><p style="margin:6px 0 10px">${esc(rec.why)}</p>
      <div class="tiles3"><div><b>${rec.target}</b><span>Goal level</span></div><div><b>${rec.weeks}</b><span>Weeks about</span></div><div><b>${rec.minutes}</b><span>Minutes a day</span></div></div></section>
    <div class="card"><div class="lbl2" style="margin-top:0">Your test</div><div class="kvlist">${Object.entries(levels).map(([k, v]) => `<div class="kvrow"><span class="grow">${esc(k)}</span><b>${esc(v || 'Not tested')}</b></div>`).join('')}</div>
      ${rec.focus.length ? `<div class="lbl2">Work on first</div><ul class="tick">${rec.focus.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</div>
    <div class="sect">Choose your timeline</div><p class="muted small" style="margin-top:-4px">Ava suggests about ${rec.weeks} weeks. Pick what fits your life. You get a plan for every day of it.</p>
    <section class="card">${tlPicker('tl', RM_TIMELINES, days)}</section>
    <div class="sect">Your first steps</div><div class="list">${rec.steps.map((s, i) => `<button class="li" data-s="${i}"><span class="ic stepn">${i + 1}</span><span class="grow"><b>${esc(s.title)}</b>${s.why ? `<span class="muted small">${esc(s.why)}</span>` : ''}</span><span class="chev">›</span></button>`).join('')}</div>
    <button class="btn primary big" id="start" style="margin-top:16px">Start at ${rec.start} and see my plan</button>
    <p class="muted small center">A practice estimate, not an official certificate. You can change your level any time in Me.</p>`);
  bindTlPicker(ctx.view, 'tl', d => (days = d));
  $('start').onclick = () => { onStart(days); showPlan ? showPlan(days) : go(rec.steps[0].action); };
  ctx.view.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => { onStart(days); go(rec.steps[+b.dataset.s].action); }));
}
