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
import * as program from './program.js';
import { APK_URL, NativeVoice, checkUpdate, exitApp, installedBuild, isNative, onBack, openUpdate, setReminder } from './native.js';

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

// One shared client per key. It picks working models itself and remembers them (self-healing if Groq
// removes or restricts a model — the cause of "AI model not available").
let _api = null;
const newClient = key => new Groq(key, { models: store.s.settings.models || {}, onModels: m => { store.s.settings.models = m; store.save(); } });
const api = () => {
  if (MOCK) return new MockApi();
  if (!_api || _api.key !== store.s.settings.apiKey) _api = newClient(store.s.settings.apiKey);
  return _api;
};
const S = () => store.s.settings;

function toast(msg, ms = 2800, action = null) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  if (action) {   // errors come with a way out (Nielsen: help users recover)
    const b = document.createElement('button'); b.className = 'tact'; b.textContent = action.label;
    b.onclick = () => { t.hidden = true; action.fn(); }; t.appendChild(b); ms = Math.max(ms, 6000);
  }
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}
// friendly error → toast with the right fix button
function fail(e, retry) {
  const m = e?.message || String(e);
  if (/key was not accepted|401/i.test(m)) return toast(m, 7000, { label: 'Fix key', fn: () => go('settings') });
  if (/limit|busy|network|fetch/i.test(m) && retry) return toast(m, 7000, { label: 'Try again', fn: retry });
  toast(m, 5000);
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
  store, voice, api, S, toast, fail, esc, go, listenOnce, ensureMic, MOCK, STT_PROMPT, DATA: {},
  get view() { return $view; },
  get mic() { return mic; },
  setCleanup(f) { cleanup?.(); cleanup = f; },
  setTab(tab) { currentTab = tab; [...$tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); },
  addXp: n => feat.addXp(ctx, n),
  feat, hw, more, ielts2, program,
  talk: opts => talk(opts),
  practiceCards: fromSession => practice(fromSession),
  quickFire: () => quickFire(),
  urduDrill: () => urduDrill(),
};
// every finished drill earns XP
const _addDrill = store.addDrill.bind(store);
store.addDrill = (...a) => { _addDrill(...a); feat.addXp(ctx, 15, 'drill'); };
$tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

