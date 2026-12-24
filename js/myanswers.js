// My answers: the learner talks about their real life (Urdu, English or mixed), Ava writes it in simple correct
// English at their level, and the learner says it sentence by sentence until it is theirs. The sentences join
// the phrase deck so they come back on spaced days. These are the answers they will give in a real interview.
import { escapeHtml as esc, safeTag, normWords } from './check.js';
import { today } from './store.js';
import { addPhrases, sayDrill, showMeaning } from './phrases.js';
import { LANGS, langOf, meanLang } from './langs.js';

export async function ownVersion(api, { question, said, level, job = '', model, lang = 'English', mean = 'Roman Urdu' }) {
  const L = lang || 'English';
  const j = await api.chatJson([
    { role: 'system', content: `You help a ${L} learner (first language Urdu, may know English) build their own answer about their real life. They spoke in Urdu, Roman Urdu, English, ${L} or a mix (a speech transcript). Write their answer to the question in simple, correct, natural spoken ${L} for level ${level}: 3 to 6 short sentences, at most 14 words each. Keep their real facts. Never invent jobs, years, places or skills they did not say; if a detail is missing, leave it out. Return JSON only: {"sentences":[{"text":"one ${L} sentence","meaning":"its meaning in simple ${mean}"}],"tip":"one short tip in simple English about how they can make the answer better next time, or empty"}` },
    { role: 'user', content: `Question: ${question}${job ? `\nThe learner's job: ${safeTag(job)}` : ''}\nWhat the learner said: <said>${safeTag(said)}</said>` }],
  { model, temperature: 0.3, maxTokens: 700 });
  const sentences = (j.sentences || []).map(x => ({ text: String(x?.text || x || '').trim(), meaning: String(x?.meaning || '').trim() }))
    .filter(x => normWords(x.text).length >= 2).slice(0, 6);
  if (!sentences.length) throw new Error('Could not write your answer right now. Please try again.');
  return { sentences, tip: String(j.tip || '') };
}
export function saveAnswer(s, { key, q, sentences, from = {} }) {
  const all = (s.myAnswers ||= {});
  all[key] = { q, sentences, at: today(), rm: from.rm || '', stage: from.stage || '', said: (all[key]?.said || 0) };
  const keys = Object.keys(all); if (keys.length > 60) delete all[keys.sort((a, b) => all[a].at.localeCompare(all[b].at))[0]];
}

// the screen after a lesson: answer the step's question about yourself
export function ownAnswerView(ctx, { key, question, example = '', from = {}, onDone, back }) {
  const st = ctx.store, code = langOf(st.s), en = code === 'en', lang = LANGS[code].name, ml = en ? 'Roman Urdu' : meanLang(st.s), mean = !en || showMeaning(st.level());
  const q = s => ctx.view.querySelector(s);
  let hasKey = true; try { ctx.api(); } catch { hasKey = false; }
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Your own answer</div><h1>${esc(question)}</h1>
    <p class="lead">${en ? 'Now answer about your real life. Speak in English, or mix in Urdu where you do not know the words. Ava writes it in simple correct English, then you practise saying it.' : `Now answer about your real life. Speak in ${esc(lang)}, English or Urdu. Ava writes it in simple correct ${esc(lang)} with its meaning in ${esc(ml)}, then you practise saying it.`}</p>
    ${example ? `<details class="card small"><summary class="muted">See the model answer again</summary><p>${esc(example)}</p></details>` : ''}
    ${hasKey ? `<button class="btn primary big" id="rec">🎙 Answer now</button><button class="btn ghost" id="typ">Type instead</button>
      <div id="tbx" hidden><textarea id="ta" rows="4" placeholder="${en ? 'Write in English, Urdu or both' : `Write in ${esc(lang)}, English or Urdu`}"></textarea><button class="btn" id="tsend">Make my answer</button></div>`
      : '<div class="card"><p class="small" style="margin:0">Add your free key in Me to get your own answer written for you. You can do this part later from Practice.</p></div>'}
    <p class="muted center" id="status"></p><div id="res"></div>
    <button class="btn ghost" id="later">${hasKey ? 'Do this later' : 'Continue'}</button>`;
  q('#bk').onclick = () => { ctx.stopListening?.(); back(); };
  q('#later').onclick = () => { ctx.stopListening?.(); onDone(false); };
  if (!hasKey) return;
  const make = async said => {
    if (!said || normWords(said).length < 4) { q('#status').textContent = 'Please say a little more about yourself and try again.'; return; }
    q('#status').textContent = 'Ava is writing your answer…';
    try {
      const r = await ownVersion(ctx.api(), { question, said, level: st.level(), job: st.s.profile.field || '', model: ctx.S().chatModel, lang, mean: ml });
      if (!q('#res')) return;
      q('#status').textContent = '';
      q('#res').innerHTML = `<div class="card passcard"><div class="lbl2">Your answer in ${esc(lang)}</div>${r.sentences.map(x => `<p>${esc(x.text)}${mean && x.meaning ? `<span class="muted small" style="display:block">${esc(x.meaning)}</span>` : ''}</p>`).join('')}
        ${r.tip ? `<p class="muted small">${esc(r.tip)}</p>` : ''}</div>
        <button class="btn primary" id="sayit">Say it sentence by sentence</button><button class="btn" id="redo">Answer again</button>`;
      q('#redo').onclick = () => ownAnswerView(ctx, { key, question, example, from, onDone, back });
      q('#sayit').onclick = () => {
        saveAnswer(st.s, { key, q: question, sentences: r.sentences, from });
        addPhrases(st.s, r.sentences, from); st.save();
        sayDrill(ctx, { eyebrow: 'Your own answer', title: 'Say your answer', intro: 'This is your answer. Say each sentence. It comes back on later days until you know it by heart.',
          items: r.sentences, meanings: mean, back: () => onDone(true),
          onDone: res => { const a = st.s.myAnswers[key]; if (a) a.said = (a.said || 0) + 1; st.save(); ctx.toast(`${res.filter(x => x.ok).length} of ${res.length} sentences said well. Saved in My answers`, 3500); onDone(true); } });
      };
    } catch (e) { if (q('#status')) q('#status').textContent = e.message; }
  };
  q('#rec').onclick = async () => {
    q('#rec').disabled = true;
    const t = await ctx.listenOnce({ status: q('#status'), pauseMs: 2500, maxS: 120 });
    if (!q('#rec')) return;
    q('#rec').disabled = false;
    if (t) make(t.text);
  };
  q('#typ').onclick = () => { q('#tbx').hidden = false; q('#ta').focus(); };
  q('#tsend').onclick = () => make(q('#ta').value.trim());
}

// every answer the learner built, to say again before an interview
export function myAnswersView(ctx, back) {
  const st = ctx.store, all = Object.entries(st.s.myAnswers || {}).sort((a, b) => b[1].at.localeCompare(a[1].at));
  const again = () => myAnswersView(ctx, back);
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>My answers</h1>
    <p class="lead">Your own answers about your life and work, in simple correct English. Say them again before an interview or a new job.</p>
    ${all.length ? `<div class="list">${all.map(([k, a], n) => `<button class="li" data-a="${n}"><span class="ic">🗣</span><span class="grow"><b>${esc(a.q)}</b><span class="muted small clamp">${esc(a.sentences.map(x => x.text).join(' '))}</span><span class="small">Said ${a.said || 0} time${a.said === 1 ? '' : 's'}</span></span><span class="chev">›</span></button>`).join('')}</div>`
      : '<div class="empty"><span class="ic">📄</span><b>No answers yet</b><p class="muted small">Finish the lesson of a Professional English step and answer its question about yourself. Your answers are kept here.</p></div>'}`;
  ctx.view.querySelector('#bk').onclick = back;
  ctx.view.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => {
    const [k, a] = all[+b.dataset.a];
    sayDrill(ctx, { eyebrow: 'My answers', title: a.q, items: a.sentences, meanings: showMeaning(st.level()), back: again,
      onDone: res => { a.said = (a.said || 0) + 1; st.save(); ctx.toast(`${res.filter(x => x.ok).length} of ${res.length} sentences said well`, 2500); again(); } });
  }));
  window.scrollTo(0, 0);
}
