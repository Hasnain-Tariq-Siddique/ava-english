// Help and About: plain answers to the questions new learners ask, and what Ava does with their data.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const FAQ = [
  ['How do I learn best with Ava?', 'Open Home every day and tap Start day. Each day has a short lesson and a talk. Say every phrase out loud, then answer in your own words. Ten to twenty minutes a day works better than one long session a week.'],
  ['Is Ava really free?', 'Yes. Ava uses a free AI key that you make yourself, so there is no bill and no card. Every learner uses their own key.'],
  ['Which key should I use, Groq or Google?', 'Both are free. Groq is the fastest for voice. Google Gemini is a second option. If one service stops working or reaches its daily limit, open Me and paste a key from the other one. Everything keeps working.'],
  ['Can I use Ava without a key?', 'Yes. Without a key you still get phrases, lessons, words, drills and your plan. Talks and corrections need a key because the AI writes them.'],
  ['Ava does not hear me', 'Allow the microphone when the phone asks. Speak close to the phone in a quiet place and pause for a moment when you finish. You can change the wait time in Me under Ava’s voice.'],
  ['It says the free limit is reached', 'Free keys have a limit each minute and each day. Wait one minute and try again. Ava also moves to another free model by itself. If it still stops, paste a key from the other service.'],
  ['Where is my data kept?', 'Your progress, plans and answers stay on this phone. Only what you say or type in a talk is sent to the AI service of your key so it can answer. Ava has no server and no account.'],
  ['How do I keep my progress safe?', 'Open Me and tap Back up my progress. On a new phone, choose Restore from a backup on the first screen. Your key is never put in the backup.'],
  ['Can I change my goal or timeline?', 'Yes, any time. Open Practice and choose a new plan, or open your plan and tap Change the timeline. Your progress stays.'],
  ['Can I practise other languages?', 'Yes. Tap the language button at the top of Home. English has the full course; other languages have talks, topics and corrections.'],
];

