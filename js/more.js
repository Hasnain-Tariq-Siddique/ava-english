// Feature screens: daily plan, lessons, words, drills, role plays, placement, IELTS, ratings, weekly report.
import { escapeHtml as esc, fluency, normWords, repeatMatches, similarity } from './check.js';
import { addDays, today } from './store.js';
import { programDay, checkpointFor, nextCheckpoint, fieldScenarios, fieldPicker, setLevel } from './program.js';
import { MODES, checkAnswer, combineLevels, objectiveLevel, scoreIelts, speakingLevel } from './tutor.js';
import { LANGS, langOf } from './langs.js';
import { TOPICS, TOPIC_GROUPS, randomTopic, topicOfDay } from './topics.js';
import { TRACKS, track, trackScenario } from './comms.js';
import { careerView } from './career.js';
import * as rmap from './roadmap.js';
import { importApplication } from './interview.js';
import { listenView } from './listen.js';
import * as lc from './levelcheck.js';
import { startPlan, scheduleView } from './schedule.js';
import * as path from './path.js';
import { rmDaysView } from './rmplan.js';
import { levelView } from './levels.js';
import { isBeginner, opens } from './easy.js';
import { duePhrases, reviewPhrases, phraseStats } from './phrases.js';
import { myAnswersView } from './myanswers.js';

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const L = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function view(ctx, html) { ctx.view.innerHTML = html; window.scrollTo(0, 0); }
function back(ctx, label = '‹ Back', to = () => hub(ctx)) {
  const b = document.createElement('button'); b.className = 'back'; b.textContent = label.replace('←', '‹'); b.onclick = to;
  ctx.view.prepend(b);
}
function say(ctx, text) { ctx.voice.stop(); ctx.voice.rate = ctx.S().rate; ctx.voice.pick(ctx.S().voiceURI); ctx.voice.say(text); }
function sayThen(ctx, text) {
  return new Promise(res => {
    if (!ctx.voice.synth) return res();
    let done = false;
    const end = () => { if (done) return; done = true; if (ctx.voice.onIdle === end) ctx.voice.onIdle = null; res(); };
    say(ctx, text);
    ctx.voice.onIdle = end;
    // a phone voice that never says it finished never blocks the test or the drill
    setTimeout(end, 5000 + String(text).split(/\s+/).length * 600);
  });
}
function drillDoneToday(ctx, kind) { return ctx.store.s.drills.some(d => d.kind === kind && d.at.slice(0, 10) === today()); }

// ---------------------------------------------------------------- daily plan (home card)
export function todayPlan(ctx) {
  const st = ctx.store, D = ctx.DATA, day = st.sprintDay();
  const level = st.level();
  const focus = st.categoryCounts()[0]?.[0];
  const topics = D.topics || [];
  const notDone = topics.filter(t => !st.s.lessons[t.id]?.done && L.indexOf(t.cefr) <= L.indexOf(level) + 1);
  const topic = notDone.find(t => focus && t.mistake_category === focus) || notDone[0] || topics[0];
  const words = st.pickDaily('word', D.words || [], 8, level);
  const chunks = st.pickDaily('chunk', D.chunks || [], 4, level);
  const week = Math.ceil(Math.min(day, 60) / 7);
  const rota = week <= 2 ? ['quick_fire', 'chunks', 'shadowing', 'narration'] : week <= 4 ? ['f432', 'chunks', 'quick_fire', 'retell', 'narration']
    : week <= 6 ? ['roleplay', 'f432', 'chunks', 'shadowing', 'retell'] : ['f432', 'roleplay', 'quick_fire', 'chunks', 'retell'];
  const k = (day - 1) % rota.length;
  const drills = [...rota.slice(k), ...rota.slice(0, k)].slice(0, 2);
  const benchDue = (D.benchmark?.checkpoints || []).filter(c => c <= day).slice(-1)[0];
  const benchNeeded = benchDue && !st.s.benchmarks.some(b => b.day === benchDue);
  const spoken = (st.s.days[today()]?.speakS || 0) / 60;
  return { day, level, focus, topic, words, chunks, drills, benchNeeded, benchDue, revision: day % 3 === 0,
    tasks: [
      { id: 'talk', label: `Speak ${st.s.profile.goalMin} min with Ava`, done: spoken >= st.s.profile.goalMin, go: () => ctx.go('talk') },
      topic && { id: 'lesson', label: `Lesson: ${topic.title}`, done: st.s.lessons[topic.id]?.at?.slice(0, 10) === today(), go: () => lesson(ctx, topic) },
      { id: 'words', label: '8 new words', done: words.length > 0 && words.every(w => (st.s.vocab[w.id]?.used || 0) > 0), go: () => wordsView(ctx) },
      ...drills.map(d => ({ id: d, label: DRILLS[d].title, done: drillDoneToday(ctx, DRILLS[d].kind), go: () => DRILLS[d].run(ctx) })),
      duePhrases(st.s).length && { id: 'phrases', label: `${duePhrases(st.s, today(), 8).length} phrases to say again`, done: false, go: () => reviewPhrases(ctx, () => ctx.go('home')) },
      st.dueMistakes().length && { id: 'review', label: `${st.dueMistakes().length} corrections to practise${day % 3 === 0 ? ' (revision day)' : ''}`, done: false, go: () => ctx.practiceCards() },
      benchNeeded && { id: 'bench', label: `Day ${benchDue} benchmark recording`, done: false, go: () => benchmark(ctx) },
    ].filter(Boolean) };
}

export function renderPlan(ctx, el) {
  if (!ctx.DATA.topics) return;
  const p = todayPlan(ctx);
  const done = p.tasks.filter(t => t.done).length;
  el.innerHTML = `<div class="card"><div class="row"><div class="grow"><h2>Today · Day ${Math.min(p.day, 60)} of 60</h2>
    <div class="muted small">${done} of ${p.tasks.length} done${p.focus ? `. Focus: ${esc((ctx.DATA.RULES[p.focus] || ctx.DATA.RULES.other).title)}` : ''}</div></div>
    <span class="pill">${esc(p.level)}</span></div>
    ${p.tasks.map((t, i) => `<button class="task ${t.done ? 'done' : ''}" data-i="${i}"><span class="tick">${t.done ? '✓' : ''}</span><span class="grow">${esc(t.label)}</span><span class="muted">›</span></button>`).join('')}</div>`;
  el.querySelectorAll('.task').forEach(b => (b.onclick = () => p.tasks[+b.dataset.i].go()));
}

// ---------------------------------------------------------------- practice hub (grouped list: easy to scan, big targets)
const li = (id, icon, title, sub, attr = 'id') => `<button class="li" ${attr}="${id}"><span class="ic">${icon}</span><span class="grow"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></span><span class="chev">›</span></button>`;

