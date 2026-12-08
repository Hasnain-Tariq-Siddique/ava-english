// Offline practice: no internet, no limits. The phone's own speech recognition listens, the phone's own voice
// speaks, and Ava asks topic questions with natural follow-ups. Every answer is saved; grammar corrections are
// checked automatically as soon as the phone is online again.
import { escapeHtml as esc, normWords } from './check.js';
import { plugin, isNative } from './native.js';
import { svg } from './icons.js';
import { TOPICS, randomTopic } from './topics.js';
import { checkAnswer } from './tutor.js';
import { LANGS } from './langs.js';

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false
  || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('offline'));

export function isNetworkError(e) {
  return e instanceof TypeError || /network|failed to fetch|load failed|internet/i.test(String(e?.message || e));
}

// ---------------------------------------------------------------- the offline coach (pure, unit-tested)
const REACT = {
  good: ['That sounds great!', 'Oh, nice!', 'I love that.', 'How lovely!', 'That\'s wonderful.'],
  bad: ['Oh, that sounds hard.', 'I\'m sorry to hear that.', 'That must be difficult.', 'Oh no.'],
  plain: ['I see.', 'Interesting!', 'Oh, really?', 'Okay, got it.', 'That makes sense.', 'Hmm, good point.'],
};
const FOLLOW = ['Why do you think that is?', 'Can you give me an example?', 'How did that make you feel?', 'What happened next?',
  'Tell me a bit more about that.', 'Has it always been like that for you?', 'What would you change about it?',
  'What do your friends or family think about it?', 'When was the last time that happened?', 'What did you learn from it?'];
const GOOD = /\b(love|like|enjoy|happy|great|good|fun|best|favourite|favorite|amazing|nice|beautiful|excited)\b/i;
const BAD = /\b(hate|sad|bad|difficult|hard|tired|stress|stressed|problem|worst|angry|sick|boring|worried)\b/i;

export class OfflineCoach {
  constructor(topic = null, rnd = Math.random) {
    this.rnd = rnd; this.topic = topic || TOPICS[Math.floor(rnd() * TOPICS.length)];
    this.asked = new Set(); this.turnsOnTopic = 0;
  }
  pick(list) { return list[Math.floor(this.rnd() * list.length)]; }
  opener(name, why = 'offline') { return `Hi ${name || 'there'}! ${why === 'nokey' ? 'Let us practise together.' : 'You are offline but we can still practise.'} Today's topic is ${this.topic.title.toLowerCase()}. ${this.topic.q}`; }
  newTopic() {
    this.topic = randomTopic(this.topic.title); this.asked.clear(); this.turnsOnTopic = 0;
    return `Let's talk about something new: ${this.topic.title.toLowerCase()}. ${this.topic.q}`;
  }
  reply(answer) {
    const n = normWords(answer).length;
    if (n < 4) return 'Can you say a little more? Try two or three sentences.';
    this.turnsOnTopic++;
    if (this.turnsOnTopic >= 4) return `${this.pick(REACT.plain)} ${this.newTopic()}`;
    const r = GOOD.test(answer) ? REACT.good : BAD.test(answer) ? REACT.bad : REACT.plain;
    const left = FOLLOW.filter(q => !this.asked.has(q));
    const q = this.pick(left.length ? left : FOLLOW); this.asked.add(q);
    return `${this.pick(r)} ${q}`;
  }
}

// ---------------------------------------------------------------- the phone's own speech recognition
const SR = () => (isNative ? plugin('SpeechRecognition') : null);
export async function nativeSttReady() {
  const sr = SR(); if (!sr) return false;
  try {
    if (!(await sr.available()).available) return false;
    const p = await sr.checkPermissions();
    if (p.speechRecognition !== 'granted') return (await sr.requestPermissions()).speechRecognition === 'granted';
    return true;
  } catch { return false; }
}

// one answer → text. onPartial(text) shows the words while they are spoken.
export function listenNative(tag = 'en-US', onPartial) {
  const sr = SR();
  return new Promise(async resolve => {
    let last = '', done = false, h1, h2;
    const finish = async () => { if (done) return; done = true; try { await h1?.remove(); await h2?.remove(); } catch {} resolve(last.trim()); };
    try {
      h1 = await sr.addListener('partialResults', d => { last = d.matches?.[0] || last; onPartial?.(last); });
      h2 = await sr.addListener('listeningState', d => { if (d.status === 'stopped') setTimeout(finish, 250); });
      const r = await sr.start({ language: tag, maxResults: 1, partialResults: true, popup: false });
      if (r?.matches?.[0]) { last = r.matches[0]; finish(); }
    } catch { finish(); }
  });
}
export function stopNative() { try { SR()?.stop(); } catch {} }

// ---------------------------------------------------------------- answers waiting for corrections
export function queueCheck(store, text, question) {
  (store.s.pending ||= []).push({ text, q: question, lang: store.lang, at: new Date().toISOString() });
  if (store.s.pending.length > 200) store.s.pending.splice(0, store.s.pending.length - 200);
  store.save();
}

let running = false;
export async function checkPending(ctx) {
  const st = ctx.store, list = st.s.pending || [];
  if (running || !list.length || isOffline()) return 0;
  try { ctx.api(); } catch { return 0; }   // no key yet: keep the answers for later
  running = true; let found = 0;
  try {
    while ((st.s.pending || []).length) {
      const it = st.s.pending[0];
      let r;
      try { r = await checkAnswer(ctx.api(), null, it.text, it.q, [], LANGS[it.lang]?.name || 'English'); }
      catch (e) { if (isNetworkError(e) || e?.status === 429) break; r = { mistakes: [] }; }
      if (r.mistakes.length) { st.addMistakes(null, r.mistakes.map(m => ({ ...m, lang: it.lang || 'en' }))); found += r.mistakes.length; }
      st.s.pending.shift(); st.save();
    }
  } finally { running = false; }
  if (found) ctx.toast(`${found} correction${found === 1 ? '' : 's'} from your offline practice are ready`, 6000, { label: 'Practise', fn: () => ctx.practiceCards() });
  return found;
}

