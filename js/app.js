import { escapeHtml as esc, drillTarget, fixWords, fluency, normWords, repeatMatches, safeTag, stripFillers } from './check.js';
import { celebrate } from './celebrate.js';
import { makeClient } from './groq.js';
import { Mic } from './mic.js';
import { looksDone, stripEcho } from './vad.js';
import { Store, addDays, dayOf, today } from './store.js';
import { MODES, MockApi, checkAnswer, checkPractice, openerPrompt, speakable, splitMeaning, systemPrompt } from './tutor.js';
import { Voice, splitSentences } from './tts.js';
import * as more from './more.js';
import * as feat from './features.js';
import * as hw from './homework.js';
import * as ielts2 from './ielts2.js';
import * as program from './program.js';
import { watch as watchIcons, svg } from './icons.js';
import * as langs from './langs.js';
import * as offline from './offline.js';
import * as easy from './easy.js';
import * as levels from './levels.js';
import * as listen from './listen.js';
import { packPlan } from './rolepacks.js';
import * as rmap from './roadmap.js';
import * as lpath from './langpath.js';
import * as secure from './secure.js';
import * as sched from './schedule.js';
import * as rmplan from './rmplan.js';
import * as path from './path.js';
import * as help from './help.js';
import { TOPICS, randomTopic, topicOfDay } from './topics.js';
import { APK_URL, REPO, openLink, NativeVoice, checkUpdate, exitApp, installedBuild, isNative, onBack, openUpdate, setReminder, onReminderTap, testReminder, setAlarm, testAlarm, alarmScreenSettings, takeAlarmStart, screenBars } from './native.js';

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
  return `<div class="card upd"><div class="row"><div class="grow"><b>⬆ New version available</b><div class="muted small">Build ${update.latest} (you have ${update.installed}). Your progress is kept, no need to uninstall.</div></div>
    <button class="btn small primary" data-upd>Update</button></div></div>`;
}

let upWaitPerm = false;   // the learner went to allow installs: the next tap uses the file already downloaded
function bindUpdate(root) {
  root.querySelectorAll('[data-upd]').forEach(b => (b.onclick = async () => {
    if (b.disabled) return;
    b.disabled = true; const label = b.textContent; b.textContent = 'Starting';
    try {
      const r = await openUpdate(p => { b.textContent = p >= 0 ? `Downloading ${p}%` : 'Downloading'; }, { reuse: upWaitPerm });
      upWaitPerm = r === 'permission';
      if (r === 'permission') toast('Turn on Allow from this source for Ava, then come back and tap Update again.', 8000);
      else if (r === 'opened') toast('Tap Update on the next screen. Your progress stays.', 6000);
      else toast('The download opens in your browser. When it finishes, open the file and tap Update.', 8000);
    } catch (e) { toast(e?.message || 'Download failed. Check your internet and try again.', 6000); }
    b.disabled = false; b.textContent = upWaitPerm ? 'Update now' : label;
  }));
}

const MOCK = new URLSearchParams(location.search).has('mock');
const store = new Store();
const voice = isNative ? new NativeVoice() : new Voice();
let currentTab = 'home', meOpen = null;   // meOpen: the settings page open inside Me
const $view = document.getElementById('view');
const $tabs = document.getElementById('tabs');
let RULES = {}, QUICK = [];
let mic = null;
let cleanup = null;           // called when leaving a view
const STT_PROMPT = 'Umm, uh, so I go to office yesterday, and, er, he don\'t know. Like, I am thinking that...';
const SAMPLE = { es: '¡Hola! Así sonaré cuando hablemos.', fr: 'Bonjour ! Voici ma voix quand nous parlerons.', de: 'Hallo! So klinge ich, wenn wir sprechen.',
  zh: '你好！我们聊天时我就是这个声音。', ar: 'مرحبا! هكذا سيكون صوتي عندما نتحدث.', ja: 'こんにちは！話すときはこの声です。', ko: '안녕하세요! 대화할 때 이런 목소리예요.',
  it: 'Ciao! Questa è la mia voce quando parliamo.', pt: 'Olá! Esta é a minha voz quando conversarmos.', ru: 'Привет! Так я буду звучать, когда мы будем говорить.', tr: 'Merhaba! Konuşurken sesim böyle olacak.' , cs: 'Ahoj! Takhle budu znít, když spolu budeme mluvit.' };

// One shared client per key. It picks working models itself and remembers them (self-healing if Groq
// removes or restricts a model — the cause of "AI model not available").
let _api = null;
const newClient = key => makeClient(key, { models: store.s.settings.models || {}, onModels: m => { store.s.settings.models = m; store.save(); } });
const api = () => {
  if (MOCK) return new MockApi();
  if (!store.s.settings.apiKey) throw new Error('This needs your free key. Add it in Me. ');
  if (!_api || _api.key !== store.s.settings.apiKey) _api = newClient(store.s.settings.apiKey);
  return _api;
};
const S = () => store.s.settings;
const BLOCKED_MSG = 'Notifications are blocked for Ava. Open Android Settings then Apps then Ava then Notifications and turn them on.';
// what the reminders say: today's streak, whether today is already done, and the coming topics
function reminderInfo() {
  const d0 = store.s.days[today()], mins = (d0?.speakS || 0) / 60;
  const topics = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return topicOfDay(d).title; });
  return { doneToday: mins >= Math.min(5, store.s.profile.goalMin || 5) || (d0?.answers || 0) >= 12,   // 12 typed answers count as practice too
    streak: store.streak(), name: store.s.profile.name, topics };
}
function armReminder() {
  if (!isNative) return Promise.resolve('off');
  const on = !!S().reminder, ring = S().reminderStyle === 'alarm', at = S().reminderTime || '20:00', days = S().reminderDays || 127, info = { ...reminderInfo(), days };
  return armLast = armLast.then(async () => {   // one after the other; the kind that is not chosen is always switched off
    try {
      if (on && ring) { await setReminder(false); const r = await setAlarm(true, at, days, info); alarmNext = r.next || 0; alarmScreen = r.fullScreen !== false; return r.state; }
      await setAlarm(false, at, days); alarmNext = 0;
      return await setReminder(on, at, info);
    } catch { return 'error'; }
  });
}
let armLast = Promise.resolve(), alarmNext = 0, alarmScreen = true;
// 20:00 the way this phone writes the time, for example 8:00 PM
const niceTime = t => { const [h, m] = String(t || '20:00').split(':').map(Number); return new Date(2026, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function reminderDaysText() {
  const m = S().reminderDays || 127;
  return m === 127 ? 'Every day' : m === 62 ? 'Monday to Friday' : [1, 2, 3, 4, 5, 6, 0].filter(i => m & (1 << i)).map(i => DAY_NAMES[i]).join(', ');
}
// Start was tapped on the alarm: unlock first when there is a PIN, then the talk opens by itself
async function alarmStart() {
  if (!isNative || !(await takeAlarmStart())) return;
  await secure.whenUnlocked();
  if (store.ready && !document.body.classList.contains('incall')) talk();
}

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

// light by default; dark or "match my phone" in Settings
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = S().theme === 'auto' ? (darkMq.matches ? 'dark' : 'light') : S().theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#0B1028' : '#F6F7FA');
  if (isNative) screenBars(t === 'dark');
}
darkMq.addEventListener?.('change', () => { applyTheme(); if (isNative) setTimeout(applyTheme, 400); });   // Android repaints its bars on a change: set ours again

async function ensureMic() {
  if (MOCK) return null;
  if (mic) return mic;
  mic = new Mic({ pauseMs: S().pauseMs });
  try { await mic.open(); }
  catch (e) { mic = null; throw new Error(isNative ? 'Microphone not allowed. Open Android Settings → Apps → Ava English → Permissions → Microphone → Allow.' : 'Microphone blocked. Allow the microphone for this site in your browser settings, then try again.'); }
  return mic;
}

// the free AI services a learner can connect; the key itself tells the app which one it is
const PROV = {
  groq: { name: 'Groq', tag: 'Recommended. Fastest voice', url: 'https://console.groq.com/keys', make: 'Create API Key', ph: 'gsk_...', re: /^gsk_/ },
  gemini: { name: 'Google Gemini', tag: 'Second free option', url: 'https://aistudio.google.com/apikey', make: 'Create API key', ph: 'AIza...', re: /^AIza/ } };
const provOf = k => (PROV.gemini.re.test(k || '') ? 'gemini' : 'groq');

function go(tab) {
  if (tab !== 'settings' || currentTab !== 'settings') meOpen = null;
  currentTab = tab;
  cleanup?.(); cleanup = null;
  voice.stop();
  syncVoiceLang();
  mic?.mute();
  [...$tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  ({ home, talk: () => more.talkStart(ctx), practice: () => more.hub(ctx), progress, settings }[tab] || home)();
  window.scrollTo(0, 0);
  $view.classList.remove('enter'); void $view.offsetWidth; $view.classList.add('enter');   // cards rise in, one after another
  clearTimeout(go.t); go.t = setTimeout(() => $view.classList.remove('enter'), 700);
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
  releaseMic() { try { mic?.close(); } catch {} mic = null; },
  setCleanup(f) { cleanup?.(); cleanup = f; },
  setTab(tab) { currentTab = tab; [...$tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); },
  addXp: n => feat.addXp(ctx, n),
  feat, hw, more, ielts2, program,
  talk: opts => talk(opts),
  practiceCards: fromSession => practice(fromSession),
  quickFire: () => quickFire(),
};
// every finished drill earns XP
const _addDrill = store.addDrill.bind(store);
store.addDrill = (...a) => { _addDrill(...a); feat.addXp(ctx, 15, 'drill'); };
$tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

// ---------------------------------------------------------------- onboarding (short steps, one decision each)
const OB = 7;
function dots(i) { return `<div class="dots" aria-label="Step ${i + 1} of ${OB}">${Array.from({ length: OB }, (_, k) => `<span class="${k <= i ? 'on' : ''}"></span>`).join('')}</div>`; }
function onboarding(step = 0) {
  $tabs.hidden = true;
  const p = store.s.profile, $ = id => document.getElementById(id);
  const backBtn = to => `<button class="back" id="obk">‹ Back</button>`;
  const bindBack = to => { const b = $('obk'); if (b) b.onclick = () => onboarding(to); };
  window.scrollTo(0, 0);
  if (step === 0) {
    $view.innerHTML = `<div class="welcome"><img class="wlogo" src="icons/icon.svg" alt="" width="76" height="76">
      <p class="wbrand">Ava English</p><h1>Speak English with confidence</h1>
      <p class="lead">Your personal speaking coach. You talk, Ava listens, answers in voice and helps you fix each mistake.</p></div>
      <div class="wfeat">${[['mic', 'Speak from day one', 'Real talks, not only reading'], ['check', 'Fix mistakes as you go', 'Short clear corrections'], ['map', 'A plan for your goal', 'Job, interview or daily life']].map(([i, t, d]) => `<div class="wf"><span class="wfi">${svg(i, 20)}</span><span><b>${t}</b><span>${d}</span></span></div>`).join('')}</div>
      <div class="card wname"><label for="nm">What should Ava call you?</label><input id="nm" autocomplete="given-name" value="${esc(p.name)}" placeholder="Your first name">
      <button class="btn primary big" id="n">Get started</button></div>
      <label class="wlink">I used Ava before. Restore my progress<input type="file" id="imp0" accept="application/json,.json" hidden></label>
      <p class="wfoot">${svg('lock', 14)} Free. Your progress stays on this phone.</p>`;
    $('imp0').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { store.importJson(await f.text()); toast('Progress restored ✓', 4000); onboarding(store.s.settings.apiKey || MOCK ? 6 : 5); }
      catch (err) { toast(err.message, 5000); }
    };
    const next = () => {
      const n = $('nm').value.trim();
      if (!n) { $('nm').focus(); return toast('Please type your name'); }
      p.name = n.slice(0, 40); store.save(); onboarding(1);
    };
    $('n').onclick = next; $('nm').onkeydown = e => e.key === 'Enter' && next();
  } else if (step === 1) {
    const cur = langs.langOf(store.s);
    $view.innerHTML = `${dots(1)}${backBtn()}<h1>Which language do you want to speak?</h1><p class="lead">Talk with Ava in any of these. English also has the full course.</p>${langs.langList(cur)}`;
    bindBack(0);
    $view.querySelectorAll('[data-lang]').forEach(b => (b.onclick = () => {
      p.lang = b.dataset.lang; store.save();
      if (p.lang === 'en') return onboarding(2);
      langs.levelPick(ctx, p.lang, () => onboarding(MOCK || S().apiKey ? 6 : 5), () => onboarding(1));
    }));
  } else if (step === 2) {
    const cur = p.startLevel || '';
    $view.innerHTML = `${dots(2)}${backBtn()}<h1>How is your English now?</h1><p class="lead">Ava talks at your level. No level is too low or too high.</p>
      <div class="list">${Object.entries(program.LEVELS).map(([k, x]) => `<button class="li ${cur === k ? 'sel' : ''}" data-v="${k}"><span class="ic lvic">${k}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.sub)}</span></span><span class="chev">›</span></button>`).join('')}</div>
      <p class="muted small center" style="margin-top:14px">Not sure? Pick the closest one. You can take a level check later.</p>`;
    bindBack(1);
    $view.querySelectorAll('[data-v]').forEach(b => (b.onclick = () => { program.setLevel(ctx, b.dataset.v); onboarding(3); }));
  } else if (step === 3) {
    const cur = p.obPath || '';
    $view.innerHTML = `${dots(3)}${backBtn()}<h1>What do you need English for?</h1><p class="lead">Pick one main goal. Ava makes a day by day plan for it. You can practise everything else too.</p>
      <div class="list">${path.PATHS.map(x => `<button class="li ${cur === x.id ? 'sel' : ''}" data-p="${x.id}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.sub)}</span></span><span class="chev">›</span></button>`).join('')}</div>`;
    bindBack(2);
    $view.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => { p.obPath = b.dataset.p; store.save(); onboarding(4); }));
  } else if (step === 4) {
    const P0 = path.pathOf(p.obPath) || path.pathOf('pro');
    let days = p.obDays || 90, pace = p.pace || 'standard';
    $view.innerHTML = `${dots(4)}${backBtn()}<div class="eyebrow">${esc(P0.title)}</div><h1>Your timeline</h1><p class="lead">How long do you want to work on this goal? Ava spreads the plan over these days.</p>
      ${rmplan.tlPicker('obtl', rmplan.RM_TIMELINES, days)}
      <div class="sect">Time each day</div><div class="list" id="pc">${Object.entries(program.PACES).map(([k, x]) => `<button class="li ${pace === k ? 'sel' : ''}" data-v="${k}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small">${esc(x.sub)}</span></span></button>`).join('')}</div>
      <p class="muted small">You can change both any time. Your progress stays.</p>
      <div class="foot"><button class="btn primary big" id="n">Continue</button></div>`;
    bindBack(3);
    rmplan.bindTlPicker($view, 'obtl', d => (days = d));
    $view.querySelectorAll('#pc [data-v]').forEach(b => (b.onclick = () => { pace = b.dataset.v; $view.querySelectorAll('#pc [data-v]').forEach(x => x.classList.toggle('sel', x === b)); }));
    $('n').onclick = () => { p.obDays = days; program.setPace(ctx, pace); store.save(); onboarding(MOCK || S().apiKey ? 6 : 5); };
  } else if (step === 5) {
    const pv = PROV[p.obProv] ? p.obProv : 'groq', P = PROV[pv];
    $view.innerHTML = `${dots(5)}${backBtn()}<p class="eyebrow">One-time setup</p><h1>Connect the smart coach</h1>
      <p class="lead">Ava's smart replies run on a free AI service. Choose one, make a free key once. About 2 minutes, no card needed.</p>
      <div class="provs">${Object.entries(PROV).map(([k, v]) => `<button class="prov${k === pv ? ' on' : ''}" data-pv="${k}"><b>${v.name}</b><span>${v.tag}</span></button>`).join('')}</div>
      <div class="card"><ol class="steps">
        <li>Tap <b>Get my free key</b> and sign in with Google.</li>
        <li>Tap <b>${P.make}</b>. Give it any name like <i>ava</i>.</li>
        <li>Copy the key and come back here. Tap <b>Paste</b> and then <b>Connect</b>.</li></ol>
        <a class="btn soft" href="${P.url}" target="_blank" rel="noopener noreferrer">🔑 Get my free ${P.name} key</a></div>
      <label for="key">Paste your key</label><div class="row"><input id="key" class="keybox grow" placeholder="${P.ph}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn small" id="paste">Paste</button></div>
      <p class="muted small">🔒 Saved only on this phone. Every learner uses their own free key. That is how Ava stays free for everyone.</p>
      <div class="foot"><button class="btn primary big" id="test">Connect</button><button class="btn ghost" id="skipk">Try first without a key</button><p class="muted small center">Without a key you still get offline practice: phrases, lessons, words and drills. Add a key later in Me.</p></div>`;
    $('skipk').onclick = () => { p.skipKey = true; store.save(); onboarding(6); };
    $view.querySelectorAll('[data-pv]').forEach(b => (b.onclick = () => { p.obProv = b.dataset.pv; store.save(); onboarding(5); }));
    bindBack(langs.langOf(store.s) === 'en' ? 4 : 1);
    $('paste').onclick = async () => {
      try { $('key').value = (await navigator.clipboard.readText()).trim(); } catch { toast('Long-press the box and choose Paste'); }
    };
    $('test').onclick = async e => {
      const k = $('key').value.trim(), btn = e.currentTarget;
      if (!secure.looksLikeKey(k)) return toast('Paste the full key. A Groq key starts with gsk_ and a Google key with AIza', 5000);
      btn.disabled = true; btn.textContent = 'Connecting…';
      try { S().models = {}; await newClient(k).testKey(); await secure.saveKey(store, k); _api = null; onboarding(6); }
      catch (err) { toast(err.message, 6000); btn.disabled = false; btn.textContent = 'Connect'; }
    };
  } else {
    $view.innerHTML = `${dots(6)}<div class="hero"><div class="logo">${svg('message', 44)}</div><h1>All set, ${esc(p.name)}!</h1>
      <p class="lead">Allow the microphone, then just speak. When you pause, Ava answers in voice. No typing needed.</p></div>
      ${langs.langOf(store.s) !== 'en' ? `<div class="card"><b>${esc(langs.lang(store.s).name)}</b><p class="muted small" style="margin:4px 0 0">Level ${esc(langs.langLevel(store.s))} · talks, topics, role plays and instant corrections. Switch language any time from Home.</p></div>` : ''}
      <div class="card"${langs.langOf(store.s) !== 'en' ? ' hidden' : ''}><b>Your plan</b><div class="obsum">${[['Goal', (path.pathOf(p.obPath) || path.pathOf('pro')).title], ['Level', `${p.startLevel || 'B1'} ${(program.LEVELS[p.startLevel] || program.LEVELS.B1).title}`], ['Timeline', rmplan.tlLabel(p.obDays || 90)], ['Each day', program.PACES[p.pace || 'standard'].sub]].map(([k, v]) => `<div class="obrow"><span class="muted">${k}</span><b>${esc(v)}</b></div>`).join('')}</div></div>
      ${isNative ? `<div class="card"><b>Remind me every day</b>
        <div class="chips" id="remc" style="margin-top:10px">${[['09:00', 'Morning 9 am'], ['13:00', 'Afternoon 1 pm'], ['20:00', 'Evening 8 pm'], ['22:00', 'Night 10 pm'], ['', 'No thanks']].map(([v, l]) => `<button data-t="${v}" class="${v === '20:00' ? 'on' : ''}">${l}</button>`).join('')}</div></div>` : ''}
      <div class="card"><b>Protect Ava with a PIN</b><p class="muted small" style="margin:4px 0 10px">Your CV, job plans and progress stay private. Ava asks for the PIN when it opens.</p><button class="btn" id="obpin">${S().lock?.hash ? 'PIN is set' : 'Set a PIN'}</button></div>
      <div class="foot"><button class="btn primary big" id="start">🎙 Allow mic and start</button></div>`;
    $('obpin').onclick = () => !S().lock?.hash && setPinFlow(() => { $('obpin').textContent = 'PIN is set'; });
    let remAt = '20:00';
    $view.querySelectorAll('#remc button').forEach(b => (b.onclick = () => { remAt = b.dataset.t; $view.querySelectorAll('#remc button').forEach(x => x.classList.toggle('on', x === b)); }));
    $('start').onclick = async () => {
      try { await ensureMic(); } catch (e) { toast(e.message, 6000); }
      if (isNative) {
        S().reminder = !!remAt; if (remAt) S().reminderTime = remAt; store.save();
        if ((await armReminder()) === 'denied') { S().reminder = false; store.save(); }
      }
      $tabs.hidden = false;
      if (langs.langOf(store.s) === 'en' && p.obPath && !path.currentPath(store.s)) return path.quickStart(ctx, p.obPath, p.obDays || 90);   // the plan is ready on Home
      go('home');
    };
  }
}