// ---------------------------------------------------------------- onboarding (3 short steps, one decision each)
function dots(i) { return `<div class="dots" aria-label="Step ${i + 1} of 3">${[0, 1, 2].map(k => `<span class="${k <= i ? 'on' : ''}"></span>`).join('')}</div>`; }
function onboarding(step = 0) {
  $tabs.hidden = true;
  const p = store.s.profile;
  if (step === 0) {
    $view.innerHTML = `${dots(0)}<div class="hero"><div class="logo"></div><h1>Hi, I'm Ava</h1>
      <p class="muted">Your English speaking coach. Just talk — I listen, answer in voice, and fix your mistakes.<br><span class="ur">Bas bolte jaiye — main sunti hoon, awaaz mein jawab deti hoon aur ghaltiyan theek karti hoon.</span></p></div>
      <label for="nm">Your name · Aap ka naam</label><input id="nm" autocomplete="given-name" value="${esc(p.name)}" placeholder="e.g. Ali">
      <label>Your goal · Aap ka maqsad</label><div class="chips" id="gl">${Object.entries(program.GOALS).map(([k, g]) => `<button data-v="${k}" class="${(p.goal || 'daily') === k ? 'on' : ''}">${g.icon} ${esc(g.title)}</button>`).join('')}</div>
      <label>Your English now · Abhi aap ki English</label><div class="seg" id="lv">${[['A2', 'Beginner', 'Thori si'], ['B1', 'Some', 'Guzara'], ['B2', 'Good', 'Achi']].map(([v, a, b]) => `<button data-v="${v}" class="${(p.startLevel || 'B1') === v ? 'on' : ''}">${a}<br><small>${b}</small></button>`).join('')}</div>
      <label>Your pace · Aap ki raftaar</label><div class="seg" id="pc">${Object.entries(program.PACES).map(([k, x]) => `<button data-v="${k}" class="${(p.pace || 'standard') === k ? 'on' : ''}">${x.icon} ${x.title}<br><small>${x.min} min/day</small></button>`).join('')}</div>
      <p class="muted small">You can change goal and pace any time · Baad mein kabhi bhi badal sakte hain</p>
      <div class="foot"><button class="btn primary big" id="n">Continue · Aage</button>
      <label class="btn ghost" style="text-align:center">♻ I used Ava before — restore my progress<input type="file" id="imp0" accept="application/json,.json" hidden></label>
      <p class="muted small center">Backups are saved daily in Documents/AvaEnglish on your phone.</p></div>`;
    let pace = p.pace || 'standard', aim = p.goal || 'daily', lv = p.startLevel || 'B1';
    const pick = (id, set) => document.querySelectorAll(`#${id} button`).forEach(b => (b.onclick = () => { set(b.dataset.v); document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x === b)); }));
    pick('gl', v => (aim = v)); pick('lv', v => (lv = v));
    document.getElementById('imp0').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { store.importJson(await f.text()); toast('Progress restored ✓ · Purani progress wapas aa gayi', 4000); onboarding(store.s.settings.apiKey || MOCK ? 2 : 1); }
      catch (err) { toast(err.message, 5000); }
    };
    pick('pc', v => (pace = v));
    document.getElementById('n').onclick = () => {
      const n = document.getElementById('nm').value.trim();
      if (!n) { document.getElementById('nm').focus(); return toast('Please type your name · Naam likhiye'); }
      p.name = n; p.pace = pace; p.goalMin = program.PACES[pace].min; p.goal = aim; p.startLevel = lv; store.save();
      onboarding(MOCK ? 2 : 1);
    };
  } else if (step === 1) {
    $view.innerHTML = `${dots(1)}<h1>Connect the free AI</h1>
      <p class="muted">Ava uses Groq's free AI. You need a free key once — 2 minutes, no card.<br><span class="ur">Sirf aik dafa free key chahiye — 2 minute, koi card nahi.</span></p>
      <div class="card"><ol class="steps">
        <li>Tap <b>Get my free key</b> below and sign in with your Google account.<span class="ur">Neeche button dabayein, Google account se sign in karein.</span></li>
        <li>Tap <b>Create API Key</b>, type any name (e.g. <i>ava</i>), tap <b>Submit</b>.<span class="ur">"Create API Key" dabayein, koi bhi naam likhein, "Submit".</span></li>
        <li>Tap <b>Copy</b>, come back to this app, tap <b>Paste</b>, then <b>Connect</b>.<span class="ur">"Copy" dabayein, wapas is app mein aa kar "Paste" aur phir "Connect".</span></li></ol>
      <p class="muted small">Why? Every learner uses their own free key, so the app stays free for everyone.<span class="ur">Har user ki apni free key — is liye app sab ke liye muft hai.</span></p>
        <a class="btn" href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">🔑 Get my free key</a></div>
      <label for="key">Your key · Apni key</label><div class="row"><input id="key" class="keybox grow" placeholder="gsk_..." autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn small" id="paste">Paste</button></div>
      <p class="muted small">🔒 Saved only on this phone. Your voice goes to Groq only to be understood.</p>
      <div class="foot"><button class="btn primary big" id="test">Connect · Jorein</button><button class="btn ghost" id="back">Back</button></div>`;
    document.getElementById('back').onclick = () => onboarding(0);
    document.getElementById('paste').onclick = async () => {
      try { document.getElementById('key').value = (await navigator.clipboard.readText()).trim(); } catch { toast('Long-press the box and choose Paste'); }
    };
    document.getElementById('test').onclick = async e => {
      const k = document.getElementById('key').value.trim();
      if (!/^gsk_/.test(k)) return toast('A Groq key starts with gsk_ · Key gsk_ se shuru hoti hai', 4000);
      e.target.disabled = true; e.target.textContent = 'Connecting… · Jor rahe hain';
      try { S().models = {}; await newClient(k).testKey(); S().apiKey = k; _api = null; store.save(); onboarding(2); }
      catch (err) { toast(err.message, 6000); e.target.disabled = false; e.target.textContent = 'Connect · Jorein'; }
    };
  } else {
    $view.innerHTML = `${dots(2)}<div class="hero"><div class="logo"></div><h1>All set, ${esc(p.name)}!</h1>
      <p class="muted">Allow the microphone, then just speak. When you pause, Ava answers in voice. No typing needed.<br><span class="ur">Mic allow karein, phir bas boliye. Aap rukenge to Ava awaaz mein jawab degi.</span></p></div>
      <div class="foot"><button class="btn primary big" id="start">🎙 Allow mic & start talking</button></div>`;
    document.getElementById('start').onclick = async () => {
      try { await ensureMic(); } catch (e) { toast(e.message, 6000); }
      $tabs.hidden = false; go('talk');
    };
  }
}

