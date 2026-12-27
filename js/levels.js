// The level path: from first words (A1) to polished professional English (C2).
// Every level says what you can do, what you learn next, and how to practise it.
// A level goes up only by passing a short spoken level-up test, graded by the AI examiner.
import { escapeHtml as esc } from './check.js';
import { dayOf } from './store.js';
import { levelPicker } from './program.js';
import { scheduleView } from './schedule.js';

const $ = id => document.getElementById(id);
export const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const sc = (id, title, role, goal, opener) => ({ id, icon: '🎯', title, role, goal, opener });

export const PATH = {
  A1: { title: 'Starter', can: 'Say hello and talk about yourself in short sentences',
    learn: ['Greet people and say your name job and city', 'Answer simple questions about your family and day', 'Use I am I have I like and I work', 'Ask what and where questions'],
    work: ['Introduce yourself to a new colleague', 'Say what your job is in one sentence'],
    ready: { min: 20, talks: 4 },
    tasks: ['Introduce yourself: your name, where you live and what you do.', 'Tell me about your family or the people you live with.', 'What do you do every morning? Tell me step by step.'],
    practise: [sc('L_A1a', 'Meet a new colleague', 'a friendly new colleague on the first day. Speak very simply and slowly. Ask the learner easy questions about name, city, job and family.', 'Introduce yourself in short clear sentences.', 'Hi! I am Sara. I am new here. What is your name?')] },
  A2: { title: 'Talker', can: 'Talk about your day and your work and ask simple questions',
    learn: ['Talk about the past with went did and was', 'Describe your job and a normal work day', 'Make plans with going to and will', 'Ask for help and say what you need'],
    work: ['Describe your daily tasks at work', 'Make a simple phone call or leave a message', 'Ask a colleague for help politely'],
    ready: { min: 40, talks: 6 },
    tasks: ['Describe a normal day at your work or studies.', 'Tell me about something you did last weekend.', 'What are your plans for next month? Why?'],
    practise: [sc('L_A2a', 'Your work day', 'a friendly colleague from another team. Ask simple questions about what the learner does in a normal work day and in the past week.', 'Describe your work and your week clearly.', 'Hi! I never asked. What do you do here every day?'),
      sc('L_A2b', 'A simple work call', 'a receptionist at another company. The learner calls to ask for a person or leave a message. Speak simply.', 'Make a short work call and leave a message.', 'Good morning, Bright Office, how can I help you?')] },
  B1: { title: 'Speaker', can: 'Keep a conversation going and tell a story with reasons',
    learn: ['Give your opinion with reasons and examples', 'Tell a story in order with linking words', 'Explain a problem and what you did', 'Keep talking when you do not know a word'],
    work: ['Give a short update in a team meeting', 'Explain a problem to your manager', 'Answer common interview questions'],
    ready: { min: 60, talks: 8 },
    tasks: ['Tell me about a problem you had at work or in your studies and how you solved it.', 'Do you think working from home is better than working in an office? Give reasons.', 'Describe your job or studies to someone who knows nothing about it.'],
    practise: [sc('L_B1a', 'Weekly team update', 'the learner\'s team lead in a weekly meeting. Ask for an update, one problem and the next steps. Ask follow up questions.', 'Give a clear update with a problem and next steps.', 'Okay, your turn. What did you work on this week?'),
      sc('L_B1b', 'Explain a problem', 'the learner\'s manager. The learner must explain a problem that happened and what they did. Ask why and what next.', 'Explain a problem clearly with reasons.', 'You wanted to talk to me? What happened?')] },
  B2: { title: 'Professional', can: 'Handle meetings, interviews and clients without freezing',
    learn: ['Speak fluently for two minutes on a work topic', 'Compare options and explain advantages and disadvantages', 'Disagree politely and negotiate', 'Use professional vocabulary for your field'],
    work: ['Pass a job interview with clear examples', 'Lead part of a meeting and handle questions', 'Deal with an unhappy client calmly', 'Negotiate a deadline or a price'],
    ready: { min: 90, talks: 10 },
    tasks: ['Tell me about your biggest achievement at work and what you learned from it.', 'Your team must choose between a cheaper solution and a better but slower one. Which would you choose and why?', 'A client says your work is late and they are unhappy. Talk to them now.'],
    practise: [sc('L_B2a', 'Negotiate a deadline', 'a demanding client who wants work earlier than planned. Push back twice, then agree if the learner gives good reasons and an alternative.', 'Negotiate politely and reach an agreement.', 'I need this finished by Friday, not next month. Can you do it?'),
      sc('L_B2b', 'Behaviour interview', 'a senior interviewer. Ask behaviour questions (conflict, failure, success) one at a time and ask for specific examples and results.', 'Answer with the STAR method and real examples.', 'Tell me about a time you disagreed with your manager.')] },
  C1: { title: 'Expert', can: 'Present, persuade and debate clearly and naturally',
    learn: ['Present an idea with a clear structure', 'Persuade with evidence and handle objections', 'Use idioms and natural phrases correctly', 'Change your tone for formal and informal situations'],
    work: ['Present to senior managers', 'Lead a meeting and manage different opinions', 'Give difficult feedback diplomatically', 'Speak about strategy and results'],
    ready: { min: 120, talks: 12 },
    tasks: ['Present an idea that would improve your company or field. Explain why it matters and how to do it.', 'Some people say AI will replace many jobs in your field. Argue for or against.', 'Give feedback to a colleague whose work has not been good enough, kindly but clearly.'],
    practise: [sc('L_C1a', 'Pitch to the director', 'a busy director. Listen to the learner\'s proposal, challenge the cost, risk and timing with sharp questions, and decide at the end.', 'Persuade with structure and evidence.', 'You have three minutes. What do you want to propose?'),
      sc('L_C1b', 'Difficult feedback', 'a colleague whose work has had problems. Be a bit defensive at first. Respond well if the learner is clear, kind and specific.', 'Give hard feedback diplomatically.', 'You wanted to talk about my report?')] },
  C2: { title: 'Master', can: 'Speak like a confident native professional in any situation',
    learn: ['Speak precisely with rich vocabulary', 'Handle any question without preparation', 'Use humour and storytelling', 'Lead high stakes conversations'],
    work: ['Keynote talks and panels', 'High stakes negotiations', 'Coaching and leading others'],
    ready: { min: 150, talks: 15 },
    tasks: ['Tell me a story from your career that changed how you think. Make it engaging.', 'Explain a complex idea from your field so a ten year old understands it, then so an expert is impressed.', 'Answer this without preparing: what is the biggest mistake leaders make?'],
    practise: [sc('L_C2a', 'Panel discussion', 'a sharp panel moderator. Ask the learner difficult unprepared questions about their field and the future, and push back on vague answers.', 'Answer complex questions precisely and naturally.', 'Welcome to the panel. Let us start with a hard one. What is everyone in your field getting wrong?')] },
};