// ---------------------------------------------------------------- offline call screen
export async function offlineTalk(ctx, opts = {}) {
  const { store, voice } = ctx;
  ctx.setTab('talk'); ctx.releaseMic?.();
  document.body.classList.add('incall');
  const coach = new OfflineCoach(opts.topic || null);
  const name = store.s.profile.name;
  const session = { id: 's' + Date.now().toString(36), startedAt: new Date().toISOString(), speakS: 0, answers: 0, mistakes: 0, lines: [], fixes: [],
    wpmSum: 0, wpmN: 0, scenario: null, sc: null, topic: coach.topic, lang: 'en', mode: 'offline' };
  ctx.view.innerHTML = `<div class="call">
    <div class="topbar"><span class="chip">${opts.why === 'nokey' ? 'Simple practice' : 'Offline practice'}</span><span class="grow"></span><button class="iconbtn" id="newt" aria-label="New topic">🎲</button></div>
    <div class="offnote">${opts.why === 'nokey' ? 'Simple practice without the AI. Add your free key in Me for real conversations and corrections.' : 'No internet needed. Corrections arrive when you are online again.'}</div>
    <div class="caps"><div class="cap-ava" id="capAva"></div><div class="cap-me" id="capMe"></div></div>
    <div class="stage"><button class="orb" id="orb" aria-label="Tap to answer">${svg('mic', 46)}</button>
      <div class="state" id="st">Starting</div><div class="hint" id="hint"></div></div>
    <div class="typebar" id="tb" hidden><input id="ti" placeholder="Type your answer" autocomplete="off" enterkeyhint="send"><button class="btn small primary" id="send">Send</button></div>
    <div class="callbar three">
      <button class="cb" id="rep"><span>🔁</span>Repeat<small>Hear again</small></button>
      <button class="cb" id="type"><span>⌨</span>Type<small>No mic</small></button>
      <button class="cb end" id="end"><span>✕</span>End<small>Save</small></button></div></div>`;
  const $ = id => document.getElementById(id);
  const orb = $('orb'), st = $('st'), hint = $('hint'), capAva = $('capAva'), capMe = $('capMe');
  let alive = true, state = 'idle', lastAva = '';
  const native = await nativeSttReady();
  const setState = (s, t, h = '') => { state = s; orb.className = 'orb ' + s; st.textContent = t; hint.textContent = h; };
  const persist = () => { if (session.answers) ctx.feat.saveSession(ctx, session); };
  const say = text => {
    lastAva = text; capAva.textContent = text; session.lines.push({ who: 'ava', text });
    voice.rate = ctx.S().rate; voice.stop(); setState('speaking', 'Ava is speaking', 'Tap the circle to answer now');
    voice.onIdle = () => { if (alive && state === 'speaking') listen(); };
    voice.say(text);
    if (!voice.synth) listen();
  };
  const answer = text => {
    text = String(text || '').trim();
    if (!text) { setState('idle', 'I didn\'t catch that', native ? 'Tap the circle and try again' : 'Type your answer below'); return; }
    capMe.textContent = `You: ${text}`;
    session.lines.push({ who: 'me', text }); session.answers++;
    session.speakS += Math.max(2, normWords(text).length / 2);   // about two words a second
    store.addTurn({ text, reply: '', speakS: Math.max(2, normWords(text).length / 2) });
    queueCheck(store, text, lastAva);
    ctx.addXp(3);
    persist();
    say(coach.reply(text));
  };
  async function listen() {
    if (!alive) return;
    if (!native) { setState('idle', 'Type your answer', 'Speech recognition needs the Android app'); $('tb').hidden = false; return; }
    setState('listening', 'Listening', 'Speak now. Ava waits until you stop');
    const text = await listenNative('en-US', p => { if (alive) { capMe.textContent = `You: ${p}`; setState('hearing', 'Hearing you'); } });
    if (alive) answer(text);
  }
  orb.onclick = () => { if (state === 'speaking') { voice.stop(); listen(); } else if (state === 'idle') listen(); };
  $('rep').onclick = () => lastAva && say(lastAva);
  $('type').onclick = () => { const tb = $('tb'); tb.hidden = !tb.hidden; if (!tb.hidden) $('ti').focus(); };
  const send = () => { const v = $('ti').value.trim(); if (!v) return; $('ti').value = ''; voice.stop(); stopNative(); answer(v); };
  $('send').onclick = send; $('ti').onkeydown = e => e.key === 'Enter' && send();
  $('newt').onclick = () => { stopNative(); session.topic = null; const line = coach.newTopic(); session.topic = coach.topic; say(line); };
  const cleanup = () => { if (!alive) return; alive = false; persist(); stopNative(); voice.stop(); voice.onIdle = null; document.body.classList.remove('incall'); };
  ctx.setCleanup(cleanup);
  $('end').onclick = () => { cleanup(); ctx.setCleanup(null); ctx.go('home'); };
  say(coach.opener(name, opts.why));
}

export function offlineBanner() {
  return isOffline() ? `<div class="card offbar"><b>You are offline</b><p class="muted small">Practise anyway. Ava asks, you answer, and corrections arrive when you are back online.</p></div>` : '';
}
