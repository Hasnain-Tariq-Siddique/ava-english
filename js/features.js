// Features added after comparing with leading speaking apps: hints, Urdu help, translation, custom role-plays,
// tutor memory, session reports + history, XP / levels / badges, pronunciation drill, native file save.
import { escapeHtml as esc, fluency, normWords, safeTag } from './check.js';
import { today } from './store.js';
import { plugin } from './native.js';

const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- AI helpers (short, cheap calls)
export async function hints(ctx, question, level) {
  const j = await ctx.api().chatJson([
    { role: 'system', content: 'You help an English learner (first language Urdu) answer a question out loud. Return JSON only: {"answers":["two short natural example answers at the learner\'s level, max 20 words each"],"phrases":["three useful phrases to start or build an answer"]}' },
    { role: 'user', content: `Learner level: ${level}. Question: ${question}` }], { model: ctx.S().chatModel, temperature: 0.6, maxTokens: 300 });
  return { answers: (j.answers || []).slice(0, 2).map(String), phrases: (j.phrases || []).slice(0, 3).map(String) };
}

export async function urduToEnglish(ctx, text) {
  const j = await ctx.api().chatJson([
    { role: 'system', content: 'Translate what the learner said (Urdu, Roman Urdu or mixed) into ONE natural, simple spoken English sentence they can repeat. Return JSON only: {"english":"..."}' },
    { role: 'user', content: `<said>${safeTag(text)}</said>` }], { model: ctx.S().chatModel, temperature: 0.2, maxTokens: 120 });
  return String(j.english || '').trim();
}

const trCache = new Map();
export async function toUrdu(ctx, text) {
  if (trCache.has(text)) return trCache.get(text);
  const j = await ctx.api().chatJson([
    { role: 'system', content: 'Translate the English text into simple Roman Urdu (Urdu written in English letters) and Urdu script. Return JSON only: {"roman":"...","urdu":"..."}' },
    { role: 'user', content: text }], { model: ctx.S().chatModel, temperature: 0.2, maxTokens: 250 });
  const r = { roman: String(j.roman || ''), urdu: String(j.urdu || '') };
  trCache.set(text, r);
  return r;
}

export async function makeScenario(ctx, description) {
  const j = await ctx.api().chatJson([
    { role: 'system', content: 'Turn the learner\'s description into an English speaking role-play. Return JSON only: {"title":"short title","icon":"one emoji","role":"who the AI plays, with attitude and what they want","goal":"what the learner should practise, one sentence","opener":"the AI character\'s first line, one or two sentences ending with a question"}' },
    { role: 'user', content: `<description>${safeTag(description)}</description>` }], { model: ctx.S().chatModel, temperature: 0.5, maxTokens: 300 });
  if (!j.role || !j.opener) throw new Error('Could not create the role-play. Try describing it differently.');
  return { id: 'custom_' + Date.now(), title: String(j.title || 'My role-play'), icon: String(j.icon || '🎬').slice(0, 4),
    role: String(j.role), goal: String(j.goal || 'Speak clearly and naturally.'), opener: String(j.opener), custom: true };
}

