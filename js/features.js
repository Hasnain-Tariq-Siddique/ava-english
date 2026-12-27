// Features added after comparing with leading speaking apps: hints, meaning help, translation, custom role plays,
// tutor memory, session reports + history, XP / levels / badges, pronunciation drill, native file save.
import { escapeHtml as esc, fluency, normWords, safeTag } from './check.js';
import { meanLang } from './langs.js';
import { splitMeaning } from './tutor.js';
// an Ava line in another language: what she said, with its meaning under it
const avaLine = t => { const x = splitMeaning(t); return esc(x.say) + (x.mean ? `<span class="mean">${esc(x.mean)}</span>` : ''); };
import { celebrate } from './celebrate.js';
import { today } from './store.js';
import { plugin } from './native.js';

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- AI helpers (short, cheap calls)
export async function hints(ctx, question, level, lang = 'English') {
  const j = await ctx.api().chatJson([
    { role: 'system', content: `You help a learner of ${lang} (first language probably Urdu) answer a question out loud. Write the answers and phrases in ${lang}. Return JSON only: {"answers":["two short natural example answers at the learner's level, max 20 words each"],"phrases":["three useful phrases to start or build an answer"]}` },
    { role: 'user', content: `Learner level: ${level}. Question: ${question}` }], { model: ctx.S().chatModel, temperature: 0.6, maxTokens: 300 });
  return { answers: (Array.isArray(j.answers) ? j.answers : []).slice(0, 2).map(String), phrases: (Array.isArray(j.phrases) ? j.phrases : []).slice(0, 3).map(String) };
}

export async function urduToEnglish(ctx, text, lang = 'English') {
  const j = await ctx.api().chatJson([
    { role: 'system', content: `Translate what the learner said (Urdu, Roman Urdu, Hindi, English or mixed) into ONE natural, simple spoken ${lang} sentence they can repeat. Return JSON only: {"english":"<the ${lang} sentence>"}` },
    { role: 'user', content: `<said>${safeTag(text)}</said>` }], { model: ctx.S().chatModel, temperature: 0.2, maxTokens: 120 });
  return String(j.english || '').trim();
}

const trCache = new Map();
const MEANS = new Map();
export async function meaning(ctx, text, lang = 'English') {
  const en = lang === 'English', ml = meanLang(ctx.store.s), key = lang + '|' + ml + '|' + text;
  if (MEANS.has(key)) return MEANS.get(key);
  const j = await ctx.api().chatJson([
    { role: 'system', content: en ? 'Rewrite the English text in very simple English that a beginner understands: short sentences and the most common words. Return JSON only: {"english":"..."}'
      : `Translate the ${lang} text into simple ${ml}. Then list its important words (up to 8, skip very small words) with the meaning of each in ${ml}. Return JSON only: {"english":"the full meaning","words":[{"w":"word as written in the text","m":"its meaning"}]}` },
    { role: 'user', content: `<text>${safeTag(text)}</text>` }], { model: ctx.S().chatModel, temperature: 0.2, maxTokens: 300 });
  const r = { english: String(j.english || ''), words: (Array.isArray(j.words) ? j.words : []).map(x => ({ w: String(x?.w || ''), m: String(x?.m || '') })).filter(x => x.w && x.m).slice(0, 8) };
  if (r.english) { if (MEANS.size > 200) MEANS.clear(); MEANS.set(key, r); }
  return r;
}
// word by word meanings as small pairs
export const wordsHtml = (words, esc) => (words?.length ? `<div class="wmean">${words.map(x => `<span><b>${esc(x.w)}</b>${esc(x.m)}</span>`).join('')}</div>` : '');