// ---------------------------------------------------------------- home: one obvious action + one suggestion
function ringSvg(frac, size = 64) {
  const r = size / 2 - 6, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
  return `<svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--line)" stroke-width="6" fill="none"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--accent2)" stroke-width="6" fill="none" stroke-linecap="round"
    stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

function home() {
  const p = store.s.profile, d = store.day(), mins = d.speakS / 60;
  const hr = new Date().getHours();
  if (ctx.DATA.program && !p.goal) return program.goalPicker(ctx, () => go('home'));   // one-time, for people who joined before the plan
  const sc = ctx.DATA.program ? program.sessionCard(ctx) : null;
  $view.innerHTML = `<div class="row"><div class="grow"><p class="muted">${hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}</p>
      <h1>${esc(p.name)}</h1></div><div class="streak" aria-label="Streak">🔥 ${store.streak()}</div></div>
    ${updateBanner()}
    ${sc ? program.candoCard(ctx) + sc.html : `<button class="bigtalk" id="go"><span class="orb mini"></span><span class="t">Talk with Ava</span></button>`}
    ${sc && !sc.t.complete ? `<button class="li solo" id="free"><span class="ic">🎙</span><span class="grow"><b>Free talk with Ava</b><span class="muted small">Any topic, any time · Kisi bhi mauzoo par</span></span><span class="chev">›</span></button>` : ''}
    <div class="card goal"><div class="row"><div class="ringsm">${ringSvg(mins / p.goalMin)}</div><div class="grow">
      <b>${mins >= p.goalMin ? 'Speaking goal done today 🎉' : `${mins.toFixed(1)} / ${p.goalMin} min spoken today`}</b>
      <div class="muted small">${d.answers} answer${d.answers === 1 ? '' : 's'}${d.wpmN ? ` · ${Math.round(d.wpmSum / d.wpmN)} words/min` : ''} · ${store.s.xp || 0} XP</div></div></div></div>
    <details class="card fold" id="hwfold"><summary><b>Extra homework</b> <span class="muted small">· optional</span></summary><div id="hwbox"></div></details>`;
  bindUpdate($view);
  if (sc) {
    program.bindSession(ctx, $view, sc);
    program.bindCando(ctx, $view, () => go('home'));
    const free = document.getElementById('free'); if (free) free.onclick = () => go('talk');
  } else document.getElementById('go').onclick = () => go('talk');
  if (ctx.DATA.topics) { document.getElementById('hwbox').innerHTML = hw.homeworkCard(ctx); hw.bindHomework(ctx, document.getElementById('hwbox')); }
  else document.getElementById('hwfold').hidden = true;
}

// ---------------------------------------------------------------- progress never lost: daily backup file on the phone
async function autoBackup(force = false) {
  if (!isNative || MOCK) return;
  const s = store.s;
  if (!force && s.lastBackup === today()) return;
  const txt = store.exportJson();
  for (const name of ['AvaEnglish/ava-backup.json', `AvaEnglish/ava-backup-${Date.now()}.json`]) {
    try { await feat.saveNativeFile(name, txt); s.lastBackup = today(); store.save(); return; } catch { /* file owned by an older install → new name */ }
  }
}

// ---------------------------------------------------------------- talk (live voice call — voice first, captions not chat)
async function talk(opts = {}) {
  ctx.setTab('talk');
  document.body.classList.add('incall');
  $view.innerHTML = `<div class="call" id="callv">
    <div class="topbar"><button class="chip" id="chip" aria-label="Change how Ava teaches"></button><span class="grow"></span>
      <span class="calltime" id="ct">00:00</span>
      <button class="iconbtn" id="log" aria-label="Show the full conversation text">💬</button>
      <button class="iconbtn" id="type" aria-label="Type instead of speaking">⌨</button></div>
    <div class="feed" id="feed" hidden></div>
    <div class="caps" id="caps"><div class="cap-ava" id="capAva" role="button" tabindex="0" aria-label="Ava's last sentence — tap to repeat, slow down or translate"></div>
      <div class="cap-me" id="capMe"></div><div class="cap-fix" id="capFix" hidden></div></div>
    <div class="sheet" id="sheet" hidden></div>
    <div class="stage"><button class="orb" id="orb" aria-label="Tap to pause, or to interrupt Ava"></button>
      <div class="state" id="st" aria-live="polite">Starting…</div><div class="hint" id="hint"></div></div>
    <div class="typebar" id="tb" hidden><input id="ti" placeholder="Type your answer…" autocomplete="off" enterkeyhint="send"><button class="btn small primary" id="send">Send</button></div>
    <div class="callbar">
      <button class="cb" id="help"><span>💡</span>Help<small>Madad</small></button>
      <button class="cb" id="urdu"><span>🇵🇰</span>Urdu<small>Urdu mein</small></button>
      <button class="cb" id="pause"><span id="pi">⏸</span>Pause<small>Rokein</small></button>
      <button class="cb end" id="end"><span>✕</span>End<small>Khatam</small></button></div></div>`;
  const $ = id => document.getElementById(id);
  const feed = $('feed'), orb = $('orb'), st = $('st'), hint = $('hint'), capAva = $('capAva'), capMe = $('capMe'), capFix = $('capFix'), sheet = $('sheet');
  const history = [];
  let state = 'idle', paused = false, abort = null, alive = true, showLog = false;
  const session = { speakS: 0, answers: 0, mistakes: 0, lines: [], fixes: [], wpmSum: 0, wpmN: 0,
    scenario: opts.scenario?.title || null, mode: opts.mode || null, t0: Date.now() };
  const focus = store.categoryCounts()[0]?.[0];
  voice.rate = S().rate; voice.pick(S().voiceURI);
  $('chip').textContent = (opts.scenario ? `${opts.scenario.icon} ${opts.scenario.title}` : (MODES[opts.mode] || MODES.partner).title) + (opts.scenario ? '' : ' ▾');
  $('chip').onclick = () => { if (opts.scenario) return; cleanup?.(); cleanup = null; more.talkStart(ctx, true); };

  const scroll = () => (feed.scrollTop = feed.scrollHeight);
  const bubble = (who, text) => {
    const d = document.createElement('div'); d.className = `msg ${who}`; d.textContent = text; feed.appendChild(d); scroll();
    if (who === 'ava') { d.onclick = () => avaActions(d); capAva.textContent = text; capAva.dataset.full = text; capFix.hidden = true; }
    else { capMe.textContent = text ? `You: ${text}` : ''; }
    return d;
  };
  const card = html => { sheet.innerHTML = `<button class="x" aria-label="Close">✕</button>${html}`; sheet.hidden = false; sheet.querySelector('.x').onclick = () => (sheet.hidden = true); return sheet; };
  const STATES = {
    listening: ['Listening…', 'Boliye — main sun rahi hoon. Rukenge to jawab doongi.'],
    hearing: ['Hearing you…', 'Bolte rahiye… khatam ho to ruk jaiye'],
    thinking: ['Thinking…', 'Soch rahi hoon…'],
    speaking: ['Ava is speaking', S().headphones ? 'Bol kar rok sakte hain' : 'Rokne ke liye circle tap karein'],
  };
  const setState = (s, text, h) => { state = s; orb.className = 'orb ' + (paused ? 'paused' : s); st.textContent = text || STATES[s]?.[0] || ''; hint.textContent = h ?? STATES[s]?.[1] ?? ''; };
  const listen = () => {
    if (!alive) return;
    if (paused) return setState('idle', 'Paused', 'Continue: tap the circle · Jaari rakhne ke liye tap karein');
    setState('listening');
    if (mic) { mic.onEnd = onUtterance; mic.setPause(S().pauseMs); mic.setMax(90); setTimeout(() => alive && state === 'listening' && mic.listen(), 200); }
  };
  const lastQuestion = () => history.filter(h => h.role === 'assistant').slice(-1)[0]?.content || '';

  // tap what Ava said: repeat, slow, Urdu
  function avaActions(d) {
    if (d.nextElementSibling?.classList.contains('acts')) { d.nextElementSibling.remove(); return; }
    const text = d.dataset.full || d.textContent;
    if (!text) return;
    const row = document.createElement('div'); row.className = 'acts';
    row.innerHTML = '<button data-a="re">🔁 Repeat</button><button data-a="slow">🐢 Slow</button><button data-a="ur">🌐 Urdu</button><div class="tr small"></div>';
    d.after(row);
    row.onclick = async e => {
      const a = e.target.dataset.a; if (!a) return;
      mic?.mute();
      if (a === 're' || a === 'slow') { voice.stop(); const r = voice.rate; voice.rate = a === 'slow' ? 0.75 : S().rate; voice.say(text); setState('speaking'); setTimeout(() => (voice.rate = r), 50); }
      if (a === 'ur') {
        const tr = row.querySelector('.tr'); tr.textContent = 'Translating…';
        try { const u = await feat.toUrdu(ctx, text); tr.innerHTML = `${esc(u.roman)}<br><span dir="rtl" lang="ur">${esc(u.urdu)}</span>`; }
        catch (err) { tr.textContent = err.message; }
        if (state !== 'speaking') listen();
      }
    };
  }
  capAva.onclick = () => avaActions(capAva);

  async function respond(text, speechMs, words) {
    setState('thinking');
    sheet.hidden = true;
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
    const sys = [systemPrompt({ name: store.s.profile.name, focus, mode: opts.mode, scenario: opts.scenario }), feat.memoryPrompt(ctx),
      `The learner's English level is about ${store.level()} (CEFR). Use words and sentence lengths at that level or slightly above, so they understand you and still grow.`].filter(Boolean).join('\n');
    const msgs = [{ role: 'system', content: sys }, ...history.slice(-12)];
    const a = api();
    abort = new AbortController();
    // 1) verified correction (AI proposes, code checks) — spoken first if it arrives quickly
    let fixSpoken = false;
    const checkP = checkAnswer(a, null, text, q).then(r => {
      if (!alive || !r.mistakes.length) return;
      store.addMistakes(turn, r.mistakes); session.mistakes += r.mistakes.length; session.fixes.push(...r.mistakes);
      const best = stripFillers(r.mistakes[0].corrected || r.mistakes[0].correct);
      const fx = document.createElement('div'); fx.className = 'fix';
      fx.innerHTML = `✎ Better: ${esc(best)}<span class="why">${esc(r.mistakes.map(m => `${m.original} → ${m.correct}`).join(' · '))}</span>`;
      me.after(fx); scroll();
      capFix.innerHTML = `✎ <b>Better:</b> ${esc(best)}`; capFix.hidden = false;
      if (!fixSpoken) { fixSpoken = true; voice.say(`Quick fix: ${best}`, true); }
    }).catch(() => {});
    // 2) the reply, streamed and spoken sentence by sentence
    const ava = bubble('ava', '');
    let buf = '', queued = [], released = false;
    const release = () => { if (released) return; released = true; fixSpoken = true; queued.forEach(s => voice.say(s)); queued = []; };
    const gate = Promise.race([checkP, new Promise(r => setTimeout(r, 900))]).then(release);
    voice.onStart = () => alive && setState('speaking');
    try {
      const full = await a.chatStream(msgs, { temperature: 0.7, maxTokens: 160, signal: abort.signal,
        onDelta: (d, all) => {
          ava.textContent = all; ava.dataset.full = all; capAva.textContent = all; capAva.dataset.full = all; scroll(); buf += d;
          const [done, rest] = splitSentences(buf); buf = rest;
          for (const s of done) released ? voice.say(s) : queued.push(s);
        } });
      if (buf.trim()) released ? voice.say(buf) : queued.push(buf);
      history.push({ role: 'assistant', content: full.trim() });
      session.lines.push({ who: 'ava', text: full.trim() });
      turn.reply = full.trim(); store.save();
    } catch (e) {
      if (e.name !== 'AbortError') {
        ava.textContent = capAva.textContent = 'Sorry, I could not answer that. Please say it again. · Dobara boliye.';
        fail(e, () => respond(text, 0, null));
      }
    }
    await gate;
    if (!voice.busy) listen();
    else if (S().headphones && mic) setTimeout(() => alive && mic.listen(), 300);  // voice barge-in only with headphones
  }

  voice.onIdle = () => { if (alive && (state === 'speaking' || state === 'thinking')) listen(); };

  async function onUtterance(r) {
    if (!alive) return;
    if (voice.busy) voice.stop();
    setState('thinking', 'Writing down…', 'Aap ki baat likh rahi hoon…');
    try {
      const t = await api().transcribe(r.audio, { prompt: STT_PROMPT });
      if (!t.text || t.noSpeech || normWords(t.text).length === 0) { hint.textContent = ''; toast('I didn\'t catch that — say it again · Dobara boliye'); return listen(); }
      await respond(t.text, r.speechMs, t.words);
    } catch (e) { fail(e); listen(); }
  }

  // 💡 Help me answer
  $('help').onclick = async () => {
    if (state === 'thinking') return;
    voice.stop(); mic?.mute(); setState('thinking', 'Finding ideas…', 'Aap ke liye jawab soch rahi hoon');
    try {
      const h = await feat.hints(ctx, lastQuestion(), store.level());
      const c = card(`<b>💡 You could say… · Aap keh sakte hain</b>${h.answers.map(x => `<button class="say">🔊 ${esc(x)}</button>`).join('')}
        <div class="muted small" style="margin-top:6px">Phrases: ${h.phrases.map(esc).join(' · ')}</div><div class="muted small">Now say it in your own words · Ab apne alfaaz mein boliye</div>`);
      c.querySelectorAll('.say').forEach((b, i) => (b.onclick = () => { voice.stop(); voice.say(h.answers[i]); }));
    } catch (e) { fail(e); }
    listen();
  };

  // 🇵🇰 Say it in Urdu → hear the English → say it yourself
  $('urdu').onclick = async () => {
    if (state === 'thinking') return;
    if (!mic) return toast('Microphone needed for this · Mic ki ijazat dein');
    voice.stop();
    setState('hearing', 'Urdu mein boliye…', 'Jo kehna chahte hain Urdu mein kahiye, phir ruk jaiye');
    mic.setPause(1500); mic.setMax(30);
    mic.onEnd = async r => {
      mic.onEnd = onUtterance;
      setState('thinking', 'Translating…', 'English bana rahi hoon');
      try {
        const t = await api().transcribe(r.audio, {});
        const en = t.text ? await feat.urduToEnglish(ctx, t.text) : '';
        if (en) {
          const c = card(`<b>🇵🇰 → 🇬🇧 Say this · Ye boliye:</b><button class="say">🔊 ${esc(en)}</button><div class="muted small">You said: ${esc(t.text)}</div>`);
          c.querySelector('.say').onclick = () => { voice.stop(); voice.say(en); };
          voice.onStart = () => alive && setState('speaking');
          voice.say(`Try saying: ${en}`);
          return;   // onIdle → listen for the learner's attempt
        }
        toast('I didn\'t catch that · Samajh nahi aaya');
      } catch (e) { fail(e); }
      listen();
    };
    mic.listen();
  };

  $('log').onclick = () => {
    showLog = !showLog;
    feed.hidden = !showLog; $('caps').hidden = showLog; $('log').classList.toggle('on', showLog);
    if (showLog) scroll();
  };
  const tick = setInterval(() => { if (!alive) return clearInterval(tick); const s = Math.floor((Date.now() - session.t0) / 1000); $('ct') && ($('ct').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`); }, 1000);

  orb.onclick = () => {
    if (state === 'speaking' || voice.busy) { voice.stop(); abort?.abort(); return listen(); }
    paused = !paused; $('pi').textContent = paused ? '▶' : '⏸';
    if (paused) { mic?.mute(); setState('idle', 'Paused', 'Continue: tap the circle · Jaari rakhne ke liye tap karein'); } else listen();
  };
  $('pause').onclick = () => orb.onclick();
  $('type').onclick = () => { const tb = $('tb'); tb.hidden = !tb.hidden; $('type').classList.toggle('on', !tb.hidden); if (!tb.hidden) $('ti').focus(); };
  const sendTyped = () => { const i = $('ti'); const v = i.value.trim(); if (!v || state === 'thinking') return; i.value = ''; voice.stop(); mic?.mute(); respond(v, 0, null); };
  $('send').onclick = sendTyped;
  $('ti').onkeydown = e => e.key === 'Enter' && sendTyped();
  $('end').onclick = () => {
    cleanup?.(); cleanup = null;
    if (!session.answers) return go('home');
    const rec = feat.saveSession(ctx, session);
    feat.addXp(ctx, 10, 'session');
    autoBackup(true);
    feat.updateMemory(ctx, session.lines.filter(l => l.who === 'me').map(l => l.text));
    more.afterSession(ctx, session, () => feat.reportView(ctx, rec, {
      onPractise: rec.fixes.length ? () => practice(true) : null, onHome: () => go('home') }));
  };

  cleanup = () => { alive = false; document.body.classList.remove('incall'); clearInterval(tick); abort?.abort(); voice.stop(); voice.onIdle = voice.onStart = null; if (mic) { mic.mute(); mic.onEnd = mic.onStart = mic.onLevel = null; } };

  try { await ensureMic(); } catch (e) { toast(e.message, 7000); $('tb').hidden = false; }
  if (mic) {
    mic.onStart = () => { if (state === 'speaking' && S().headphones) { voice.stop(); abort?.abort(); } if (state !== 'thinking' && st.textContent !== 'Urdu mein boliye…') setState('hearing'); };
    mic.onEnd = onUtterance;
    mic.onLevel = lv => { if (state === 'listening' || state === 'hearing') orb.style.transform = `scale(${1 + Math.min(0.35, lv * 6)})`; else orb.style.transform = ''; };
  }
  if (opts.scenario) card(`<b>${esc(opts.scenario.icon)} ${esc(opts.scenario.title)}</b><br><span class="muted small">${esc(opts.scenario.goal)}</span>`);
  const remembered = (store.s.memory || []).length && !opts.scenario;
  const opener = opts.scenario?.opener || opts.opener || (remembered
    ? `Hi ${store.s.profile.name}, good to talk again! What's new since last time?`
    : `Hi ${store.s.profile.name}! ${['How was your day so far?', 'What did you do this morning?', 'What are your plans for this weekend?', 'Tell me about your work or studies.'][new Date().getDate() % 4]}`);
  bubble('ava', opener);
  history.push({ role: 'assistant', content: opener }); session.lines.push({ who: 'ava', text: opener });
  voice.onStart = () => alive && setState('speaking');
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
  $view.innerHTML = `<h1>Progress</h1>${ctx.DATA.program ? program.journeyCard(ctx) : ''}
    <div class="grid2"><div class="card"><div class="muted small">Total speaking</div><div class="stat">${totalMin.toFixed(0)} min</div></div>
    <div class="card"><div class="muted small">Streak</div><div class="stat">${store.streak()} 🔥</div></div></div>
    <div class="card"><h2>Minutes spoken — 14 days</h2>${has ? `<div class="bars">${mins.map(m => `<div class="b ${m ? '' : 'zero'}" style="height:${Math.max(3, (m / max) * 100)}%" title="${m.toFixed(1)} min"></div>`).join('')}</div>
      <div class="blbl">${days.map((d, k) => `<span>${k % 2 ? '' : d.slice(8)}</span>`).join('')}</div>` : '<p class="muted">Not enough data yet — start talking.</p>'}</div>
    <div class="card"><h2>Speaking speed</h2>${wpm.length >= 2 ? `<p><span class="stat">${Math.round(wpm[wpm.length - 1])}</span> <span class="muted">words/min (latest day) · first: ${Math.round(wpm[0])}</span></p><p class="muted small">Natural conversation is usually 110–150 words/min.</p>` : '<p class="muted">Not enough data yet.</p>'}</div>
    <div class="card"><h2>Mistakes</h2><p><b>${total}</b> found · <b>${fixed}</b> fixed (correct in 4 spaced reviews)</p>
      ${cats.length ? cats.slice(0, 6).map(([c, n]) => `<div class="small">${esc((RULES[c] || RULES.other).title)} · ${n}</div><div class="hbar"><div style="width:${(n / cats[0][1]) * 100}%"></div></div>`).join('') : '<p class="muted">Not enough data yet.</p>'}
      <p class="muted small">Activity (minutes, streak) is not the same as improvement — improvement shows when the same mistake types get fewer.</p></div>
    <div id="more"></div>`;
  document.getElementById('roadmap')?.addEventListener('click', () => program.roadmap(ctx, () => go('progress')));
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
    ${ctx.DATA.program ? `<h2 class="sect">My plan · Mera plan</h2><div class="list">
      <button class="li" id="sgoal"><span class="ic">${(program.GOALS[store.s.profile.goal] || program.GOALS.daily).icon}</span><span class="grow"><b>Goal: ${esc((program.GOALS[store.s.profile.goal] || program.GOALS.daily).title)}</b><span class="muted small">Role-plays follow your goal</span></span><span class="chev">›</span></button>
      <button class="li" id="space"><span class="ic">${(program.PACES[store.s.profile.pace] || program.PACES.standard).icon}</span><span class="grow"><b>Pace: ${esc((program.PACES[store.s.profile.pace] || program.PACES.standard).title)}</b><span class="muted small">${esc((program.PACES[store.s.profile.pace] || program.PACES.standard).sub)}</span></span><span class="chev">›</span></button>
      <button class="li" id="sroad"><span class="ic">🗺</span><span class="grow"><b>Roadmap</b><span class="muted small">Repeat or jump to any week</span></span><span class="chev">›</span></button></div>` : ''}
    <h2 class="sect">Share Ava · Doston ko bhejein</h2><div class="list">
      <button class="li" id="wa"><span class="ic">💬</span><span class="grow"><b>Send on WhatsApp</b><span class="muted small">Free for everyone · Sab ke liye muft</span></span><span class="chev">›</span></button>
      <button class="li" id="cpl"><span class="ic">🔗</span><span class="grow"><b>Copy download link</b><span class="muted small">Android phones</span></span></button></div>
    <div class="card"><h2>Voice</h2><label>Ava's voice</label><select id="voice">${vs.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === s.voiceURI ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('') || '<option>Default</option>'}</select>
      <label>Speed: <span id="rv">${s.rate.toFixed(1)}</span></label><input id="rate" type="range" min="0.7" max="1.3" step="0.1" value="${s.rate}">
      <button class="btn small" id="tv" style="margin-top:10px">🔊 Test voice</button>
      <label>Wait before answering</label><select id="pause">${[[800, 'Quick (0.8 s)'], [1100, 'Normal (1.1 s)'], [1600, 'Patient (1.6 s)'], [2200, 'Very patient (2.2 s)']].map(([v, l]) => `<option value="${v}" ${v === s.pauseMs ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="row" style="color:var(--fg)"><input type="checkbox" id="hp" style="width:auto" ${s.headphones ? 'checked' : ''}> I use headphones (interrupt Ava just by talking)</label></div>
    <div class="card"><h2>AI connection</h2>
      <p class="small">${s.models?.chat ? '<span class="good">● Connected</span> — Ava picks the best AI your key allows, automatically.' : '<span class="bad">● Not checked yet</span>'}</p>
      <label>Groq API key</label><input id="key" class="keybox" value="${s.apiKey ? s.apiKey.slice(0, 7) + '…' + s.apiKey.slice(-4) : ''}" placeholder="gsk_..." autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="btn small" id="recheck" style="margin-top:8px">Re-check connection</button>
      <details class="small" style="margin-top:8px"><summary class="muted">Technical details</summary><p class="muted">Talking: ${esc(s.models?.chat || '—')}<br>Checking: ${esc(s.models?.check || '—')}<br>Listening: ${esc(s.models?.stt || '—')}</p></details></div>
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
  if ($('sgoal')) {
    $('sgoal').onclick = () => program.goalPicker(ctx, () => go('settings'));
    $('space').onclick = () => program.pacePicker(ctx, () => go('settings'));
    $('sroad').onclick = () => program.roadmap(ctx, () => go('settings'));
  }
  const shareText = `Ava app se English bolna seekhein — free AI teacher jo awaaz mein baat karti hai aur ghaltiyan theek karti hai. 3 mahine ka plan, apni raftaar se. Android ke liye download karein: ${APK_URL}`;
  $('wa').onclick = () => { location.href = 'https://wa.me/?text=' + encodeURIComponent(shareText); };
  $('cpl').onclick = async () => { try { await navigator.clipboard.writeText(APK_URL); toast('Link copied ✓ · Link copy ho gaya'); } catch { toast(APK_URL, 8000); } };
  $('tv').onclick = () => { voice.stop(); voice.rate = +$('rate').value; voice.pick($('voice').value); voice.say('Hi! This is how I will sound when we talk.'); };
  $('save').onclick = async () => {
    store.s.profile.name = $('nm').value.trim() || store.s.profile.name;
    store.s.profile.goalMin = Math.max(5, Math.min(120, +$('goal').value || 30));
    Object.assign(s, { voiceURI: $('voice').value, rate: +$('rate').value, pauseMs: +$('pause').value, headphones: $('hp').checked,
      theme: $('theme').value });
    const k = $('key').value.trim();
    if (k.startsWith('gsk_') && !k.includes('…')) {
      try { s.models = {}; await newClient(k).testKey(); s.apiKey = k; } catch (e) { return toast(e.message, 4000); }
    }
    if (isNative) {
      s.reminder = $('rem').checked; s.reminderTime = $('remt').value || '20:00';
      const r = await setReminder(s.reminder, s.reminderTime).catch(() => 'error');
      if (r === 'denied') { s.reminder = false; toast('Notifications are off for Ava in Android settings.', 4000); }
    }
    store.save(); applyTheme(); toast('Saved');
  };
  $('recheck').onclick = async () => {
    $('recheck').disabled = true; $('recheck').textContent = 'Checking…';
    try { _api = null; s.models = {}; await api().testKey(); toast('Connected ✓'); settings(); }
    catch (e) { toast(e.message, 5000); $('recheck').disabled = false; $('recheck').textContent = 'Re-check connection'; }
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
    ctx.DATA.program = await load('data/program.json');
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
  autoBackup();
  // check once in the background; show the Update banner on Home if a newer build exists
  checkForUpdate().then(u => { if (u?.available && currentTab === 'home') go('home'); });
}
boot();