export function helpView(ctx, back) {
  ctx.view.innerHTML = `<button class="back" id="hb">‹ Back</button><p class="eyebrow">Help</p><h1>Questions and answers</h1>
    <p class="lead">Short answers to what learners ask most.</p>
    <div class="faq">${FAQ.map(([q, a]) => `<details class="card"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`;
  ctx.view.querySelector('#hb').onclick = back;
  window.scrollTo(0, 0);
}

export function aboutView(ctx, back, build) {
  ctx.view.innerHTML = `<button class="back" id="ab">‹ Back</button>
    <div class="about"><img class="splogo" src="icons/icon.svg" alt="" width="76" height="76">
    <h1>Ava English</h1><p class="muted">Your personal English speaking coach${build ? `. Build ${esc(build)}` : ''}</p></div>
    <div class="card"><h2>Privacy</h2><ul class="plainlist">
      <li>No account, no server and no ads.</li>
      <li>Your progress, plans, CV and answers stay on this phone.</li>
      <li>Your key is encrypted on this phone and never shared or backed up.</li>
      <li>Only what you say or type in a talk goes to the AI service of your key, to answer you.</li>
      <li>A PIN lock can protect the app.</li></ul></div>
    <div class="card"><h2>How Ava teaches</h2><ul class="plainlist">
      <li>Speaking first: you say every phrase and answer out loud.</li>
      <li>Short corrections you repeat until they stick.</li>
      <li>Spaced review brings back phrases and mistakes just before you forget them.</li>
      <li>A day by day plan for your goal and your timeline.</li></ul></div>
    <div class="card"><h2>About the AI</h2><ul class="plainlist">
      <li>Talks, corrections and new lessons are written by an AI service at the moment you use them.</li>
      <li>The AI is very good for English practice but it can make mistakes. Check important facts, dates and advice in another place.</li>
      <li>Band and level scores are practice estimates, not official results.</li></ul></div>
    <div class="card"><h2>Terms of use</h2><ul class="plainlist">
      <li>Ava is free and comes as it is, without a promise that it is always right or always working.</li>
      <li>Your free AI key comes with the rules of its service, Groq or Google. Follow their rules when you use it.</li>
      <li>Do not use Ava to make harmful, illegal or hateful content.</li>
      <li>You can stop using Ava and delete everything at any time from Me.</li></ul></div>
    <p class="muted small center">Made to be free for every learner. Full privacy policy and terms are in the PRIVACY file of the Ava English project on GitHub.</p>`;
  ctx.view.querySelector('#ab').onclick = back;
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- problems
// The app keeps its last errors on this phone only, so a learner can send them with a report.
// Nothing is sent by itself: no analytics and no crash service.
const ERR_KEY = 'ava_errs';
// keys, emails and long numbers never leave the phone inside a report
export const scrub = t => String(t ?? '').replace(/gsk_[A-Za-z0-9]+|AIza[A-Za-z0-9_-]+/g, '[key]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
  .replace(/\d{7,}/g, '[number]').replace(/\s+/g, ' ').trim().slice(0, 220);
export function logError(msg, src = '', store = globalThis.localStorage) {
  try {
    const list = JSON.parse(store.getItem(ERR_KEY) || '[]');
    const m = scrub(msg); if (!m || list.slice(-1)[0]?.m === m) return;   // the same error twice in a row is kept once
    list.push({ at: new Date().toISOString().slice(0, 16).replace('T', ' '), m, s: scrub(String(src).replace(/[?#][^:]*/, '').replace(/^.*\/(js\/)/, '$1')) });
    store.setItem(ERR_KEY, JSON.stringify(list.slice(-15)));
  } catch {}
}
export function errors(store = globalThis.localStorage) { try { return JSON.parse(store.getItem(ERR_KEY) || '[]'); } catch { return []; } }
export function startErrorLog() {
  addEventListener('error', e => logError(e.message, e.filename ? `${e.filename}:${e.lineno || ''}` : ''));
  addEventListener('unhandledrejection', e => logError(e.reason?.message || e.reason, 'promise'));
}
// the text of a report: what the learner wrote plus facts about the app, never their talks, name or key
export function reportText({ what, build, provider, level, withErrors, store }) {
  const ua = globalThis.navigator?.userAgent || "", android = (ua.match(/Android\s([\d.]+)/) || [])[1];
  const lines = [`Ava English problem report`, '', `What happened: ${what.trim() || 'not written'}`, '',
    `App build: ${build || 'web'}`, `Phone: ${android ? `Android ${android}` : 'not Android'}`, `Screen: ${globalThis.screen?.width || 0} x ${globalThis.screen?.height || 0}`,
    `AI service: ${provider}`, `Level: ${level}`, `Online: ${globalThis.navigator?.onLine === false ? 'no' : 'yes'}`];
  const errs = withErrors ? errors(store) : [];
  if (errs.length) lines.push('', 'Last errors:', ...errs.slice(-6).map(e => `${e.at} ${e.m}${e.s ? ` (${e.s})` : ''}`));
  return lines.join('\n');
}
export function reportView(ctx, back, info) {
  const errs = errors();
  ctx.view.innerHTML = `<button class="back" id="rb">‹ Back</button><p class="eyebrow">Help</p><h1>Report a problem</h1>
    <p class="lead">Tell us what went wrong. The report opens in WhatsApp or GitHub, and you see everything before you send it.</p>
    <div class="card form"><label for="rwhat">What happened?</label>
      <textarea id="rwhat" rows="4" maxlength="600" placeholder="For example: Ava stopped hearing me after the second answer"></textarea>
      <label class="switch" style="margin-top:12px"><span class="grow">Add technical details<small>App build, Android version${errs.length === 1 ? ' and the last error' : errs.length ? ` and the last ${Math.min(6, errs.length)} errors` : ''}. Never your talks, name or key.</small></span><input type="checkbox" id="rerr" checked><i></i></label>
      <details class="small" style="margin-top:10px"><summary class="muted">See what will be sent</summary><pre class="rprev" id="rprev"></pre></details></div>
    <button class="btn primary" id="rwa">Send on WhatsApp</button>
    <button class="btn" id="rgh">Report on GitHub</button>
    <button class="btn ghost" id="rcp">Copy the report</button>
    <p class="muted small center">Only you choose who gets it. Nothing is sent by itself.</p>`;
  const q = s => ctx.view.querySelector(s);
  const text = () => reportText({ ...info, what: q('#rwhat').value, withErrors: q('#rerr').checked });
  const prev = () => (q('#rprev').textContent = text());
  q('#rwhat').oninput = prev; q('#rerr').onchange = prev; prev();
  const need = () => { if (q('#rwhat').value.trim().length < 5) { ctx.toast('Write a few words about the problem first', 2500); q('#rwhat').focus(); return false; } return true; };
  q('#rwa').onclick = () => need() && info.open(`https://wa.me/?text=${encodeURIComponent(text().slice(0, 1800))}`);
  q('#rgh').onclick = () => need() && info.open(`https://github.com/${info.repo}/issues/new?title=${encodeURIComponent('Problem: ' + q('#rwhat').value.trim().slice(0, 60))}&body=${encodeURIComponent(text())}`);
  q('#rcp').onclick = async () => { try { await navigator.clipboard.writeText(text()); ctx.toast('Report copied', 2000); } catch { ctx.toast('Could not copy. Long press the details to copy them.', 3000); } };
  q('#rb').onclick = back;
  window.scrollTo(0, 0);
}