export async function makeScenario(ctx, description) {
  const j = await ctx.api().chatJson([
    { role: 'system', content: 'Turn the learner\'s description into an English speaking role-play. Return JSON only: {"title":"short title","icon":"one emoji","role":"who the AI plays, with attitude and what they want","goal":"what the learner should practise, one sentence","opener":"the AI character\'s first line, one or two sentences ending with a question","tasks":["exactly 3 short things the learner should do in this talk"],"phrases":["4 short useful phrases the learner can say"]}' },
    { role: 'user', content: `<description>${safeTag(description)}</description>` }], { model: ctx.S().chatModel, temperature: 0.5, maxTokens: 300 });
  if (!j.role || !j.opener) throw new Error('Could not create the role play. Try describing it differently.');
  return { id: 'custom_' + Date.now(), title: String(j.title || 'My role play'), icon: String(j.icon || '🎬').slice(0, 4),
    role: String(j.role), goal: String(j.goal || 'Speak clearly and naturally.'), opener: String(j.opener), custom: true,
    tasks: (Array.isArray(j.tasks) ? j.tasks : []).map(String).filter(Boolean).slice(0, 3), phrases: (Array.isArray(j.phrases) ? j.phrases : []).map(String).filter(Boolean).slice(0, 4) };
}

// after a role play: which of the tasks the learner really did, and two lines said better
export async function goalCheck(ctx, rec) {
  const tasks = rec.sc?.tasks || [];
  const talk = (rec.lines || []).slice(-40).map(l => `${l.who === 'me' ? 'Learner' : 'Other person'}: ${splitMeaning(l.text).say}`).join('\n');
  const j = await ctx.api().chatJson([
    { role: 'system', content: `You check a speaking role play. Decide for each task if the learner really did it in the conversation (true or false); be fair, not strict about grammar. Return JSON only: {"done":[true or false for each task, in order],"good":"one short sentence in simple English about what went well","better":[{"said":"a sentence the learner said","say":"a more natural way to say it"}] (0 to 2 items)}` },
    { role: 'user', content: `Role play: ${safeTag(rec.sc?.title || '')}\nTasks:\n${tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')}\nConversation:\n<talk>${safeTag(talk)}</talk>` }],
  { model: ctx.S().chatModel, temperature: 0.2, maxTokens: 500 });
  return { done: tasks.map((_, i) => !!(j.done || [])[i]), good: String(j.good || ''),
    better: (Array.isArray(j.better) ? j.better : []).map(x => ({ said: String(x?.said || ''), say: String(x?.say || '') })).filter(x => x.said && x.say).slice(0, 2) };
}

// the words a learner needs to talk about their own field (any profession or subject)
export async function fieldWords(ctx, field, level, lang = 'English') {
  const j = await ctx.api().chatJson([
    { role: 'system', content: `You build field vocabulary for a learner of spoken ${lang} whose first language is Urdu. Return JSON only: {"words":[{"word":"a ${lang} word or short phrase people really say at work in this field","meaning":"a short, simple English explanation (max 10 words)","example":"one short natural spoken ${lang} sentence using it"}]} with exactly 12 items, most useful first, matched to the learner level.` },
    { role: 'user', content: `Field: <field>${safeTag(field)}</field>. Learner level: ${level}.` }], { model: ctx.S().chatModel, temperature: 0.4, maxTokens: 1200 });
  const words = (j.words || []).filter(w => w && w.word).slice(0, 12).map(w => ({ word: String(w.word), meaning: String(w.meaning || w.ur || ''), example: String(w.example || '') }));
  if (words.length < 4) throw new Error('Could not prepare words right now. Please try again.');
  return words;
}

// ---------------------------------------------------------------- memory: a few facts carried across sessions
export async function updateMemory(ctx, transcriptLines) {
  if (transcriptLines.length < 2) return;
  const st = ctx.store, old = st.s.memory || [];
  try {
    const j = await ctx.api().chatJson([
      { role: 'system', content: 'From this conversation, keep a short list of useful personal facts about the learner (job, family, city, interests, plans, problems they mentioned) so a tutor can refer to them next time. Merge with the existing facts, drop duplicates and anything sensitive (health details, money, passwords, exact addresses). Max 12 facts, each under 12 words. Return JSON only: {"facts":["..."]}' },
      { role: 'user', content: `Existing facts: ${JSON.stringify(old)}\nConversation (learner lines):\n${transcriptLines.join('\n')}` }],
    { model: ctx.S().checkModel, temperature: 0.1, maxTokens: 400 });
    if (Array.isArray(j.facts)) { st.s.memory = j.facts.map(String).filter(Boolean).slice(0, 12); st.save(); }
  } catch { /* memory is optional */ }
}