// the words a learner needs to talk about their own field (any profession or subject)
export async function fieldWords(ctx, field, level) {
  const j = await ctx.api().chatJson([
    { role: 'system', content: 'You build field vocabulary for an English speaking learner whose first language is Urdu. Return JSON only: {"words":[{"word":"a word or short phrase people really say at work in this field","meaning":"a short, simple English explanation (max 10 words)","example":"one short natural spoken sentence using it"}]} with exactly 12 items, most useful first, matched to the learner level.' },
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
  { id: 'roleplay', icon: '🎭', title: 'First role-play', test: s => s.sessions.some(x => x.scenario) },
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
  if (fresh.length) { ctx.store.save(); ctx.toast(`${fresh[0].icon} Badge earned: ${fresh[0].title}`, 3500); }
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
  return `<div class="card"><h2>Badges · ${Object.keys(got).length}/${BADGES.length}</h2><div class="badges">${BADGES.map(b =>
    `<div class="badge ${got[b.id] ? 'on' : ''}" title="${esc(b.title)}"><span>${b.icon}</span><small>${esc(b.title)}</small></div>`).join('')}</div></div>`;
}

// ---------------------------------------------------------------- session report + history
export function saveSession(ctx, session) {
  const s = ctx.store.s; s.sessions ||= [];
  const rec = { at: new Date().toISOString(), minutes: session.speakS / 60, answers: session.answers, mistakes: session.mistakes,
    scenario: session.scenario || null, mode: session.mode || null, lines: session.lines.slice(-80), fixes: session.fixes.slice(-30),
    wpm: session.wpmN ? session.wpmSum / session.wpmN : null };
  s.sessions.push(rec);
  if (s.sessions.length > 60) s.sessions.shift();
  ctx.store.save();
  return rec;
}

export function tipsFor(rec, rules) {
  const tips = [];
  if (rec.wpm && rec.wpm < 90) tips.push('Try longer answers: add a reason ("because…") and an example ("for example…").');
  if (rec.answers && rec.minutes * 60 / rec.answers < 6) tips.push('Your answers were short. Aim for 2–3 sentences each time.');
  const cats = {};
  for (const f of rec.fixes) cats[f.category] = (cats[f.category] || 0) + 1;
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
  if (top) tips.push(`Most common fix today: ${(rules[top[0]] || rules.other).title}. ${(rules[top[0]] || rules.other).rule}`);
  if (!tips.length) tips.push('Great flow today. Next time try a role-play or a strict-teacher session.');
  return tips;
}

export function reportView(ctx, rec, { onPractise, onHome }) {
  const rules = ctx.DATA.RULES;
  ctx.view.innerHTML = `<h1>Session report</h1><p class="muted">${esc(rec.at.slice(0, 16).replace('T', ' '))}${rec.scenario ? ' · ' + esc(rec.scenario) : ''}</p>
    <div class="grid2"><div class="card"><div class="muted small">You spoke</div><div class="stat">${rec.minutes.toFixed(1)} min</div></div>
      <div class="card"><div class="muted small">Answers</div><div class="stat">${rec.answers}</div></div>
      <div class="card"><div class="muted small">Speed</div><div class="stat">${rec.wpm ? Math.round(rec.wpm) : '—'}</div><div class="muted small">words/min</div></div>
      <div class="card"><div class="muted small">Corrections</div><div class="stat">${rec.fixes.length}</div></div></div>
    <div class="card"><h2>Tips for next time</h2>${tipsFor(rec, rules).map(t => `<p class="small">• ${esc(t)}</p>`).join('')}</div>
    ${rec.fixes.length ? `<div class="card"><h2>Your corrections</h2>${rec.fixes.map(f => `<p class="small"><span class="strike">${esc(f.original)}</span> → <span class="good">${esc(f.correct)}</span><br><span class="muted">${esc((rules[f.category] || rules.other).title)}</span></p>`).join('')}
      ${onPractise ? '<button class="btn primary" id="rp">Practise them now</button>' : ''}</div>` : ''}
    <details class="card"><summary>Full conversation</summary>${rec.lines.map(l => `<p class="small"><b>${l.who === 'me' ? 'You' : 'Ava'}:</b> ${esc(l.text)}</p>`).join('')}</details>
    <button class="btn" id="hm">Done</button>`;
  if (onPractise && $('rp')) $('rp').onclick = onPractise;
  $('hm').onclick = onHome;
  window.scrollTo(0, 0);
}

export function historyCard(ctx) {
  const ss = (ctx.store.s.sessions || []).slice().reverse().slice(0, 10);
  return `<div class="card"><h2>Past sessions</h2>${ss.length ? ss.map((x, i) => `<button class="task" data-sess="${i}"><span class="tick">${x.scenario ? '🎭' : '🎙'}</span><span class="grow">${esc(x.at.slice(0, 10))} · ${x.minutes.toFixed(1)} min · ${x.answers} answers<br><span class="muted small">${x.fixes.length} corrections${x.scenario ? ' · ' + esc(x.scenario) : ''}</span></span><span class="muted">›</span></button>`).join('') : '<p class="muted">No sessions yet.</p>'}</div>`;
}

export function bindHistory(ctx, el, back) {
  const ss = (ctx.store.s.sessions || []).slice().reverse().slice(0, 10);
  el.querySelectorAll('[data-sess]').forEach(b => (b.onclick = () => reportView(ctx, ss[+b.dataset.sess], { onHome: back })));
}

// ---------------------------------------------------------------- pronunciation drill (approximate)
export async function pronunciation(ctx, sets, back) {
  ctx.view.innerHTML = `<h1>Pronunciation</h1><p class="muted">Sounds Urdu speakers often mix up. Listen, then say the sentence. The check is whether the speech recogniser heard the intended words, approximate, no accent score.</p>
    ${sets.map((s, i) => `<button class="task" data-set="${i}"><span class="tick">🗣</span><span class="grow"><b>${esc(s.title)}</b><br><span class="muted small">${esc(s.tip)}</span></span><span class="muted">›</span></button>`).join('')}
    <button class="btn ghost" id="bk">← Back</button>`;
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
    $('n').textContent = `${i + 1} / ${set.items.length}`; $('q').textContent = it.say; $('r').textContent = '';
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
  if ($('q')) { $('q').textContent = `${hit}/${total} target words recognised`; $('s').textContent = ''; }
}

// ---------------------------------------------------------------- Android: save a file to Documents
export async function saveNativeFile(name, text) {
  const FS = plugin('Filesystem');
  if (!FS) throw new Error('file saving not available');
  await FS.writeFile({ path: name, data: text, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
}
