// Beginner mode: for A1 and A2 learners the app adds simple Roman Urdu help lines, shows fewer choices,
// and opens harder practice as the learner grows. "Show everything" turns it off.
import { escapeHtml as esc } from './check.js';

const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export function isBeginner(store) {
  return ['A1', 'A2'].includes(store.level()) && !store.s.settings.showAll;
}
// a Roman Urdu help line, only in beginner mode
export function ur(on, text) { return on ? `<span class="ur1">${esc(text)}</span>` : ''; }
// is a feature open at this level
export function opens(store, min) { return !isBeginner(store) || LV.indexOf(store.level()) >= LV.indexOf(min); }

// the road from first words to expert speaker
export const LADDER = [
  { lv: 'A1', title: 'Starter', can: 'Say hello and talk about yourself in short sentences', ur: 'Apne baare mein chhote jumle' },
  { lv: 'A2', title: 'Talker', can: 'Talk about your day and your work and ask simple questions', ur: 'Apne din aur kaam ki baat' },
  { lv: 'B1', title: 'Speaker', can: 'Keep a conversation going and tell a story with reasons', ur: 'Baat jaari rakhna aur wajah batana' },
  { lv: 'B2', title: 'Confident', can: 'Handle meetings interviews and clients without freezing', ur: 'Meeting aur interview mein bina ruke' },
  { lv: 'C1', title: 'Expert', can: 'Present persuade and debate clearly and naturally', ur: 'Presentation aur debate expert ki tarah' },
];
export function ladderCard(store) {
  const cur = Math.max(0, LV.indexOf(store.level())), easy = isBeginner(store);
  return `<section class="card ladder"><div class="eyebrow">Your road to expert speaker</div>
    ${LADDER.map((s, i) => { const at = Math.min(cur, LADDER.length - 1); const cls = i < at ? 'done' : i === at ? 'cur' : '';
      return `<div class="rung ${cls}"><span class="lvl">${s.lv}</span><span class="grow"><b>${esc(s.title)}${i === at ? ' <span class="pill">You are here</span>' : ''}</b>
        <span class="muted small">${esc(s.can)}</span>${ur(easy, s.ur)}</span></div>`; }).join('')}
    <p class="muted small" style="margin:10px 0 0">Talk with Ava every day. Your level goes up after each check up.</p></section>`;
}