export function memoryPrompt(ctx) {
  const m = ctx.store.s.memory || [];
  return m.length ? `Things you remember about the learner from earlier talks (mention one naturally when it fits, don't list them): ${m.join('; ')}.` : '';
}

// ---------------------------------------------------------------- XP, levels, badges
const LEVELS = ['Starter', 'Talker', 'Speaker', 'Storyteller', 'Communicator', 'Presenter', 'Fluent Friend', 'Pro Speaker'];
export const BADGES = [
  { id: 'first_talk', icon: '🎙', title: 'First conversation', test: s => s.sessions.length >= 1 },
  { id: 'ten_min', icon: '⏱', title: '10 minutes in a day', test: s => Object.values(s.days).some(d => d.speakS >= 600) },
  { id: 'goal_day', icon: '🎯', title: 'Daily goal reached', test: s => Object.values(s.days).some(d => d.speakS >= s.profile.goalMin * 60) },
  { id: 'streak3', icon: '🔥', title: '3-day streak', test: (s, st) => st.streak() >= 3 },
  { id: 'streak7', icon: '🌟', title: '7-day streak', test: (s, st) => st.streak() >= 7 },
  { id: 'streak30', icon: '🏆', title: '30-day streak', test: (s, st) => st.streak() >= 30 },
  { id: 'fixed10', icon: '✅', title: '10 mistakes fixed', test: s => s.mistakes.filter(m => m.fixed).length >= 10 },
  { id: 'lessons5', icon: '📘', title: '5 lessons completed', test: s => Object.values(s.lessons).filter(l => l.done).length >= 5 },
  { id: 'words25', icon: '🔤', title: '25 words used in speech', test: s => Object.values(s.vocab).filter(v => v.kind === 'word' && v.used > 0).length >= 25 },
  { id: 'roleplay', icon: '🎭', title: 'First role play', test: s => s.sessions.some(x => x.scenario) },
  { id: 'ielts', icon: '🎓', title: 'IELTS mock done', test: s => s.assessments.some(a => a.kind === 'ielts') },
  { id: 'placement', icon: '📊', title: 'Level tested', test: s => s.assessments.some(a => a.kind === 'placement') },
  { id: 'hour', icon: '💬', title: '60 minutes spoken in total', test: s => Object.values(s.days).reduce((a, d) => a + d.speakS, 0) >= 3600 },
];

export function addXp(ctx, n, why) {
  const s = ctx.store.s;
  s.xp = (s.xp || 0) + Math.round(n);
  s.badges ||= {};
  const before = levelOf(s.xp - Math.round(n)).index;
  ctx.store.save();
  const after = levelOf(s.xp).index;
  if (after > before) ctx.toast(`⬆ Level up: ${LEVELS[Math.min(after, LEVELS.length - 1)]}!`, 3500);
  checkBadges(ctx);
}

export function checkBadges(ctx) {
  const s = ctx.store.s; s.badges ||= {};
  const fresh = BADGES.filter(b => !s.badges[b.id] && b.test(s, ctx.store));
  for (const b of fresh) s.badges[b.id] = today();
  if (fresh.length) { ctx.store.save(); ctx.toast(`${fresh[0].icon} Badge earned: ${fresh[0].title}`, 3500); celebrate(); }
}

export function levelOf(xp) {
  const per = 300;
  const index = Math.floor(Math.max(0, xp) / per);
  return { index, name: LEVELS[Math.min(index, LEVELS.length - 1)] + (index >= LEVELS.length ? ` ${index - LEVELS.length + 2}` : ''),
    into: xp % per, per };
}