export function nextLevel(lv) { const i = LV.indexOf(lv); return i >= 0 && i < LV.length - 1 ? LV[i + 1] : null; }

// when the current level was reached (placement or a passed level-up test)
export function levelSince(s) {
  const a = [...(s.assessments || [])].reverse().find(x => ['placement', 'levelup', 'manual'].includes(x.kind));
  return dayOf(a?.at || s.profile?.createdAt) || '2000-01-01';
}
// practice done since this level was reached, toward the recommended amount before the test
export function readiness(s, lv) {
  const next = nextLevel(lv); if (!next) return null;
  const since = levelSince(s), need = PATH[next].ready;
  const min = Object.entries(s.days || {}).filter(([d]) => d >= since).reduce((a, [, d]) => a + (d.speakS || 0), 0) / 60;
  const talks = (s.sessions || []).filter(x => dayOf(x.end || x.at) >= since).length;
  const pct = Math.round(100 * Math.min(1, (Math.min(1, min / need.min) + Math.min(1, talks / need.talks)) / 2));
  return { next, min: Math.floor(min), talks, need, pct, ready: pct >= 100 };
}

export async function gradeLevelTest(api, { target, current, tasks, answers, model }) {
  const j = await api.chatJson([
    { role: 'system', content: `You are a strict but fair CEFR speaking examiner. The learner is now ${current} and is trying to reach ${target}. They answered spoken tasks (speech transcripts, ignore punctuation and capital letters). Judge range of vocabulary, grammar accuracy, fluency and how long and organised the answers are, and how well they complete each task. Return JSON only: {"cefr":"A1|A2|B1|B2|C1|C2 overall","tasks":[{"cefr":"level","good":"one strength","fix":"the most important thing to improve"}],"strengths":["2 short points"],"next":["3 specific things to practise to reach ${target}"]}. Only give ${target} or higher if the answers really show it.` },
    { role: 'user', content: tasks.map((t, i) => `Task ${i + 1}: ${t}\nAnswer: <answer>${String(answers[i] || '').slice(0, 2500)}</answer>`).join('\n\n') }],
  { model, temperature: 0.1, maxTokens: 1200 });
  const cefr = LV.includes(j.cefr) ? j.cefr : current;
  return { cefr, passed: LV.indexOf(cefr) >= LV.indexOf(target),
    tasks: (j.tasks || []).map(t => ({ cefr: LV.includes(t.cefr) ? t.cefr : '', good: String(t.good || ''), fix: String(t.fix || '') })),
    strengths: (j.strengths || []).map(String).slice(0, 3), next: (j.next || []).map(String).slice(0, 4) };
}

