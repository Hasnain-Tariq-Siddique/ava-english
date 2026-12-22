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
    <div class="about"><div class="splogo"><svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></div>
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
    <p class="muted small center">Made to be free for every learner.</p>`;
  ctx.view.querySelector('#ab').onclick = back;
  window.scrollTo(0, 0);
}