export function xpCard(ctx) {
  const xp = ctx.store.s.xp || 0, L = levelOf(xp);
  return `<div class="card"><div class="row"><div class="grow"><div class="muted small">Level ${L.index + 1}</div><b>${esc(L.name)}</b></div><div class="stat" style="font-size:22px">${xp} XP</div></div>
    <div class="hbar"><div style="width:${(L.into / L.per) * 100}%"></div></div><div class="muted small">${L.per - L.into} XP to the next level · speaking, practice and lessons earn XP</div></div>`;
}

export function badgesCard(ctx) {
  const got = ctx.store.s.badges || {};
  return `<div class="card"><h2>Badges ${Object.keys(got).length} of ${BADGES.length}</h2><div class="badges">${BADGES.map(b =>
    `<div class="badge ${got[b.id] ? 'on' : ''}" title="${esc(b.title)}"><span>${b.icon}</span><small>${esc(b.title)}</small></div>`).join('')}</div></div>`;
}

// ---------------------------------------------------------------- session report + history
// Saved after every answer, so a talk is never lost (closing the app, going back or a call ending all keep it).
export function saveSession(ctx, session) {
  const s = ctx.store.s; s.sessions ||= [];
  const rec = { id: session.id, at: session.startedAt || new Date().toISOString(), end: new Date().toISOString(),
    minutes: session.speakS / 60, answers: session.answers, mistakes: session.mistakes,
    scenario: session.scenario || null, sc: session.sc || null, topic: session.topic || null, lang: session.lang || 'en',
    mode: session.mode || null, lines: session.lines.slice(-120), fixes: session.fixes.slice(-40),
    ...(session.goal ? { goal: session.goal } : {}),   // a role play continued later keeps the tasks already done
    wpm: session.wpmN ? session.wpmSum / session.wpmN : null, wpmSum: session.wpmSum, wpmN: session.wpmN, speakS: session.speakS };
  const i = rec.id ? s.sessions.findIndex(x => x.id === rec.id) : -1;
  if (i >= 0) s.sessions.splice(i, 1);
  s.sessions.push(rec);
  if (s.sessions.length > 80) s.sessions.shift();
  ctx.store.save();
  return rec;
}

export function sessionTitle(x) { return x.scenario || (x.topic ? x.topic.title : 'Free talk'); }

export function tipsFor(rec, rules) {
  const tips = [];
  if (rec.wpm && rec.wpm < 90) tips.push('Try longer answers: add a reason ("because…") and an example ("for example…").');
  if (rec.answers && rec.minutes * 60 / rec.answers < 6) tips.push('Your answers were short. Aim for two or three sentences each time.');
  const cats = {};
  for (const f of rec.fixes) cats[f.category] = (cats[f.category] || 0) + 1;
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
  if (top) tips.push(`Most common fix today: ${(rules[top[0]] || rules.other).title}. ${(rules[top[0]] || rules.other).rule}`);
  if (!tips.length) tips.push('Great flow today. Next time try a role play or a strict-teacher session.');
  return tips;
}