export function hub(ctx) {
  ctx.setCleanup(null); ctx.setTab('practice');
  const st = ctx.store, due = st.dueMistakes().length, dueP = duePhrases(st.s, today(), 8).length, code = langOf(st.s), en = code === 'en', L = LANGS[code];
  const f = st.s.profile.field, easy = isBeginner(st);
  const convs = (st.s.sessions || []).filter(x => x.answers > 0).length;
  const qa = (id, icon, title, sub) => `<button class="qa" id="${id}"><span class="qi">${icon}</span><b>${esc(title)}</b><span class="muted">${esc(sub)}</span></button>`;
  const row = (id, icon, title, sub) => `<button class="li" id="${id}"><span class="ic">${icon}</span><span class="grow"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></span><span class="chev">›</span></button>`;
  const lessonsDone = Object.values(st.s.lessons).filter(l => l.done).length, lessonsAll = (ctx.DATA.topics || []).length;
  const drills = Object.entries(DRILLS).filter(([, d]) => opens(st, d.min || 'A1'));
  const locked = [...Object.values(DRILLS).filter(d => !opens(st, d.min || 'A1')).map(d => d.title), ...(opens(st, 'B1') ? [] : ['Benchmark', 'IELTS'])];
  const cats = CATEGORIES.filter(c => en || !c.en);
  const name = c => (c.id === 'job' && f ? `Questions for ${f}` : c.id === 'role' && f ? `English for ${f}` : c.title);
  const bar = R => `<span class="goalline thin"><span style="width:${Math.round((R.done / R.total) * 100)}%"></span></span>`;
  const mine = en ? path.myPlans(ctx) : [];
  const started = new Set(mine.map(p => p.key)), nAns = Object.keys(st.s.myAnswers || {}).length, ph = phraseStats(st.s);
  const review = [
    dueP && row('duep', '🗣', `${dueP} phrase${dueP === 1 ? '' : 's'} to say again`, `From your lessons. ${ph.learned} of ${ph.all} learned for good`),
    due && row('due', '🔁', `${due} correction${due === 1 ? '' : 's'} to practise`, 'Say them right then make your own'),
    nAns && row('myans', '📄', 'My answers', `${nAns === 1 ? '1 answer' : nAns + ' answers'} about your life and work`)].filter(Boolean);
  const planRow = (p, k) => { const d = p.R.days.find(x => x.next);
    return `<button class="li planrow" data-mine="${k}"><span class="ic">${p.icon}</span><span class="grow"><b>${esc(p.title)}${p.main ? '<span class="mainp">Main</span>' : ''}</b>
      <span class="muted small clamp3">${d ? `Day ${d.i} of ${p.R.total}. Today: ${esc(d.topic)}` : 'Every day is done'}</span>${p.R.missed ? `<span class="badt small">${p.R.missed} missed</span>` : ''}${bar(p.R)}</span><span class="chev">›</span></button>`; };
  const catRow = c => { const P = en && c.plan ? path.planStatus(ctx, c.id) : null;
    return `<button class="li" id="cat_${c.id}"><span class="ic">${c.icon}</span><span class="grow"><b>${esc(name(c))}</b><span class="muted small">${P ? `${P.label}. ${P.done} days done` : esc(c.sub)}</span></span><span class="chev">›</span></button>`; };
  const grp = ([g, ids]) => { const cs = ids.map(id => cats.find(c => c.id === id)).filter(c => c && !started.has(c.id)); return cs.length ? `<div class="sect">${g}</div><div class="list">${cs.map(catRow).join('')}</div>` : ''; };
  const planGroups = GROUPS.filter(([g]) => g.startsWith('Plans')), freeGroups = GROUPS.filter(([g]) => !g.startsWith('Plans'));
  const nNew = planGroups.reduce((n, [, ids]) => n + ids.filter(id => cats.some(c => c.id === id) && !started.has(id)).length, 0);
  // with a plan running, the other plans fold into one row so the page stays short
  const groupsHtml = (mine.length && nNew ? `<details class="card morepl"><summary><span class="grow schwh"><b>Start another plan</b><span class="muted small">${nNew} plans for work, life and study</span></span></summary>${planGroups.map(grp).join('')}</details>` : planGroups.map(grp).join('')) + freeGroups.map(grp).join('');
  view(ctx, `<h1>Practice</h1><p class="lead">Pick a plan and follow it day by day. Or practise anything freely.</p>
    ${!en ? (() => { const lp = rmap.builtIn('lang|' + code), c = rmap.currentStage(st, lp), lv = lp.stages[Math.min(c, lp.stages.length - 1)].lv;
      return `<div class="sect">Your path</div><div class="list">${row('lpath', '🌍', `${L.name} from beginner to advanced`, c >= lp.stages.length ? 'Every step done' : `Level ${lv}. Step ${c + 1} of ${lp.stages.length}`)}</div>`; })() : ''}
    ${mine.length ? `<div class="sect">My plans</div><div class="list">${mine.map(planRow).join('')}</div>` : en ? `<section class="card aicard"><div class="eyebrow">Start here</div><h2 class="h2">Choose a plan below</h2>
      <p class="muted small">Tap any plan, choose your timeline and start today. Every day has its own topic. Ava shows what you finished and what you missed.</p>
      <button class="btn primary" id="chpath">Help me choose</button></section>` : ''}
    ${review.length ? `<div class="sect">Review today</div><div class="list">${review.join('')}</div>` : ''}
    ${groupsHtml}
    <div class="sect">Speak</div><div class="list">
      ${row('rp', '🎭', 'Role plays', 'Ready or make your own')}
      ${easy ? '' : row('md', '🎓', 'Talk styles', 'Choose how Ava teaches')}
      ${row('hist', '🕘', 'Past conversations', convs ? `${convs} saved` : 'Every talk is saved here')}
      ${en ? row('pr', '🔊', 'Pronunciation', 'Hard sounds and word stress', 'Sahi talaffuz') : ''}</div>
    ${en ? `<div class="sect">Learn</div><div class="list">
      ${row('les', '📘', 'Lessons', `${lessonsDone} of ${lessonsAll} done`, 'Grammar bolne ke liye')}
      ${row('wd', '🔤', 'Words of the day', '8 new words to use when you talk', 'Aaj ke 8 naye lafz')}
      ${easy ? '' : row('hw', '📝', 'Daily homework', 'Small tasks for today')}
      ${row('pl', '🎯', 'Level check', st.s.assessments.some(a => a.kind === 'placement') ? `Your level is ${st.level()}. Check again` : 'Find where to start')}</div>
    <div class="sect">Fluency drills</div><div class="list">
      ${drills.map(([k, d]) => row('dr_' + k, d.icon, d.title, d.sub)).join('')}
      ${opens(st, 'B1') ? row('bm', '📍', 'Benchmark', 'Check up recording every 2 weeks') : ''}</div>
    ${opens(st, 'B1') ? `<div class="sect">IELTS</div><div class="list">
      ${row('ie', '🎙', 'Speaking test', 'Full mock with band estimate')}
      ${row('iw', '✍️', 'Writing', 'Essay and letter')}
      ${row('il', '🎧', 'Listening', 'Four parts with answer key')}</div>` : ''}
    ${easy && locked.length ? `<div class="card note lockcard"><b>🔒 Opens at level B1</b><p class="muted small">${esc(locked.join(' and '))}</p>
      <button class="btn small ghost" id="all">Show everything now</button></div>` : ''}`
    : `<div class="card note"><b>Grammar lessons, drills and IELTS are in English only.</b><p class="muted small">In ${esc(L.name)} you have the full path from beginner to advanced, talks, role plays and instant corrections.</p></div>`}`);
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  for (const c of cats) on('cat_' + c.id, () => c.go(ctx, () => hub(ctx)));
  if ($('chpath')) $('chpath').onclick = () => path.choosePath(ctx, () => hub(ctx));
  ctx.view.querySelectorAll('[data-mine]').forEach(b => (b.onclick = () => path.openMine(ctx, mine[+b.dataset.mine], () => hub(ctx))));
  on('lpath', () => rmap.roadmapView(ctx, rmap.builtIn('lang|' + code), () => hub(ctx)));
  on('due', () => ctx.practiceCards());
  on('duep', () => reviewPhrases(ctx, () => ctx.go('practice')));
  on('myans', () => myAnswersView(ctx, () => ctx.go('practice')));
  on('rp', () => roleplays(ctx));
  on('md', () => talkStart(ctx, true));
  on('hist', () => ctx.feat.conversations(ctx, () => hub(ctx)));
  on('all', () => { st.s.settings.showAll = true; st.save(); ctx.toast('Everything is open. Turn beginner help back on in Me.', 5000); hub(ctx); });
  if (!en) return;
  on('pr', () => ctx.feat.pronunciation(ctx, ctx.DATA.pronunciation, () => hub(ctx)));
  on('les', () => lessons(ctx));
  on('wd', () => wordsView(ctx));
  on('hw', () => { view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Daily homework</h1><p class="lead">Optional small tasks for today.</p><div id="hwbox"></div>`);
    $('bk').onclick = () => hub(ctx); $('hwbox').innerHTML = ctx.hw.homeworkCard(ctx); ctx.hw.bindHomework(ctx, $('hwbox')); });
  on('pl', () => placement(ctx));
  on('ie', () => ielts(ctx));
  on('iw', () => ctx.ielts2.writing(ctx, ctx.DATA.ielts2, () => hub(ctx)));
  on('il', () => ctx.ielts2.listening(ctx, ctx.DATA.ielts2, () => hub(ctx)));
  on('bm', () => benchmark(ctx));
  for (const k of Object.keys(DRILLS)) on('dr_' + k, () => DRILLS[k].run(ctx));
}

// what people come to practise: each category opens a step by step plan, with free practice one tap away
const plan = (id, free, freeLabel) => (ctx, back) => path.openPlan(ctx, id, back, { free: again => free(ctx, again), freeLabel });
const GROUPS = [['Plans for your work', ['pro', 'role', 'interview', 'business', 'present']], ['Plans for everyday life', ['course', 'daily', 'social', 'travel', 'health']],
  ['Plans for study', ['exams']], ['Practise freely', ['job', 'level', 'listen', 'mine', 'any']]];
export const CATEGORIES = [
  { id: 'pro', icon: '💼', title: 'Professional English', sub: 'For any job and any workplace', plan: true, go: plan('pro', (ctx, b) => workTalk(ctx, b), 'All work situations') },
  { id: 'role', icon: '🏢', title: 'English for my exact job', sub: 'Your job title with current topics', plan: true, go: (ctx, b) => path.openPlan(ctx, 'role', b) },
  { id: 'course', icon: '📚', title: 'Everyday English course', sub: 'Daily lessons from your level', en: true, plan: true, go: (ctx, b) => path.openPlan(ctx, 'course', b) },
  { id: 'level', icon: '📈', title: 'Beginner to professional', sub: 'Your level path and level-up test', go: (ctx, b) => levelView(ctx, b) },
  { id: 'listen', icon: '🎧', title: 'Daily listening', sub: 'One English video a day with its words', go: (ctx, b) => listenView(ctx, b) },
  { id: 'daily', plan: true, icon: '💬', title: 'Daily conversation', sub: 'Talk about your day with ease', go: plan('daily', (ctx, b) => topicsView(ctx, b), 'All everyday topics') },
  { id: 'interview', icon: '🎯', title: 'Job interview', sub: 'Your job title or your JD and CV', plan: true, go: (ctx, b) => path.openPlan(ctx, 'interview', b) },
  { id: 'job', icon: '🧑‍💼', title: 'Questions for my job', sub: 'Endless practice questions and words for your work', go: (ctx, b) => fieldHub(ctx, b) },
  { id: 'business', plan: true, icon: '🤝', title: 'Business and sales', sub: 'From small talk to closing', go: plan('business', (ctx, b) => workTalk(ctx, b), 'All work situations') },
  { id: 'present', plan: true, icon: '📊', title: 'Presentations', sub: 'Meetings and public speaking', go: plan('present', (ctx, b) => trackView(ctx, track('present'), b), 'All presentation role plays') },
  { id: 'exams', plan: true, icon: '🎓', title: 'Exams and study', sub: 'IELTS and university viva', en: true, go: plan('exams', (ctx, b) => examsView(ctx, b), 'Full IELTS tests and level test') },
  { id: 'travel', plan: true, icon: '✈️', title: 'Travel and abroad', sub: 'Airport, hotel and a new country', go: plan('travel', (ctx, b) => travelView(ctx, b), 'All travel topics') },
  { id: 'social', plan: true, icon: '🎉', title: 'Friends and social life', sub: 'Small talk and making friends', go: plan('social', (ctx, b) => trackView(ctx, track('social'), b), 'All social role plays') },
  { id: 'health', plan: true, icon: '🩺', title: 'Doctor and daily needs', sub: 'Clinic, bank and shops', go: plan('health', (ctx, b) => trackView(ctx, track('needs'), b), 'All daily situations') },
  { id: 'mine', icon: '📥', title: 'My own topics', sub: 'Import your topics as a plan', go: (ctx, b) => myPlans(ctx, b) },
  { id: 'any', icon: '🎯', title: 'Any situation', sub: 'You describe it', go: (ctx, b) => anything(ctx, b) },
];

// Job interview: AI preparation from a real application (JD and CV), a plan for the job title, endless questions
export function interviewHub(ctx, backTo) {
  const st = ctx.store, p = st.s.profile, apps = (st.s.roadmaps || []).filter(r => r.app);
  const again = () => interviewHub(ctx, backTo);
  const openApp = rm => rmap.roadmapView(ctx, rm, again);
  const li = (id, icon, title, sub) => `<button class="li" id="${id}"><span class="ic">${icon}</span><span class="grow"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></span><span class="chev">›</span></button>`;
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Job interview</h1><p class="lead">Prepare step by step for a real interview. Ava teaches what you do not know before you move on.</p>
    <section class="card aicard"><div class="eyebrow">AI interview preparation</div><h2 class="h2">Prepare for a job you applied for</h2>
      <p class="muted small">Import the job description and the CV you sent. Ava finds what this interview will test, where your CV is strong and where it has gaps, and builds your personal plan.</p>
      <button class="btn primary" id="imp">📄 Import JD and CV</button></section>
    ${apps.length ? `<div class="sect">Your applications</div><div class="list">${apps.map((r, i) => { const n = r.stages.length, c = Math.min(rmap.currentStage(st, r), n);
      return `<button class="li" data-a="${i}"><span class="ic">📄</span><span class="grow"><b>${esc(r.title)}</b><span class="muted small">${esc(rmap.nextStepLabel(st, r))}</span><span class="goalline thin"><span style="width:${(c / n) * 100}%"></span></span></span><span class="chev">›</span></button>`; }).join('')}</div>` : ''}
    <div class="sect">More ways to prepare</div><div class="list">
      ${li('byjob', '💼', p.field ? `Interview plan for ${p.field}` : 'Interview plan for your job title', 'A full plan from your job title')}
      ${li('endless', '♾', 'Endless interview questions', 'Pick any question and practise')}</div>`);
  $('bk').onclick = backTo;
  $('imp').onclick = () => importApplication(ctx, again, rm => openApp(rm));
  ctx.view.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => openApp(apps[+b.dataset.a])));
  $('byjob').onclick = () => openJobPlan(ctx, again, 'interview');
  $('endless').onclick = () => { p.jobGoal = 'interview'; st.save(); careerView(ctx, again, { words: () => fieldWords(ctx, again), plan: () => openJobPlan(ctx, again, 'interview') }); };
}

