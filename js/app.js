import { escapeHtml as esc, fixWords, fluency, normWords, repeatMatches, stripFillers } from './check.js';
import { Groq } from './groq.js';
import { Mic } from './mic.js';
import { Store, addDays, today } from './store.js';
import { MODES, MockApi, checkAnswer, checkPractice, systemPrompt } from './tutor.js';
import { Voice, splitSentences } from './tts.js';
import * as more from './more.js';
import * as feat from './features.js';
import * as hw from './homework.js';
import * as ielts2 from './ielts2.js';
import { NativeVoice, checkUpdate, exitApp, installedBuild, isNative, onBack, openUpdate, setReminder } from './native.js';

let update = null;   // { installed, latest, available } once checked

async function checkForUpdate(force = false) {
  if (!isNative) return null;
  const last = +localStorage.getItem('et_upd_at') || 0;
  if (!force && Date.now() - last < 6 * 3600e3 && update) return update;
  try { update = await checkUpdate(); localStorage.setItem('et_upd_at', String(Date.now())); }
  catch { return null; }
  return update;
}

function updateBanner() {
  if (!update?.available) return '';
  return `<div class="card upd"><div class="row"><div class="grow"><b>⬆ New version available</b><div class="muted small">Build ${update.latest} (you have ${update.installed}). Your progress is kept — no need to uninstall.</div></div>
    <button class="btn small primary" data-upd>Update</button></div></div>`;
}

function bindUpdate(root) {
  root.querySelectorAll('[data-upd]').forEach(b => (b.onclick = () => {
    toast('Downloading… then tap the file and choose “Update”.', 6000);
    openUpdate();
  }));
}

const MOCK = new URLSearchParams(location.search).has('mock');
const store = new Store();
const voice = isNative ? new NativeVoice() : new Voice();
let currentTab = 'home';
const $view = document.getElementById('view');
const $tabs = document.getElementById('tabs');
let RULES = {}, QUICK = [], URDU = [];
let mic = null;
let cleanup = null;           // called when leaving a view
const STT_PROMPT = 'Umm, uh, so I go to office yesterday, and, er, he don\'t know. Like, I am thinking that...';

const api = () => (MOCK ? new MockApi() : new Groq(store.s.settings.apiKey));
const S = () => store.s.settings;

function toast(msg, ms = 2800) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}

function applyTheme() { document.documentElement.dataset.theme = S().theme; }

async function ensureMic() {
  if (MOCK) return null;
  if (mic) return mic;
  mic = new Mic({ pauseMs: S().pauseMs });
  try { await mic.open(); }
  catch (e) { mic = null; throw new Error(isNative ? 'Microphone not allowed. Open Android Settings → Apps → Ava English → Permissions → Microphone → Allow.' : 'Microphone blocked. Allow the microphone for this site in your browser settings, then try again.'); }
  return mic;
}