// the role play goal: each task ticked or not, what went well, two lines said better
async function showGoal(ctx, rec) {
  const box = () => document.getElementById('goalb');
  const paint = g => {
    if (!box()) return;
    const n = g.done.filter(Boolean).length, tasks = rec.sc.tasks;
    box().innerHTML = `<div class="goalscore"><b>${n} of ${tasks.length}</b><span class="muted small">${n === tasks.length ? 'Goal reached. Well done' : n ? 'Good start. Try again to finish every task' : 'Try again and do each task'}</span></div>
      <ol class="tasks">${tasks.map((t, i) => `<li class="${g.done[i] ? 'ok' : 'no'}"><span class="tk" aria-label="${g.done[i] ? 'Done' : 'Not yet'}">${g.done[i] ? '✓' : ''}</span>${esc(t)}</li>`).join('')}</ol>
      ${g.good ? `<p class="small">${esc(g.good)}</p>` : ''}
      ${g.better.length ? `<div class="lbl2">Say it better</div>${g.better.map(b => `<p class="small"><span class="strike">${esc(b.said)}</span><br><span class="good">${esc(b.say)}</span></p>`).join('')}` : ''}`;
  };
  const old = rec.goal;
  if (old && old.n === rec.answers) return paint(old);   // nothing new was said since the last check
  if (!(rec.lines || []).some(l => l.who === 'me')) { box().innerHTML = '<p class="muted small">Say a few things in the role play and Ava checks your goal.</p>'; return; }
  try {
    const g = await goalCheck(ctx, rec);
    g.n = rec.answers; g.done = g.done.map((d, i) => d || !!old?.done?.[i]);   // a task done earlier in this talk stays done
    rec.goal = g; const s = (ctx.store.s.sessions || []).find(x => x.id === rec.id); if (s) s.goal = g; ctx.store.save();
    paint(g);
  } catch (e) { if (old) return paint(old); if (box()) box().innerHTML = `<p class="muted small">Could not check your goal right now. ${esc(e.message || '')}</p>`; }
}

export function reportView(ctx, rec, { onPractise, onHome, onAgain }) {
  const rules = ctx.DATA.RULES, tasks = rec.sc?.tasks || [];
  ctx.view.innerHTML = `<h1>${rec.scenario ? 'Role play report' : 'Session report'}</h1><p class="muted">${esc(when(rec.end || rec.at))}${rec.scenario ? '. ' + esc(rec.scenario) : ''}</p>
    ${tasks.length ? `<div class="card goalcard" id="goal"><h2>Your goal</h2><div id="goalb"><p class="muted small">Ava is checking what you did…</p></div></div>` : ''}
    <div class="grid2"><div class="card"><div class="muted small">You spoke</div><div class="stat">${rec.minutes >= 1 ? rec.minutes.toFixed(1) + ' min' : rec.minutes > 0 ? Math.max(1, Math.round(rec.minutes * 60)) + ' sec' : 'Typed'}</div></div>
      <div class="card"><div class="muted small">Answers</div><div class="stat">${rec.answers}</div></div>
      <div class="card"><div class="muted small">Speed</div>${rec.wpm ? `<div class="stat">${Math.round(rec.wpm)}</div><div class="muted small">words a minute</div>` : '<div class="stat">None</div><div class="muted small">Speak to see your speed</div>'}</div>
      <div class="card"><div class="muted small">Corrections</div><div class="stat">${rec.fixes.length}</div></div></div>
    <div class="card"><h2>Tips for next time</h2>${tipsFor(rec, rules).map(t => `<p class="small">${esc(t)}</p>`).join('')}</div>
    ${rec.fixes.length ? `<div class="card"><h2>Your corrections</h2>${rec.fixes.map(f => `<p class="small"><span class="strike">${esc(f.original)}</span>&nbsp; <span class="good">${esc(f.correct)}</span><br><span class="muted">${esc((rules[f.category] || rules.other).title)}</span></p>`).join('')}
      ${onPractise ? '<button class="btn primary" id="rp">Practise them now</button>' : ''}</div>` : ''}
    <details class="card"><summary>Full conversation</summary>${rec.lines.map(l => `<p class="small"><b>${l.who === 'me' ? 'You' : 'Ava'}:</b> ${l.who === 'me' ? esc(l.text) : avaLine(l.text)}</p>`).join('')}</details>
    ${onAgain ? '<button class="btn primary" id="again">Try this role play again</button>' : ''}<button class="btn" id="hm">Done</button>`;
  if (onAgain) $('again').onclick = onAgain;
  if (tasks.length) showGoal(ctx, rec);
  if (onPractise && $('rp')) $('rp').onclick = onPractise;
  $('hm').onclick = onHome;
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- conversation history: every talk, word for word
const when = at => {
  const d = new Date(at), t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
  const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === t.toDateString()) return `Today ${hm}`;
  if (d.toDateString() === y.toDateString()) return `Yesterday ${hm}`;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ` ${hm}`;
};
function convRow(x, i) {
  const first = (x.lines || []).find(l => l.who === 'me')?.text || '';
  const n = x.answers || 0;
  return `<button class="li" data-sess="${i}"><span class="ic">${x.scenario ? '🎭' : x.topic ? '💬' : '🎙'}</span><span class="grow">
    <b>${esc(sessionTitle(x))}</b><span class="muted small">${esc(when(x.end || x.at))} · ${n} answer${n === 1 ? '' : 's'}${x.lang && x.lang !== 'en' ? ' · ' + esc(x.lang.toUpperCase()) : ''}</span>
    ${first ? `<span class="small clamp">“${esc(first)}”</span>` : ''}</span><span class="chev">›</span></button>`;
}
const talked = ctx => (ctx.store.s.sessions || []).filter(x => x.answers > 0 && (x.lines || []).length).slice().reverse();