// a job plan made from the job title: made once by the AI, then kept on the phone with its progress
export async function openJobPlan(ctx, backTo, goal) {
  const st = ctx.store, p = st.s.profile;
  if (!p.field) return fieldPicker(ctx, () => (st.s.profile.field ? openJobPlan(ctx, backTo, goal) : backTo()));
  goal = goal || p.jobGoal || 'interview'; const exp = p.jobExp || 'mid';
  const id = rmap.jobPlanId(p.field, goal, exp);
  const have = (st.s.roadmaps || []).find(r => r.id === id);
  const open = rm => rmap.roadmapView(ctx, rm, backTo, { free: again => { p.jobGoal = goal; st.save(); careerView(ctx, again, { words: () => fieldWords(ctx, again) }); }, freeLabel: 'Endless topics for your job' });
  if (have) return open(have);
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Your plan</div><h1>${esc(p.field)}</h1><div class="card center muted" id="mk">Making your preparation plan…</div>`);
  $('bk').onclick = backTo;
  try {
    let api = null; try { api = ctx.api(); } catch {}   // a built-in plan needs no key
    const rm = await rmap.makeJobRoadmap(api, { field: p.field, goal, exp, level: st.level(), lang: LANGS[langOf(st.s)].name, model: ctx.S().chatModel });
    rmap.saveRoadmap(st, rm);
    if ($('mk')) open(rm);
  } catch (e) {
    if (!$('mk')) return;
    $('mk').innerHTML = `<p>${esc(e.message)}</p><button class="btn" id="again">Try again</button>`;
    $('again').onclick = () => openJobPlan(ctx, backTo, goal);
  }
}

// your own plans: imported topics
function myPlans(ctx, backTo) {
  const st = ctx.store, mine = (st.s.roadmaps || []).filter(r => r.mine || r.job);
  const again = () => myPlans(ctx, backTo);
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>My own plans</h1><p class="lead">Import your own topics and Ava turns them into a step by step plan.</p>
    <button class="btn primary" id="imp">📥 Import topics</button>
    ${mine.length ? `<div class="sect">Your plans</div><div class="list">${mine.map((r, i) => `<button class="li" data-i="${i}"><span class="ic">${esc(r.icon || '📥')}</span><span class="grow"><b>${esc(r.title)}</b><span class="muted small">${esc(rmap.nextStepLabel(st, r))}</span></span><span class="chev">›</span></button>`).join('')}</div>` : '<div class="card muted">No plans yet. Import a list of topics to start.</div>'}`);
  $('bk').onclick = backTo;
  $('imp').onclick = () => rmap.importView(ctx, again, rm => rmap.roadmapView(ctx, rm, again));
  ctx.view.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => rmap.roadmapView(ctx, mine[+b.dataset.i], again)));
}

function examsView(ctx, backTo) {
  const st = ctx.store;
  const viva = { id: 'viva', icon: '🎓', title: 'University viva', role: 'a university examiner holding a viva about the learner\'s studies or project. Ask clear questions one at a time and ask why and how.', goal: 'Explain your work and defend it calmly.', opener: 'Good morning. Please tell us about your project and why you chose it.' };
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Exams and study</h1><p class="lead">Practise for a test or a viva.</p>
    <div class="list">
      ${li('ex_ie', '🎙', 'IELTS speaking test', 'Full mock with band estimate')}
      ${li('ex_iw', '✍️', 'IELTS writing', 'Essay and letter')}
      ${li('ex_il', '🎧', 'IELTS listening', 'Four parts with answer key')}
      ${li('ex_viva', '🎓', 'University viva', 'Explain and defend your work')}
      ${li('ex_pl', '🎯', 'Level check', 'Find where to start and what to do first')}</div>`);
  $('bk').onclick = backTo;
  const me = () => examsView(ctx, backTo);
  $('ex_ie').onclick = () => ielts(ctx);
  $('ex_iw').onclick = () => ctx.ielts2.writing(ctx, ctx.DATA.ielts2, me);
  $('ex_il').onclick = () => ctx.ielts2.listening(ctx, ctx.DATA.ielts2, me);
  $('ex_viva').onclick = () => ctx.talk({ scenario: viva });
  $('ex_pl').onclick = () => placement(ctx);
}

function travelView(ctx, backTo) {
  const t = track('hotel'), group = TOPIC_GROUPS.find(g => /travel/i.test(g[1]))?.[1] || '';
  const list = TOPICS.filter(x => x.group === group);
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Travel and abroad</h1><p class="lead">Real situations on a trip or in a new country.</p>
    <div class="sect">Role plays</div><div class="list">${t.scenarios.map((x, i) => `<button class="li" data-i="${i}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.goal)}</span></span><span class="chev">›</span></button>`).join('')}</div>
    <div class="sect">Topics</div><div class="list">${list.map((x, i) => `<button class="li" data-t="${i}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.q)}</span></span><span class="chev">›</span></button>`).join('')}</div>`);
  $('bk').onclick = backTo;
  ctx.view.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => roleBrief(ctx, trackScenario(t, t.scenarios[+b.dataset.i]), () => travelView(ctx, backTo))));
  ctx.view.querySelectorAll('[data-t]').forEach(b => (b.onclick = () => ctx.talk({ topic: list[+b.dataset.t] })));
}

// ---------------------------------------------------------------- topics: topic of the day, random, or pick one
export function topicsView(ctx, backTo = () => hub(ctx), group = '') {
  const tod = topicOfDay();
  const list = group ? TOPICS.filter(t => t.group === group) : TOPICS;
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Topics</h1><p class="lead">Pick a subject. Ava asks and fixes mistakes as you talk.</p>
    <div class="card topiccard"><div class="eyebrow">Topic of the day</div><h2>${esc(tod.title)}</h2><p class="muted">${esc(tod.q)}</p>
      <button class="btn primary" id="tod">🎙 Talk about this</button><button class="btn" id="rnd">🎲 Surprise me</button></div>
    <div class="chips scrollx" id="grp"><button data-g="" class="${group ? '' : 'on'}">All</button>${TOPIC_GROUPS.map(([, g]) => `<button data-g="${esc(g)}" class="${group === g ? 'on' : ''}">${esc(g)}</button>`).join('')}</div>
    <div class="list" style="margin-top:12px">${list.map((t, i) => `<button class="li" data-t="${i}"><span class="ic">${t.icon}</span><span class="grow"><b>${esc(t.title)}</b><span class="muted small">${esc(t.q)}</span></span><span class="chev">›</span></button>`).join('')}</div>`);
  $('bk').onclick = backTo;
  $('tod').onclick = () => ctx.talk({ topic: tod });
  $('rnd').onclick = () => randomView(ctx, () => topicsView(ctx, backTo, group), 'everyday');
  ctx.view.querySelectorAll('#grp button').forEach(b => (b.onclick = () => { topicsView(ctx, backTo, b.dataset.g); }));
  ctx.view.querySelectorAll('[data-t]').forEach(b => (b.onclick = () => ctx.talk({ topic: list[+b.dataset.t] })));
}

// ---------------------------------------------------------------- work talk: communication skills for many kinds of work
export function workTalk(ctx, backTo = () => hub(ctx)) {
  const f = ctx.store.s.profile.field;
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Work talk</h1><p class="lead">Ava plays the other person at work.</p>
    <button class="li solo" id="fld"><span class="ic">🧑‍💼</span><span class="grow"><b>${esc(f ? `My job ${f}` : 'Add your job')}</b><span class="muted small">${f ? 'Endless topics for your job' : 'Any job or subject'}</span></span><span class="chev">›</span></button>
    <div class="sect">Skills</div><div class="list">${TRACKS.filter(t => t.id !== 'needs').map(t => li(t.id, t.icon, t.title, t.sub, 'data-tr')).join('')}</div>`);
  $('bk').onclick = backTo;
  $('fld').onclick = () => fieldHub(ctx, () => workTalk(ctx, backTo));
  ctx.view.querySelectorAll('[data-tr]').forEach(b => (b.onclick = () => trackView(ctx, track(b.dataset.tr), () => workTalk(ctx, backTo))));
}

function trackView(ctx, t, backTo) {
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Work talk</div><h1>${esc(t.title)}</h1>
    <p class="lead">You practise ${esc(t.focus)}.</p>
    <button class="li solo" id="kw"><span class="ic">🧠</span><span class="grow"><b>Key phrases for ${esc(t.title.toLowerCase())}</b><span class="muted small">12 phrases with meaning and an example</span></span><span class="chev">›</span></button>
    <div class="sect">Role plays</div><div class="list">${t.scenarios.map((x, i) => `<button class="li" data-i="${i}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.goal)}</span></span><span class="chev">›</span></button>`).join('')}</div>`);
  $('bk').onclick = backTo;
  $('kw').onclick = () => fieldWords(ctx, () => trackView(ctx, t, backTo), `${t.title} communication`);
  ctx.view.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => roleBrief(ctx, trackScenario(t, t.scenarios[+b.dataset.i]), () => trackView(ctx, t, backTo))));
}