// ---------------------------------------------------------------- home: one obvious action, then a few clear choices
function ringSvg(frac, size = 64) {
  const r = size / 2 - 6, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
  return `<svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--line)" stroke-width="6" fill="none"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--accent2)" stroke-width="6" fill="none" stroke-linecap="round"
    stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

// the voice speaks the language being practised
function syncVoiceLang(code = langs.langOf(store.s)) {
  voice.lang = langs.LANGS[code]?.tag || 'en-US';
  voice.pick(S().voiceURI);
}

function lastTalk() { const c = langs.langOf(store.s); return (store.s.sessions || []).filter(x => x.answers > 0 && (x.lines || []).length && (x.lang || 'en') === c).slice(-1)[0] || null; }

function home() {
  const p = store.s.profile, due = store.dueMistakes().length, code = langs.langOf(store.s), L = langs.LANGS[code], en = code === 'en';
  const hr = new Date().getHours();
  if (en && !p.goal) { const cp = path.currentPath(store.s); p.goal = (cp && path.pathOf(cp.id)?.goal) || 'daily'; store.save(); }   // the goal comes from the plan; Home itself asks for a plan when there is none
  const sc = en && ctx.DATA.program ? program.sessionCard(ctx) : null;
  const tod = topicOfDay(), last = lastTalk();
  // 1 the one thing to do next: the goal plan
  const rm = activePlan(), n = rm.stages.length, cur = rmap.currentStage(store, rm);
  const st = cur < n ? rmap.stageState(store, rm, cur) : null;
  const part = !st ? null : !st.learned ? ['Learn', 'Key ideas phrases and a model answer'] : !st.talks ? ['Practise', 'Talk with Ava on this step'] : ['Check', `Pass the check to open step ${cur + 2 > n ? n : cur + 2}`];
  const pct = Math.round((Math.min(cur, n) / n) * 100), stg = st ? rm.stages[cur] : null;
  const goLabel = !st ? 'Choose a new plan' : !st.learned && !st.talks ? `Start step ${cur + 1}` : `Continue step ${cur + 1}`;
  // the voice hero for plans in any language: the step, then one big round button
  const hero = `<section class="card hero2card" id="todaycard">
      <div class="row"><div class="eyebrow grow">${stg?.lv ? `Level ${stg.lv}. ` : ''}Step ${Math.min(cur + 1, n)} of ${n}</div><button class="linkbtn" id="plans">All steps</button></div>
      <h2 class="h2 vtitle">${esc(stg ? stg.title : rm.title)}</h2>
      <p class="muted small vsub">${esc(rm.title)}. ${pct}% done</p>
      ${st ? `<button class="vgo" id="plango" aria-label="${goLabel}"><span class="vring" style="--p:${pct}"><span class="vcore">${svg('mic', 34)}</span></span><b>${goLabel}</b></button>
      <div class="schitems vitems"><span>${part[0]}: ${esc(part[1])}</span></div>` : `<p class="good">You finished this plan.</p><button class="btn primary big" id="plango">Choose a new plan</button>`}</section>`;
  // 2 quick actions
  const qb = (id, icon, label) => `<button class="qbtn" id="${id}"><span class="qi">${icon}</span><span>${label}</span></button>`;
  const quick = `<div class="qrow">${qb('free', '🎙', 'Talk now')}${qb('rnd', '🎲', 'New topic')}${qb('rev', '🔁', due ? `Mistakes ${due}` : 'Mistakes')}${qb('job', '💼', 'My job')}</div>`;
  // 3 the daily course (English): compact, steps on demand
  const plan = sc ? sched.buildSchedule({ ...ctx.DATA, drills: more.DRILLS }, store.s) : null, pday = plan?.days.find(d => d.next);
  const course = !sc ? '' : `<section class="card course">
      <div class="row"><div class="grow"><div class="eyebrow">Daily course</div><b>Week ${sc.t.week.week} day ${((sc.t.n - 1) % 7) + 1}: ${esc(sc.t.week.title)}</b>
        <span class="muted small">${sc.t.complete ? 'Done for today' : `Next: ${esc(sc.next.title)}`}</span></div>
        <div class="ring-s" style="--p:${Math.round((sc.t.done / sc.t.steps.length) * 100)}"><span>${sc.t.done} of ${sc.t.steps.length}</span></div></div>
      <button class="btn soft" id="go">${sc.t.complete ? 'Free talk with Ava' : sc.t.done ? 'Continue the course' : 'Start the course'}</button>
      <details class="steps-d"><summary class="muted small">Today's steps</summary><div class="steps">${sc.t.steps.map((x, i) => `<button class="step ${x.done ? 'done' : ''}" data-step="${i}"><span class="sic">${x.done ? '<span class="tickc">✓</span>' : x.icon}</span><span class="grow"><b>${esc(x.title)}</b></span><span class="min">${x.min} min</span></button>`).join('')}</div></details>
      ${sc.t.complete ? `<button class="btn ghost" id="nextday">Start day ${sc.t.n + 1} now</button>` : ''}
      <button class="li solo" id="sched" style="margin-top:10px"><span class="grow"><b>Day by day plan</b><span class="muted small">${pday ? `Day ${pday.i} of ${plan.total}.` : `${plan.total} days.`} ${plan.done} done${plan.missed ? `. ${plan.missed} missed` : ''}</span></span><span class="chev">›</span></button></section>`;
  const topic = `<section class="card topicmini"><div class="eyebrow">Topic of the day</div><div class="row"><div class="grow"><b>${esc(tod.title)}</b><span class="muted small">${esc(tod.q)}</span></div>
      <button class="btn small primary" id="talkt">Talk</button></div></section>`;
  const mine = en ? path.myPlans(ctx).filter(x => !x.main) : [];
  const others = !mine.length ? '' : `<div class="sect">Your other plans</div><div class="list">${mine.map((x, k) => { const d = x.R.days.find(y => y.next);
    return `<button class="li" data-other="${k}"><span class="ic">${x.icon}</span><span class="grow"><b>${esc(x.title)}</b><span class="muted small clamp3">${d ? `Day ${d.i} of ${x.R.total}. ${esc(d.topic)}` : 'Every day is done'}</span>${x.R.missed ? `<span class="badt small">${x.R.missed} missed</span>` : ''}<span class="goalline thin"><span style="width:${Math.round((x.R.done / x.R.total) * 100)}%"></span></span></span><span class="chev">›</span></button>`; }).join('')}</div>`;
  const banners = `${updateBanner()}${offline.offlineBanner()}${backupNudge()}${!MOCK && !S().apiKey ? `<button class="li solo cont" id="addkey"><span class="ic">🔑</span><span class="grow"><b>Turn on the smart coach</b><span class="muted small">Add your free key in 2 minutes</span></span><span class="chev">›</span></button>` : ''}${isNative && S().reminderStyle !== 'alarm' && !p.alarmAsked ? `<section class="card remask" id="remcard"><div class="row"><span class="qi">🔔</span><div class="grow"><b>Set a practice alarm</b><div class="muted small">Your phone rings at your time, like a morning alarm</div></div></div><div class="twin"><button class="btn small primary" id="remyes">Set my alarm</button><button class="btn small" id="remno">Not now</button></div></section>` : ''}`;
  $view.innerHTML = `<header class="hello"><div class="avatar" aria-hidden="true">${esc((p.name || 'A').trim()[0].toUpperCase())}</div>
      <div class="grow"><p class="muted">${hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}</p><h1>${esc(p.name)}</h1></div>
      <button class="langchip" id="lang" aria-label="Language: ${esc(L.name)}. Tap to change">${esc(L.short)}</button>
      <span class="badgechip${store.streak() ? ' hot' : ''}" aria-label="Streak ${store.streak()} days">${svg('flame', 18)}<b>${store.streak()}</b></span></header>
    ${banners}
    ${sc && path.currentPath(store.s)?.id === 'daily' ? program.planDoneCard(ctx) : ''}
    ${en ? path.homeCard(ctx) : hero}${others}${quick}
    <div class="sect">Your progress today <span class="live" aria-hidden="true"></span></div><section class="card dash" id="dash">${dashStats()}</section>
    <div class="sect">More for today</div>${en ? listen.homeCard(ctx) : ''}${topic}
    ${sc && path.currentPath(store.s)?.id === 'daily' ? program.candoCard(ctx) : ''}
    ${last ? `<button class="li solo cont" id="cont"><span class="ic">🕘</span><span class="grow"><b>Continue ${esc(feat.sessionTitle(last))}</b><span class="muted small clamp">${esc((last.lines.slice(-1)[0] || {}).text || '')}</span></span><span class="chev">›</span></button>` : ''}`;
  bindUpdate($view);
  const $ = id => document.getElementById(id);
  if ($('bnow')) $('bnow').onclick = async () => { if (await exportBackup()) home(); };
  if ($('blater')) $('blater').onclick = () => { store.s.backupSnooze = today(); store.save(); home(); };
  if (en) path.bindHomeCard(ctx);
  $view.querySelectorAll('[data-other]').forEach(b => (b.onclick = () => path.openMine(ctx, mine[+b.dataset.other], () => go('home'))));
  if (sc && $('go')) {
    program.bindSession(ctx, $view, sc);
    if ($('sched')) $('sched').onclick = () => sched.scheduleView(ctx, { back: () => go('home') });
    program.bindCando(ctx, $view, () => go('home'));
    program.bindPlanDone(ctx, $view, () => go('home'));
  }
  $('lang').onclick = () => langs.langPicker(ctx, () => { syncVoiceLang(); go('home'); });
  if ($('addkey')) $('addkey').onclick = () => onboarding(5);
  const back = () => go('home');
  if ($('plango')) $('plango').onclick = () => (cur < n ? rmap.stageView(ctx, rm, cur, () => rmap.roadmapView(ctx, rm, back)) : go('practice'));
  if ($('plans')) $('plans').onclick = () => rmap.roadmapView(ctx, rm, back);
  if ($('cando')) program.bindCando(ctx, $view, () => go('home'));
  if ($('plandone')) program.bindPlanDone(ctx, $view, () => go('home'));
  if ($('remcard')) {
    $('remyes').onclick = () => { p.alarmAsked = true; store.save(); go('settings'); meOpen = 'Daily reminder'; settings(); $view.querySelector('#remk [data-v=alarm]')?.click(); };
    $('remno').onclick = () => { p.alarmAsked = true; store.save(); $('remcard')?.remove(); };
  }
  $('talkt').onclick = () => talk({ topic: tod });
  $('rnd').onclick = () => more.randomView(ctx, back);
  $('free').onclick = () => go('talk');
  if (last) $('cont').onclick = () => talk({ resume: last });
  $('job').onclick = () => more.fieldHub(ctx, back);
  if ($('lcgo')) $('lcgo').onclick = () => more.placement(ctx);
  if ($('listen')) $('listen').onclick = () => listen.listenView(ctx, back);
  $('rev').onclick = () => (due ? practice() : go('practice'));
  // live: numbers refresh every 30 s and when the app comes back to the front
  const tick = setInterval(() => { const el = document.getElementById('dash'); if (el) el.innerHTML = dashStats(); }, 30000);
  const vis = () => document.visibilityState === 'visible' && currentTab === 'home' && document.getElementById('dash') && go('home');   // only while Home itself is on screen (not a screen opened from Home, like the video)
  document.addEventListener('visibilitychange', vis);
  cleanup = () => { clearInterval(tick); document.removeEventListener('visibilitychange', vis); };
}

// the learner's plan: the one opened last, or the one that fits the goal chosen at the start
const GOAL_PLAN = { daily: 'daily', job: 'interview', office: 'business', speaking: 'present', study: 'exams', ielts: 'exams', abroad: 'travel' };
function activePlan() {
  const s = store.s, pr = s.profile, code = langs.langOf(s);
  if (code !== 'en') { const lp = rmap.builtIn('lang|' + code); lpath.placeOnPath(store, lp, langs.langLevel(s, code)); return lp; }   // other languages: beginner to advanced
  if (s.rmActive) { const r = rmap.findRoadmap(store, s.rmActive); if (r) return r; }
  if (GOAL_PLAN[pr.goal] === 'interview') {   // a job seeker sees their interview plan first
    const mine = (s.roadmaps || []).find(r => r.app) || (pr.field && rmap.findRoadmap(store, rmap.jobPlanId(pr.field, 'interview', pr.jobExp || 'mid')));
    if (mine) return mine;
    const pk = pr.field && packPlan(pr.field, 'interview');
    if (pk) return { id: rmap.jobPlanId(pr.field, 'interview', pr.jobExp || 'mid'), title: `Job interview for ${pr.field}`, icon: '💼', job: { field: pr.field, goal: 'interview', exp: pr.jobExp || 'mid' }, ...pk };
    return rmap.builtIn('daily');
  }
  return rmap.findRoadmap(store, GOAL_PLAN[pr.goal] || 'daily') || rmap.builtIn('daily');
}
// real numbers from this phone's own practice history
function dashStats() {
  const p = store.s.profile, d = store.day(), mins = d.speakS / 60, t = today();
  const turns = store.s.turns.filter(x => x.at && today(new Date(x.at)) === t);
  const clean = turns.filter(x => !(x.mistakes || []).length).length;
  const acc = turns.length ? Math.round((clean / turns.length) * 100) : null;
  const days = [...Array(7)].map((_, k) => addDays(t, k - 6));
  const wk = days.map(x => (store.s.days[x]?.speakS || 0) / 60), max = Math.max(p.goalMin, ...wk, 1);
  const weekMin = wk.reduce((a, b) => a + b, 0);
  const last = (store.s.sessions || []).slice(-1)[0];
  const fixedTotal = store.s.mistakes.filter(m => m.fixed).length;
  const ago = at => { const m = Math.round((Date.now() - new Date(at)) / 60000); const n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'} ago`; return m < 1 ? 'just now' : m < 60 ? n(m, 'minute') : m < 1440 ? n(Math.round(m / 60), 'hour') : m < 2880 ? 'yesterday' : n(Math.round(m / 1440), 'day'); };
  const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const gp = Math.min(100, Math.round((mins / p.goalMin) * 100));
  return `<div class="dashtop"><div class="gring" style="--p:${gp}" role="img" aria-label="${Math.floor(mins)} of ${p.goalMin} minutes today"><div><b>${Math.floor(mins)}</b><span>of ${p.goalMin} min</span></div></div>
    <div class="grow"><b class="dashh">${gp >= 100 ? 'Daily goal reached' : mins >= 1 ? 'Keep going' : 'Today’s speaking goal'}</b><span class="muted small">${gp >= 100 ? 'Great work. Every extra minute helps.' : `${Math.max(0, Math.ceil(p.goalMin - mins))} minutes left to reach your goal`}</span></div></div>
    ${!last && !store.s.turns.length ? '' : `<div class="kpis">
      <div><span class="kv">${d.answers}</span><span class="kl">${d.answers === 1 ? "answer" : "answers"}</span></div>
      <div><span class="kv">${acc == null ? '0' : acc + '<small>%</small>'}</span><span class="kl">correct</span></div>
      <div><span class="kv">${store.streak()}</span><span class="kl">day streak</span></div></div>`}
    ${last ? `<p class="muted small" style="margin:12px 0 0">Last talk ${esc(ago(last.end || last.at))}.${fixedTotal ? ` ${fixedTotal} mistake${fixedTotal === 1 ? '' : 's'} fixed so far.` : ''}</p>` : ''}`;
}