export function historyCard(ctx) {
  const ss = talked(ctx).slice(0, 3);
  return `<div class="sect">Past conversations</div>${ss.length ? `<div class="list">${ss.map(convRow).join('')}</div>
    <button class="btn ghost" id="allconv" style="margin-top:6px">See all conversations</button>` : '<div class="card muted small">Your talks are saved here, word for word.</div>'}`;
}

export function bindHistory(ctx, el, back) {
  const ss = talked(ctx).slice(0, 3);
  el.querySelectorAll('[data-sess]').forEach(b => (b.onclick = () => conversationView(ctx, ss[+b.dataset.sess], back)));
  el.querySelector('#allconv')?.addEventListener('click', () => conversations(ctx, back));
}

export function conversations(ctx, back) {
  const ss = talked(ctx);
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>Past conversations</h1>
    <p class="lead">Every talk is saved. Open one to read or continue it.</p>
    ${ss.length ? `<div class="list">${ss.map(convRow).join('')}</div>` : '<div class="empty"><span class="ic">💬</span><b>No conversations yet</b><p class="muted small">Every talk with Ava is saved here after each answer, so you can read it or continue later.</p><button class="btn primary" id="emptygo">Start a talk</button></div>'}`;
  window.scrollTo(0, 0);
  $('bk').onclick = back;
  if ($('emptygo')) $('emptygo').onclick = () => ctx.go('talk');
  ctx.view.querySelectorAll('[data-sess]').forEach(b => (b.onclick = () => conversationView(ctx, ss[+b.dataset.sess], () => conversations(ctx, back))));
}

export function conversationView(ctx, rec, back) {
  const rules = ctx.DATA.RULES || {};
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><div class="eyebrow">${esc(when(rec.end || rec.at))}</div><h1>${esc(sessionTitle(rec))}</h1>
    <p class="muted">${(+rec.minutes || 0) >= 0.1 ? `${(+rec.minutes).toFixed(1)} min spoken. ` : ''}${rec.answers} answer${rec.answers === 1 ? '' : 's'}. ${(rec.fixes || []).length} correction${(rec.fixes || []).length === 1 ? '' : 's'}</p>
    ${rec.goal && rec.sc?.tasks?.length ? `<div class="card"><div class="lbl2">Role play goal: ${rec.goal.done.filter(Boolean).length} of ${rec.sc.tasks.length}</div><ol class="tasks">${rec.sc.tasks.map((t, i) => `<li class="${rec.goal.done[i] ? 'ok' : 'no'}"><span class="tk">${rec.goal.done[i] ? '✓' : ''}</span>${esc(t)}</li>`).join('')}</ol></div>` : ''}
    <button class="btn primary" id="cont">Continue this conversation</button>
    <div class="card transcript">${(rec.lines || []).map(l => `<div class="msg ${l.who === 'me' ? 'me' : 'ava'}">${l.who === 'me' ? esc(l.text) : avaLine(l.text)}</div>`).join('')}</div>
    ${(rec.fixes || []).length ? `<div class="sect">Corrections</div><div class="card">${rec.fixes.map(f => `<p class="small"><span class="strike">${esc(f.original)}</span>&nbsp; <span class="good">${esc(f.correct)}</span><br><span class="muted">${esc(f.explanation || (rules[f.category] || rules.other || {}).title || '')}</span></p>`).join('')}</div>` : ''}
    <button class="btn ghost" id="del" style="color:var(--bad)">Delete this conversation</button>`;
  window.scrollTo(0, 0);
  $('bk').onclick = back;
  $('cont').onclick = () => ctx.talk({ resume: rec });
  $('del').onclick = () => {
    if (!confirm('Delete this conversation from your phone? This cannot be undone.')) return;
    const s = ctx.store.s; s.sessions = (s.sessions || []).filter(x => x !== rec); ctx.store.save(); ctx.toast('Conversation deleted'); back();
  };
}