// ---------------------------------------------------------------- talk start: mode picker
// No screens before a call (one tap → talking). Modes are chosen only when the learner asks.
export function talkStart(ctx, showModes = false) {
  ctx.setTab('talk');
  const st = ctx.store;
  if (!showModes) return ctx.talk({ mode: st.s.settings.mode || 'partner' });
  const cur = st.s.settings.mode || 'partner';
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>How should Ava teach?</h1><p class="lead">Choose a style. Tap one to start a talk in that style. You can change it any time.</p>
    <div class="list">${Object.entries(MODES).map(([k, m]) => `<button class="li ${cur === k ? 'sel' : ''}" data-m="${k}"><span class="ic">${m.icon || '💬'}</span><span class="grow"><b>${esc(m.title)}</b><span class="muted small">${esc(m.sub || m.text)}</span></span>${cur === k ? '<span class="tickc">✓</span>' : '<span class="chev">›</span>'}</button>`).join('')}</div>`);
  $('bk').onclick = () => hub(ctx);
  ctx.view.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => {
    st.s.settings.mode = b.dataset.m; st.save();
    ctx.talk({ mode: b.dataset.m });
  }));
}

export function afterSession(ctx, session, next) {
  if (session.answers < 2) return next();
  view(ctx, `<h1>Nice work</h1><div class="card center"><h2>How confident do you feel now?</h2><p class="muted small">1 = not at all, 5 = very confident</p>
    <div class="emo" id="emo">${[1, 2, 3, 4, 5].map(i => `<button data-v="${i}" aria-label="${i} of 5">${i}</button>`).join('')}</div></div>
    <button class="btn ghost" id="sk">Skip and see my report</button>`);
  ctx.view.querySelectorAll('#emo button').forEach(b => (b.onclick = () => {
    const v = +b.dataset.v;
    ctx.store.s.ratings.push({ at: new Date().toISOString(), moment: 'after', nervous: 6 - v, confident: v }); ctx.store.save(); next();
  }));
  $('sk').onclick = next;
}

// ---------------------------------------------------------------- role plays
const CATS = ['Interviews', 'Work', 'Daily life', 'Travel and abroad', 'Social', 'Debates', 'Exams'];
// best result so far for a role play, from saved goal checks
function bestOf(ctx, title) {
  let best = null;
  for (const x of ctx.store.s.sessions || []) if (x.scenario === title && x.goal) { const n = x.goal.done.filter(Boolean).length; if (!best || n > best.n) best = { n, of: x.goal.done.length }; }
  return best;
}
const rpRow = (ctx, s, attr) => { const b = bestOf(ctx, s.title); return `<button class="li" ${attr}><span class="ic">${esc(s.icon || '🎬')}</span><span class="grow"><b>${esc(s.title)}${s.custom ? ' <span class="pill">Mine</span>' : ''}</b><span class="muted small">${esc(s.goal)}</span></span>${b ? `<span class="pill ${b.n === b.of ? 'okp' : ''}">${b.n} of ${b.of}</span>` : '<span class="chev">›</span>'}</button>`; };

export function roleplays(ctx) {
  const mine = ctx.store.s.customScenarios || [];
  const all = [...mine, ...ctx.DATA.scenarios];
  const groups = [mine.length ? ['Your role plays', mine] : null, ...CATS.map(c => [c, ctx.DATA.scenarios.filter(x => (x.cat || 'Daily life') === c)])].filter(g => g && g[1].length);
  view(ctx, `<h1>Role plays</h1><p class="lead">Practise real situations. Ava plays the other person. Each role play has 3 tasks, and Ava checks them at the end.</p>
    <div class="card"><h2>Create your own</h2><p class="muted small">Describe any situation, for example asking your landlord to fix the AC.</p>
      <textarea id="desc" rows="2" maxlength="300" placeholder="Describe the situation"></textarea><button class="btn primary" id="mk" style="margin-top:10px">Create role play</button></div>
    ${groups.map(([name, list]) => `<div class="sect">${esc(name)}</div><div class="list">${list.map(x => rpRow(ctx, x, `data-i="${all.indexOf(x)}"`)).join('')}</div>`).join('')}`);
  back(ctx);
  ctx.view.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => roleBrief(ctx, all[+b.dataset.i], () => roleplays(ctx))));
  $('mk').onclick = async () => {
    const d = $('desc').value.trim();
    if (d.length < 8) { $('desc').focus(); return ctx.toast('Describe the situation in a few words first'); }
    $('mk').disabled = true; $('mk').textContent = 'Creating…';
    try {
      const sc = await ctx.feat.makeScenario(ctx, d);
      ctx.store.s.customScenarios = [sc, ...mine].slice(0, 20); ctx.store.save();
      roleBrief(ctx, sc, () => roleplays(ctx));
    } catch (e) { ctx.toast(e.message, 4000); if ($('mk')) { $('mk').disabled = false; $('mk').textContent = 'Create role play'; } }
  };
}

// before a role play: who Ava plays, your goal and tasks, phrases to use, and how hard it should be
export function roleBrief(ctx, sc, backTo = () => roleplays(ctx)) {
  const S = ctx.S(), en = (ctx.store.s.profile.lang || 'en') === 'en';
  const mood = ['easy', 'normal', 'hard'].includes(S.rpMood) ? S.rpMood : 'normal';
  const who = String(sc.role || '').split(/[.;]/)[0].trim();
  const best = bestOf(ctx, sc.title);
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Role play${sc.cat ? `<span class="sep"></span>${esc(sc.cat)}` : ''}</div><h1>${esc(sc.title)}</h1>
    <div class="card brief"><div class="lbl2">Ava plays</div><p>${esc(who.charAt(0).toUpperCase() + who.slice(1))}</p>
      <div class="lbl2">Your goal</div><p>${esc(sc.goal)}</p>
      ${sc.tasks?.length ? `<div class="lbl2">Your tasks</div><ol class="tasks">${sc.tasks.map(t => `<li><span class="tk"></span>${esc(t)}</li>`).join('')}</ol>` : ''}
      ${best ? `<p class="muted small" style="margin:8px 0 0">Your best so far: ${best.n} of ${best.of} tasks</p>` : ''}</div>
    ${en && sc.phrases?.length ? `<div class="card"><div class="lbl2">Useful phrases</div><p class="muted small" style="margin:-4px 0 4px">Tap one to hear it.</p>${sc.phrases.map((p, k) => `<button class="ex" data-p="${k}">${esc(p)}</button>`).join('')}</div>` : ''}
    <div class="card form"><label style="margin-top:0">How should Ava act</label>
      <div class="seg" id="mood">${[['easy', 'Easy', 'Patient and slow'], ['normal', 'Normal', 'Like real life'], ['hard', 'Hard', 'Tough questions']].map(([k, l, d]) => `<button data-v="${k}" class="${mood === k ? 'on' : ''}">${l}<small>${d}</small></button>`).join('')}</div></div>
    <button class="btn primary big" id="go">Start the role play</button>`);
  $('bk').onclick = backTo;
  ctx.view.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => say(ctx, sc.phrases[+b.dataset.p])));
  ctx.view.querySelectorAll('#mood button').forEach(b => (b.onclick = () => { S.rpMood = b.dataset.v; ctx.store.save(); ctx.view.querySelectorAll('#mood button').forEach(x => x.classList.toggle('on', x === b)); }));
  $('go').onclick = () => ctx.talk({ scenario: { ...sc, mood: ['easy', 'normal', 'hard'].includes(S.rpMood) ? S.rpMood : 'normal' } });
}

// ---------------------------------------------------------------- practise anything: any situation, any kind of speaking
const IDEAS = [['💼', 'A job interview for my dream job'], ['🛂', 'A visa interview at the embassy'], ['📊', 'Presenting my project at work'],
  ['🤝', 'A first meeting with a new client'], ['🩺', 'Explaining my problem to a doctor'], ['📞', 'Calling a company to complain about a bill'],
  ['🎓', 'My university viva or thesis defence'], ['🗣', 'A friendly debate about social media'], ['🍽', 'Ordering food and asking about the menu'],
  ['🏫', 'Teaching a class of students'], ['💰', 'Asking my manager for a raise'], ['🎉', 'Small talk at a wedding or party']];