// ---------------------------------------------------------------- screens
function view(ctx, html) { ctx.view.innerHTML = html; window.scrollTo(0, 0); }
const bullets = a => `<ul class="tick">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

export function levelView(ctx, backTo) {
  const st = ctx.store, lv = st.level(), P = PATH[lv] || PATH.B1, r = readiness(st.s, lv), N = r && PATH[r.next];
  const again = () => levelView(ctx, backTo);
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Your level path</div>
    <div class="row"><span class="lvbig">${lv}</span><div class="grow"><h1 style="margin:0">${esc(P.title)}</h1><p class="muted small" style="margin:2px 0 0">${esc(P.can)}</p></div></div>
    ${N ? `<section class="card hero2card"><div class="eyebrow">Next level</div><h2 class="h2">${r.next} ${esc(N.title)}</h2>
      <div class="lbl2">You will learn to</div>${bullets(N.learn)}
      <div class="lbl2">At work you will</div>${bullets(N.work)}
      <div class="lbl2">Ready for the test</div><div class="goalline"><div style="width:${r.pct}%"></div></div>
      <p class="muted small" style="margin:8px 0 0">${r.min} of ${r.need.min} minutes spoken and ${r.talks} of ${r.need.talks} talks since you reached ${lv}</p>
      <button class="btn primary big" id="test" style="margin-top:14px">Take the ${r.next} level-up test</button>
      <p class="muted small center" style="margin:8px 0 0">${r.ready ? 'You have practised enough. Good luck.' : 'You can try any time. Practising first helps you pass.'}</p></section>
    <div class="sect">Practise for ${r.next}</div><div class="list">${N.practise.map((x, i) => `<button class="li" data-p="${i}"><span class="ic">🎯</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.goal)}</span></span><span class="chev">›</span></button>`).join('')}</div>`
      : '<section class="card"><b>You reached the top level.</b><p class="muted small">Keep speaking every day to stay sharp.</p></section>'}
    <button class="btn primary" id="lvplan" style="margin-top:14px">Day by day plan to the next level</button>
    <div class="btnrow"><button class="btn" id="lcheck">Level check</button><button class="btn" id="manual">Set by hand</button></div>
    <div class="sect">All levels</div><div class="list">${LV.map(l => { const i = LV.indexOf(l), c = LV.indexOf(lv);
      return `<div class="li static ${i < c ? '' : i > c ? 'locked' : 'sel'}"><span class="ic stepn ${i < c ? 'ok' : ''}">${i < c ? '<span class="tickc">✓</span>' : l}</span><span class="grow"><b>${l} ${esc(PATH[l].title)}</b><span class="muted small">${esc(PATH[l].can)}</span></span></div>`; }).join('')}</div>`);
  $('bk').onclick = backTo;
  if ($('test')) $('test').onclick = () => testView(ctx, again);
  $('manual').onclick = () => levelPicker(ctx, again);
  $('lcheck').onclick = () => ctx.more.placement(ctx);
  $('lvplan').onclick = () => scheduleView(ctx, { back: again });
  ctx.view.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => ctx.talk({ scenario: { ...N.practise[+b.dataset.p], role: N.practise[+b.dataset.p].role + ` The learner is practising to reach level ${r.next}. Gently push them to use longer, richer answers.` } })));
}

