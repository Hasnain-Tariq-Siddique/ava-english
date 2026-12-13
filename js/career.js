// My job: the learner types any job title, picks a goal, and Ava writes practice topics for that job.
// The list has no limit: "More topics" asks for another batch that avoids what is already there.
// Tap a topic and the talk starts at once, with Ava playing the right person for that goal.
import { escapeHtml as esc, safeTag } from './check.js';
import { LANGS, langOf } from './langs.js';
import { packPlan } from './rolepacks.js';
import { fieldPicker, fieldScenarios } from './program.js';

const $ = id => document.getElementById(id);
const BATCH = 20, MAX_KEYS = 8, MAX_ITEMS = 1000;

export const GOALS = [
  { id: 'role', icon: '🧑‍💼', title: 'Professional English',
    focus: 'the whole job in English: introducing yourself and your role, explaining your work and technical ideas simply, stand ups and updates, problems and incidents, meetings, clients or stakeholders, disagreeing politely, and interviews for this role',
    role: (f, x) => `a colleague, manager or client who works with the learner as a ${f} (${x}). Talk about real work in this job, use its real words, and ask the learner to explain things clearly.` },
  { id: 'interview', icon: '💼', title: 'Job interview',
    focus: 'interview questions for this role: about yourself, experience, technical and role skills, situations and behaviour, salary, questions to the employer',
    role: (f, x) => `an experienced interviewer hiring for a ${f} role (${x}). Ask realistic interview questions one at a time, react to the answers, ask for real examples, numbers and reasons like a real interviewer.` },
  { id: 'daily', icon: '🗓', title: 'Daily work talk',
    focus: 'everyday conversations at work in this job: with the team, the manager, updates, problems, asking for help, small talk',
    role: (f, x) => `a colleague or manager who works with the learner as a ${f} (${x}). Talk the way people really talk at work in this job.` },
  { id: 'clients', icon: '🤝', title: 'Clients and customers',
    focus: 'talking with the people this job serves: clients, customers, patients, students or users, including difficult moments',
    role: (f, x) => `a client, customer or member of the public who deals with the learner as a ${f} (${x}). Be realistic, sometimes in a hurry or unhappy, and calm down when the learner handles it well.` },
  { id: 'meetings', icon: '📊', title: 'Meetings and presentations',
    focus: 'meetings, presenting work, explaining ideas, giving updates, answering questions from an audience',
    role: (f, x) => `a manager or audience member in a meeting where the learner, a ${f} (${x}), presents or explains. Ask follow up questions and push back politely once.` },
  { id: 'growth', icon: '🚀', title: 'Promotion and career',
    focus: 'career growth in this job: appraisals, asking for a raise or promotion, networking, talking about achievements and plans',
    role: (f, x) => `a senior person in ${f} (manager, recruiter or mentor) talking with the learner (${x}) about their career. Ask about results, plans and reasons.` },
];
export const EXPS = [
  { id: 'fresh', title: 'New to this job', text: 'a fresher or student with little experience' },
  { id: 'mid', title: 'Some experience', text: 'a person with a few years of experience' },
  { id: 'senior', title: 'Senior', text: 'a senior and experienced person' },
];
const goalOf = id => GOALS.find(g => g.id === id) || GOALS.find(g => g.id === 'interview');
const expOf = id => EXPS.find(e => e.id === id) || EXPS[1];

export function cacheKey(field, goal, exp, lang) { return [field.toLowerCase(), goal, exp, lang].join('|'); }