export function anything(ctx, backTo = () => hub(ctx)) {
  const mine = ctx.store.s.customScenarios || [];
  view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Practise anything</h1>
    <p class="lead">Tell Ava any situation. She becomes the other person and helps you speak.</p>
    <div class="card anything"><label for="desc" style="margin-top:0">What do you want to practise?</label>
      <textarea id="desc" rows="3" maxlength="300" placeholder="For example: I have a visa interview at the embassy tomorrow"></textarea>
      <button class="btn primary" id="mk" style="margin-top:12px">Start role play</button></div>
    <div class="sect">Ideas</div><div class="chips">${IDEAS.map(([i, t], k) => `<button data-i="${k}">${i} ${esc(t)}</button>`).join('')}</div>
    ${mine.length ? `<div class="sect">Your role plays</div><div class="list">${mine.map((x, i) => `<button class="li" data-m="${i}"><span class="ic">${esc(x.icon)}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.goal)}</span></span><span class="chev">›</span></button>`).join('')}</div>` : ''}
    <div class="sect">Ready role plays</div><div class="list">${ctx.DATA.scenarios.slice(0, 12).map((x, i) => `<button class="li" data-s="${i}"><span class="ic">${esc(x.icon)}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.goal)}</span></span><span class="chev">›</span></button>`).join('')}</div>
    <button class="btn" id="allrp" style="margin-top:12px">See all role plays</button>`);
  $('bk').onclick = backTo;
  const create = async d => {
    if (d.length < 6) { $('desc').focus(); return ctx.toast('Describe the situation in a few words'); }
    const b = $('mk'); b.disabled = true; b.textContent = 'Creating…';
    try {
      const sc = await ctx.feat.makeScenario(ctx, d);
      ctx.store.s.customScenarios = [sc, ...(ctx.store.s.customScenarios || [])].slice(0, 20); ctx.store.save();
      roleBrief(ctx, sc, () => anything(ctx, backTo));
    } catch (e) { ctx.fail(e, () => create(d)); b.disabled = false; b.textContent = 'Start role play'; }
  };
  $('mk').onclick = () => create($('desc').value.trim());
  ctx.view.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => { $('desc').value = IDEAS[+b.dataset.i][1]; create(IDEAS[+b.dataset.i][1]); }));
  ctx.view.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => roleBrief(ctx, mine[+b.dataset.m], () => anything(ctx, backTo))));
  ctx.view.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => roleBrief(ctx, ctx.DATA.scenarios[+b.dataset.s], () => anything(ctx, backTo))));
  $('allrp').onclick = () => roleplays(ctx);
}

// ---------------------------------------------------------------- your field: any profession or subject
export function fieldHub(ctx, backTo = () => hub(ctx)) {
  const again = () => fieldHub(ctx, backTo);
  careerView(ctx, backTo, { words: () => fieldWords(ctx, again), plan: () => openJobPlan(ctx, again, ctx.store.s.profile.jobGoal || 'interview') });
}

async function fieldWords(ctx, backTo, name = '') {
  const st = ctx.store, f = name || st.s.profile.field, lang = LANGS[langOf(st.s)].name;
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">${esc(f)}</div><h1>Key words</h1><p class="lead">Tap a word to hear it</p><div id="fwl"><div class="card center muted">Preparing your words…</div></div>`);
  $('bk').onclick = backTo;
  let items = st.s.fieldWords?.field === f && (st.s.fieldWords.lang || 'English') === lang ? st.s.fieldWords.items : null;
  if (!items) {
    try { items = await ctx.feat.fieldWords(ctx, f, st.level(), lang); st.s.fieldWords = { field: f, lang, items }; st.save(); }
    catch (e) { if ($('fwl')) $('fwl').innerHTML = `<div class="card"><p>${esc(e.message)}</p><button class="btn" id="again">Try again</button></div>`; $('again') && ($('again').onclick = () => fieldWords(ctx, backTo, name)); return; }
  }
  if (!$('fwl')) return;
  $('fwl').innerHTML = `<div class="list">${items.map((w, i) => `<button class="li" data-w="${i}"><span class="ic">🔊</span><span class="grow"><b>${esc(w.word)}</b><span class="muted small">${esc(w.meaning || w.ur)}</span><span class="small">“${esc(w.example)}”</span></span></button>`).join('')}</div>
    <button class="btn primary" id="use" style="margin-top:14px">🎙 Use these words in a talk</button><button class="btn ghost" id="newer">Give me different words</button>`;
  ctx.view.querySelectorAll('[data-w]').forEach(b => (b.onclick = () => say(ctx, `${items[+b.dataset.w].word}. ${items[+b.dataset.w].example}`)));
  $('use').onclick = () => {
    const sc = fieldScenarios(f)[2];
    ctx.talk({ scenario: { ...sc, title: `Field words: ${f}`, goal: `Use these words: ${items.slice(0, 6).map(w => w.word).join(', ')}`,
      role: `${sc.role} Naturally create chances for the learner to use these words: ${items.map(w => w.word).join(', ')}.` } });
  };
  $('newer').onclick = () => { delete st.s.fieldWords; st.save(); fieldWords(ctx, backTo, name); };
}

// ---------------------------------------------------------------- lessons
function lessons(ctx) {
  const st = ctx.store, lv = st.level();
  view(ctx, `<h1>Lessons</h1><p class="muted">Grammar for speaking, A2–B1. Your level: <b>${esc(lv)}</b>. Lessons that fix your most frequent mistakes come first on the Today plan.</p>
    ${ctx.DATA.topics.map((t, i) => { const p = st.s.lessons[t.id]; return `<button class="task ${p?.done ? 'done' : ''}" data-i="${i}"><span class="tick">${p?.done ? '✓' : esc(t.cefr)}</span><span class="grow"><b>${esc(t.title)}</b><br><span class="muted small">${p ? `last score ${p.score}%` : esc(t.objective)}</span></span><span class="muted">›</span></button>`; }).join('')}
    <p class="muted small">These lessons are written for this app. If something looks wrong, tell us in Me, Report a problem.</p>`);
  back(ctx);
  ctx.view.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => lesson(ctx, ctx.DATA.topics[+b.dataset.i])));
}

function checkKey(ex, answer) {
  const n = s => String(s || '').toLowerCase().replace(/[’]/g, "'").replace(/[.?!,]/g, ' ').replace(/\s+/g, ' ').trim();
  return [ex.key, ...(ex.alt || [])].filter(Boolean).map(n).includes(n(answer));
}

export function lesson(ctx, t) {
  const gaps = [...t.exercises, ...t.assessment].filter(e => e.type !== 'speak');
  const speaks = [...t.exercises, ...t.assessment].filter(e => e.type === 'speak');
  view(ctx, `<p class="muted"><span class="pill">${esc(t.cefr)}</span> Lesson</p><h1>${esc(t.title)}</h1>
    <div class="card"><div class="lbl2">Goal</div><p>${esc(t.objective)}</p>
      <div class="lbl2">Explanation</div><p>${esc(t.explanation)}</p></div>
    <div class="card"><div class="lbl2">Examples <span class="muted small">Tap one to hear it</span></div>${t.examples.map((e, i) => `<button class="ex" data-i="${i}">🔊 ${esc(e)}</button>`).join('')}
      <div class="lbl2">Common mistakes</div>${t.common_mistakes.map(m => `<p class="small"><span class="strike">${esc(m.wrong)}</span>&nbsp; <span class="good">${esc(m.right)}</span></p>`).join('')}</div>
    <div class="card"><div class="lbl2">Exercises</div>${gaps.map((e, i) => `<div class="exq"><div class="small">${i + 1}. ${esc(e.q)}</div><div class="typebar"><input data-g="${i}" autocomplete="off" autocapitalize="off"><span class="res" id="gr${i}"></span></div></div>`).join('')}
      <button class="btn primary" id="chk" style="margin-top:12px">Check answers</button><div id="gsum" class="small"></div></div>
    <div class="card"><div class="lbl2">Speak</div>${speaks.map((e, i) => `<div class="exq"><p>${esc(e.q)}</p><button class="btn" data-s="${i}">🎙 Answer by voice</button><div class="small" id="sr${i}"></div></div>`).join('')}</div>
    <button class="btn primary" id="fin">Finish lesson</button>`);
  back(ctx, '← Lessons', () => lessons(ctx));
  ctx.view.querySelectorAll('.ex').forEach(b => (b.onclick = () => say(ctx, t.examples[+b.dataset.i])));
  let gapScore = null, spoke = 0;
  $('chk').onclick = () => {
    let ok = 0;
    gaps.forEach((e, i) => {
      const v = ctx.view.querySelector(`[data-g="${i}"]`).value, good = checkKey(e, v); ok += good;
      $('gr' + i).innerHTML = good ? '<span class="good">✓</span>' : `<span class="bad">✗</span> <span class="small">${esc(e.key)}</span>`;
    });
    gapScore = Math.round((ok / gaps.length) * 100);
    $('gsum').innerHTML = `<p><b>${ok} of ${gaps.length}</b> correct (${gapScore}%).</p>`;
  };
  ctx.setCleanup(() => ctx.stopListening?.());
  ctx.view.querySelectorAll('[data-s]').forEach(b => (b.onclick = async () => {
    const i = +b.dataset.s, out = $('sr' + i);
    b.disabled = true;
    const r = await ctx.listenOnce({ status: out, maxS: 60, pauseMs: 1800 });
    b.disabled = false;
    if (!r || !r.text) return;
    out.innerHTML = `I heard: “${esc(r.text)}”<br><span class="muted">Checking…</span>`;
    try {
      const c = await checkAnswer(ctx.api(), ctx.S().checkModel, r.text, speaks[i].q);
      if (c.mistakes.length) ctx.store.addMistakes(null, c.mistakes);
      spoke++;
      out.innerHTML = `I heard: “${esc(r.text)}”<br>` + (c.mistakes.length
        ? c.mistakes.map(m => `<span class="strike">${esc(m.original)}</span>&nbsp; <span class="good">${esc(m.correct)}</span>`).join('<br>') + '<br><span class="muted">Saved to your practice list.</span>'
        : '<span class="good">✓ No clear mistakes.</span>');
    } catch (e) { out.textContent = e.message; }
  }));
  $('fin').onclick = () => {
    if (gapScore == null) return ctx.toast('Check your exercise answers first');
    const done = gapScore >= 80 && spoke > 0;
    ctx.store.s.lessons[t.id] = { at: new Date().toISOString(), score: gapScore, done: done || ctx.store.s.lessons[t.id]?.done || false };
    ctx.store.save();
    ctx.toast(done ? 'Lesson complete ✓' : 'Saved. To complete: 80% exercises + at least one spoken answer.', 3500);
    ctx.addXp?.(done ? 25 : 8);
    lessons(ctx);
  };
}