async function testView(ctx, backTo) {
  const st = ctx.store, cur = st.level(), target = nextLevel(cur), T = PATH[target].tasks, answers = [];
  let i = 0;
  const step = () => {
    view(ctx, `<button class="back" id="bk">‹ Stop the test</button><div class="eyebrow">Level-up test ${target}<span class="sep"></span>Task ${i + 1} of ${T.length}</div>
      <div class="dots">${T.map((_, k) => `<span class="${k < i ? 'on' : k === i ? 'on' : ''}"></span>`).join('')}</div>
      <div class="card"><p class="lead" style="margin:0">${esc(T[i])}</p><button class="btn small" id="hq" style="margin-top:10px">🔊 Hear the task</button></div>
      <p class="muted small">Speak for about one minute. Long clear answers show your level best.</p>
      <button class="btn primary big" id="rec">🎙 Answer now</button><button class="btn ghost" id="typ">Type instead</button>
      <div id="tbx" hidden><textarea id="ta" rows="5" placeholder="Type your answer"></textarea><button class="btn" id="tsend">Next</button></div>
      <p class="muted center" id="status"></p>`);
    $('bk').onclick = () => { ctx.stopListening?.(); backTo(); };
    $('hq').onclick = () => { ctx.voice.stop(); ctx.voice.say(T[i]); };
    const done = text => {
      if (!text || text.split(/\s+/).length < 8) { $('status').textContent = 'Please say a little more and try again.'; return; }
      answers.push(text); i++;
      i < T.length ? step() : finish();
    };
    $('rec').onclick = async () => { $('rec').disabled = true; const t = await ctx.listenOnce({ status: $('status'), pauseMs: 3000, maxS: 150 }); if ($('rec')) $('rec').disabled = false; if (t) done(t.text); };
    $('typ').onclick = () => { $('tbx').hidden = false; $('ta').focus(); };
    $('tsend').onclick = () => done($('ta').value.trim());
  };
  const finish = async () => {
    view(ctx, `<div class="eyebrow">Level-up test ${target}</div><h1>Checking your answers</h1><div class="card center muted" id="res">The examiner is listening to your answers…</div>`);
    let r;
    try { r = await gradeLevelTest(ctx.api(), { target, current: cur, tasks: T, answers, model: ctx.S().checkModel || ctx.S().chatModel }); }
    catch (e) { if ($('res')) { $('res').innerHTML = `<p>${esc(e.message)}</p><button class="btn" id="again">Try checking again</button>`; $('again').onclick = finish; } return; }
    const s = st.s;
    (s.assessments ||= []).push({ kind: r.passed ? 'levelup' : 'leveltry', at: new Date().toISOString(), result: { cefr: r.passed ? target : cur, low: cur, high: r.cefr, from: cur, target } });
    st.save();
    if (r.passed) ctx.feat?.addXp?.(ctx, 100, 'levelup');
    view(ctx, `<div class="card center ${r.passed ? 'passcard' : 'failcard'}"><div style="font-size:44px">${r.passed ? '🏆' : '💪'}</div>
        <h1>${r.passed ? `You are now ${target} ${esc(PATH[target].title)}` : `Not ${target} yet`}</h1>
        <p class="muted">${r.passed ? esc(PATH[target].can) : `The examiner heard ${esc(r.cefr)}. Practise the points below and try again.`}</p></div>
      ${r.tasks.map((t, k) => `<div class="card"><div class="row"><b class="grow">Task ${k + 1}</b>${t.cefr ? `<span class="pill">${esc(t.cefr)}</span>` : ''}</div><p class="muted small">${esc(T[k])}</p>
        ${t.good ? `<div class="lbl2">Good</div><p class="small">${esc(t.good)}</p>` : ''}${t.fix ? `<div class="lbl2">Improve</div><p class="small">${esc(t.fix)}</p>` : ''}</div>`).join('')}
      ${r.next.length ? `<div class="card"><div class="lbl2">${r.passed ? 'Keep growing' : `To reach ${target}`}</div>${bullets(r.next)}</div>` : ''}
      <button class="btn primary" id="ok">${r.passed ? 'See my new level' : 'Back to my level path'}</button>`);
    $('ok').onclick = backTo;
  };
  step();
}

// the card on Progress
export function pathCard(store) {
  const lv = store.level(), P = PATH[lv] || PATH.B1, r = readiness(store.s, lv);
  return `<section class="card ladder" id="lvcard"><div class="row"><span class="lvbig sm">${lv}</span><div class="grow"><div class="eyebrow">Your level</div><b>${esc(P.title)}</b></div></div>
    <p class="muted small">${esc(P.can)}</p>
    ${r ? `<div class="lbl2">Ready for ${r.next} ${esc(PATH[r.next].title)}</div><div class="goalline"><div style="width:${r.pct}%"></div></div>` : ''}
    <button class="btn soft" id="lvopen" style="margin-top:12px">Open my level path</button></section>`;
}