// ---------------------------------------------------------------- pronunciation drill (approximate)
export async function pronunciation(ctx, sets, back) {
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>Pronunciation</h1><p class="muted">Sounds many learners mix up. Listen, then say the sentence. Ava checks if your words were heard correctly. It is a rough check, and your accent is not scored.</p>
    ${sets.map((s, i) => `<button class="task" data-set="${i}"><span class="tick">🗣</span><span class="grow"><b>${esc(s.title)}</b><br><span class="muted small">${esc(s.tip)}</span></span><span class="muted">›</span></button>`).join('')}
    `;
  $('bk').onclick = back;
  ctx.view.querySelectorAll('[data-set]').forEach(b => (b.onclick = () => runSet(ctx, sets[+b.dataset.set], back)));
}

async function runSet(ctx, set, back) {
  ctx.view.innerHTML = `<p class="muted">🗣 ${esc(set.title)}</p><div class="card"><p class="small">${esc(set.tip)}</p></div>
    <div class="card center"><div class="muted small" id="n"></div><div class="big" id="q"></div><button class="btn small" id="hear">🔊 Hear again</button>
    <div class="state" id="s"></div><div id="r" class="small" style="text-align:left"></div></div><button class="btn ghost" id="bk">← Stop</button>`;
  $('bk').onclick = () => { ctx.stopListening?.(); back(); };
  ctx.setCleanup(() => ctx.stopListening?.());
  let total = 0, hit = 0;
  for (let i = 0; i < set.items.length; i++) {
    const it = set.items[i];
    if (!$('q')) return;
    $('n').textContent = `${i + 1} of ${set.items.length}`; $('q').textContent = it.say; $('r').textContent = '';
    $('hear').onclick = () => { ctx.voice.stop(); ctx.voice.say(it.say); };
    await new Promise(res => { ctx.voice.stop(); ctx.voice.say(it.say); ctx.voice.onIdle = () => { ctx.voice.onIdle = null; res(); }; if (!ctx.voice.synth) res(); });
    if (!$('q')) return;
    const r = await ctx.listenOnce({ status: $('s'), maxS: 20, language: 'en' });
    if (!r || !$('q')) return;
    const said = new Set(normWords(r.text));
    const res = it.focus.map(w => ({ w, ok: said.has(w) }));
    total += res.length; hit += res.filter(x => x.ok).length;
    $('r').innerHTML = res.map(x => `<span class="${x.ok ? 'good' : 'bad'}">${x.ok ? '✓' : '✗'} ${esc(x.w)}</span>`).join(' &nbsp; ') + `<br>I heard: “${esc(r.text)}”`;
    await new Promise(r2 => setTimeout(r2, 1800));
  }
  ctx.store.addDrill('pronunciation', total ? Math.round((hit / total) * 100) : 0, { set: set.id });  // +XP via addDrill
  if ($('q')) { $('q').textContent = `${hit} of ${total} target words heard clearly`; $('s').textContent = ''; }
}

// ---------------------------------------------------------------- Android: save a file to Documents
export async function saveNativeFile(name, text) {
  const FS = plugin('Filesystem');
  if (!FS) throw new Error('file saving not available');
  await FS.writeFile({ path: name, data: text, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
}