// ---------------------------------------------------------------- words of the day
export function wordsView(ctx) {
  const st = ctx.store, words = st.pickDaily('word', ctx.DATA.words, 8, st.level());
  view(ctx, `<h1>Words of the day</h1><p class="muted">Learn them, then use each one in your own spoken sentence. A word counts as learned only when you use it while speaking.</p>
    ${words.map((w, i) => { const used = st.s.vocab[w.id]?.used > 0; return `<div class="card"><div class="row"><div class="grow"><span class="big">${esc(w.word)}</span> <span class="muted small">${esc(String(w.pos || "").replace(/\s*\/\s*/g, " or "))} · ${esc(w.level)}</span></div>${used ? '<span class="pill ok">used ✓</span>' : ''}</div>
      <p>${esc(w.meaning)}</p><p class="muted small">Stress: <b>${esc(w.stress)}</b></p>
      <p class="small">“${esc(w.example)}”</p>
      <div class="row"><button class="btn small" data-h="${i}">🔊 Hear</button><button class="btn small soft" data-u="${i}">🎙 Use it in a sentence</button></div><div class="small" id="wr${i}"></div></div>`; }).join('')}`);
  back(ctx);
  ctx.setCleanup(() => ctx.stopListening?.());
  ctx.view.querySelectorAll('[data-h]').forEach(b => (b.onclick = () => { const w = words[+b.dataset.h]; say(ctx, `${w.word}. ${w.example}`); }));
  ctx.view.querySelectorAll('[data-u]').forEach(b => (b.onclick = async () => {
    const i = +b.dataset.u, w = words[i], out = $('wr' + i);
    const r = await ctx.listenOnce({ status: out, maxS: 30 });
    if (!r || !r.text) return;
    const stem = w.word.toLowerCase().replace(/e$/, '');
    const used = normWords(r.text).some(x => x.startsWith(stem));
    if (used) { st.s.vocab[w.id].used++; st.save(); }
    out.innerHTML = `${used ? '<span class="good">✓ Used!</span>' : `<span class="bad">I didn't hear “${esc(w.word)}”.</span>`} “${esc(r.text)}”`;
  }));
}

// ---------------------------------------------------------------- drills
export const DRILLS = {
  quick_fire: { icon: '⚡', title: 'Quick fire', sub: 'Start talking in 3 seconds', min: 'A2', kind: 'quick_fire', run: ctx => ctx.quickFire() },
  chunks: { icon: '🧩', title: 'Chunks', sub: 'Ready phrases for today', min: 'A1', kind: 'chunks', run: ctx => chunksDrill(ctx) },
  f432: { icon: '⏱', title: 'Faster each time', sub: 'Same story in 4 then 3 then 2 minutes', min: 'B1', kind: 'four_three_two', run: ctx => f432(ctx) },
  shadowing: { icon: '🔁', title: 'Shadowing', sub: 'Copy the rhythm and words', min: 'A1', kind: 'shadowing', run: ctx => shadowing(ctx) },
  roleplay: { icon: '🎭', title: 'Role play', sub: 'Real situations', min: 'A2', kind: 'roleplay', run: ctx => roleplays(ctx) },
  retell: { icon: '🎧', title: 'Retell', sub: 'Listen and tell it back', min: 'B1', kind: 'retell', run: ctx => ctx.hw.retell(ctx, ctx.DATA.stories, () => hub(ctx)) },
  narration: { icon: '🗓', title: 'Daily narration', sub: 'Two minutes about your day', min: 'A2', kind: 'narration', run: ctx => ctx.hw.narration(ctx, () => hub(ctx)) },
};

function drillShell(ctx, title, hint) {
  view(ctx, `<p class="eyebrow">Fluency drill</p><h1>${esc(title.replace(/^[^\p{L}\p{N}]+/u, '').replace(/  .*$/, ''))}</h1><div class="card center"><div class="muted small" id="n"></div><div class="big" id="q" style="font-size:20px"></div>
    <div class="timer" id="t"></div><div class="state" id="s"></div><div id="r" class="small" style="text-align:left"></div></div>
    <button class="btn" id="done" hidden>I'm done</button><p class="muted small">${esc(hint)}</p>`);
  back(ctx, '← Stop', () => { ctx.stopListening?.(); hub(ctx); });
  ctx.setCleanup(() => ctx.stopListening?.());
}

async function chunksDrill(ctx) {
  const st = ctx.store, items = st.pickDaily('chunk', ctx.DATA.chunks, 4, st.level());
  drillShell(ctx, '🧩 Chunks  Say your own sentence with the phrase', 'A chunk counts only when you actually say it.');
  let ok = 0;
  for (let i = 0; i < items.length; i++) {
    const c = items[i];
    $('n').textContent = `${i + 1} of ${items.length}. ${c.category.replace(/_/g, " ").replace(/^./, x => x.toUpperCase())}`; $('q').textContent = c.text; $('r').textContent = '';
    await sayThen(ctx, c.text);
    if (!$('q')) return;
    for (let tries = 0; tries < 2; tries++) {
      const r = await ctx.listenOnce({ status: $('s'), maxS: 30 });
      if (!r || !$('q')) return;
      const used = similarity(c.text, r.text) > 0 && normWords(r.text).join(' ').includes(normWords(c.text).join(' '));
      $('r').innerHTML = `${used ? '<span class="good">✓ Used.</span>' : '<span class="bad">I didn\'t hear the phrase.</span>'} “${esc(r.text)}”`;
      if (used) { ok++; st.s.vocab[c.id].used++; st.save(); break; }
    }
    await sleep(1200);
    if (!$('q')) return;   // the learner left this screen
  }
  st.addDrill('chunks', ok, { n: items.length });
  $('q').textContent = `Done: ${ok} of ${items.length} chunks used.`; $('s').textContent = ''; $('n').textContent = '';
}

async function f432(ctx) {
  const p = todayPlan(ctx);
  const topic = ['your daily routine', 'your job or studies', 'a problem you solved', 'your favourite place', 'your plans for this year'][p.day % 5];
  drillShell(ctx, '⏱ 4 3 2 talk', 'Tell the same thing three times: 4, 3, then 2 minutes. Try to be smoother and faster each round.');
  const res = [];
  for (const [i, secs] of [240, 180, 120].entries()) {
    $('n').textContent = `Round ${i + 1} of 3 · topic`; $('q').textContent = topic; $('r').innerHTML = res.map((m, k) => `Round ${k + 1}: <b>${Math.round(m.wpm)}</b> words a minute · ${m.fillersPerMin.toFixed(1)} fillers a minute · ${m.longPauses} long pauses`).join('<br>');
    await sayThen(ctx, `Round ${i + 1}. You have ${secs / 60} minutes. Start now.`);
    if (!$('q')) return;
    $('done').hidden = false; $('done').onclick = () => ctx.finishListening?.();
    const t0 = performance.now();
    const tick = setInterval(() => { if (!$('t')) return clearInterval(tick); const left = Math.max(0, secs - (performance.now() - t0) / 1000); $('t').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; if (left <= 0) { clearInterval(tick); ctx.finishListening?.(); } }, 250);
    const r = await ctx.listenOnce({ status: $('s'), maxS: secs + 5, pauseMs: 4000 });
    clearInterval(tick); if ($('done')) $('done').hidden = true;   // the learner may have left the screen
    if (!r || !$('q')) return;
    res.push(fluency(r.words || []));
  }
  const a = res[0], b = res[res.length - 1];
  ctx.store.addDrill('four_three_two', Math.round(b.wpm), { rounds: res.map(m => ({ wpm: m.wpm, fillers: m.fillersPerMin, pauses: m.longPauses })) });
  $('q').textContent = 'Finished!'; $('t').textContent = '';
  $('r').innerHTML = res.map((m, k) => `Round ${k + 1}: <b>${Math.round(m.wpm)}</b> words a minute · ${m.fillersPerMin.toFixed(1)} fillers a minute · ${m.longPauses} long pauses`).join('<br>') +
    `<p>${b.wpm > a.wpm ? `<span class="good">Faster by ${Math.round(b.wpm - a.wpm)} words a minute.</span>` : 'Not faster this time, that is normal at first.'}</p>`;
}

async function shadowing(ctx) {
  const items = [...ctx.DATA.shadowing].sort(() => Math.random() - 0.5).slice(0, 5);
  const phones = ctx.S().headphones;
  drillShell(ctx, '🔁 Shadowing', phones ? 'Headphones on: speak along with Ava.' : 'Listen, then repeat at once with the same rhythm. To speak along with Ava, turn on headphones in Me. Scores are a rough guide and your accent is not scored.');
  const scores = [];
  for (let i = 0; i < items.length; i++) {
    $('n').textContent = `${i + 1} of ${items.length}`; $('q').textContent = items[i]; $('r').textContent = '';
    let r;
    if (phones) { say(ctx, items[i]); r = await ctx.listenOnce({ status: $('s'), maxS: 20 }); }
    else { await sayThen(ctx, items[i]); r = await ctx.listenOnce({ status: $('s'), maxS: 20 }); }
    if (!r || !$('q')) return;
    const m = repeatMatches(items[i], r.text);
    scores.push(m.ratio);
    $('r').innerHTML = `<b class="${m.ratio >= 0.8 ? 'good' : 'bad'}">${Math.round(m.ratio * 100)}% match</b>${m.missing.length ? `. Missed: ${esc(m.missing.slice(0, 5).join(', '))}` : ''}<br>I heard: “${esc(r.text)}”`;
    await sleep(1500);
    if (!$('q')) return;   // the learner left this screen
  }
  const avg = scores.reduce((a, b) => a + b, 0) / (scores.length || 1);
  ctx.store.addDrill('shadowing', Math.round(avg * 100), {});
  $('q').textContent = `Average match: ${Math.round(avg * 100)}%`; $('s').textContent = ''; $('n').textContent = '';
}

// ---------------------------------------------------------------- benchmark (program days 1/14/28/42/56/70/84)
export async function benchmark(ctx) {
  const st = ctx.store, day = programDay(st.s);
  const cp = checkpointFor(day);
  const prompts = ctx.DATA.benchmark.prompts.filter(p => !st.s.benchmarks.some(b => b.day === cp && b.promptId === p.id));
  if (!prompts.length) { ctx.toast(`Day ${cp} benchmark already recorded. Next: day ${nextCheckpoint(day)}`, 3500); return ctx.go('progress'); }
  drillShell(ctx, `📍 Day ${cp} benchmark`, 'Same 3 questions on day 1 and every 14 days, so you can hear real progress.');
  for (const [i, p] of prompts.entries()) {
    $('n').textContent = `${i + 1} of ${prompts.length}`; $('q').textContent = p.prompt; $('r').textContent = '';
    await sayThen(ctx, p.prompt);
    if (!$('q')) return;
    $('done').hidden = false; $('done').onclick = () => ctx.finishListening?.();
    const r = await ctx.listenOnce({ status: $('s'), maxS: 100, pauseMs: 3500 });
    if ($('done')) $('done').hidden = true;
    if (!r || !$('q')) return;
    if (!(r.text || '').trim()) { $('r').textContent = 'I did not hear an answer, so nothing was saved. Try again later.'; await sleep(1500); continue; }
    const f = fluency(r.words || []);
    const metrics = { wpm: f.wpm, fillersPerMin: f.fillersPerMin, longPauses: f.longPauses, longestRunS: f.longestRunS, startS: r.startS, words: f.words };
    const rec = { at: new Date().toISOString(), day: cp, promptId: p.id, text: r.text, metrics };
    st.s.benchmarks.push(rec); st.save();
    $('r').innerHTML = `Saved: ${Math.round(f.wpm)} words a minute · ${f.fillersPerMin.toFixed(1)} fillers a minute · ${f.longPauses} long pauses`;
    checkAnswer(ctx.api(), ctx.S().checkModel, r.text, p.prompt).then(c => {
      rec.metrics.errPer100 = f.words >= 20 && c.checked ? (c.mistakes.length / f.words) * 100 : null; st.save();
    }).catch(() => {});
    await sleep(1200);
    if (!$('q')) return;   // the learner left this screen
  }
  $('q').textContent = 'Benchmark saved ✓, see Progress.'; $('s').textContent = '';
}