// ---------------------------------------------------------------- progress never lost: daily backup file on the phone
// a copy the learner keeps: saved as a file they can send to their Drive or to themselves
async function exportBackup() {
  const name = `ava-progress-${today()}.json`;
  const done = () => { store.s.lastExport = today(); store.s.backupSnooze = ''; store.save(); };
  if (isNative) {
    try { await feat.saveNativeFile(name, store.exportJson()); done(); toast(`Saved in Documents as ${name}. Send this file to your Google Drive or to yourself on WhatsApp to keep it safe.`, 6000); return true; }
    catch (e) { toast('Could not save: ' + e.message, 4000); return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([store.exportJson()], { type: 'application/json' })); a.download = name; a.click(); done(); return true;
}
const daysSince = d => (d ? Math.round((new Date(today() + 'T12:00:00') - new Date(d + 'T12:00:00')) / 864e5) : 9999);
// after some real progress, once a month: keep a copy off this phone
function backupNudge() {
  const s = store.s, used = (s.sessions || []).length + Object.keys(s.days || {}).length;
  if (used < 5 || daysSince(s.lastExport) < 30 || daysSince(s.backupSnooze) < 14) return '';
  return `<section class="card bnudge"><div class="row"><span class="ic" data-ic="download">${svg('download', 22)}</span><div class="grow"><b>Keep your progress safe</b>
    <span class="muted small">${s.lastExport ? `Last copy ${daysSince(s.lastExport)} days ago.` : 'You have no copy yet.'} If this phone is lost, a backup file brings everything back.</span></div></div>
    <div class="btnrow" style="margin-top:12px"><button class="btn primary small" id="bnow">Back up now</button><button class="btn small" id="blater">Later</button></div></section>`;
}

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
// opts: { mode, scenario, topic, resume (a saved conversation), opener }
async function talk(opts = {}) {
  cleanup?.(); cleanup = null;
  // no internet: keep practising with the phone's own speech recognition and voice
  if (!MOCK && !S().apiKey) {
    toast('Simple practice for now. Add your free key in Me for the smart coach.', 6000);
    syncVoiceLang('en');
    return offline.offlineTalk(ctx, { topic: opts.topic, why: 'nokey' });
  }
  if (offline.isOffline()) {
    if (langs.langOf(store.s) !== 'en') toast(`Talks in ${langs.lang(store.s).name} need internet. Practising English offline for now.`, 5000);
    syncVoiceLang('en');
    return offline.offlineTalk(ctx, { topic: opts.topic });
  }
  ctx.setTab('talk');
  document.body.classList.add('incall');
  const rec = opts.resume || null;
  const code = rec?.lang && langs.LANGS[rec.lang] ? rec.lang : langs.langOf(store.s), L = langs.LANGS[code], en = code === 'en';
  syncVoiceLang(code);
  const scen = opts.scenario || rec?.sc || null;
  let topic = opts.topic || rec?.topic || null;
  const mode = opts.mode || rec?.mode || S().mode || 'partner';
  const fixMode = S().fixMode || 'repeat';   // repeat: say each correction right 3 times before the next question
  $view.innerHTML = `<div class="call" id="callv">
    <div class="topbar"><button class="chip" id="chip" aria-label="What this talk is about"></button><span class="grow"></span>
      <span class="calltime" id="ct">00:00</span>
      ${scen ? '' : '<button class="iconbtn" id="newt" aria-label="Talk about a new topic">🎲</button>'}
      <button class="iconbtn" id="log" aria-label="Show the full conversation text">💬</button>
      <button class="iconbtn" id="type" aria-label="Type instead of speaking">⌨</button></div>
    <div class="feed" id="feed" hidden></div>
    <div class="caps" id="caps"><div class="cap-ava" id="capAva" role="button" tabindex="0" aria-label="Ava's last sentence, tap to repeat, slow down or translate"></div>
      <div class="cap-ur" id="capUr" hidden></div><div class="cap-me" id="capMe"></div><button class="cap-fix" id="capFix" hidden aria-label="Correction, tap to hear it"></button></div>
    <div class="sheet" id="sheet" hidden></div>
    <div class="stage"><button class="orb" id="orb" aria-label="Tap to pause, or to interrupt Ava">${svg('mic', 46)}</button>
      <div class="state" id="st" aria-live="polite">Starting…</div><div class="hint" id="hint"></div></div>
    <div class="typebar" id="tb" hidden><input id="ti" placeholder="Type your answer…" autocomplete="off" enterkeyhint="send"><button class="btn small primary" id="send">Send</button></div>
    <div class="callbar">
      <button class="cb" id="help"><span>💡</span>Help<small>Ideas</small></button>
      <button class="cb" id="urdu"><span>🌐</span>Translate<small>Say it</small></button>
      <button class="cb" id="pause"><span id="pi">⏸</span>Pause<small>Hold</small></button>
      <button class="cb end" id="end"><span>✕</span>End<small>Save</small></button></div></div>`;
  const $ = id => document.getElementById(id);
  const feed = $('feed'), orb = $('orb'), st = $('st'), hint = $('hint'), capAva = $('capAva'), capMe = $('capMe'), capFix = $('capFix'), sheet = $('sheet');
  let state = 'idle', paused = false, abort = null, alive = true, showLog = false, memoryDone = false;
  let drill = null;   // a correction being practised: { target, req, ok, tries, reply, ava }
  // interrupting Ava by voice: she stops at once (cut); when the words are the learner's she answers them, when it was only her own echo she goes on
  let cut = null, noCut = false, turnNo = 0, busyN = 0, cancel = null, spec = null, ready = null, waitFix = 0, tm = null, sttP = Promise.resolve();
  const canCut = () => !!mic && S().bargeIn !== false && !paused && !drill && !noCut && mic.onEnd === onUtterance;
  // stop everything Ava is doing; what she already said stays in the talk
  const interrupt = () => { turnNo++; waitFix = 0; const c = cut; cut = null; cancel?.(); cancel = null; abort?.abort(); voice.stop(); c?.done(); };
  const session = {
    id: rec?.id || 's' + Date.now().toString(36), startedAt: rec?.at || new Date().toISOString(), t0: Date.now(),
    speakS: rec ? (rec.speakS ?? (+rec.minutes || 0) * 60) : 0, answers: rec?.answers || 0, mistakes: rec?.mistakes || 0,
    lines: rec ? [...(rec.lines || [])] : [], fixes: rec ? [...(rec.fixes || [])] : [], wpmSum: rec?.wpmSum || 0, wpmN: rec?.wpmN || 0,
    scenario: scen?.title || null, sc: scen ? { title: scen.title, icon: scen.icon, role: scen.role, goal: scen.goal, opener: scen.opener, tasks: scen.tasks || [], phrases: scen.phrases || [], mood: scen.mood || '', cat: scen.cat || '', id: scen.id || '' } : null,
    goal: rec?.goal || null, topic, lang: code, mode, rm: scen?.rm || null };
  // what Ava remembers of this talk (the last lines of a resumed one too)
  const history = session.lines.slice(-24).map(l => l.who === 'me' ? { role: 'user', content: `<learner>${safeTag(l.text)}</learner>` } : { role: 'assistant', content: l.text });
  const focus = store.categoryCounts()[0]?.[0];
  const level = () => (code === store.lang ? store.level() : langs.langLevel(store.s, code));
  const sysPrompt = () => [systemPrompt({ name: store.s.profile.name, focus, mode, scenario: scen, level: level(), field: store.s.profile.field, lang: L.name, topic, mean: langs.meanLang(store.s) }),
    feat.memoryPrompt(ctx)].filter(Boolean).join('\n');
  const sttOpts = en ? { prompt: STT_PROMPT } : { language: code };
  const persist = () => {
    if (!session.answers) return;
    feat.saveSession(ctx, session);
    if (session.rm && session.answers >= 3 && !session.rmDone) { session.rmDone = true; rmap.mark(store, session.rm, { talk: true }); toast('Practice counted for your plan', 2500); }
  };
  const ez = easy.isBeginner(store) && code === store.lang;
  voice.rate = ez ? Math.min(S().rate, 0.85) : S().rate; voice.pick(S().voiceURI);
  if (ez) $('help').classList.add('glow');
  const setChip = () => {
    const what = scen ? `${scen.icon || ''} ${scen.title}` : topic ? topic.title : 'Free talk';
    $('chip').innerHTML = en ? esc(what) : `<span class="chipt">${esc(what)}</span><small>${esc(L.name)}</small>`;   // topic on top, the language under it
  };
  setChip();
  $('chip').onclick = () => { if (scen || topic) return card(`<b>${esc(scen ? scen.title : topic.title)}</b><br><span class="muted small">${esc(scen ? scen.goal : topic.q)}</span>`); cleanup?.(); cleanup = null; more.talkStart(ctx, true); };

  const scroll = () => (feed.scrollTop = feed.scrollHeight);
  // other languages: what Ava says, with its meaning right under it
  const putMean = (d, mean) => { d.querySelector('.mean')?.remove(); if (!mean) return; const m = document.createElement('span'); m.className = 'mean'; m.textContent = mean; d.appendChild(m); };
  const setAva = (d, text) => {
    const { say, mean } = en ? { say: text, mean: '' } : splitMeaning(text);
    d.textContent = say; d.dataset.full = text; putMean(d, mean); capAva.textContent = say; capAva.dataset.full = text;
    const box = $('capUr'); if (!en) { box.textContent = mean; box.hidden = !mean; } else if (!text) box.hidden = true;
  };
  // beginners in another language: the English meaning of what Ava said appears by itself
  let urN = 0;
  const autoMeaning = async text => {
    if (en || !text) return;
    const { say, mean } = splitMeaning(text); if (mean || !say) return;   // Ava already gave the meaning
    const n = ++urN, box = $('capUr');
    try {
      const u = await feat.meaning(ctx, say, L.name);
      if (!alive || n !== urN) return;
      box.textContent = u.english; box.hidden = !box.textContent;
      const last = [...feed.querySelectorAll('.msg.ava')].pop(); if (last && (last.dataset.full || '') === text) putMean(last, u.english);
    } catch { /* help only, never blocks the talk */ }
  };
  const bubble = (who, text) => {
    const d = document.createElement('div'); d.className = `msg ${who}`; d.textContent = text; feed.appendChild(d); scroll();
    if (who === 'ava') { d.onclick = () => avaActions(d); setAva(d, text); capFix.hidden = true; }
    else { capMe.textContent = text ? `You: ${text}` : ''; }
    return d;
  };
  // a resumed talk shows what was said before
  for (const l of session.lines) { const d = document.createElement('div'); d.className = `msg ${l.who === 'me' ? 'me' : 'ava'} old`; if (l.who !== 'me' && !en) { const x = splitMeaning(l.text); d.textContent = x.say; putMean(d, x.mean); } else d.textContent = l.text; feed.appendChild(d); }
  const card = html => { sheet.innerHTML = `<button class="x" aria-label="Close">✕</button>${html}`; sheet.hidden = false; sheet.querySelector('.x').onclick = () => (sheet.hidden = true); return sheet; };
  const STATES = {
    listening: ['Listening…', 'Speak now. Pause when you are done.'],
    hearing: ['Hearing you…', 'Keep going. Pause when you finish.'],
    thinking: ['Thinking…', ''],
    speaking: ['Ava is speaking', 'Tap the circle to interrupt'],
  };
  const setState = (s, text, h) => {
    if (cut && s !== 'hearing' && s !== 'idle') return;   // the learner is talking: Ava's side waits
    if (s === 'speaking') { if (canCut()) { mic.listen({ mode: 'ava', keep: true }); h ??= 'Start talking any time to interrupt'; } else mic?.mute(); }
    state = s; orb.className = 'orb ' + (paused ? 'paused' : s); st.textContent = text || STATES[s]?.[0] || ''; hint.textContent = h ?? STATES[s]?.[1] ?? ''; };
  const listen = () => {
    if (!alive || cut) return;
    noCut = false;
    if (paused) return setState('idle', 'Paused', 'Tap the circle to continue');
    setState('listening');
    if (mic) { mic.onEnd = onUtterance; mic.setPause(S().pauseMs); mic.setMax(90); setTimeout(() => alive && state === 'listening' && mic.listen({ keep: true }), 200); }
  };
  const lastQuestion = () => history.filter(h => h.role === 'assistant').slice(-1)[0]?.content || '';
  const sayAva = t => { if (!alive || paused) return;   // paused: her words are shown, not spoken
    const x = speakable(t); if (x) voice.say(x); };

  // tap what Ava said: repeat, slow, meaning
  function avaActions(d) {
    if (d.nextElementSibling?.classList.contains('acts')) { d.nextElementSibling.remove(); return; }
    const text = d.dataset.full || d.textContent;
    if (!text) return;
    const row = document.createElement('div'); row.className = 'acts';
    row.innerHTML = `<button data-a="re">🔁 Repeat</button><button data-a="slow">🐢 Slow</button><button data-a="ur">💡 ${en ? 'Simpler' : 'Word by word'}</button><div class="tr small"></div>`;
    d.after(row);
    row.onclick = async e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      mic?.mute();
      if (a === 're' || a === 'slow') { noCut = true; voice.stop(); noCut = true; const r = voice.rate; voice.rate = a === 'slow' ? 0.7 : S().rate; const x = speakable(text); if (x) voice.say(x); setState('speaking'); setTimeout(() => (voice.rate = r), 50); }
      if (a === 'ur') {
        const tr = row.querySelector('.tr'); tr.textContent = 'Translating…';
        try {
          const u = await feat.meaning(ctx, en ? text : splitMeaning(text).say, L.name);
          tr.innerHTML = esc(u.english) + feat.wordsHtml(u.words, esc);
        } catch (err) { tr.textContent = err.message; }
        if (state !== 'speaking') listen();
      }
    };
  }
  capAva.onclick = () => avaActions(capAva);
  capFix.onclick = () => { if (capFix.dataset.say) { voice.stop(); noCut = true; mic?.mute(); voice.say(capFix.dataset.say); setState('speaking'); } };

  // Ava was interrupted: what she had said so far stays in the talk, so she and the report remember it
  const keepPart = text => {
    const t = String(text || '').trim(); if (!alive || !t) return;
    history.push({ role: 'assistant', content: t }); session.lines.push({ who: 'ava', text: t });
  };

  // Ava speaks a line she writes herself (opening a talk, coming back to one, a new topic)
  const counted = f => async (...a) => { busyN++; try { return await f(...a); } finally { busyN--; } };
  const aiLine = counted(async instruction => {
    const my = ++turnNo, over = () => !alive || my !== turnNo;
    setState('thinking', 'Ava is getting ready…', '');
    const ava = bubble('ava', '');
    abort = new AbortController();
    let buf = '', shown = '', full = '';
    cancel = () => { if (!full) keepPart(shown); if (!shown) ava.remove(); };
    voice.onStart = () => alive && setState('speaking');
    try {
      full = await api().chatStream([{ role: 'system', content: sysPrompt() }, ...history.slice(-24), { role: 'user', content: instruction }],
        { temperature: 0.8, maxTokens: 400, signal: abort.signal,
          onDelta: (d, all) => { if (over()) return; shown = all; setAva(ava, all); scroll(); buf += d; const [done, rest] = splitSentences(buf); buf = rest; done.forEach(sayAva); } });
      if (over()) return;
      if (buf.trim()) sayAva(buf);
      history.push({ role: 'assistant', content: full.trim() }); session.lines.push({ who: 'ava', text: full.trim() }); autoMeaning(full.trim());
    } catch (e) {
      if (over()) return;
      if (e.name === 'AbortError') return keepPart(shown);
      setAva(ava, 'Sorry, I could not connect. Tap the circle and say hello.'); fail(e);
    }
    while (cut) await cut.p;
    if (over()) return;
    if (!voice.busy || !voice.synth) listen();
  });

  // ---- repeat the correction: right 3 times, then Ava asks her next question
  const NEED = 3;
  const drillCard = msg => {
    const c = card(`<div class="eyebrow">Say it right ${NEED} times</div><div class="big" style="margin:6px 0">${esc(drill.target)}</div>
      <div class="reps">${Array.from({ length: NEED }, (_, i) => `<i class="${i < drill.ok ? 'on' : ''}"></i>`).join('')}<span class="muted small">${drill.ok} of ${NEED}</span></div>
      ${msg ? `<p class="small" style="margin:8px 0 0">${msg}</p>` : ''}
      <div class="btnrow" style="margin-top:10px"><button class="btn" id="dhear">Hear it</button>${drill.tries >= 3 ? '<button class="btn ghost" id="dskip">Skip this one</button>' : ''}</div>
      <p class="muted small" style="margin:8px 0 0">${drill.tries >= 3 ? 'Too hard right now? You can skip it. It stays in your mistakes to practise later.' : 'Ava asks the next question after you say it right 3 times.'}</p>`);
    c.querySelector('.x').hidden = true;   // the practice cannot be closed: say it right or skip after 3 tries
    c.querySelector('#dhear').onclick = () => { voice.stop(); mic?.mute(); setState('speaking'); voice.say(drill.target); };
    if (c.querySelector('#dskip')) c.querySelector('#dskip').onclick = () => finishDrill(false);
  };
  const avaSays = t => { const d = bubble('ava', t); d.classList.add('coach'); setState('speaking'); voice.say(t); };
  function startDrill(m, ava) {
    drill = { target: drillTarget(m), original: m.original, correct: m.correct, req: fixWords(m.original, m.correct), ok: 0, tries: 0, ava, reply: null, queued: [] };
    session.drills = (session.drills || 0) + 1;
    drillCard('');
    avaSays(en ? `Small fix. Say ${m.correct}, not ${m.original}. Now say the full sentence: ${drill.target}` : drill.target);
  }
  function finishDrill(done) {
    const d = drill; drill = null; sheet.hidden = true; capFix.hidden = true;
    if (done) feat.addXp(ctx, 5, 'answer');
    voice.stop();
    if (done) { const t = en ? 'Perfect. You said it right three times.' : 'OK'; bubble('ava', t).classList.add('coach'); voice.say(t); }
    // now Ava's reply, held back during the practice
    if (d.ava && d.reply != null) { feed.appendChild(d.ava); setAva(d.ava, d.reply); scroll(); d.queued.forEach(sayAva); if (voice.busy) setState('speaking'); else listen(); }
    else listen();
  }
  function drillAnswer(text) {
    sheet.hidden = true;
    bubble('me', text); session.lines.push({ who: 'me', text });
    const r = repeatMatches(drill.target, text, drill.req, 0.75, drill.original, drill.correct);
    if (r.ok) {
      drill.ok++;
      if (drill.ok >= NEED) return finishDrill(true);
      drillCard('<span class="good">Correct.</span> Say it again.');
      avaSays(en ? (drill.ok === 1 ? 'Good. Say it again.' : 'Great. One more time.') : drill.target);
    } else {
      drill.tries++;
      const need = drill.req.filter(w => !normWords(text).includes(w));
      drillCard(`<span class="bad">Not yet.</span> ${r.oldAgain ? `You said <b>${esc(drill.original)}</b> again. Say <b>${esc(drill.correct)}</b>. ` : need.length ? `Say <b>${esc(need.join(' '))}</b>. ` : ''}I heard: ${esc(text)}`);
      avaSays(en ? (r.oldAgain ? `Not ${drill.original}. Say ${drill.correct}. Try again: ${drill.target}` : `Almost. Listen and try again. ${drill.target}`) : drill.target);
    }
  }

  // again: the answer is already saved and counted, only Ava's reply failed
  async function respond(text, speechMs, words, again = null) {
    if (!alive) return;
    if (drill) return drillAnswer(text);
    setState('thinking');
    sheet.hidden = true;
    if (again) return reply(text, again.me, again.turn, again.q);
    const me = bubble('me', text);
    session.lines.push({ who: 'me', text });
    const f = words?.length ? fluency(words) : null;
    if (f && f.words) {
      const m = document.createElement('div'); m.className = 'meta'; m.style.color = '#fff9';
      m.textContent = `${Math.round(f.wpm)} words a minute, ${(speechMs / 1000).toFixed(0)} seconds`; me.appendChild(m);
      session.wpmSum += f.wpm; session.wpmN++;
    }
    const before = store.day().speakS / 60;
    const turn = store.addTurn({ text, reply: '', speakS: speechMs / 1000, wpm: f?.wpm });
    if (before < store.s.profile.goalMin && store.day().speakS / 60 >= store.s.profile.goalMin) { celebrate(); toast('Daily goal reached. Great work!', 3000); }
    session.speakS += speechMs / 1000; session.answers++;
    feat.addXp(ctx, 2 + speechMs / 10000, 'answer');
    if (en && code === store.lang) store.markUsed(text, [...(ctx.DATA.words || []), ...(ctx.DATA.chunks || [])]);   // new words count when they are used in a real talk
    const q = lastQuestion();
    history.push({ role: 'user', content: `<learner>${safeTag(text)}</learner>` });
    return reply(text, me, turn, q);
  }

  const reply = counted(async (text, me, turn, q) => {
    const my = ++turnNo, over = () => !alive || my !== turnNo;   // over: the learner has already said something new
    const again = me.dataset.checked === '1';   // a second try: the correction was already made
    const msgs = [{ role: 'system', content: sysPrompt() }, ...history.slice(-24)];
    const a = api();
    abort = new AbortController();
    // 1) instant, verified correction (AI proposes, code checks): spoken before Ava's reply when it is ready in time
    let fixSpoken = false;
    me.dataset.checked = '1';
    const checkP = again ? Promise.resolve(null) : (ready?.text === text ? ready.p : checkAnswer(a, null, text, q, [], L.name)).then(r => {
      if (!alive || !r.mistakes.length) return;
      store.addMistakes(turn, r.mistakes.map(m => ({ ...m, lang: code }))); session.mistakes += r.mistakes.length; session.fixes.push(...r.mistakes);
      const best = stripFillers(r.mistakes[0].corrected || r.mistakes[0].correct);
      const why = r.mistakes.map(m => `<span class="strike">${esc(m.original)}</span>&nbsp; <span class="good">${esc(m.correct)}</span>`).join('<br>');
      const fx = document.createElement('div'); fx.className = 'fix';
      fx.innerHTML = `Better: ${esc(best)}<span class="why">${why}${r.mistakes[0].explanation ? '<br>' + esc(r.mistakes[0].explanation) : ''}</span>`;
      me.after(fx); scroll();
      if (over()) return r;
      capFix.innerHTML = `<span class="fixlbl">Say it like this</span><b>${esc(best)}</b><span class="why">${why}</span>`; capFix.dataset.say = best; capFix.hidden = false;
      if (!fixSpoken && fixMode === 'speak') { fixSpoken = true; voice.say(en ? `Better: ${best}` : best, true); }
      return r;
    }).catch(() => null);
    // 2) the reply, streamed and spoken sentence by sentence
    const ava = bubble('ava', '');
    let buf = '', queued = [], released = false, held = null, shown = '', full = '', drop;
    const dropped = new Promise(r => (drop = r));
    let heard = false;
    cancel = () => {
      drop();
      if (!heard) {   // the learner went on before Ava said a word: this reply never happened
        const f = full.trim();
        if (f && history.at(-1)?.content === f) history.pop();
        if (f && session.lines.at(-1)?.text === f) session.lines.pop();
        turn.reply = ''; ava.remove(); return;
      }
      if (!full) { keepPart(shown); turn.reply = shown.trim(); }
      setAva(ava, shown);
    };
    waitFix = my;   // more of this answer is coming: a short silence is not the learner's turn yet
    // Ava's first short sentence ("That sounds nice.") comes at once; the rest waits for the correction. A question is never said early
    let first = fixMode === 'show';
    const out = s => {
      if (released) return sayAva(s);
      if (first || queued.length || /[?？؟]/.test(s)) return queued.push(s);
      first = true; setAva(ava, s); sayAva(s);
    };
    const release = () => { if (released || over()) return; released = true; fixSpoken = true; setAva(ava, shown); queued.forEach(sayAva); queued = []; };
    // repeat mode waits a little longer for the check, so a mistake is practised before the next question
    const gate = Promise.race([checkP, new Promise(r => setTimeout(r, fixMode === 'repeat' ? 4000 : fixMode === 'speak' ? 700 : 0)), dropped])
      .then(r => { if (fixMode === 'repeat' && r?.mistakes?.length && !over()) held = r.mistakes[0]; else release(); });
    voice.onStart = () => {
      heard = true;
      if (tm) { S().speed = { all: Math.round(performance.now() - tm.t0), heard: Math.round(tm.stt - tm.t0) }; tm = null; }   // how long the learner really waited
      if (alive) setState('speaking');
    };
    try {
      full = await a.chatStream(msgs, { temperature: 0.8, maxTokens: 400, signal: abort.signal,
        onDelta: (d, all) => {
          if (over()) return;
          shown = all; if (released) setAva(ava, all); scroll(); buf += d;
          const [done, rest] = splitSentences(buf); buf = rest;
          for (const s of done) out(s);
        } });
      if (over()) return;
      if (buf.trim()) out(buf);
      history.push({ role: 'assistant', content: full.trim() });
      session.lines.push({ who: 'ava', text: full.trim() });
      turn.reply = full.trim(); store.save(); autoMeaning(full.trim());
    } catch (e) {
      if (over()) return;
      if (e.name !== 'AbortError' && (offline.isNetworkError(e) || e?.status === 429) && alive) {
        persist(); toast(e?.status === 429 ? 'Every free AI model is busy right now. Carrying on with offline practice.' : 'The internet dropped. Carrying on with offline practice.', 5000);
        cleanup?.(); cleanup = null; return offline.offlineTalk(ctx, { topic });
      }
      if (e.name === 'AbortError') { keepPart(shown); if (shown) { turn.reply = shown.trim(); } }
      else if (alive) {
        shown = 'Sorry, I could not answer that. Please say it again.'; setAva(ava, shown);
        queued = []; buf = '';
        fail(e, () => { if (alive && state !== 'thinking' && history.at(-1)?.role === 'user') { voice.stop(); mic?.mute(); respond(text, 0, null, { me, turn, q }); } });
      }
    }
    if (over()) return;   // ended or interrupted: nothing more is shown or spoken
    if (!released && !voice.busy) setState('thinking', 'Checking your sentence…', '');
    await gate;
    while (cut) await cut.p;
    if (over()) return;
    cancel = null; waitFix = 0;
    persist();   // saved after every answer
    if (held && !released) {   // practise the correction first; Ava's reply waits
      ava.remove(); startDrill(held, ava); drill.reply = shown; drill.queued = queued; return;
    }
    if (!released) release();
    if (!voice.busy) listen();
  });

  voice.onIdle = () => { if (alive && (state === 'speaking' || state === 'thinking')) {
    if (waitFix) { setState('thinking'); if (canCut()) mic.listen({ mode: 'think' }); } else listen();
  } };

  // it was not the learner: Ava goes on where she stopped
  const falseCut = c => {
    if (c.echo) mic?.seg.falseCut();
    if (cut === c) cut = null;
    c.done();
    if (!alive || paused) return;
    const more = voice.busy;
    voice.resume();
    if (more) return;
    if (busyN) { setState('thinking'); if (canCut()) mic.listen({ mode: 'think' }); } else listen();
  };
  const hearText = audio => api().transcribe(audio, { ...sttOpts, prompt: drill ? (en ? STT_PROMPT : undefined) : (speakable(lastQuestion()).slice(-220) + (en ? ' ' + STT_PROMPT : '')).trim() || undefined });   // Ava's question helps it hear the answer
  // a short pause: write the words down already. When they make a full sentence, Ava does not wait any longer
  function onMaybe(r) {
    if (!alive || mic?.onEnd !== onUtterance) return;
    const p = hearText(r.audio).catch(() => null);
    spec = { id: r.id, p };
    p.then(t => {
      if (!alive || spec?.p !== p || !t?.text || t.noSpeech) return;
      if (!(drill ? repeatMatches(drill.target, t.text, drill.req, 0.75, drill.original, drill.correct).ok : looksDone(t.text))) return;
      mic?.endSoon(r.id);
      const a = api();   // the correction starts now too (not with Google's smaller free limit)
      if (!drill && !cut && a.provider !== 'gemini') { const c = checkAnswer(a, null, t.text, lastQuestion(), [], L.name); c.catch(() => {}); ready = { text: t.text, p: c }; }
    });
  }

  async function onUtterance(r) {
    if (!alive) return;
    const c = cut;
    if (c) { st.textContent = 'Writing down…'; hint.textContent = ''; }
    else {
      if (voice.busy) voice.stop();
      setState('thinking', 'Writing down…', '');
      if (canCut()) mic.listen({ mode: 'think' });   // the learner may go on talking
    }
    if (!c) busyN++;
    let mine = !c;
    const free = () => { if (mine) { mine = false; busyN--; } };
    if (!c) tm = { t0: performance.now() - (r.trailingMs || 0), stt: performance.now() };
    try {
      const early = spec && spec.id === r.spec ? spec.p : null; spec = null;
      const own = (async () => (early && await early) || hearText(r.audio))(), before = sttP;
      sttP = own.catch(() => {});
      await before;   // answers stay in the order they were said
      const t = await own;
      if (tm) tm.stt = performance.now();
      free();
      if (c) {
        if (cut !== c) return;   // stopped by hand meanwhile
        t.text = c.echo ? stripEcho(t.text, c.echo) : t.text;
        if (!t.text || t.noSpeech || normWords(t.text).length === 0) return falseCut(c);
        interrupt();
        if (canCut()) mic.listen({ mode: 'think' });
      }
      if (!t.text || t.noSpeech || normWords(t.text).length === 0) { hint.textContent = ''; toast('I didn\'t catch that, say it again'); return listen(); }
      await respond(t.text, r.speechMs, t.words);
    } catch (e) { free(); fail(e); if (c && cut === c) falseCut(c); else listen(); }
  }

  // Help: example answers for Ava's last question
  $('help').onclick = async () => {
    if (state === 'thinking' || inDrill()) return;
    voice.stop(); mic?.mute(); setState('thinking', 'Finding ideas…', '');
    try {
      const h = await feat.hints(ctx, lastQuestion(), level(), L.name);
      const c = card(`<b>You could say…</b>${h.answers.map(x => `<button class="say">🔊 ${esc(x)}</button>`).join('')}
        <div class="muted small" style="margin-top:6px">Phrases: ${h.phrases.map(esc).join(' · ')}</div><div class="muted small">Now say it in your own words</div>`);
      c.querySelectorAll('.say').forEach((b, i) => (b.onclick = () => { voice.stop(); noCut = true; mic?.mute(); voice.say(h.answers[i]); }));
    } catch (e) { fail(e); }
    listen();
  };

  // Say it in Urdu (or English) → hear it in the language you are learning → say it yourself
  $('urdu').onclick = async () => {
    if (state === 'thinking') return;
    if (!mic) return toast('The microphone is needed for this');
    interrupt(); mic.mute();
    setState('hearing', 'Say it in your language', `Say what you mean in any language and Ava gives it to you in ${L.name}`);
    mic.setPause(1500); mic.setMax(30);
    mic.onEnd = async r => {
      mic.onEnd = onUtterance;
      setState('thinking', 'Translating…', '');
      try {
        const t = await api().transcribe(r.audio, {});
        const tr = t.text ? await feat.urduToEnglish(ctx, t.text, L.name) : '';
        if (tr) {
          const c = card(`<b>Say this in ${esc(L.name)}</b><button class="say">🔊 ${esc(tr)}</button><div class="muted small">You said: ${esc(t.text)}</div>`);
          c.querySelector('.say').onclick = () => { voice.stop(); noCut = true; mic?.mute(); voice.say(tr); };
          noCut = true;   // the learner repeats her words: that is not an echo
          voice.onStart = () => alive && setState('speaking');
          voice.say(en ? `Try saying: ${tr}` : tr);
          return;   // onIdle → listen for the learner's attempt
        }
        toast('I didn\'t catch that');
      } catch (e) { fail(e); }
      listen();
    };
    mic.listen();
  };

  // a new random topic, any time
  // during a correction practice the other buttons bring the practice back instead of leaving it half done
  const inDrill = () => { if (!drill) return false; drillCard('Say the sentence right first. Then Ava goes on.'); voice.stop(); mic?.mute(); setState('speaking'); voice.say(drill.target); return true; };
  if ($('newt')) $('newt').onclick = () => {
    if (state === 'thinking' || inDrill()) return;
    interrupt(); mic?.mute();
    topic = randomTopic(topic?.title); session.topic = topic; setChip();
    if (en) {
      const line = `Okay, new topic: ${topic.title.toLowerCase()}. ${topic.q}`;
      bubble('ava', line); history.push({ role: 'assistant', content: line }); session.lines.push({ who: 'ava', text: line }); autoMeaning(line);
      voice.onStart = () => alive && setState('speaking'); voice.say(line);
      if (!voice.synth) listen();
    } else aiLine(openerPrompt({ lang: L.name, question: topic.q, again: true }));
  };

  $('log').onclick = () => {
    showLog = !showLog;
    feed.hidden = !showLog; $('caps').hidden = showLog; $('log').classList.toggle('on', showLog);
    if (showLog) scroll();
  };
  const tick = setInterval(() => { if (!alive) return clearInterval(tick); const s = Math.floor((Date.now() - session.t0) / 1000); $('ct') && ($('ct').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`); }, 1000);

  orb.onclick = () => {
    if (state === 'speaking' || voice.busy) { interrupt(); return listen(); }
    if (cut) interrupt();
    paused = !paused; $('pi').textContent = paused ? '▶' : '⏸';
    if (paused) { mic?.mute(); setState('idle', 'Paused', 'Tap the circle to continue'); } else listen();
  };
  // Pause really pauses, also while Ava is speaking (the circle interrupts her instead)
  $('pause').onclick = () => {
    if (state !== 'speaking' && !voice.busy) return orb.onclick();
    paused = true; $('pi').textContent = '▶'; interrupt(); mic?.mute(); setState('idle', 'Paused', 'Tap the circle to continue');
  };
  $('type').onclick = () => { const tb = $('tb'); tb.hidden = !tb.hidden; $('type').classList.toggle('on', !tb.hidden); if (!tb.hidden) $('ti').focus(); };
  const sendTyped = () => { const i = $('ti'); const v = i.value.trim(); if (!v || state === 'thinking') return; i.value = ''; paused = false; $('pi').textContent = '⏸'; interrupt(); mic?.mute(); respond(v, 0, null); };
  $('send').onclick = sendTyped;
  $('ti').onkeydown = e => e.key === 'Enter' && sendTyped();
  const remember = () => {
    if (memoryDone) return; memoryDone = true;
    const mine = session.lines.filter(l => l.who === 'me').map(l => l.text);
    if (mine.length >= 2) feat.updateMemory(ctx, mine);
  };
  $('end').onclick = () => {
    const had = session.answers;
    cleanup?.(); cleanup = null;
    if (!had) return go('home');
    const r = feat.saveSession(ctx, session);
    feat.addXp(ctx, 10, 'session');
    autoBackup(true);
    more.afterSession(ctx, session, () => feat.reportView(ctx, r, {
      onPractise: r.fixes.length ? () => practice(true) : null, onHome: () => go('home'),
      onAgain: r.sc?.tasks?.length ? () => more.roleBrief(ctx, r.sc, () => go('home')) : null }));
  };

  // leaving the call any way (End, back button, another tab) keeps the conversation
  cleanup = () => {
    if (alive) { persist(); remember(); }
    alive = false; document.body.classList.remove('incall'); clearInterval(tick); abort?.abort(); voice.stop(); cut?.done(); cut = null; voice.onIdle = voice.onStart = null;
    if (mic) { mic.mute(); mic.onEnd = mic.onStart = mic.onLevel = mic.onMaybe = mic.onDiscard = null; }
  };

  try { await ensureMic(); } catch (e) { toast(e.message, 7000); $('tb').hidden = false; }
  if (!alive) return;
  if (mic) {
    mic.onStart = () => {
      try { api().warm?.(); } catch { /* no key yet */ }
      if (mic.onEnd === onUtterance && !cut && (state === 'speaking' || state === 'thinking')) {
        let done; const p = new Promise(r => (done = r));
        cut = { p, done, echo: state === 'speaking' ? `${capAva.dataset.full || ''} ${voice.now || ''}` : '' };
        voice.hold();
      }
      if (st.textContent !== 'Say it in your language') setState('hearing');
    };
    mic.onEnd = onUtterance; mic.onMaybe = onMaybe;
    mic.onDiscard = () => { if (cut) falseCut(cut); else if (state === 'hearing' && mic.onEnd === onUtterance) setState('listening'); };
    try { mic.seg.cfg.maxMaybes = api().provider === 'gemini' ? 1 : 3; } catch { /* no key yet */ }   // Google's free limit is smaller
    mic.onLevel = lv => { if (state === 'listening' || state === 'hearing') orb.style.transform = `scale(${1 + Math.min(0.35, lv * 6)})`; else orb.style.transform = ''; };
  }
  try { api().warm?.(); } catch { /* no key yet */ }
  voice.prepare?.();
  if (scen) card(`<b>${esc(scen.title)}</b><br><span class="muted small">${esc(scen.goal)}</span>`);
  else if (topic && !rec) card(`<b>Topic: ${esc(topic.title)}</b><br><span class="muted small">Tap 🎲 any time for a new topic.</span>`);
  voice.onStart = () => alive && setState('speaking');
  if (rec) return aiLine(openerPrompt({ lang: L.name, resume: true }));
  if (!en) return aiLine(openerPrompt({ lang: L.name, question: scen ? '' : topic?.q || '', line: scen?.opener || '' }));
  const name = store.s.profile.name;
  const remembered = (store.s.memory || []).length && !scen && !topic;
  const opener = scen?.opener || opts.opener || (topic ? `Hi ${name}! Today let's talk about ${topic.title.toLowerCase()}. ${topic.q}` : remembered
    ? `Hi ${name}, good to talk again! What's new since last time?`
    : `Hi ${name}! ${['How was your day so far?', 'What did you do this morning?', 'What are your plans for this weekend?', 'Tell me about your work or studies.'][new Date().getDate() % 4]}`);
  bubble('ava', opener);
  history.push({ role: 'assistant', content: opener }); session.lines.push({ who: 'ava', text: opener }); autoMeaning(opener);
  voice.say(opener);
  if (!voice.synth) listen();
}

// ---------------------------------------------------------------- practice (6-part cards)
function practice(fromSession = false) {
  [...$tabs.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.tab === 'practice'));
  const items = fromSession ? store.s.mistakes.filter(m => !m.fixed && m.repeatOk === null && store.mine(m)).slice(-5) : store.dueMistakes();
  if (!items.length) {
    const recent = store.s.mistakes.filter(m => store.mine(m)).slice(-20).reverse();
    $view.innerHTML = `<h1>My mistakes</h1><div class="card"><p>Nothing to practise right now.</p><p class="muted small">Talk with Ava to find mistakes; each one comes back for practice on a schedule.</p>
      <button class="btn primary" id="t">Talk with Ava</button>${store.lang === 'en' ? '<button class="btn" id="qf">⚡ Quick fire drill</button>' : ''}</div>
      ${recent.length ? `<h2>Recent corrections</h2>${recent.map(m => `<div class="card"><div class="strike">${esc(m.original)}</div><div class="good">${esc(m.correct)}</div><div class="muted small">${esc(store.lang === 'en' ? (RULES[m.category] || RULES.other).title : m.explanation || '')} · next practice ${m.fixed ? 'done ✓' : esc(m.due)}</div></div>`).join('')}` : ''}`;
    document.getElementById('t').onclick = () => go('talk');
    document.getElementById('qf')?.addEventListener('click', () => quickFire());
    return;
  }
  let i = 0;
  const show = async () => {
    cleanup?.(); cleanup = null;
    if (i >= items.length) {
      $view.innerHTML = `<h1>Done ✓</h1><div class="card"><p>You practised ${items.length} correction${items.length > 1 ? 's' : ''}.</p><button class="btn primary" id="h">Home</button></div>`;
      document.getElementById('h').onclick = () => go('home'); return;
    }
    const m = items[i], rule = store.lang === 'en' ? RULES[m.category] || RULES.other
      : { title: String(m.category || 'other').replace(/_/g, ' '), rule: m.explanation || 'Say the corrected sentence.', example: m.correct, urdu: '' };
    const target = stripFillers(m.corrected || m.correct);
    const req = fixWords(m.original, m.correct);
    $view.innerHTML = `<p class="muted">Correction ${i + 1} of ${items.length} · <span class="pill">${esc(rule.title)}</span></p>
      <div class="card"><div class="lbl2">1. You said</div><div class="big">${esc(stripFillers(m.source || m.original))}</div>
      <div class="lbl2">2. Correct</div><div><span class="strike">${esc(m.original)}</span>&nbsp; <span class="good">${esc(m.correct)}</span></div>
      <div class="lbl2">3. Say it like this</div><div class="big">${esc(target)}</div>
      <div class="lbl2">4. Why</div><div>${esc(rule.rule)}</div>${m.explanation ? `<div class="muted small">${esc(m.explanation)}</div>` : ''}

      <button class="btn small" id="listen" style="margin-top:10px">🔊 Listen</button></div>
      <div class="card"><div class="lbl2">5. Repeat the sentence above</div><div class="state" id="rs">Tap and speak</div><div id="rr" class="small"></div>
        <button class="btn primary" id="rep">🎙 Say it</button><button class="btn ghost" id="rskip">Skip</button></div>
      <div class="card" id="pc" style="opacity:.5"><div class="lbl2">6. Practise: make a new sentence with the same rule</div>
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
        try { const t = await api().transcribe(r.audio, { model: S().sttModel, language: store.lang }); await onText(t.text); }
        catch (e) { toast(e.message, 4000); } res(); };
      mic.listen();
      cleanup = () => { mic.mute(); mic.onEnd = mic.onStart = null; };
    });
    const unlockPractice = () => { $('pc').style.opacity = 1; ['prac', 'pt', 'pts', 'pskip'].forEach(x => ($(x).disabled = false)); $('rep').disabled = $('rskip').disabled = true; };
    $('rep').onclick = () => record($('rs'), said => {
      tries++;
      const r = repeatMatches(target, said, req);
      if (r.ok) { repeatOk = true; $('rr').innerHTML = `<span class="good">✓ Good, that matches.</span> I heard: “${esc(said)}”`; unlockPractice(); return; }
      const need = req.filter(w => !normWords(said).includes(w));
      $('rr').innerHTML = `<span class="bad">Not quite.</span> ${need.length ? `Make sure you say <b>${esc(need.join(', '))}</b>. ` : ''}I heard: “${esc(said)}”` +
        (tries >= 3 ? '<br>Let\'s move on, it comes back later.' : ` (${3 - tries} tries left)`);
      if (tries >= 3) { repeatOk = false; unlockPractice(); }
    });
    $('rskip').onclick = unlockPractice;
    const finishPractice = async sentence => {
      $('ps').textContent = 'Checking…';
      try {
        const r = await checkPractice(api(), S().checkModel, sentence, rule.rule, rule.example || m.correct);
        practiceOk = r.ok;
        $('pr').innerHTML = r.ok === null ? `“${esc(sentence)}”, ${esc(r.feedback)}` : r.ok ? `<span class="good">✓</span> “${esc(sentence)}”, ${esc(r.feedback)}`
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
      store.review(m.id, passed ? true : repeatOk === false || practiceOk === false ? false : null); feat.addXp(ctx, passed ? 10 : 3, 'card');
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
  $view.innerHTML = `<button class="back" id="qfb">‹ Stop</button><div class="eyebrow">Fluency drill</div><h1>Quick fire</h1><p class="lead">Start talking within 3 seconds. No corrections during the round.</p>
    <div class="card center"><div class="muted small" id="n"></div><div class="big" id="q"></div><div class="timer" id="t">0.0</div><div class="state" id="s"></div></div>
    <button class="btn" id="stop">Stop</button>`;
  const $ = id => document.getElementById(id);
  cleanup = () => { alive = false; clearInterval(timer); voice.stop(); if (mic) { mic.mute(); mic.onStart = mic.onEnd = null; } };
  $('stop').onclick = () => finish();
  $('qfb').onclick = () => finish();
  const ask = () => {
    if (!alive) return;
    if (i >= qs.length) return finish();
    $('n').textContent = `${i + 1} of ${qs.length}`; $('q').textContent = qs[i]; $('t').textContent = '0.0'; $('t').style.color = ''; $('s').textContent = '';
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
    if (!rows.length) { cleanup?.(); cleanup = null; return go('practice'); }   // stopped before any answer
    const lats = rows.filter(r => r.lat != null).map(r => r.lat);
    const under = lats.filter(x => x < 3).length;
    store.addDrill('quick_fire', under, { rows: rows.map(r => ({ lat: r.lat, wpm: r.wpm })) });
    cleanup?.(); cleanup = null;
    $view.innerHTML = `<h1>Quick fire results</h1><div class="grid2"><div class="card"><div class="muted small">Started within 3 seconds</div><div class="stat">${under} of ${rows.length}</div></div>
      <div class="card"><div class="muted small">Average start</div><div class="stat">${lats.length ? (lats.reduce((a, b) => a + b, 0) / lats.length).toFixed(1) + 's' : '—'}</div></div></div>
      <div class="card">${rows.map(r => `<p class="small"><b>${esc(r.q)}</b><br>${esc(r.text || '—')} <span class="muted">· ${r.lat != null ? r.lat.toFixed(1) + 's' : '—'}</span></p>`).join('')}</div>
      <button class="btn primary" id="p">Practise mistakes from this round</button><button class="btn" id="h">Home</button>`;
    document.getElementById('p').onclick = () => practice(true);
    document.getElementById('h').onclick = () => go('home');
  };
  ask();
}


// ---------------------------------------------------------------- progress
// this week next to last week: minutes, talks and days practised
function weekCard() {
  const sum = (from, n) => { let m = 0, d = 0; for (let k = 0; k < n; k++) { const x = store.s.days[addDays(from, k)]; const v = (x?.speakS || 0) / 60; m += v; if (v >= 1 || x?.answers) d++; } return { m, d }; };
  const t = today(), wk = sum(addDays(t, -6), 7), prev = sum(addDays(t, -13), 7);
  const talks = (store.s.sessions || []).filter(x => x.answers > 0 && dayOf(x.end || x.at) >= addDays(t, -6)).length;
  const diff = Math.round(wk.m - prev.m);
  const note = !prev.m && !wk.m ? talks ? 'You typed your answers. Say them out loud to add minutes.' : 'Talk a little every day and this week fills up.'
    : !prev.m ? (Object.keys(store.s.days).some(d => d < addDays(t, -13) && store.s.days[d].speakS >= 60) ? 'Good to have you back. Keep it going.' : 'A good start. Keep it going.')
    : diff > 0 ? `${diff} minute${diff === 1 ? '' : 's'} more than last week. Great work.`
    : diff < 0 ? `${-diff} minute${diff === -1 ? '' : 's'} less than last week. A short talk today helps.` : 'Same as last week. Try one more talk.';
  return `<section class="card"><div class="row"><h2 class="h2 grow" style="margin:0">This week</h2><span class="muted small">Last 7 days</span></div>
    <div class="wkrow"><div><b>${Math.round(wk.m)}</b><span>minutes</span></div><div><b>${talks}</b><span>${talks === 1 ? 'talk' : 'talks'}</span></div><div><b>${wk.d} of 7</b><span>days practised</span></div></div>
    <p class="muted small" style="margin:10px 0 0">${note}</p></section>`;
}
// role plays done: best result of each, newest first
function roleCard() {
  const best = new Map();
  for (const x of (store.s.sessions || []).slice().reverse()) {
    if (!x.scenario || !x.goal) continue;
    const n = x.goal.done.filter(Boolean).length, b = best.get(x.scenario);
    if (!b) best.set(x.scenario, { n, of: x.goal.done.length, icon: x.sc?.icon || '🎬', times: 1 }); else { b.times++; if (n > b.n) b.n = n; }
  }
  if (!best.size) return '';
  return `<section class="card"><div class="row"><h2 class="h2 grow" style="margin:0">Role plays</h2><button class="linkbtn" id="rpall">All role plays</button></div>
    <div class="list flat" style="margin-top:8px">${[...best].slice(0, 6).map(([t, b]) => `<div class="li static"><span class="ic">${esc(b.icon)}</span><span class="grow"><b>${esc(t)}</b><span class="muted small">Done ${b.times} time${b.times === 1 ? '' : 's'}</span></span><span class="pill ${b.n === b.of ? 'okp' : ''}">${b.n} of ${b.of}</span></div>`).join('')}</div></section>`;
}

function progress() {
  const days = [...Array(14)].map((_, k) => addDays(today(), k - 13));
  const mins = days.map(d => (store.s.days[d]?.speakS || 0) / 60);
  const max = Math.max(store.s.profile.goalMin, ...mins);
  const wpm = days.map(d => { const x = store.s.days[d]; return x?.wpmN ? x.wpmSum / x.wpmN : null; }).filter(Boolean);
  const cats = store.categoryCounts(30);
  const total = store.s.mistakes.length, fixed = store.s.mistakes.filter(m => m.fixed).length;
  const totalMin = Object.values(store.s.days).reduce((a, d) => a + d.speakS, 0) / 60;
  const has = mins.some(m => m > 0);
  const wpmNow = wpm.length ? Math.round(wpm[wpm.length - 1]) : 0;
  const tile = (v, l, sub) => `<div class="tile"><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const mainP = store.lang === 'en' ? path.myPlans(ctx).find(p => p.main && p.rm) : null, mainNd = mainP?.R.days.find(d => d.next);
  const fresh = totalMin < 0.2 && !total && !(store.s.sessions || []).some(x => x.answers > 0);   // typed talks count too   // nothing spoken yet: one clear start card instead of empty charts
  $view.innerHTML = `<h1 class="ptitle">Progress</h1>
    ${fresh ? `<section class="card hero2card"><div class="eyebrow">Getting started</div><h2 class="h2">Your progress starts with your first talk</h2>
      <p class="muted small">After each talk Ava shows here how many minutes you spoke, how fast you speak, the mistakes you fixed and your streak.</p>
      <button class="btn primary big" id="pstart" style="margin-top:6px">Talk with Ava now</button></section>` : ''}
    <div class="tiles"${fresh ? ' hidden' : ''}>${tile(totalMin.toFixed(0), 'Minutes spoken')}${tile(store.streak(), 'Day streak')}${tile(wpmNow || '0', 'Words a minute', wpm.length >= 2 ? `Started at ${Math.round(wpm[0])}` : 'Natural is 110 to 150')}${tile(`${fixed}`, 'Mistakes fixed', `of ${total} found`)}</div>
    ${store.lang === 'en' ? levels.pathCard(store) : easy.ladderCard(store)}${mainP ? `<section class="card"><div class="row"><div class="grow"><div class="eyebrow">Main plan</div><h2 class="h2" style="margin:4px 0">${esc(mainP.title)}</h2>
      <div class="muted small">${mainNd ? `Day ${mainNd.i} of ${mainP.R.total}` : 'Every day is done'}${mainP.R.done ? `. ${mainP.R.done} ${mainP.R.done === 1 ? 'day' : 'days'} done` : ''}${mainP.R.missed ? `. ${mainP.R.missed} missed` : ''}</div></div><span class="pill">${Math.round((mainP.R.done / mainP.R.total) * 100)}%</span></div>
      <div class="schbar"><i style="width:${Math.round((mainP.R.done / mainP.R.total) * 100)}%"></i></div><button class="btn${fresh ? "" : " primary"}" id="pplan" style="margin-top:12px">Open my plan</button></section>`
      : ctx.DATA.program && store.lang === 'en' ? program.journeyCard(ctx) : ''}
    ${fresh ? '' : weekCard() + roleCard()}
    <section class="card"${fresh ? ' hidden' : ''}><div class="row"><h2 class="h2 grow" style="margin:0">Last 14 days</h2><span class="muted small">Minutes a day</span></div>
      ${has ? `<div class="bars" style="margin-top:14px">${mins.map(m => `<div class="b ${m ? '' : 'zero'}" style="height:${Math.max(3, (m / max) * 100)}%" title="${m.toFixed(1)} min"></div>`).join('')}</div>
      <div class="blbl">${days.map((d, k) => `<span>${k % 2 ? '' : +d.slice(8)}</span>`).join('')}</div>` : '<p class="muted small">Your chart fills up when you speak out loud.</p>'}</section>
    <section class="card"${fresh ? ' hidden' : ''}><div class="row"><h2 class="h2 grow" style="margin:0">Your mistakes</h2><span class="muted small">${fixed} of ${total} fixed</span></div>
      ${cats.length ? `<div class="mrows">${cats.slice(0, 6).map(([c, n]) => `<div class="mrow"><div class="row"><span class="grow small">${esc((RULES[c] || RULES.other).title)}</span><b class="small">${n}</b></div><div class="hbar"><div style="width:${(n / cats[0][1]) * 100}%"></div></div></div>`).join('')}</div>` : '<p class="muted small">Nothing yet. Mistakes from your talks show here.</p>'}
      <p class="muted small" style="margin-bottom:0">A mistake counts as fixed after 3 correct reviews.</p></section>
    <div id="more"></div>`;
  document.getElementById('lvopen')?.addEventListener('click', () => levels.levelView(ctx, () => go('progress')));
  document.getElementById('pplan')?.addEventListener('click', () => path.openMine(ctx, mainP, () => go('progress')));
  document.getElementById('roadmap')?.addEventListener('click', () => program.roadmap(ctx, () => go('progress')));
  document.getElementById('schedp')?.addEventListener('click', () => sched.scheduleView(ctx, { back: () => go('progress') }));
  document.getElementById('pstart')?.addEventListener('click', () => go('talk'));
  document.getElementById('rpall')?.addEventListener('click', () => more.roleplays(ctx));
  if (!fresh) more.progressExtra(ctx, document.getElementById('more'));
  const extra = document.getElementById('more');
  extra.insertAdjacentHTML('beforeend', feat.badgesCard(ctx) + (fresh ? '' : feat.historyCard(ctx)));
  feat.bindHistory(ctx, extra, () => go('progress'));
}

// ---------------------------------------------------------------- settings
// Me stays short: name, learning and help on the page; every group of settings opens on its own page

const ME_PAGES = [
  ['Profile', '👤', 'Name and daily goal', () => `${store.s.profile.name}. ${store.s.profile.goalMin} minutes a day`],
  ["Ava's voice", '🔊', "Ava's voice", () => 'Voice, speed and waiting time'],
  ['Coaching', '🎓', 'Look and coaching', () => `${{ dark: 'Night', light: 'Light', auto: 'Match phone' }[S().theme] || 'Night'} look. Corrections and beginner help`],
  ['Daily reminder', '🔔', 'Daily reminder', () => (S().reminder ? `${S().reminderStyle === 'alarm' ? 'Alarm. ' : ''}${reminderDaysText()} at ${niceTime(S().reminderTime)}` : 'Off')],
  ['AI service', '🔑', 'AI service', () => (S().apiKey ? `Using ${PROV[provOf(S().apiKey)].name}` : 'Not connected. Add a free key')],
  ['Security', '🔒', 'Security and privacy', () => (S().lock?.hash ? 'PIN lock on' : 'PIN lock off')],
  ['Your data', '⬇', 'Backup and restore', () => (store.s.lastExport ? `Last backup ${store.s.lastExport}` : 'Keep a copy of your progress')],
  ["Ava's memory", '🧠', "Ava's memory", () => { const n = (store.s.memory || []).length; return n ? `${n} thing${n === 1 ? '' : 's'} Ava remembers` : 'Nothing yet'; }],
  ['App updates', '⬆', 'App updates', () => 'Check for a new version'],
  ['Share Ava', '💬', 'Share Ava', () => 'Send it to a friend'],
];
function meMenu() {
  const kids = [...$view.children], groups = {};
  let cur = null;
  for (const el of kids) {
    if (el.classList.contains('sect')) cur = ME_PAGES.some(p => p[0] === el.textContent.trim()) ? el.textContent.trim() : null;
    if (cur) (groups[cur] ||= []).push(el);
  }
  const last = kids[kids.length - 1];
  if (last?.tagName === 'P' && groups['Your data']) groups['Your data'].push(last);
  const pages = ME_PAGES.filter(p => groups[p[0]]);
  const rowsHtml = pages.map(([k, ic, t, sub], i) => `<button class="li" data-me="${i}"><span class="ic">${ic}</span><span class="grow"><b>${esc(t)}</b><span class="muted small">${esc(sub())}</span></span><span class="chev">›</span></button>`).join('');
  const menu = document.createElement('div');
  menu.innerHTML = `<div class="sect">Settings</div><div class="list">${rowsHtml}</div>`;
  const help = kids.find(el => el.classList.contains('sect') && el.textContent.trim() === 'Help');
  $view.insertBefore(menu, help || null);
  const all = Object.values(groups).flat();
  const top = [...$view.children].filter(el => !all.includes(el));
  const open = k => {
    meOpen = k;
    top.forEach(el => (el.hidden = true));
    all.forEach(el => (el.hidden = !groups[k].includes(el)));
    const p = ME_PAGES.find(x => x[0] === k), h = groups[k][0];
    h.hidden = true;
    let bar = $view.querySelector('#mebar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'mebar'; $view.prepend(bar); }
    bar.hidden = false;
    bar.innerHTML = `<button class="back" id="meback">‹ Me</button><h1>${esc(p[2])}</h1>`;
    bar.querySelector('#meback').onclick = () => { meOpen = null; settings(); window.scrollTo(0, 0); };
    window.scrollTo(0, 0);
  };
  all.forEach(el => (el.hidden = true));
  menu.querySelectorAll('[data-me]').forEach(b => (b.onclick = () => open(pages[+b.dataset.me][0])));
  if (meOpen && groups[meOpen]) open(meOpen); else meOpen = null;
}
function settings() {
  syncVoiceLang();
  const inUse = provOf(S().apiKey), pick = PROV[S().keyProv] ? S().keyProv : inUse;
  const s = S(), pr = store.s.profile, vs = voice.voices(), code = langs.langOf(store.s), Lg = langs.LANGS[code];
  const row = (id, icon, title, sub) => `<button class="li" id="${id}"><span class="ic">${icon}</span><span class="grow"><b>${esc(title)}</b><span class="muted small">${esc(sub)}</span></span><span class="chev">›</span></button>`;
  const P = program, lv = P.LEVELS[pr.startLevel] || P.LEVELS.B1, gl = P.GOALS[pr.goal] || P.GOALS.daily, pc = P.PACES[pr.pace] || P.PACES.standard;
  const totalMin = Math.round(Object.values(store.s.days).reduce((x, d) => x + (d.speakS || 0), 0) / 60);
  const seg = (id, cur, opts) => `<div class="seg" id="${id}">${opts.map(([k, l, d]) => `<button data-v="${k}" class="${cur === k ? 'on' : ''}">${l}${d ? `<small>${d}</small>` : ''}</button>`).join('')}</div>`;
  const meMain = code === 'en' ? path.myPlans(ctx).find(p => p.main && p.rm) : null, tlDays = d => (d % 30 === 0 ? `${d / 30} month${d === 30 ? '' : 's'}` : d % 7 === 0 ? `${d / 7} week${d === 7 ? '' : 's'}` : `${d} days`);
  $view.innerHTML = `<h1 class="ptitle">Me</h1>
    <section class="card profcard"><div class="row"><div class="avatar big" aria-hidden="true">${esc((pr.name || 'A').trim()[0].toUpperCase())}</div>
      <div class="grow"><h2 class="h2" style="margin:0">${esc(pr.name)}</h2><p class="muted small" style="margin:2px 0 0">${esc(code === 'en' ? `${store.level()} ${(levels.PATH[store.level()] || {}).title || ''}` : Lg.name)}${pr.field ? ` and ${esc(pr.field)}` : ''}</p></div></div>
      </section>
    <div class="sect">Learning</div><div class="list">${row('slang', '🌐', 'Language', `${Lg.name}. Choose from ${Object.keys(langs.LANGS).length} languages`)}${code !== 'en' ? row('slvl2', '🎯', 'Level', langs.langLevel(store.s, code)) : ''}
    ${ctx.DATA.program && code === 'en' ? `
      ${row('slvl', lv.icon, 'Level', `${store.level()} ${(levels.PATH[store.level()] || {}).title || ''}. Open your level path`)}
      ${meMain ? row('smain', '🗺', 'Main plan', `${meMain.title}. ${tlDays(meMain.R.total)}`) : row('sgoal', '🎯', 'Goal', path.pathOf(path.currentPath(store.s)?.id)?.title || 'Choose your goal')}
      ${row('sfield', '🧑‍💼', 'My job', pr.field || 'Add your job or subject')}
      ${meMain ? '' : `${row('space', pc.icon, 'Pace', `${pc.title}. ${pc.sub}`)}
      ${row('slen', pr.planWeeks === 0 ? '♾' : '📅', 'Plan length', P.lengthTitle(pr.planWeeks ?? 12))}
      ${row('sroad', '🗺', 'Course roadmap', 'Repeat or jump to any week')}`}` : ''}</div>
    <div class="sect">Profile</div>
    <div class="card form"><label for="nm">Name</label><input id="nm" value="${esc(pr.name)}">
      <label for="goal">Daily speaking goal in minutes</label><input id="goal" type="number" inputmode="numeric" min="5" max="120" value="${pr.goalMin}"></div>
    <div class="sect">Ava's voice</div>
    <div class="card form"><label for="voice">Voice</label><select id="voice">${vs.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === s.voiceURI ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('') || '<option>Default</option>'}</select>
      <label for="rate">Speaking speed <span class="muted" id="rv">${s.rate.toFixed(2)}</span></label><input id="rate" type="range" min="0.6" max="1.3" step="0.05" value="${s.rate}">
      <label for="pause">Wait before Ava answers</label><select id="pause">${[[1000, 'Quick 1 second'], [1500, 'Normal 1.5 seconds'], [2000, 'Patient 2 seconds'], [2800, 'Very patient 3 seconds']].map(([v, l]) => `<option value="${v}" ${v === s.pauseMs ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="switch"><span class="grow">Interrupt Ava by talking<small>She stops when you start to speak</small></span><input type="checkbox" id="barge" ${s.bargeIn !== false ? 'checked' : ''}><i></i></label>
      <label class="switch"><span class="grow">I use headphones<small>Speak along with Ava in shadowing</small></span><input type="checkbox" id="hp" ${s.headphones ? 'checked' : ''}><i></i></label>
      ${s.speed?.all ? `<p class="muted small">Your last answer from Ava came in ${(s.speed.all / 1000).toFixed(1)} seconds (${(s.speed.heard / 1000).toFixed(1)} to hear you)</p>` : ''}
      <button class="btn" id="tv">🔊 Test voice</button></div>
    <div class="sect">Coaching</div>
    <div class="card form"><label>Look</label>${seg('theme', s.theme || 'dark', [['dark', 'Night'], ['light', 'Light'], ['auto', 'Match phone']])}
      <label>Beginner help</label>${seg('ezm', s.showAll ? 'off' : 'on', [['on', 'On', 'Fewer choices'], ['off', 'Off', 'Show everything']])}
      <label>Corrections while talking</label>${seg('fixm', s.fixMode || 'repeat', [['repeat', 'Repeat 3 times', 'Practise each fix'], ['speak', 'Say and show', 'Ava says it'], ['show', 'Show only', 'No voice']])}</div>
    ${isNative ? `<div class="sect">Daily reminder</div><div class="card form remcard2">
      <label class="switch" style="margin-top:0"><span class="grow">Remind me to practise<small id="remnext"></small></span><input type="checkbox" id="rem" ${s.reminder ? 'checked' : ''}><i></i></label>
      <div id="rembody"><div class="bigtime"><input id="remt" type="time" aria-label="Time" value="${esc(s.reminderTime || '20:00')}"></div>
      <div class="chips days7" id="remd">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button data-d="${i}" aria-label="${DAY_NAMES[i]}" aria-pressed="${!!((s.reminderDays || 127) & (1 << i))}" class="${(s.reminderDays || 127) & (1 << i) ? 'on' : ''}">${DAY_NAMES[i]}</button>`).join('')}</div>
      <label>How Ava reminds you</label>${seg('remk', s.reminderStyle || 'note', [['note', 'Notification', 'One quiet message'], ['alarm', 'Alarm', 'Rings like a clock']])}
      <ul class="facts" id="remnote"></ul>
      <button class="btn" id="remscreen" hidden>Allow the alarm on the lock screen</button>
      <button class="btn" id="remtest">Test it now</button></div></div>` : ''}
    <div class="sect">Security</div>
    <div class="card form"><label class="switch" style="margin-top:0"><span class="grow">App lock with PIN<small>${s.lock?.hash ? 'Ava asks for your PIN when it opens' : 'Anyone with your phone can open Ava'}</small></span><input type="checkbox" id="lockon" ${s.lock?.hash ? 'checked' : ''}><i></i></label>
      ${s.lock?.hash ? `${isNative ? `<label class="switch"><span class="grow">Private screen<small>No screenshots and hidden in recent apps</small></span><input type="checkbox" id="privon" ${s.lock.private !== false ? 'checked' : ''}><i></i></label>` : ''}<div id="bioslot"></div><div class="btnrow"><button class="btn" id="chpin">Change PIN</button><button class="btn" id="locknow">Lock now</button></div>` : ''}
      <p class="muted small" style="margin-bottom:0">${s.keySealed ? 'Your key is encrypted on this phone.' : 'Add your AI key in AI service. It is encrypted on this phone.'} Nothing you say or write is stored anywhere except this phone and the AI service you chose.</p></div>
    <div class="sect">AI service</div>
    <div class="card form"><div class="row"><b class="grow">${s.apiKey ? `Using ${PROV[inUse].name}` : 'No service connected'}</b>${s.apiKey ? (s.models?.chat ? '<span class="pill okp">Connected</span>' : '<span class="pill badp">Not checked</span>') : ''}</div>
      <p class="muted small" style="margin:4px 0 10px">Two free services work with Ava. If one stops working or reaches its limit, switch to the other one here.</p>
      <div class="provs">${Object.entries(PROV).map(([k, v]) => `<button class="prov${k === pick ? ' on' : ''}" data-kp="${k}"><b>${v.name}</b><span>${s.apiKey && k === inUse ? 'In use now' : v.tag}</span></button>`).join('')}</div>
      ${pick !== inUse || !s.apiKey ? `<ol class="steps small"><li>Tap <b>Get a free ${PROV[pick].name} key</b> and sign in with Google.</li><li>Tap <b>${PROV[pick].make}</b>, then copy the key.</li><li>Come back, tap <b>Paste</b> and then <b>Save key</b>.</li></ol>
      <a class="btn soft" href="${PROV[pick].url}" target="_blank" rel="noopener noreferrer">🔑 Get a free ${PROV[pick].name} key</a>` : ''}
      <label for="key">${pick === inUse && s.apiKey ? 'Your key' : `Your ${PROV[pick].name} key`}</label><div class="row"><input id="key" class="keybox grow" value="${s.apiKey && pick === inUse ? s.apiKey.slice(0, 7) + '…' + s.apiKey.slice(-4) : ''}" placeholder="${PROV[pick].ph}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn small" id="kpaste">Paste</button></div>
      <div class="btnrow"><button class="btn primary" id="savekey">Save key</button>${s.apiKey ? '<button class="btn" id="recheck">Check again</button>' : ''}</div>
      <details class="small" style="margin-top:12px"><summary class="muted">Technical details</summary><p class="muted">Talking ${esc(s.models?.chat || 'not set')}<br>Checking ${esc(s.models?.check || 'not set')}<br>Listening ${esc(s.models?.stt || 'not set')}</p></details></div>
    ${isNative ? `<div class="sect">App updates</div><div class="card form"><p class="small" id="verinfo" style="margin-top:0">Checking…</p>
      <button class="btn" id="chkupd">Check for updates</button><div id="updslot"></div>
      <p class="muted small">Updates install over this app and your progress stays.</p></div>` : ''}
    <div class="sect">Help</div><div class="list">
      ${row('help', '💡', 'Questions and answers', 'Keys, microphone, limits and backups')}
      ${row('report', '🐞', 'Report a problem', 'Send it on WhatsApp or GitHub')}
      ${row('about', '🔒', 'About and privacy', 'What Ava keeps and where')}</div>
    <div class="sect">Share Ava</div><div class="list">
      ${row('wa', '💬', 'Send on WhatsApp', 'Free for everyone')}
      ${row('cpl', '🔗', 'Copy download link', 'Android phones')}</div>
    <div class="sect">Ava's memory</div>
    <div class="card form"><p class="muted small" style="margin-top:0">Facts you told Ava, like your job or plans, to make talks personal. Stored only on this phone.</p>
      ${(store.s.memory || []).length ? `<ul class="memlist">${(store.s.memory || []).map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : '<p class="muted small">Nothing yet.</p>'}
      <button class="btn" id="forget">Forget everything</button></div>
    <div class="sect">Your data</div>
    <div class="list">${row('exp', '⬇', 'Back up my progress', isNative ? 'Saved to Documents' : 'Download a file')}
      <label class="li" for="imp"><span class="ic">♻</span><span class="grow"><b>Restore from a backup</b><span class="muted small">Open a backup file</span></span><span class="chev">›</span><input type="file" id="imp" accept="application/json,.json" hidden></label>
      <button class="li danger" id="wipe"><span class="ic">🗑</span><span class="grow"><b>Delete everything</b><span class="muted small">Progress, mistakes and key</span></span><span class="chev">›</span></button></div>
    <p class="muted small center" style="margin-top:18px">Progress is stored only on this phone${isNative ? ' and backed up daily to Documents/AvaEnglish' : ''}. Speech and text are sent only to the AI service of your key to be understood and answered.</p>`;
  meMenu();
  const $ = id => document.getElementById(id);
  $('slang').onclick = () => langs.langPicker(ctx, () => go('settings'));
  if ($('slvl2')) $('slvl2').onclick = () => langs.levelPick(ctx, code, () => go('settings'), () => go('settings'));
  $view.querySelectorAll('#ezm button').forEach(b => (b.onclick = () => {
    s.showAll = b.dataset.v === 'off'; store.save();
    $view.querySelectorAll('#ezm button').forEach(x => x.classList.toggle('on', x === b));
  }));
  $view.querySelectorAll('#fixm button').forEach(b => (b.onclick = () => {
    s.fixMode = b.dataset.v; store.save();
    $view.querySelectorAll('#fixm button').forEach(x => x.classList.toggle('on', x === b));
  }));
  const onIf = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  onIf('slvl', () => levels.levelView(ctx, () => go('settings')));
  onIf('sgoal', () => path.choosePath(ctx, () => go('settings')));
  onIf('smain', () => path.openMine(ctx, meMain, () => go('settings')));
  onIf('sfield', () => P.fieldPicker(ctx, () => go('settings')));
  onIf('space', () => P.pacePicker(ctx, () => go('settings')));
  onIf('slen', () => P.lengthPicker(ctx, () => go('settings'), () => sched.scheduleView(ctx, { back: () => go('settings') })));
  onIf('sroad', () => P.roadmap(ctx, () => go('settings')));
  $view.querySelectorAll('#theme button').forEach(b => (b.onclick = () => {
    s.theme = b.dataset.v; store.save(); applyTheme();
    $view.querySelectorAll('#theme button').forEach(x => x.classList.toggle('on', x === b));
  }));
  $('rate').oninput = e => ($('rv').textContent = (+e.target.value).toFixed(2));
  const shareText = `Practise speaking English with Ava. Talk out loud, get corrections, and follow a plan that fits your level and your work. Free for Android: ${APK_URL}`;
  $('help').onclick = () => help.helpView(ctx, () => settings());
  $('report').onclick = async () => { let b = ''; try { b = isNative ? await installedBuild() : ''; } catch {}
    help.reportView(ctx, () => settings(), { build: b, provider: S().apiKey ? PROV[provOf(S().apiKey)].name : 'none', level: store.level(), repo: REPO, open: openLink }); };
  $('about').onclick = async () => { let b = ''; try { b = isNative ? await installedBuild() : ''; } catch {} help.aboutView(ctx, () => settings(), b); };
  $('wa').onclick = () => { location.href = 'https://wa.me/?text=' + encodeURIComponent(shareText); };
  $('cpl').onclick = async () => { try { await navigator.clipboard.writeText(APK_URL); toast('Link copied ✓'); } catch { toast(APK_URL, 8000); } };
  $('tv').onclick = () => { voice.stop(); voice.rate = +$('rate').value; voice.pick($('voice').value); voice.say(code === 'en' ? 'Hi! This is how I will sound when we talk.' : SAMPLE[code] || 'Hello!'); };
  if ($('remtest')) $('remtest').onclick = async () => {
    if (s.reminderStyle === 'alarm') {
      const st = await armReminder();
      if (st === 'denied') return toast(BLOCKED_MSG, 6000);
      try { await testAlarm(10); toast('Lock your phone now. The alarm rings in 10 seconds.', 8000); } catch { toast('Could not ring on this phone', 5000); }
      return;
    }
    const r = await testReminder().catch(() => 'error');
    toast(r === 'on' ? 'A test reminder arrives in 5 seconds' : r === 'denied' ? BLOCKED_MSG : 'Could not send a reminder on this phone', 5000);
  };
  // turning the reminder on or off works at once, no need to press Save
  const remNote = () => {
    if (!$('remnote')) return;
    const ring = s.reminderStyle === 'alarm', d = alarmNext ? new Date(alarmNext) : null, t = new Date(), tm = new Date(); tm.setDate(t.getDate() + 1);
    const day = d && (d.toDateString() === t.toDateString() ? 'today' : d.toDateString() === tm.toDateString() ? 'tomorrow' : DAY_NAMES[d.getDay()]);
    $('remnext').textContent = !s.reminder ? 'Off' : ring && d ? `Next alarm ${day} at ${niceTime(`${d.getHours()}:${d.getMinutes()}`)}` : `${reminderDaysText()} at ${niceTime(s.reminderTime)}`;
    $('rembody').classList.toggle('off', !s.reminder);
    $('remnote').innerHTML = (ring ? ['Rings even when the phone is locked or silent', 'Snooze for 10 minutes, up to 3 times', 'Rings again until you practise for 5 minutes']
      : ['One message at your time', 'No message on a day you already practised']).map(x => `<li>${x}</li>`).join('');
    $('remscreen').hidden = !(ring && s.reminder && !alarmScreen);
  };
  const setRem = async () => {
    s.reminderTime = $('remt').value || '20:00'; store.save();
    const r = await armReminder();
    if (!$('rem')) return;
    if (s.reminder && r === 'denied') { s.reminder = false; $('rem').checked = false; store.save(); toast(BLOCKED_MSG, 6000); }
    else if (s.reminder && r === 'on') toast(`${s.reminderStyle === 'alarm' ? 'Alarm' : 'Reminder'} on. ${reminderDaysText()} at ${niceTime(s.reminderTime)}`, 3000);
    else if (s.reminder && r !== 'on') toast('Could not set it on this phone', 4000);
    remNote();
  };
  if ($('rem')) {
    remNote(); if (s.reminder) armReminder().then(remNote);
    $('rem').onchange = () => { s.reminder = $('rem').checked; remNote(); setRem(); };
    $('remt').onchange = setRem;
    $view.querySelectorAll('#remk button').forEach(b => (b.onclick = () => {
      s.reminderStyle = b.dataset.v; s.reminder = true; $('rem').checked = true;   // choosing one also turns it on
      $view.querySelectorAll('#remk button').forEach(x => x.classList.toggle('on', x === b)); remNote(); setRem();
    }));
    $view.querySelectorAll('#remd button').forEach(b => (b.onclick = () => {
      const m = (s.reminderDays || 127) ^ (1 << +b.dataset.d);
      if (!m) return toast('Keep at least one day', 2500);
      s.reminderDays = m; const on = !!(m & (1 << +b.dataset.d)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); setRem();
    }));
    $('remscreen').onclick = () => alarmScreenSettings().catch(() => toast('Open Android Settings, then Apps, then Ava, then Full screen notifications', 6000));
  }
  // every change saves at once
  const saved = () => { store.save(); toast('Saved', 1200); };
  $('nm').onchange = () => { pr.name = $('nm').value.trim().slice(0, 40) || pr.name; saved(); };
  $('goal').onchange = () => { pr.goalMin = Math.max(5, Math.min(120, +$('goal').value || 20)); $('goal').value = pr.goalMin; saved(); };
  $('voice').onchange = () => { s.voiceURI = $('voice').value; saved(); };
  $('rate').onchange = () => { s.rate = +$('rate').value; saved(); };
  $('pause').onchange = () => { s.pauseMs = +$('pause').value; saved(); };
  $('barge').onchange = () => { s.bargeIn = $('barge').checked; saved(); };
  $('hp').onchange = () => { s.headphones = $('hp').checked; saved(); };
  $('lockon').onchange = () => {
    if ($('lockon').checked) setPinFlow(() => settings(), () => ($('lockon').checked = false));
    else askPin('Enter your PIN to turn the lock off', () => { delete s.lock; store.save(); secure.setPrivate(false); toast('App lock is off'); settings(); }, () => ($('lockon').checked = true));
  };
  if ($('privon')) $('privon').onchange = () => { s.lock.private = $('privon').checked; store.save(); secure.setPrivate(s.lock.private); saved(); };
  if ($('chpin')) $('chpin').onclick = () => askPin('Enter your current PIN', () => setPinFlow(() => toast('PIN changed')));
  if ($('locknow')) $('locknow').onclick = () => secure.lockNow(store);
  if ($('bioslot') && isNative) secure.bioStatus().then(b => {
    if (!$('bioslot')) return;
    if (!b.available && !s.lock.bio) { if (b.hardware) $('bioslot').innerHTML = '<p class="muted small">Add a fingerprint in your phone settings to unlock Ava with it.</p>'; return; }
    $('bioslot').innerHTML = `<label class="switch"><span class="grow">Unlock with fingerprint<small>Your PIN still works as a backup</small></span><input type="checkbox" id="bioon" ${s.lock.bio ? 'checked' : ''}><i></i></label>`;
    $('bioon').onchange = async () => {
      if ($('bioon').checked) {   // prove the finger works before turning it on
        if (await secure.bioUnlock('Turn on fingerprint unlock')) { s.lock.bio = true; store.save(); toast('Fingerprint unlock is on'); }
        else { $('bioon').checked = false; toast('Fingerprint not confirmed', 3000); }
      } else { s.lock.bio = false; store.save(); toast('Fingerprint unlock is off'); }
    };
  });
  $('savekey').onclick = async () => {
    const k = $('key').value.trim();
    if (!secure.looksLikeKey(k)) return toast('Paste the full key. A Groq key starts with gsk_ and a Google key with AIza', 4000);
    $('savekey').disabled = true;
    try { s.models = {}; await newClient(k).testKey(); await secure.saveKey(store, k); _api = null; s.keyProv = provOf(k); store.save(); toast(`${PROV[provOf(k)].name} connected and locked on this phone`); settings(); }
    catch (e) { toast(e.message, 5000); $('savekey').disabled = false; }
  };
  $view.querySelectorAll('[data-kp]').forEach(b => (b.onclick = () => { s.keyProv = b.dataset.kp; store.save(); const y = scrollY; settings(); scrollTo(0, y); }));
  $('kpaste').onclick = async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (t) $('key').value = t; else toast('Copy the key first', 2500); } catch { toast('Long press in the box and choose Paste', 3000); } };
  if ($('recheck')) $('recheck').onclick = async () => {
    $('recheck').disabled = true; $('recheck').textContent = 'Checking…';
    try { _api = null; s.models = {}; await api().testKey(); toast('Connected ✓'); settings(); }
    catch (e) { fail(e); $('recheck').disabled = false; $('recheck').textContent = 'Re-check'; }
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
  $('exp').onclick = () => exportBackup();
  $('imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 8 * 1024 * 1024) return toast('This file is too big to be an Ava backup.', 4000);   // a real backup is far smaller; a huge file could freeze the phone
    try { const txt = await f.text(); if (!confirm('Replace your current progress on this phone with this backup?')) return; store.importJson(txt); toast('Backup restored'); go('home'); }
    catch (err) { toast(err.message, 4000); }
  };
  $('wipe').onclick = () => { if (confirm('Delete all progress, mistakes and your key from this phone? This cannot be undone.')) { store.wipe(); Promise.race([armReminder(), new Promise(r => setTimeout(r, 1500))]).then(() => location.reload()); } };
}

// ---------------------------------------------------------------- start
// PIN: choose it twice; a PIN that is too easy is refused
function setPinFlow(done, cancel) {
  let first = '';
  secure.pinScreen({ title: 'Choose a PIN', sub: '4 to 8 numbers. Not 1234 or 1111.', closable: () => cancel?.(),
    onPin: async pin => {
      if (!first) {
        if (!secure.validPin(pin)) return 'That PIN is too easy to guess. Choose another.';
        first = pin; document.querySelector('.lockscr #lt').textContent = 'Enter it again'; return 'Type the same PIN to confirm';
      }
      if (pin !== first) { first = ''; document.querySelector('.lockscr #lt').textContent = 'Choose a PIN'; return 'The PINs did not match. Start again.'; }
      const old = S().lock; S().lock = await secure.makeLock(pin); if (old?.private === false) S().lock.private = false; if (old?.bio) S().lock.bio = true;
      store.save(); secure.setPrivate(S().lock.private); toast('App lock is on'); setTimeout(() => done?.(), 0); return true;
    } });
}
function askPin(title, ok, cancel) {
  secure.pinScreen({ title, sub: 'Enter your PIN', closable: () => cancel?.(),
    onPin: async pin => { const r = await secure.checkPin(S().lock, pin); store.save(); if (r.ok) { setTimeout(ok, 0); return true; } return r.wait ? 'Wrong PIN. Please wait and try again.' : 'Wrong PIN'; } });
}

// a bug in one button never leaves the learner stuck without a word: a calm message, and the details kept for Me
let lastErrAt = 0;
function onAppError(err) {
  const msg = String(err?.message || err || '');
  if (!msg || /AbortError|aborted|ResizeObserver|Script error/i.test(`${err?.name} ${msg}`)) return;
  try { const L = (store.s.errLog ||= []); L.push({ at: new Date().toISOString(), msg: msg.slice(0, 200), where: String(err?.stack || '').split('\n')[1]?.trim().slice(0, 160) || '' }); store.s.errLog = L.slice(-20); store.save(); } catch {}
  if (Date.now() - lastErrAt < 8000) return;
  lastErrAt = Date.now();
  toast('Something went wrong. Please try again. If it keeps happening, go back to Home.', 4500);
}
window.addEventListener('error', e => onAppError(e.error || e.message));
window.addEventListener('unhandledrejection', e => onAppError(e.reason));

async function boot() {
  watchIcons(document.body);
  help.startErrorLog();   // last errors stay on this phone for Report a problem
  if (!S().ui3) { S().ui3 = true; store.save(); }
  if (!S().nv1) { S().theme = 'dark'; S().nv1 = true; store.save(); }   // night voice design: dark by default, Light stays in Me
  if (!S().ui4) { const m = { 800: 1000, 1100: 1500, 1600: 2000, 2200: 2800 }; S().pauseMs = m[S().pauseMs] || S().pauseMs || 1500; S().ui4 = true; store.save(); }   // v4: learners get more time to think
  applyTheme();
  const load = async f => (await fetch(`data/${f}.json`)).json();
  try {
    const names = ['grammar_rules', 'quickfire', 'topics', 'words', 'chunks', 'shadowing', 'benchmark', 'placement',
      'scenarios', 'ielts', 'pronunciation', 'stories', 'ielts2', 'program', 'videos'];
    const j = Object.fromEntries(names.map((n, i) => [n, i]));
    // one missing file never takes all the lessons away
    const all = (await Promise.allSettled(names.map(load))).map(r => (r.status === 'fulfilled' ? r.value : {}));
    if (all.some(x => !Object.keys(x).length)) toast('Some lessons could not load. Restart the app to try again.', 4000);
    RULES = all[j.grammar_rules]; QUICK = all[j.quickfire].questions;
    Object.assign(ctx.DATA, { RULES, topics: all[j.topics], words: all[j.words].words, chunks: all[j.chunks].chunks, shadowing: all[j.shadowing].sentences,
      benchmark: all[j.benchmark], placement: all[j.placement], scenarios: all[j.scenarios].scenarios, ielts: all[j.ielts], pronunciation: all[j.pronunciation].sets,
      stories: all[j.stories].stories, ielts2: all[j.ielts2], program: all[j.program], videos: all[j.videos] });
  } catch { toast('Could not load lesson data'); }
  if (isNative) {
    voice.load().then(() => voice.pick(S().voiceURI));   // don't hold the first screen for the voice list
    onBack(() => { if (currentTab === 'home') exitApp(); else go('home'); });
  } else {
    if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => voice.pick(S().voiceURI);
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  if (!MOCK) await secure.loadKey(store);
  if (MOCK && !store.s.settings.apiKey) { store.s.settings.apiKey = 'mock'; }
  secure.watchLock(store);
  if (store.s.settings.lock?.hash) await secure.lockNow(store);
  if (!store.ready) return onboarding(0);
  $tabs.hidden = false;
  go('home');
  autoBackup();
  // answers spoken offline get their corrections as soon as the phone is online
  offline.checkPending(ctx);
  window.addEventListener('online', () => { offline.checkPending(ctx); if (currentTab === 'home') go('home'); });
  window.addEventListener('offline', () => { if (currentTab === 'home') go('home'); });
  armReminder();   // plan the next two weeks of reminders
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') armReminder(); });   // after practice: no reminder for a day that is done
  onReminderTap(() => { if (store.ready) talk(); });
  alarmStart();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') alarmStart(); });
  // check once in the background; show the Update banner on Home if a newer build exists
  checkForUpdate().then(u => { if (u?.available && currentTab === 'home') go('home'); });
}
boot();