function go(tab) {
  currentTab = tab;
  cleanup?.(); cleanup = null;
  voice.stop();
  mic?.mute();
  [...$tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  ({ home, talk: () => more.talkStart(ctx), practice: () => more.hub(ctx), progress, settings }[tab] || home)();
  window.scrollTo(0, 0);
}

// One spoken answer → transcript. Shared by lessons, drills, placement, IELTS.
// Returns {text, words, speechMs, startS} or null (stopped / no speech).
function listenOnce({ status, pauseMs = 1300, maxS = 40, language, onStart } = {}) {
  return new Promise(async resolve => {
    if (MOCK) { await new Promise(r => setTimeout(r, 400)); const t = await api().transcribe(); return resolve({ ...t, speechMs: 3000, startS: 1.2 }); }
    try { await ensureMic(); } catch (e) { toast(e.message, 5000); return resolve(null); }
    voice.stop();
    if (status) status.textContent = 'Listening… speak now';
    mic.setPause(pauseMs); mic.setMax(maxS);
    const t0 = performance.now();
    let startS = null;
    mic.onStart = () => { startS = Math.max(0, (performance.now() - t0 - 180) / 1000); if (status) status.textContent = 'Hearing you… pause when you\'re done'; onStart?.(startS); };
    mic.onEnd = async r => {
      mic.onStart = mic.onEnd = null;
      if (status) status.textContent = 'Writing down…';
      try {
        const t = await api().transcribe(r.audio, { model: S().sttModel, prompt: STT_PROMPT, language });
        if (!t.text || t.noSpeech) { if (status) status.textContent = 'I didn\'t catch that.'; return resolve({ text: '', words: [], speechMs: r.speechMs, startS }); }
        store.addTurn({ text: t.text, reply: '', speakS: r.speechMs / 1000, wpm: fluency(t.words || []).wpm || null });
        resolve({ ...t, speechMs: r.speechMs, startS, audio: r.audio });
      } catch (e) { toast(e.message, 4000); resolve(null); }
    };
    ctx.stopListening = () => { mic.mute(); mic.onStart = mic.onEnd = null; resolve(null); };
    ctx.finishListening = () => mic.finishNow();
    mic.listen();
  });
}

const ctx = {
  store, voice, api, S, toast, esc, go, listenOnce, ensureMic, MOCK, STT_PROMPT, DATA: {},
  get view() { return $view; },
  get mic() { return mic; },
  setCleanup(f) { cleanup?.(); cleanup = f; },
  setTab(tab) { currentTab = tab; [...$tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); },
  addXp: n => feat.addXp(ctx, n),
  feat, hw, more, ielts2,
  talk: opts => talk(opts),
  practiceCards: fromSession => practice(fromSession),
  quickFire: () => quickFire(),
  urduDrill: () => urduDrill(),
};
// every finished drill earns XP
const _addDrill = store.addDrill.bind(store);
store.addDrill = (...a) => { _addDrill(...a); feat.addXp(ctx, 15, 'drill'); };
$tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

// ---------------------------------------------------------------- onboarding
function onboarding(step = 0) {
  $tabs.hidden = true;
  const p = store.s.profile;
  if (step === 0) {
    $view.innerHTML = `<div class="hero"><div class="logo"></div><h1>Hi, I'm Ava</h1>
      <p class="muted">Your personal English speaking coach. Just talk — I listen, answer like a real person, and fix your mistakes as we go.</p></div>
      <div class="card"><label for="nm">What should I call you?</label><input id="nm" autocomplete="given-name" value="${esc(p.name)}" placeholder="Your name">
      <label for="goal">Daily speaking goal</label><select id="goal">${[10, 15, 20, 30, 45].map(m => `<option value="${m}" ${m === p.goalMin ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></div>
      <button class="btn primary" id="n">Continue</button>`;
    document.getElementById('n').onclick = () => {
      const n = document.getElementById('nm').value.trim();
      if (!n) return toast('Please type your name');
      p.name = n; p.goalMin = +document.getElementById('goal').value; store.save();
      onboarding(MOCK ? 2 : 1);
    };
  } else if (step === 1) {
    $view.innerHTML = `<h1>Connect the free AI</h1>
      <p class="muted">Ava uses Groq's free AI service for fast listening and replies. You need a free key — it takes 2 minutes and no card.</p>
      <div class="card"><ol class="steps">
        <li>Open <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a></li>
        <li>Sign in with your Google account (or email).</li>
        <li>Tap <b>Create API Key</b>, give it any name (e.g. <i>ava</i>), tap <b>Submit</b>.</li>
        <li>Tap <b>Copy</b>, come back here and paste it below.</li></ol></div>
      <label for="key">Your Groq API key</label><input id="key" class="keybox" placeholder="gsk_..." autocomplete="off" autocapitalize="off" spellcheck="false">
      <p class="muted small">The key is saved only on this phone. Your voice and messages go to Groq to be understood; Groq says it does not keep inference data by default.</p>
      <button class="btn primary" id="test">Check key</button><button class="btn ghost" id="back">Back</button>`;
    document.getElementById('back').onclick = () => onboarding(0);
    document.getElementById('test').onclick = async e => {
      const k = document.getElementById('key').value.trim();
      if (!/^gsk_/.test(k)) return toast('A Groq key starts with gsk_');
      e.target.disabled = true; e.target.textContent = 'Checking…';
      try { await new Groq(k).testKey(); S().apiKey = k; store.save(); onboarding(2); }
      catch (err) { toast(err.message, 4000); e.target.disabled = false; e.target.textContent = 'Check key'; }
    };
  } else {
    $view.innerHTML = `<div class="hero"><div class="logo"></div><h1>All set, ${esc(p.name)}!</h1>
      <p class="muted">Tap below and allow the microphone. Then just speak — when you pause, Ava answers. Use headphones for the best experience.</p></div>
      <button class="btn primary" id="start">Allow microphone & start</button>`;
    document.getElementById('start').onclick = async () => {
      try { await ensureMic(); } catch (e) { toast(e.message, 5000); }
      $tabs.hidden = false; go('talk');
    };
  }
}

// ---------------------------------------------------------------- home
function ringSvg(frac) {
  const r = 64, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
  return `<svg width="150" height="150"><circle cx="75" cy="75" r="${r}" stroke="var(--line)" stroke-width="12" fill="none"/>
    <circle cx="75" cy="75" r="${r}" stroke="url(#g)" stroke-width="12" fill="none" stroke-linecap="round"
    stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}"/><defs><linearGradient id="g"><stop offset="0" stop-color="#4FD1C5"/><stop offset="1" stop-color="#7C8CFF"/></linearGradient></defs></svg>`;
}

function home() {
  const p = store.s.profile, d = store.day(), mins = d.speakS / 60;
  const due = store.dueMistakes().length, focus = store.categoryCounts()[0];
  const hr = new Date().getHours();
  $view.innerHTML = `<p class="muted">${hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}</p>
    <h1>${esc(p.name)}</h1>
    ${updateBanner()}
    <div class="card center"><div class="ring">${ringSvg(mins / p.goalMin)}<div class="lbl"><div class="stat">${mins.toFixed(1)}</div><div class="muted small">of ${p.goalMin} min spoken</div></div></div>
      <div class="muted small">Counted from your actual speech today</div>
      <button class="btn primary" id="talk" style="margin-top:12px">🎙 Start talking</button></div>
    <div id="plan"></div>
    <div class="grid2"><div class="card"><div class="muted small">Streak</div><div class="stat">${store.streak()} 🔥</div><div class="muted small">days with 1+ min</div></div>
      <div class="card"><div class="muted small">Answers today</div><div class="stat">${d.answers}</div><div class="muted small">${d.wpmN ? Math.round(d.wpmSum / d.wpmN) + ' words/min avg' : 'speak to see speed'}</div></div></div>
    <div class="card"><div class="row"><div class="grow"><h2>Practise your mistakes</h2><div class="muted small">${due ? `${due} ready to practise` : 'Nothing due — talk more to find mistakes'}</div></div>
      <button class="btn small" id="prac" ${due ? '' : 'disabled'}>Practise</button></div>
      ${focus ? `<div class="muted small" style="margin-top:8px">Most frequent this week: <b>${esc((RULES[focus[0]] || RULES.other).title)}</b> (${focus[1]}×)</div>` : ''}</div>
    <div class="card"><div class="row"><div class="grow"><h2>⚡ Quick-fire</h2><div class="muted small">10 questions · start answering within 3 seconds</div></div>
      <button class="btn small" id="qf">Start</button></div></div>`;
  document.getElementById('talk').onclick = () => go('talk');
  document.getElementById('prac').onclick = () => practice();
  more.renderPlan(ctx, document.getElementById('plan'));
  bindUpdate($view);
  if (ctx.DATA.topics) {
    document.getElementById('plan').insertAdjacentHTML('afterend', '<div id="hwbox">' + hw.homeworkCard(ctx) + '</div>');
    hw.bindHomework(ctx, document.getElementById('hwbox'));
  }
  document.getElementById('plan').insertAdjacentHTML('afterend', feat.xpCard(ctx));
  document.getElementById('qf').onclick = () => quickFire();
}

// ---------------------------------------------------------------- talk (live voice)
async function talk(opts = {}) {
  ctx.setTab('talk');
  $view.innerHTML = `<div class="talk"><div class="topbar"><span class="pill" id="chip"></span><span class="grow"></span>
      <button class="iconbtn" id="call" aria-label="Call mode: hide the text">📞</button></div>
    <div class="feed" id="feed"></div><div class="calltimer" id="ct" hidden>00:00</div>
    <div class="stage"><button class="orb" id="orb" aria-label="Tap to pause or interrupt"></button>
      <div class="state" id="st">Starting…</div><div class="hint" id="hint"></div></div>
    <div class="controls"><button class="btn" id="help">💡 Help</button><button class="btn" id="urdu">🇵🇰 Urdu</button><button class="btn" id="type">⌨</button><button class="btn" id="pause">⏸</button><button class="btn" id="end">✓ End</button></div>
    <div class="typebar" id="tb" hidden><input id="ti" placeholder="Type your answer…" autocomplete="off"><button class="btn small primary" id="send">Send</button></div></div>`;
  const $ = id => document.getElementById(id);
  const feed = $('feed'), orb = $('orb'), st = $('st'), hint = $('hint');
  const history = [];
  let state = 'idle', paused = false, abort = null, alive = true, callMode = false;
  const session = { speakS: 0, answers: 0, mistakes: 0, lines: [], fixes: [], wpmSum: 0, wpmN: 0,
    scenario: opts.scenario?.title || null, mode: opts.mode || null, t0: Date.now() };
  const focus = store.categoryCounts()[0]?.[0];
  voice.rate = S().rate; voice.pick(S().voiceURI);
  $('chip').textContent = opts.scenario ? `${opts.scenario.icon} ${opts.scenario.title}` : (MODES[opts.mode] || MODES.partner).title;

  const scroll = () => (feed.scrollTop = feed.scrollHeight);
  const bubble = (who, text) => {
    const d = document.createElement('div'); d.className = `msg ${who}`; d.textContent = text; feed.appendChild(d); scroll();
    if (who === 'ava') d.onclick = () => avaActions(d);
    return d;
  };
  const card = html => { const c = document.createElement('div'); c.className = 'card small helpcard'; c.innerHTML = html; feed.appendChild(c); scroll(); return c; };
  const setState = (s, text, h = '') => { state = s; orb.className = 'orb ' + (paused ? 'paused' : s); st.textContent = text; hint.textContent = h; };
  const listen = () => {
    if (!alive) return;
    if (paused) return setState('idle', 'Paused', 'Tap the circle to continue');
    setState('listening', 'Listening…', 'Just speak. I\'ll answer when you pause.');
    if (mic) { mic.onEnd = onUtterance; mic.setPause(S().pauseMs); mic.setMax(90); setTimeout(() => alive && state === 'listening' && mic.listen(), 250); }
  };
  const lastQuestion = () => history.filter(h => h.role === 'assistant').slice(-1)[0]?.content || '';

  // tap an Ava message: replay, slow, Urdu translation
  function avaActions(d) {
    if (d.nextElementSibling?.classList.contains('acts')) { d.nextElementSibling.remove(); return; }
    const text = d.dataset.full || d.textContent;
    const row = document.createElement('div'); row.className = 'acts';
    row.innerHTML = '<button data-a="re">🔁 Repeat</button><button data-a="slow">🐢 Slow</button><button data-a="ur">🌐 Urdu</button><div class="tr small"></div>';
    d.after(row);
    row.onclick = async e => {
      const a = e.target.dataset.a; if (!a) return;
      mic?.mute();
      if (a === 're' || a === 'slow') { voice.stop(); const r = voice.rate; voice.rate = a === 'slow' ? 0.75 : S().rate; voice.say(text); voice.onStart = null; setState('speaking', 'Ava is speaking'); setTimeout(() => (voice.rate = r), 50); }
      if (a === 'ur') {
        const tr = row.querySelector('.tr'); tr.textContent = 'Translating…';
        try { const u = await feat.toUrdu(ctx, text); tr.innerHTML = `${esc(u.roman)}<br><span dir="rtl" lang="ur">${esc(u.urdu)}</span>`; }
        catch (err) { tr.textContent = err.message; }
        if (state !== 'speaking') listen();
      }
    };
  }

  async function respond(text, speechMs, words) {
    setState('thinking', 'Thinking…');
    const me = bubble('me', text);
    session.lines.push({ who: 'me', text });
    const f = words?.length ? fluency(words) : null;
    if (f && f.words) {
      const m = document.createElement('div'); m.className = 'meta'; m.style.color = '#fff9';
      m.textContent = `${Math.round(f.wpm)} words/min · ${(speechMs / 1000).toFixed(0)}s`; me.appendChild(m);
      session.wpmSum += f.wpm; session.wpmN++;
    }
    const turn = store.addTurn({ text, reply: '', speakS: speechMs / 1000, wpm: f?.wpm });
    session.speakS += speechMs / 1000; session.answers++;
    feat.addXp(ctx, 2 + speechMs / 10000, 'answer');
    const q = lastQuestion();
    history.push({ role: 'user', content: `<learner>${text}</learner>` });
    const sys = [systemPrompt({ name: store.s.profile.name, focus, mode: opts.mode, scenario: opts.scenario }), feat.memoryPrompt(ctx)].filter(Boolean).join('\n');
    const msgs = [{ role: 'system', content: sys }, ...history.slice(-12)];
    const a = api();
    abort = new AbortController();
    // 1) verified correction (AI proposes, code checks) — spoken first, like a teacher
    let fixSpoken = false;
    const checkP = checkAnswer(a, S().checkModel, text, q).then(r => {
      if (!alive || !r.mistakes.length) return;
      store.addMistakes(turn, r.mistakes); session.mistakes += r.mistakes.length; session.fixes.push(...r.mistakes);
      const best = stripFillers(r.mistakes[0].corrected || r.mistakes[0].correct);
      const fx = document.createElement('div'); fx.className = 'fix';
      fx.innerHTML = `✎ Better: ${esc(best)}<span class="why">${esc(r.mistakes.map(m => `${m.original} → ${m.correct}`).join(' · '))}</span>`;
      me.after(fx); scroll();
      if (!fixSpoken) { fixSpoken = true; voice.say(`Quick fix: ${best}`, true); }
    }).catch(() => {});
    // 2) the reply, streamed; speech waits briefly so the correction can come first
    const ava = bubble('ava', '');
    let buf = '', queued = [], released = false;
    const release = () => { if (released) return; released = true; fixSpoken = true; queued.forEach(s => voice.say(s)); queued = []; };
    const gate = Promise.race([checkP, new Promise(r => setTimeout(r, 1800))]).then(release);
    voice.onStart = () => alive && setState('speaking', 'Ava is speaking', S().headphones ? 'Just talk to interrupt' : 'Tap the circle to interrupt');
    try {
      const full = await a.chatStream(msgs, { model: S().chatModel, temperature: 0.7, maxTokens: 160, signal: abort.signal,
        onDelta: (d, all) => {
          ava.textContent = all; ava.dataset.full = all; scroll(); buf += d;
          const [done, rest] = splitSentences(buf); buf = rest;
          for (const s of done) released ? voice.say(s) : queued.push(s);
        } });
      if (buf.trim()) released ? voice.say(buf) : queued.push(buf);
      history.push({ role: 'assistant', content: full.trim() });
      session.lines.push({ who: 'ava', text: full.trim() });
      turn.reply = full.trim(); store.save();
    } catch (e) {
      if (e.name !== 'AbortError') { ava.textContent = '(Sorry — I could not answer. ' + e.message + ')'; toast(e.message, 4000); }
    }
    await gate;
    if (!voice.busy) listen();
    else if (S().headphones && mic) setTimeout(() => alive && mic.listen(), 300);  // voice barge-in only with headphones
  }

  voice.onIdle = () => { if (alive && (state === 'speaking' || state === 'thinking')) listen(); };

  async function onUtterance(r) {
    if (!alive) return;
    if (voice.busy) voice.stop();
    setState('thinking', 'Writing down…');
    try {
      const t = await api().transcribe(r.audio, { model: S().sttModel, prompt: STT_PROMPT });
      if (!t.text || t.noSpeech || normWords(t.text).length === 0) { toast('I didn\'t catch that — please say it again'); return listen(); }
      await respond(t.text, r.speechMs, t.words);
    } catch (e) { toast(e.message, 4000); listen(); }
  }

  // 💡 Help me answer
  $('help').onclick = async () => {
    if (state === 'thinking') return;
    voice.stop(); mic?.mute(); setState('thinking', 'Finding ideas…');
    try {
      const h = await feat.hints(ctx, lastQuestion(), store.level());
      const c = card(`<b>💡 You could say…</b>${h.answers.map(x => `<button class="say">🔊 ${esc(x)}</button>`).join('')}
        <div class="muted" style="margin-top:6px">Useful phrases: ${h.phrases.map(esc).join(' · ')}</div><div class="muted">Now say it in your own words.</div>`);
      c.querySelectorAll('.say').forEach((b, i) => (b.onclick = () => { voice.stop(); voice.say(h.answers[i]); }));
    } catch (e) { toast(e.message, 4000); }
    listen();
  };

  // 🇵🇰 Say it in Urdu → get the English sentence → try saying it
  $('urdu').onclick = async () => {
    if (state === 'thinking' || !mic) return toast('Microphone needed for this');
    voice.stop();
    setState('hearing', 'Urdu mein boliye…', 'Jo kehna chahte hain Urdu mein kahiye, phir ruk jaiye');
    mic.setPause(1500); mic.setMax(30);
    mic.onEnd = async r => {
      mic.onEnd = onUtterance;
      setState('thinking', 'Translating…');
      try {
        const t = await api().transcribe(r.audio, { model: S().sttModel });
        const en = t.text ? await feat.urduToEnglish(ctx, t.text) : '';
        if (en) {
          const c = card(`<b>🇵🇰 → 🇬🇧 Try saying:</b><button class="say">🔊 ${esc(en)}</button><div class="muted">You said: ${esc(t.text)}</div>`);
          c.querySelector('.say').onclick = () => { voice.stop(); voice.say(en); };
          voice.onStart = () => alive && setState('speaking', 'Ava is speaking');
          voice.say(`Try saying: ${en}`);
          return;   // onIdle → listen for the learner's attempt
        }
        toast('I didn\'t catch that');
      } catch (e) { toast(e.message, 4000); }
      listen();
    };
    mic.listen();
  };

  // 📞 call mode: hide text, practise listening
  $('call').onclick = () => {
    callMode = !callMode;
    feed.hidden = callMode; $('ct').hidden = !callMode; $('call').classList.toggle('on', callMode);
    toast(callMode ? 'Call mode: just listen and speak. Tap 📞 again to see the text.' : 'Text visible again');
  };
  const tick = setInterval(() => { if (!alive) return clearInterval(tick); const s = Math.floor((Date.now() - session.t0) / 1000); $('ct') && ($('ct').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`); }, 1000);

  orb.onclick = () => {
    if (state === 'speaking' || voice.busy) { voice.stop(); abort?.abort(); return listen(); }
    paused = !paused; $('pause').textContent = paused ? '▶' : '⏸';
    if (paused) { mic?.mute(); setState('idle', 'Paused', 'Tap the circle to continue'); } else listen();
  };
  $('pause').onclick = () => orb.onclick();
  $('type').onclick = () => { const tb = $('tb'); tb.hidden = !tb.hidden; if (!tb.hidden) $('ti').focus(); };
  const sendTyped = () => { const i = $('ti'); const v = i.value.trim(); if (!v || state === 'thinking') return; i.value = ''; voice.stop(); mic?.mute(); respond(v, 0, null); };
  $('send').onclick = sendTyped;
  $('ti').onkeydown = e => e.key === 'Enter' && sendTyped();
  $('end').onclick = () => {
    cleanup?.(); cleanup = null;
    if (!session.answers) return go('home');
    const rec = feat.saveSession(ctx, session);
    feat.addXp(ctx, 10, 'session');
    feat.updateMemory(ctx, session.lines.filter(l => l.who === 'me').map(l => l.text));
    more.afterSession(ctx, session, () => feat.reportView(ctx, rec, {
      onPractise: rec.fixes.length ? () => practice(true) : null, onHome: () => go('home') }));
  };

  cleanup = () => { alive = false; clearInterval(tick); abort?.abort(); voice.stop(); voice.onIdle = voice.onStart = null; if (mic) { mic.mute(); mic.onEnd = mic.onStart = mic.onLevel = null; } };

  try { await ensureMic(); } catch (e) { toast(e.message, 5000); $('tb').hidden = false; }
  if (mic) {
    mic.onStart = () => { if (state === 'speaking' && S().headphones) { voice.stop(); abort?.abort(); } if (state !== 'thinking') setState('hearing', state === 'hearing' ? st.textContent : 'Hearing you…', hint.textContent || 'Pause when you\'re done'); };
    mic.onEnd = onUtterance;
    mic.onLevel = lv => { if (state === 'listening' || state === 'hearing') orb.style.transform = `scale(${1 + Math.min(0.35, lv * 6)})`; else orb.style.transform = ''; };
  }
  if (opts.scenario) card(`<b>${esc(opts.scenario.icon)} ${esc(opts.scenario.title)}</b><br><span class="muted">${esc(opts.scenario.goal)}</span>`);
  const remembered = (store.s.memory || []).length && !opts.scenario;
  const opener = opts.scenario?.opener || opts.opener || (remembered
    ? `Hi ${store.s.profile.name}, good to talk again! What's new since last time?`
    : `Hi ${store.s.profile.name}! ${['How was your day so far?', 'What did you do this morning?', 'What are your plans for this weekend?', 'Tell me about your work or studies.'][new Date().getDate() % 4]}`);
  const ob = bubble('ava', opener); ob.dataset.full = opener;
  history.push({ role: 'assistant', content: opener }); session.lines.push({ who: 'ava', text: opener });
  voice.onStart = () => alive && setState('speaking', 'Ava is speaking', 'Tap the circle to interrupt');
  voice.say(opener);
  if (!voice.synth) listen();
}

// ---------------------------------------------------------------- practice (6-part cards)
function practice(fromSession = false) {
  [...$tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.tab === 'practice'));
  const items = fromSession ? store.s.mistakes.filter(m => !m.fixed && m.repeatOk === null).slice(-5) : store.dueMistakes();
  if (!items.length) {
    const recent = store.s.mistakes.slice(-20).reverse();
    $view.innerHTML = `<h1>Practice</h1><div class="card"><p>Nothing due right now.</p><p class="muted small">Talk with Ava to find mistakes; each one comes back for practice on a schedule.</p>
      <button class="btn primary" id="t">Talk with Ava</button><button class="btn" id="qf">⚡ Quick-fire drill</button><button class="btn" id="ue">🔄 Urdu → English drill</button></div>
      ${recent.length ? `<h2>Recent corrections</h2>${recent.map(m => `<div class="card"><div class="strike">${esc(m.original)}</div><div class="good">${esc(m.correct)}</div><div class="muted small">${esc((RULES[m.category] || RULES.other).title)} · next practice ${m.fixed ? 'done ✓' : esc(m.due)}</div></div>`).join('')}` : ''}`;
    document.getElementById('t').onclick = () => go('talk');
    document.getElementById('qf').onclick = () => quickFire();
    document.getElementById('ue').onclick = () => urduDrill();
    return;
  }
  let i = 0;
  const show = async () => {
    cleanup?.(); cleanup = null;
    if (i >= items.length) {
      $view.innerHTML = `<h1>Done ✓</h1><div class="card"><p>You practised ${items.length} correction${items.length > 1 ? 's' : ''}.</p><button class="btn primary" id="h">Home</button></div>`;
      document.getElementById('h').onclick = () => go('home'); return;
    }
    const m = items[i], rule = RULES[m.category] || RULES.other;
    const target = stripFillers(m.corrected || m.correct);
    const req = fixWords(m.original, m.correct);
    $view.innerHTML = `<p class="muted">Correction ${i + 1} of ${items.length} · <span class="pill">${esc(rule.title)}</span></p>
      <div class="card"><div class="lbl2">1 · You said</div><div class="big">${esc(stripFillers(m.source || m.original))}</div>
      <div class="lbl2">2 · Correct</div><div><span class="strike">${esc(m.original)}</span> → <span class="good">${esc(m.correct)}</span></div>
      <div class="lbl2">3 · Say it like this</div><div class="big">${esc(target)}</div>
      <div class="lbl2">4 · Why</div><div>${esc(rule.rule)}</div>${m.explanation ? `<div class="muted small">${esc(m.explanation)}</div>` : ''}
      <details style="margin-top:8px"><summary class="muted small">Urdu mein samjhao</summary><p class="small">${esc(rule.urdu)}</p></details>
      <button class="btn small" id="listen" style="margin-top:10px">🔊 Listen</button></div>
      <div class="card"><div class="lbl2">5 · Repeat — say the sentence above</div><div class="state" id="rs">Tap and speak</div><div id="rr" class="small"></div>
        <button class="btn primary" id="rep">🎙 Say it</button><button class="btn ghost" id="rskip">Skip</button></div>
      <div class="card" id="pc" style="opacity:.5"><div class="lbl2">6 · Practise — make a NEW sentence with the same rule</div>
        <div class="muted small">Example: ${esc(rule.example || m.correct)}</div><div class="state" id="ps"></div><div id="pr" class="small"></div>
        <button class="btn primary" id="prac" disabled>🎙 Say my sentence</button>
        <div class="typebar"><input id="pt" placeholder="…or type it" disabled><button class="btn small" id="pts" disabled>Check</button></div>
        <button class="btn ghost" id="pskip" disabled>Skip</button></div>
      <button class="btn" id="next" disabled>Next →</button>`;
    voice.rate = S().rate; voice.pick(S().voiceURI);
    let tries = 0, repeatOk = null, practiceOk = null;
    const $ = id => document.getElementById(id);
    $('listen').onclick = () => { voice.stop(); voice.say(target); };
    const record = (stEl, onText, maxS = 20) => new Promise(async res => {
      if (MOCK) { onText(target); return res(); }
      try { await ensureMic(); } catch (e) { toast(e.message, 5000); return res(); }
      voice.stop(); stEl.textContent = 'Listening…';
      mic.setPause(1300); mic.setMax(maxS);
      mic.onStart = () => (stEl.textContent = 'Hearing you…');
      mic.onEnd = async r => { stEl.textContent = 'Checking…';
        try { const t = await api().transcribe(r.audio, { model: S().sttModel, language: 'en' }); await onText(t.text); }
        catch (e) { toast(e.message, 4000); } res(); };
      mic.listen();
      cleanup = () => { mic.mute(); mic.onEnd = mic.onStart = null; };
    });
    const unlockPractice = () => { $('pc').style.opacity = 1; ['prac', 'pt', 'pts', 'pskip'].forEach(x => ($(x).disabled = false)); $('rep').disabled = $('rskip').disabled = true; };
    $('rep').onclick = () => record($('rs'), said => {
      tries++;
      const r = repeatMatches(target, said, req);
      if (r.ok) { repeatOk = true; $('rr').innerHTML = `<span class="good">✓ Good — that matches.</span> I heard: “${esc(said)}”`; unlockPractice(); return; }
      const need = req.filter(w => !normWords(said).includes(w));
      $('rr').innerHTML = `<span class="bad">Not quite.</span> ${need.length ? `Make sure you say <b>${esc(need.join(', '))}</b>. ` : ''}I heard: “${esc(said)}”` +
        (tries >= 3 ? '<br>Let\'s move on — it comes back later.' : ` (${3 - tries} tries left)`);
      if (tries >= 3) { repeatOk = false; unlockPractice(); }
    });
    $('rskip').onclick = unlockPractice;
    const finishPractice = async sentence => {
      $('ps').textContent = 'Checking…';
      try {
        const r = await checkPractice(api(), S().checkModel, sentence, rule.rule, rule.example || m.correct);
        practiceOk = r.ok;
        $('pr').innerHTML = r.ok === null ? `“${esc(sentence)}” — ${esc(r.feedback)}` : r.ok ? `<span class="good">✓</span> “${esc(sentence)}” — ${esc(r.feedback)}`
          : `<span class="bad">Not yet.</span> “${esc(sentence)}”<br>Better: <b>${esc(r.corrected)}</b><br><span class="muted">${esc(r.feedback)}</span>`;
      } catch (e) { toast(e.message, 4000); }
      $('ps').textContent = ''; $('next').disabled = false;
    };
    $('prac').onclick = () => record($('ps'), finishPractice, 30);
    $('pts').onclick = () => { const v = $('pt').value.trim(); if (v) finishPractice(v); };
    $('pskip').onclick = () => ($('next').disabled = false);
    $('next').onclick = () => {
      m.repeatOk = repeatOk; m.practiceOk = practiceOk;
      const passed = repeatOk === true && practiceOk === true;
      store.review(m.id, passed); feat.addXp(ctx, passed ? 10 : 3, 'card');
      i++; show();
    };
    voice.say(target);
  };
  show();
}

// ---------------------------------------------------------------- drills
async function quickFire() {
  cleanup?.();
  const qs = [...QUICK].sort(() => Math.random() - 0.5).slice(0, 10);
  let i = 0, rows = [], timer = null, alive = true;
  try { await ensureMic(); } catch (e) { toast(e.message, 5000); return; }
  $view.innerHTML = `<p class="muted">⚡ Quick-fire · start within 3 seconds · no corrections during the round</p>
    <div class="card center"><div class="muted small" id="n"></div><div class="big" id="q"></div><div class="timer" id="t">0.0</div><div class="state" id="s"></div></div>
    <button class="btn" id="stop">Stop</button>`;
  const $ = id => document.getElementById(id);
  cleanup = () => { alive = false; clearInterval(timer); voice.stop(); if (mic) { mic.mute(); mic.onStart = mic.onEnd = null; } };
  $('stop').onclick = () => finish();
  const ask = () => {
    if (!alive) return;
    if (i >= qs.length) return finish();
    $('n').textContent = `${i + 1} / ${qs.length}`; $('q').textContent = qs[i]; $('t').textContent = '0.0'; $('t').style.color = ''; $('s').textContent = '';
    voice.stop(); voice.say(qs[i]);
    voice.onIdle = () => {
      if (!alive) return;
      voice.onIdle = null;
      const t0 = performance.now();
      if (mic) { mic.setPause(1300); mic.setMax(30); mic.listen(); }
      $('s').textContent = 'Go!';
      timer = setInterval(() => { const el = (performance.now() - t0) / 1000; $('t').textContent = el.toFixed(1); $('t').style.color = el > 3 ? 'var(--bad)' : 'var(--ok)'; }, 100);
      if (mic) mic.onStart = () => { clearInterval(timer); const lat = (performance.now() - t0 - 180) / 1000; rows.push({ q: qs[i], lat: Math.max(0, lat) }); $('t').textContent = `${Math.max(0, lat).toFixed(1)}s`; $('s').textContent = 'Keep going… pause when done'; };
      if (mic) mic.onEnd = async r => {
        const row = rows[rows.length - 1] || { q: qs[i], lat: null };
        try { const t = await api().transcribe(r.audio, { model: S().sttModel, prompt: STT_PROMPT }); row.text = t.text;
          const f = fluency(t.words || []); row.wpm = f.wpm; store.addTurn({ text: t.text, reply: '', speakS: r.speechMs / 1000, wpm: f.wpm });
          checkAnswer(api(), S().checkModel, t.text, qs[i]).then(c => c.mistakes.length && store.addMistakes(null, c.mistakes)).catch(() => {});
        } catch (e) { toast(e.message, 3000); }
        i++; setTimeout(ask, 400);
      };
    };
  };
  const finish = () => {
    const lats = rows.filter(r => r.lat != null).map(r => r.lat);
    const under = lats.filter(x => x < 3).length;
    store.addDrill('quick_fire', under, { rows: rows.map(r => ({ lat: r.lat, wpm: r.wpm })) });
    cleanup?.(); cleanup = null;
    $view.innerHTML = `<h1>Quick-fire results</h1><div class="grid2"><div class="card"><div class="muted small">Started in 3 s</div><div class="stat">${under}/${rows.length}</div></div>
      <div class="card"><div class="muted small">Average start</div><div class="stat">${lats.length ? (lats.reduce((a, b) => a + b, 0) / lats.length).toFixed(1) + 's' : '—'}</div></div></div>
      <div class="card">${rows.map(r => `<p class="small"><b>${esc(r.q)}</b><br>${esc(r.text || '—')} <span class="muted">· ${r.lat != null ? r.lat.toFixed(1) + 's' : '—'}</span></p>`).join('')}</div>
      <button class="btn primary" id="p">Practise mistakes from this round</button><button class="btn" id="h">Home</button>`;
    document.getElementById('p').onclick = () => practice(true);
    document.getElementById('h').onclick = () => go('home');
  };
  ask();
}

async function urduDrill() {
  cleanup?.();
  const items = [...URDU].sort(() => Math.random() - 0.5).slice(0, 8);
  let i = 0, ok = 0, alive = true;
  try { await ensureMic(); } catch (e) { toast(e.message, 5000); return; }
  $view.innerHTML = `<p class="muted">🔄 Urdu → English · say it in English within 5 seconds</p>
    <div class="card center"><div class="muted small" id="n"></div><div class="big" id="q" style="font-size:22px"></div><div class="state" id="s"></div><div id="r" class="small"></div></div>
    <button class="btn" id="stop">Stop</button>`;
  const $ = id => document.getElementById(id);
  cleanup = () => { alive = false; if (mic) { mic.mute(); mic.onEnd = mic.onStart = null; } };
  $('stop').onclick = () => { cleanup(); go('practice'); };
  const ask = () => {
    if (!alive) return;
    if (i >= items.length) { store.addDrill('urdu_to_english', ok, { n: items.length }); $view.innerHTML = `<h1>${ok}/${items.length} close</h1><button class="btn primary" id="h">Home</button>`; document.getElementById('h').onclick = () => go('home'); return; }
    const it = items[i];
    $('n').textContent = `${i + 1} / ${items.length}`; $('q').textContent = it.urdu; $('s').textContent = 'Say it in English…';
    if (!mic) return;
    mic.setPause(1300); mic.setMax(20); mic.listen();
    mic.onEnd = async r => {
      try {
        const t = await api().transcribe(r.audio, { model: S().sttModel, language: 'en' });
        const best = it.answers.map(a => ({ a, r: repeatMatches(a, t.text).ratio })).sort((x, y) => y.r - x.r)[0];
        const good = best.r >= 0.75; ok += good;
        $('r').innerHTML = `${good ? '<span class="good">✓ Close!</span>' : '<span class="bad">Not quite.</span>'} You: “${esc(t.text)}”<br>One good answer: <b>${esc(best.a)}</b>`;
      } catch (e) { toast(e.message, 3000); }
      i++; setTimeout(ask, 2200);
    };
  };
  ask();
}

// ---------------------------------------------------------------- progress
function progress() {
  const days = [...Array(14)].map((_, k) => addDays(today(), k - 13));
  const mins = days.map(d => (store.s.days[d]?.speakS || 0) / 60);
  const max = Math.max(store.s.profile.goalMin, ...mins);
  const wpm = days.map(d => { const x = store.s.days[d]; return x?.wpmN ? x.wpmSum / x.wpmN : null; }).filter(Boolean);
  const cats = store.categoryCounts(30);
  const total = store.s.mistakes.length, fixed = store.s.mistakes.filter(m => m.fixed).length;
  const totalMin = Object.values(store.s.days).reduce((a, d) => a + d.speakS, 0) / 60;
  const has = mins.some(m => m > 0);
  $view.innerHTML = `<h1>Progress</h1>
    <div class="grid2"><div class="card"><div class="muted small">Total speaking</div><div class="stat">${totalMin.toFixed(0)} min</div></div>
    <div class="card"><div class="muted small">Streak</div><div class="stat">${store.streak()} 🔥</div></div></div>
    <div class="card"><h2>Minutes spoken — 14 days</h2>${has ? `<div class="bars">${mins.map(m => `<div class="b ${m ? '' : 'zero'}" style="height:${Math.max(3, (m / max) * 100)}%" title="${m.toFixed(1)} min"></div>`).join('')}</div>
      <div class="blbl">${days.map((d, k) => `<span>${k % 2 ? '' : d.slice(8)}</span>`).join('')}</div>` : '<p class="muted">Not enough data yet — start talking.</p>'}</div>
    <div class="card"><h2>Speaking speed</h2>${wpm.length >= 2 ? `<p><span class="stat">${Math.round(wpm[wpm.length - 1])}</span> <span class="muted">words/min (latest day) · first: ${Math.round(wpm[0])}</span></p><p class="muted small">Natural conversation is usually 110–150 words/min.</p>` : '<p class="muted">Not enough data yet.</p>'}</div>
    <div class="card"><h2>Mistakes</h2><p><b>${total}</b> found · <b>${fixed}</b> fixed (correct in 4 spaced reviews)</p>
      ${cats.length ? cats.slice(0, 6).map(([c, n]) => `<div class="small">${esc((RULES[c] || RULES.other).title)} · ${n}</div><div class="hbar"><div style="width:${(n / cats[0][1]) * 100}%"></div></div>`).join('') : '<p class="muted">Not enough data yet.</p>'}
      <p class="muted small">Activity (minutes, streak) is not the same as improvement — improvement shows when the same mistake types get fewer.</p></div>
    <div id="more"></div>`;
  more.progressExtra(ctx, document.getElementById('more'));
  const extra = document.getElementById('more');
  extra.insertAdjacentHTML('beforeend', feat.badgesCard(ctx) + feat.historyCard(ctx));
  feat.bindHistory(ctx, extra, () => go('progress'));
}

// ---------------------------------------------------------------- settings
function settings() {
  const s = S(), vs = isNative ? voice.voices() : Voice.voices();
  $view.innerHTML = `<h1>Settings</h1>
    <div class="card"><label>Name</label><input id="nm" value="${esc(store.s.profile.name)}">
      <label>Daily speaking goal (minutes)</label><input id="goal" type="number" min="5" max="120" value="${store.s.profile.goalMin}"></div>
    <div class="card"><h2>Voice</h2><label>Ava's voice</label><select id="voice">${vs.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === s.voiceURI ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('') || '<option>Default</option>'}</select>
      <label>Speed: <span id="rv">${s.rate.toFixed(1)}</span></label><input id="rate" type="range" min="0.7" max="1.3" step="0.1" value="${s.rate}">
      <button class="btn small" id="tv" style="margin-top:10px">🔊 Test voice</button>
      <label>Wait before answering</label><select id="pause">${[[800, 'Quick (0.8 s)'], [1100, 'Normal (1.1 s)'], [1600, 'Patient (1.6 s)'], [2200, 'Very patient (2.2 s)']].map(([v, l]) => `<option value="${v}" ${v === s.pauseMs ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="row" style="color:var(--fg)"><input type="checkbox" id="hp" style="width:auto" ${s.headphones ? 'checked' : ''}> I use headphones (interrupt Ava just by talking)</label></div>
    <div class="card"><h2>AI</h2><label>Groq API key</label><input id="key" class="keybox" value="${s.apiKey ? s.apiKey.slice(0, 7) + '…' + s.apiKey.slice(-4) : ''}" placeholder="gsk_..." autocomplete="off">
      <label>Chat model</label><input id="cm" value="${esc(s.chatModel)}"><label>Checking model</label><input id="km" value="${esc(s.checkModel)}">
      <label>Speech model</label><input id="sm" value="${esc(s.sttModel)}">
      <p class="muted small">Free limits apply. If a model stops working, Groq may have renamed it — see console.groq.com/docs/models.</p></div>
    ${isNative ? `<div class="card"><h2>Daily reminder</h2><label class="row" style="color:var(--fg)"><input type="checkbox" id="rem" style="width:auto" ${s.reminder ? 'checked' : ''}> Remind me to practise every day</label>
      <label>Time</label><input id="remt" type="time" value="${esc(s.reminderTime || '20:00')}"></div>` : ''}
    ${isNative ? `<div class="card"><h2>App updates</h2><p class="small" id="verinfo">Checking…</p>
      <button class="btn small" id="chkupd">Check for updates</button><div id="updslot"></div>
      <p class="muted small">Updates install over this app — your progress stays. Android will ask you to tap “Update”.</p></div>` : ''}
    <div class="card"><h2>Ava's memory</h2><p class="muted small">Ava remembers a few facts you told her (like your job or plans) to make talks personal. Stored only on this phone.</p>
      <p class="small">${(store.s.memory || []).length ? (store.s.memory || []).map(m => '• ' + esc(m)).join('<br>') : '<span class="muted">Nothing yet.</span>'}</p>
      <button class="btn small" id="forget">Forget everything Ava remembers</button></div>
    <div class="card"><h2>Look</h2><select id="theme"><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Dark</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>Light</option></select></div>
    <button class="btn primary" id="save">Save</button>
    <div class="card"><h2>Your data</h2><p class="muted small">Progress and mistakes are stored only on this phone. Speech and text are sent to Groq to be understood and answered.</p>
      <button class="btn" id="exp">Back up my progress (download file)</button>
      <label class="btn" style="text-align:center;margin-top:10px">Restore from a backup file<input type="file" id="imp" accept="application/json,.json" hidden></label>
      <button class="btn" id="wipe" style="color:var(--bad)">Delete everything</button></div>`;
  const $ = id => document.getElementById(id);
  $('rate').oninput = e => ($('rv').textContent = (+e.target.value).toFixed(1));
  $('tv').onclick = () => { voice.stop(); voice.rate = +$('rate').value; voice.pick($('voice').value); voice.say('Hi! This is how I will sound when we talk.'); };
  $('save').onclick = async () => {
    store.s.profile.name = $('nm').value.trim() || store.s.profile.name;
    store.s.profile.goalMin = Math.max(5, Math.min(120, +$('goal').value || 30));
    Object.assign(s, { voiceURI: $('voice').value, rate: +$('rate').value, pauseMs: +$('pause').value, headphones: $('hp').checked,
      chatModel: $('cm').value.trim(), checkModel: $('km').value.trim(), sttModel: $('sm').value.trim(), theme: $('theme').value });
    const k = $('key').value.trim();
    if (k.startsWith('gsk_') && !k.includes('…')) {
      try { await new Groq(k).testKey(); s.apiKey = k; } catch (e) { return toast(e.message, 4000); }
    }
    if (isNative) {
      s.reminder = $('rem').checked; s.reminderTime = $('remt').value || '20:00';
      const r = await setReminder(s.reminder, s.reminderTime).catch(() => 'error');
      if (r === 'denied') { s.reminder = false; toast('Notifications are off for Ava in Android settings.', 4000); }
    }
    store.save(); applyTheme(); toast('Saved');
  };
  $('forget').onclick = () => { store.s.memory = []; store.save(); toast('Ava forgot everything'); settings(); };
  if (isNative) {
    const showVer = u => {
      if (!$('verinfo')) return;
      $('verinfo').textContent = u ? `You have build ${u.installed}. Latest: build ${u.latest || '?'}.` : 'Could not check right now (no internet?).';
      $('updslot').innerHTML = updateBanner(); bindUpdate($('updslot'));
    };
    installedBuild().then(b => $('verinfo') && ($('verinfo').textContent = `You have build ${b}.`));
    $('chkupd').onclick = async () => { $('verinfo').textContent = 'Checking…'; showVer(await checkForUpdate(true)); if (update && !update.available) toast('You have the latest version'); };
  }
  $('exp').onclick = async () => {
    const name = `ava-progress-${today()}.json`;
    if (isNative) {
      try { await feat.saveNativeFile(name, store.exportJson()); toast(`Saved to Documents/${name}`, 4000); }
      catch (e) { toast('Could not save: ' + e.message, 4000); }
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.exportJson()], { type: 'application/json' })); a.download = name; a.click();
  };
  $('imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const txt = await f.text(); if (!confirm('Replace your current progress on this phone with this backup?')) return; store.importJson(txt); toast('Backup restored'); go('home'); }
    catch (err) { toast(err.message, 4000); }
  };
  $('wipe').onclick = () => { if (confirm('Delete all progress, mistakes and your key from this phone? This cannot be undone.')) { store.wipe(); location.reload(); } };
}

// ---------------------------------------------------------------- start
async function boot() {
  applyTheme();
  const load = async f => (await fetch(f)).json();
  try {
    [RULES, QUICK, URDU] = await Promise.all([load('data/grammar_rules.json'), load('data/quickfire.json').then(j => j.questions),
      load('data/urdu_english.json').then(j => j.items)]);
    const [topics, words, chunks, shadowing, benchmark, placement, scenarios, ielts] = await Promise.all(
      ['topics', 'words', 'chunks', 'shadowing', 'benchmark', 'placement', 'scenarios', 'ielts'].map(n => load(`data/${n}.json`)));
    const pron = await load('data/pronunciation.json');
    ctx.DATA.stories = (await load('data/stories.json')).stories;
    ctx.DATA.ielts2 = await load('data/ielts2.json');
    Object.assign(ctx.DATA, { RULES, topics, words: words.words, chunks: chunks.chunks, shadowing: shadowing.sentences,
      benchmark, placement, scenarios: scenarios.scenarios, ielts, pronunciation: pron.sets });
  } catch { toast('Could not load lesson data'); }
  if (isNative) {
    await voice.load(); voice.pick(S().voiceURI);
    onBack(() => { if (currentTab === 'home') exitApp(); else go('home'); });
  } else {
    if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => voice.pick(S().voiceURI);
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  if (MOCK && !store.s.settings.apiKey) { store.s.settings.apiKey = 'mock'; }
  if (!store.ready) return onboarding(0);
  $tabs.hidden = false;
  go('home');
  // check once in the background; show the Update banner on Home if a newer build exists
  checkForUpdate().then(u => { if (u?.available && currentTab === 'home') go('home'); });
}
boot();