// ---------------------------------------------------------------- placement
export async function placement(ctx) {
  const B = ctx.DATA.placement, st = ctx.store;
  const answers = {};
  const mcq = (sec, title, intro, audio) => new Promise(res => {
    view(ctx, `<p class="eyebrow">Level check<span class="sep"></span>${esc(title)}</p><h1>${esc(title)}</h1><p class="muted">${esc(intro)}</p>
      ${B[sec].map((it, i) => `<div class="card">${audio ? `<button class="btn small" data-a="${i}">▶ Play</button> ` : ''}<b>${i + 1}.</b> ${esc(it.q || `What does “${it.word}” mean?`)}
        ${it.options.map((o, k) => `<button class="opt" data-q="${it.id}" data-k="${k}">${esc(o)}</button>`).join('')}</div>`).join('')}
      <button class="btn primary" id="nx">Next</button>`);
    back(ctx, '← Stop test');
    ctx.view.querySelectorAll('.opt').forEach(b => (b.onclick = () => {
      ctx.view.querySelectorAll(`.opt[data-q="${b.dataset.q}"]`).forEach(x => x.classList.toggle('on', x === b));
      answers[b.dataset.q] = +b.dataset.k;
    }));
    if (audio) ctx.view.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => say(ctx, B[sec][+b.dataset.a].audio)));
    $('nx').onclick = res;
  });
  view(ctx, `<div class="eyebrow">Level check</div><h1>Find where to start</h1>
    <div class="card"><p style="margin-top:0">About 12 minutes in two parts.</p><ul class="tick"><li>Your situation: 5 quick questions about your goal</li><li>The test: grammar, vocabulary, listening and 3 short speaking tasks</li></ul>
    <p class="muted small" style="margin-bottom:0">Then Ava recommends your start level, your goal level and your first steps. Skip a question if you do not know. The result is an estimate, not an official certificate.</p></div>
    <button class="btn primary big" id="go">Start the level check</button>`);
  back(ctx);
  await new Promise(r => ($('go').onclick = r));
  const sit = await lc.situationView(ctx);
  await mcq('grammar', 'Grammar', 'Choose the correct word.');
  await mcq('vocab', 'Vocabulary', 'Choose the meaning.');
  await mcq('listening', 'Listening', 'Press Play, listen, then choose.', true);
  const speakItems = B.speaking.filter(s => ['s1', 's2', 's4'].includes(s.id));   // s4 is a real work situation
  const samples = [];
  for (const s of speakItems) {
    drillShell(ctx, 'Level check  Speaking', 'Speak naturally. Pause for 2 or 3 seconds or press I am done when you finish.');
    $('q').textContent = s.prompt;
    await sayThen(ctx, s.prompt);
    if (!$('q')) return;
    $('done').hidden = false; $('done').onclick = () => ctx.finishListening?.();
    const r = await ctx.listenOnce({ status: $('s'), maxS: 90, pauseMs: 2500 });
    if (!r) return hub(ctx);
    const f = fluency(r.words || []);
    $('s').textContent = 'Checking…';
    let errs = null;
    try { const c = await checkAnswer(ctx.api(), ctx.S().checkModel, r.text, s.prompt); if (c.checked && f.words >= 20) errs = (c.mistakes.length / f.words) * 100; if (c.mistakes.length) st.addMistakes(null, c.mistakes); } catch {}
    samples.push({ wpm: f.wpm || (normWords(r.text).length / Math.max(1, r.speechMs / 60000)), errPer100: errs });
  }
  const sec = k => Object.fromEntries(B[k].filter(i => i.id in answers).map(i => [i.id, answers[i.id] === i.answer]));
  const levels = { Grammar: objectiveLevel(B.grammar, sec('grammar')), Vocabulary: objectiveLevel(B.vocab, sec('vocab')),
    Listening: objectiveLevel(B.listening, sec('listening')),
    Speaking: samples.length ? speakingLevel({ wpm: samples.reduce((a, s) => a + s.wpm, 0) / samples.length,
      errPer100: samples.some(s => s.errPer100 != null) ? samples.filter(s => s.errPer100 != null).reduce((a, s) => a + s.errPer100, 0) / samples.filter(s => s.errPer100 != null).length : null }) : null };
  const c = combineLevels(Object.values(levels));
  if (!c) { view(ctx, '<h1>Not enough answers</h1><p class="muted">Please answer more questions to get an estimate.</p>'); return back(ctx); }
  const measured = c.cefr, field = st.s.profile.field || '', sit2 = st.s.profile.situation || sit;
  view(ctx, '<div class="eyebrow">Level check</div><h1>Making your plan</h1><div class="card center muted">Ava is looking at your answers and your situation…</div>');
  let rec;
  try { rec = await lc.aiRecommend(ctx.api(), { levels, overall: measured, sit: sit2, field, model: ctx.S().checkModel || ctx.S().chatModel }); }
  catch { rec = lc.ruleRecommend({ levels, overall: measured, sit: sit2 }); }
  let applied = false;
  const pathId = path.PATH_FOR_SITUATION[sit2.goal] || 'daily';
  const apply = days => {
    if (applied) return; applied = true;
    setLevel(ctx, rec.start);
    const p = st.s.profile, G = { job: 'job', work: 'office', business: 'office', study: 'study', abroad: 'abroad', daily: 'daily' };
    p.goal = G[sit2.goal] || p.goal; p.goalMin = rec.minutes || p.goalMin; p.pace = rec.minutes >= 30 ? 'intensive' : rec.minutes >= 20 ? 'standard' : 'light';
    if (sit2.goal === 'job') p.jobGoal = 'interview';
    st.s.assessments.push({ at: new Date().toISOString(), kind: 'placement', result: { ...c, cefr: rec.start, measured, sections: levels, rec: { start: rec.start, target: rec.target, weeks: rec.weeks, steps: rec.steps.map(s => s.action) } } });
    if (pathId === 'daily') startPlan(st.s, Math.max(1, Math.round((days || 84) / 7)));   // only the everyday learner gets the daily course
    st.save();
  };
  const home = () => ctx.go('home');
  const open = a => ({ course: home, talk: () => ctx.go('talk'), mistakes: () => ctx.go('practice'), level: () => levelView(ctx, home), listen: () => listenView(ctx, home),
    interview: () => path.openPlan(ctx, 'interview', home), jdcv: () => path.jobSetup(ctx, { goal: 'interview', back: home }), work: () => workTalk(ctx, home) }[a] || home)();
  lc.recommendationView(ctx, { levels, measured, rec, onStart: apply, go: open, showPlan: days => (path.pathOf(pathId)?.field ? path.jobSetup(ctx, { goal: pathId, back: home, days }) : path.makePlan(ctx, pathId, { days, back: home })) });
}