// one batch of new topics from the AI (pure apart from the api call, so it can be tested)
export async function makeTopics(api, { field, goal, exp, level, lang = 'English', avoid = [], n = BATCH, model }) {
  const g = goalOf(goal), x = expOf(exp);
  const j = await api.chatJson([
    { role: 'system', content: `You plan speaking practice topics for an adult learning spoken ${lang}. Return JSON only: {"topics":[{"title":"a short topic title, at most 6 words, no punctuation","q":"the first thing the other person says, one or two natural spoken sentences ending with a question","icon":"one emoji"}]} with exactly ${n} items. Every topic must be specific to this job and this goal, realistic, and different from every topic in the avoid list. Mix easy, medium and hard topics. Write the q in ${lang} that suits the learner level.` },
    { role: 'user', content: `Job title: <field>${safeTag(field)}</field>\nGoal: ${g.title}, which means ${g.focus}\nExperience: ${x.text}\nLearner level: ${level}\nAvoid: ${avoid.slice(-120).join('; ') || 'none'}` },
  ], { model, temperature: 0.9, maxTokens: 2600 });
  const seen = new Set(avoid.map(t => t.toLowerCase()));
  const out = [];
  for (const t of j.topics || []) {
    const title = String(t?.title || '').replace(/[.,;:!?"“”]/g, '').trim().slice(0, 60), q = String(t?.q || '').trim();
    if (!title || !q || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    out.push({ title, q, icon: String(t.icon || g.icon).slice(0, 4) });
  }
  if (!out.length) throw new Error('Could not make topics right now. Please try again.');
  return out;
}

// what Ava plays for one topic
export function topicScenario(t, field, goal, exp) {
  const g = goalOf(goal), x = expOf(exp);
  return { id: 'job_' + t.title.toLowerCase().replace(/\W+/g, '_').slice(0, 40), icon: t.icon || g.icon, title: t.title,
    role: `${g.role(field, x.text)} This talk is about: ${t.title}. Start with the opening line, stay on this topic, ask one question at a time and go deeper with each answer.`,
    goal: `${g.title}: ${t.title}`, opener: t.q, field };
}

function cache(st) { return (st.s.career ||= { keys: [], items: {} }); }
function saveItems(st, key, items) {
  const c = cache(st);
  c.items[key] = items.slice(0, MAX_ITEMS);
  c.keys = [key, ...c.keys.filter(k => k !== key)];
  for (const old of c.keys.slice(MAX_KEYS)) delete c.items[old];
  c.keys = c.keys.slice(0, MAX_KEYS);
  st.save();
}

export function careerView(ctx, backTo, opts = {}) {
  const st = ctx.store, p = st.s.profile, f = p.field;
  if (!f) return fieldPicker(ctx, () => (st.s.profile.field ? careerView(ctx, backTo, opts) : backTo()));
  const goal = p.jobGoal || 'interview', exp = p.jobExp || 'mid', lang = LANGS[langOf(st.s)].name;
  const key = cacheKey(f, goal, exp, lang);
  let items = cache(st).items[key] || [], query = opts.query || '', busy = false;
  if (!items.length) { const pk = packPlan(f, goal); if (pk) { items = pk.stages.flatMap(s => s.topics.map(t => ({ ...t, icon: '☁️' }))); saveItems(st, key, items); } }   // real interview questions at once
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><div class="eyebrow">My job</div>
    <div class="row"><h1 class="grow">${esc(f)}</h1><button class="btn small ghost" id="chg">Change</button></div>
    <p class="lead">Pick what you want to practise. Ava makes topics for your job and talks with you.</p>
    ${opts.plan ? `<button class="li solo hero2" id="plan"><span class="ic">🗺</span><span class="grow"><b>Your step by step plan</b><span class="muted small">${esc(goalOf(goal).title)} for ${esc(f)}: learn then practise then pass each check</span></span><span class="chev">›</span></button>` : ''}
    <div class="sect">Goal</div><div class="chips" id="goals">${GOALS.map(g => `<button data-g="${g.id}" class="${g.id === goal ? 'on' : ''}">${g.icon} ${esc(g.title)}</button>`).join('')}</div>
    <div class="sect">Experience</div><div class="chips" id="exps">${EXPS.map(e => `<button data-e="${e.id}" class="${e.id === exp ? 'on' : ''}">${esc(e.title)}</button>`).join('')}</div>
    <div class="sect">Topics</div><input id="q" type="search" placeholder="Search topics" value="${esc(query)}" autocomplete="off">
    <div class="row" style="margin-top:10px"><b class="grow" id="cnt"></b><button class="btn small" id="rand">🎲 Any topic</button></div>
    <div id="tl"></div>
    <button class="btn primary" id="more" style="margin-top:12px">More topics</button>
    <button class="li solo" id="kw" style="margin-top:16px"><span class="ic">🧠</span><span class="grow"><b>Key words for ${esc(f)}</b><span class="muted small">12 words with meaning and example</span></span><span class="chev">›</span></button>`;
  $('bk').onclick = backTo;
  $('chg').onclick = () => fieldPicker(ctx, () => careerView(ctx, backTo, opts));
  $('kw').onclick = () => opts.words?.();
  if ($('plan')) $('plan').onclick = () => opts.plan();
  ctx.view.querySelectorAll('[data-g]').forEach(b => (b.onclick = () => { p.jobGoal = b.dataset.g; st.save(); careerView(ctx, backTo, opts); }));
  ctx.view.querySelectorAll('[data-e]').forEach(b => (b.onclick = () => { p.jobExp = b.dataset.e; st.save(); careerView(ctx, backTo, opts); }));
  const start = t => ctx.talk({ scenario: topicScenario(t, f, goal, exp) });

  const render = () => {
    const tl = $('tl'); if (!tl) return;
    const q = query.toLowerCase();
    const shown = q ? items.filter(t => (t.title + ' ' + t.q).toLowerCase().includes(q)) : items;
    $('cnt').textContent = items.length ? (q ? `${shown.length} of ${items.length} topics` : `${items.length} topics`) : '';
    $('rand').hidden = !items.length;
    tl.innerHTML = shown.length ? `<div class="list">${shown.map((t, i) => `<button class="li" data-i="${i}"><span class="ic">${esc(t.icon)}</span><span class="grow"><b>${esc(t.title)}</b><span class="muted small clamp">${esc(t.q)}</span></span><span class="chev">›</span></button>`).join('')}</div>`
      : items.length ? `<div class="card center muted">No topic matches. Tap More topics.</div>` : '';
    tl.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => start(shown[+b.dataset.i])));
  };
  const more = async () => {
    if (busy) return; busy = true;
    const b = $('more'); b.disabled = true; b.textContent = items.length ? 'Making more topics…' : 'Making topics for your job…';
    if (!items.length) $('tl').innerHTML = `<div class="card center muted">Making topics for ${esc(f)}…</div>`;
    try {
      const add = await makeTopics(ctx.api(), { field: f, goal, exp, level: st.level(), lang, avoid: items.map(t => t.title), model: ctx.S().chatModel });
      items = [...items, ...add]; saveItems(st, key, items);
      if (!$('tl')) return;
      render(); if (items.length > add.length) ctx.toast(`${add.length} new topics added`);
    } catch (e) {
      if (!$('tl')) return;
      if (!items.length) {
        const ready = fieldScenarios(f);
        $('tl').innerHTML = `<div class="card"><p>${esc(e.message || 'Could not make topics right now.')}</p></div>
          <div class="sect">Ready role-plays</div><div class="list">${ready.map((x, i) => `<button class="li" data-r="${i}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.goal)}</span></span><span class="chev">›</span></button>`).join('')}</div>`;
        $('tl').querySelectorAll('[data-r]').forEach(r => (r.onclick = () => ctx.talk({ scenario: ready[+r.dataset.r] })));
      } else ctx.toast(e.message || 'Could not make more topics');
    } finally {
      busy = false;
      if ($('more')) { $('more').disabled = false; $('more').textContent = items.length ? 'More topics' : 'Try again'; }
    }
  };
  $('more').onclick = more;
  $('rand').onclick = () => items.length && start(items[Math.floor(Math.random() * items.length)]);
  $('q').oninput = e => { query = e.target.value.trim(); opts.query = query; render(); };
  render();
  if (!items.length) more();
  window.scrollTo(0, 0);
}