// ---------------------------------------------------------------- IELTS speaking mock
async function ielts(ctx) {
  const I = ctx.DATA.ielts, k = Math.floor(Math.random() * I.part2.length);
  view(ctx, `<div class="eyebrow">IELTS<span class="sep"></span>About 12 minutes</div><h1>Speaking mock test</h1><p class="lead">The same three parts as the real test. You get a band estimate at the end.</p>
    <div class="list"><div class="li"><span class="ic stepn">1</span><span class="grow"><b>Short questions</b><span class="muted small">4 questions about you and your life</span></span></div>
      <div class="li"><span class="ic stepn">2</span><span class="grow"><b>Long turn</b><span class="muted small">1 minute to prepare, then up to 2 minutes to talk</span></span></div>
      <div class="li"><span class="ic stepn">3</span><span class="grow"><b>Discussion</b><span class="muted small">3 deeper questions on the same topic</span></span></div></div>
    <p class="muted small" style="margin:14px 4px">A practice estimate, not an official IELTS result. Pronunciation is not scored. All questions are original.</p>
    <button class="btn primary big" id="go">Start the test</button>`);
  back(ctx);
  await new Promise(r => ($('go').onclick = r));
  const all = [];
  const ask = async (label, q, opts) => {
    drillShell(ctx, label, 'Answer naturally. Pause or press “I\'m done” when you finish.');
    $('q').textContent = q;
    await sayThen(ctx, q);
    if (!$('q')) throw new Error('stopped');
    $('done').hidden = false; $('done').onclick = () => ctx.finishListening?.();
    const r = await ctx.listenOnce({ status: $('s'), ...opts });
    if (!r) throw new Error('stopped');
    all.push({ q, ...r });
  };
  try {
    for (const q of I.part1[k % I.part1.length]) await ask('Part 1', q, { maxS: 45, pauseMs: 2000 });
    const p2 = I.part2[k];
    view(ctx, `<p class="muted">Part 2 · prepare</p><div class="card"><div class="big">${esc(p2.cue)}</div><p class="small">You should say:</p><ul>${p2.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div class="timer" id="t">1:00</div><p class="muted center small">Think and make notes. You will speak for up to 2 minutes.</p><button class="btn" id="sk">I'm ready</button>`);
    await sayThen(ctx, 'You have one minute to prepare.');
    if (!$('q')) return;   // the learner left this screen
    if (!$('t')) throw new Error('stopped');
    await new Promise(res => { const t0 = performance.now(); const iv = setInterval(() => { const left = 60 - (performance.now() - t0) / 1000; if (!$('t')) { clearInterval(iv); return res(); } $('t').textContent = `0:${String(Math.max(0, Math.floor(left))).padStart(2, '0')}`; if (left <= 0) { clearInterval(iv); res(); } }, 250); $('sk').onclick = () => { clearInterval(iv); res(); }; });
    await ask('Part 2', p2.cue + ', please start speaking now.', { maxS: 125, pauseMs: 4000 });
    for (const q of I.part3[k]) await ask('Part 3', q, { maxS: 75, pauseMs: 2500 });
  } catch { return hub(ctx); }
  view(ctx, '<h1>Scoring…</h1><p class="muted">The examiner model is reading your answers.</p>');
  const words = all.flatMap(a => a.words || []);
  const f = fluency(words);
  const starts = all.map(a => a.startS).filter(x => x != null);
  const note = `${Math.round(f.wpm)} words a minute, ${f.longPauses} pauses over 2 seconds, ${f.fillersPerMin.toFixed(1)} fillers a minute, average start ${starts.length ? (starts.reduce((a, b) => a + b, 0) / starts.length).toFixed(1) : '?'} seconds`;
  const transcript = all.map(a => `Q: ${a.q}\nA: ${a.text}`).join('\n');
  try {
    const r = await scoreIelts(ctx.api(), ctx.S().checkModel, all.map(a => a.text).join(' '), note);
    ctx.store.s.assessments.push({ at: new Date().toISOString(), kind: 'ielts', result: r }); ctx.store.save();
    const name = { fluency_coherence: 'Fluency and coherence', lexical_resource: 'Vocabulary (lexical resource)', grammar_range_accuracy: 'Grammar range and accuracy' };
    view(ctx, `<h1>Estimated band: ${r.estimate ?? '—'}</h1><p class="muted">Likely range ${r.range ? r.range.join('–') : '—'} · Practice estimate only, not an official IELTS result. Not yet checked against human-rated answers, so treat it as rough.</p>
      ${Object.entries(r.criteria).map(([k2, c]) => `<div class="card"><div class="row"><b class="grow">${esc(name[k2])}</b><span class="stat" style="font-size:22px">${c.band ?? '—'}</span></div><p class="small">${esc(c.reason)}</p>${c.quotes.map(q => `<p class="small muted">“${esc(q)}”</p>`).join('')}</div>`).join('')}
      <div class="card"><b>Pronunciation</b><p class="small muted">${esc(r.pronunciation)}</p></div>
      <div class="card"><b>Measured by the app</b><p class="small">${esc(note)}</p></div>
      ${r.tips.length ? `<div class="card"><b>Next steps</b>${r.tips.map(t => `<p class="small">• ${esc(t)}</p>`).join('')}</div>` : ''}
      <details class="card"><summary>Your answers</summary><pre class="small" style="white-space:pre-wrap">${esc(transcript)}</pre></details>
      <button class="btn primary" id="h">Done</button>`);
    $('h').onclick = () => hub(ctx);
  } catch (e) { view(ctx, `<h1>Could not score</h1><p>${esc(e.message)}</p>`); back(ctx); }
}

// ---------------------------------------------------------------- progress extras
export function progressExtra(ctx, el) {
  const st = ctx.store, w = st.weekly();
  const delta = (a, b, unit = '', better = 'up') => {
    if (a == null || b == null || !b) return '';
    const d = a - b; if (Math.abs(d) < 0.05) return '';
    const good = better === 'up' ? d > 0 : d < 0;
    return ` <span class="${good ? 'good' : 'bad'} small">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(unit ? 0 : 1)}${unit}</span>`;
  };
  const tw = w.thisWeek, lw = w.lastWeek;
  const catsT = Object.entries(tw.cats).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const level = [...st.s.assessments].reverse().find(a => a.kind === 'placement' || a.kind === 'levelup');
  const ie = [...st.s.assessments].reverse().find(a => a.kind === 'ielts');
  const days = [...new Set(st.s.benchmarks.map(b => b.day))].sort((a, b) => a - b);
  const avg = (d, k) => { const v = st.s.benchmarks.filter(b => b.day === d).map(b => b.metrics[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const ratings = st.s.ratings.slice(-10);
  const H = (t, right = '') => `<div class="row"><h2 class="h2 grow" style="margin:0">${t}</h2>${right}</div>`;
  const line = (l, v, d = '') => `<div class="kvrow"><span class="grow">${l}</span><b>${v}</b>${d}</div>`;
  el.innerHTML = `<section class="card">${H('This week', '<span class="muted small">Last week in brackets</span>')}
      <div class="kvlist">${line('Minutes spoken', `${tw.min.toFixed(0)} <span class="muted">(${lw.min.toFixed(0)})</span>`, delta(tw.min, lw.min, ''))}
      ${line('Answers', `${tw.answers} <span class="muted">(${lw.answers || 0})</span>`)}
      ${line('Words a minute', `${tw.wpm ? Math.round(tw.wpm) : 0} <span class="muted">(${lw.wpm ? Math.round(lw.wpm) : 0})</span>`, delta(tw.wpm, lw.wpm, '', 'up'))}
      ${catsT.map(([c, n]) => line(esc((ctx.DATA.RULES[c] || ctx.DATA.RULES.other).title), `${n} <span class="muted">(${lw.cats[c] || 0})</span>`)).join('')}</div>
      <p class="muted small" style="margin-bottom:0">You improve when the same kinds of mistakes come less often while you keep speaking.</p></section>
    ${level || ie ? `<section class="card">${H('Level check', level ? `<span class="pill">${esc(level.result.cefr)}</span>` : '')}
      ${level ? `<p class="muted small" style="margin-bottom:0">Estimate from your level check on ${esc(level.at.slice(0, 10))}. Range ${esc(level.result.low)} to ${esc(level.result.high)}.</p>` : ''}
      ${ie ? `<div class="kvlist">${line('IELTS speaking estimate', ie.result.estimate ?? 0)}</div>` : ''}</section>` : ''}
    <section class="card">${H('Benchmark')}${days.length ? `<div class="tblwrap"><table class="tbl"><tr><th></th>${days.map(d => `<th>Day ${d}</th>`).join('')}</tr>
      ${[['wpm', 'Words a minute'], ['longPauses', 'Long pauses'], ['fillersPerMin', 'Fillers a minute'], ['startS', 'Seconds to start'], ['longestRunS', 'Longest run in seconds'], ['errPer100', 'Errors in 100 words']]
        .map(([k, n]) => `<tr><td>${n}</td>${days.map(d => { const v = avg(d, k); return `<td>${v == null ? '0' : v.toFixed(1)}</td>`; }).join('')}</tr>`).join('')}</table></div>`
      : '<p class="muted small" style="margin-bottom:0">Not recorded yet. Do the first benchmark in Practice.</p>'}</section>
    <section class="card">${H('Confidence')}${ratings.length ? `<div class="kvlist">${ratings.map(r => line(`${esc(r.at.slice(5, 10))} ${esc(r.moment)}`, `${r.confident} of 5`)).join('')}</div>` : '<p class="muted small" style="margin-bottom:0">You rate how confident you feel after each talk.</p>'}</section>`;
}

// Random topic: a topic that fits the learner (from their plans, work or everyday life), never one used lately
const RANDOM_FROM = [['mine', 'From my plans'], ['work', 'Work'], ['everyday', 'Everyday'], ['any', 'Any topic']];
export function randomPool(ctx, from) {
  const st = ctx.store, withQ = t => t && t.title && (t.q || t.opener);
  const fromRm = rm => rm.stages.flatMap(stg => rmap.stageTopics(st, rm, stg).filter(withQ).map(t => ({ icon: rm.icon || '💼', group: rm.title, title: t.title, q: t.q || t.opener })));
  const work = () => [...fromRm(rmap.builtIn('pro')), ...TOPICS.filter(t => /work/i.test(t.group))];
  const every = () => TOPICS.filter(t => !/work/i.test(t.group));
  if (from === 'mine') { const p = path.myPlans(ctx).filter(x => x.rm).flatMap(x => fromRm(x.rm)); return p.length ? p : work(); }
  if (from === 'work') return work();
  if (from === 'everyday') return every();
  return [...work(), ...every()];
}
export function pickRandom(pool, recent = [], not = '') {
  const fresh = pool.filter(t => t.title !== not && !recent.includes(t.title));
  const use = fresh.length ? fresh : pool.filter(t => t.title !== not);
  return use[Math.floor(Math.random() * use.length)] || pool[0];
}
export function randomView(ctx, back, from) {
  const st = ctx.store, s = st.s;
  from = from || s.settings.randomFrom || (path.myPlans(ctx).some(x => x.rm) ? 'mine' : 'work');
  let t = pickRandom(randomPool(ctx, from), s.recentTopics || []);
  const draw = () => {
    view(ctx, `<button class="back" id="bk">‹ Back</button><h1>Random topic</h1><p class="lead">Ava picks a topic for you. Talk about it or ask for another one.</p>
      <div class="chips wrap" id="rf">${RANDOM_FROM.map(([k, l]) => `<button data-k="${k}" class="${k === from ? 'on' : ''}">${l}</button>`).join('')}</div>
      <section class="card topiccard hero2card" style="margin-top:14px"><div class="eyebrow">${esc(t.group)}</div><h2 class="h2">${esc(t.title)}</h2>
        <p class="muted">${esc(t.q)}</p>
        <button class="btn primary big" id="rgo">Talk about this</button><button class="btn" id="rnext" style="margin-top:10px">Another topic</button></section>
      <p class="muted small center">Ava will not repeat the topics you talked about lately.</p>`);
    $('bk').onclick = back;
    ctx.view.querySelectorAll('#rf [data-k]').forEach(b => (b.onclick = () => { from = b.dataset.k; s.settings.randomFrom = from; st.save(); t = pickRandom(randomPool(ctx, from), s.recentTopics || []); draw(); }));
    $('rnext').onclick = () => { t = pickRandom(randomPool(ctx, from), s.recentTopics || [], t.title); draw(); };
    $('rgo').onclick = () => { s.recentTopics = [t.title, ...(s.recentTopics || []).filter(x => x !== t.title)].slice(0, 12); st.save(); ctx.talk({ topic: { icon: t.icon, group: t.group, title: t.title, q: t.q } }); };
  };
  draw();
}
