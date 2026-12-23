// Languages the learner can speak with Ava. English has the full course (plan, lessons, drills, IELTS);
// every other language gets live voice talks, topics, role-plays, communication skills and instant corrections.
// code = speech-to-text language (ISO-639-1), tag = voice (BCP-47).
export const LANGS = {
  en: { name: 'English', native: 'English', tag: 'en-US', short: 'EN' },
  es: { name: 'Spanish', native: 'Español', tag: 'es-ES', short: 'ES' },
  fr: { name: 'French', native: 'Français', tag: 'fr-FR', short: 'FR' },
  de: { name: 'German', native: 'Deutsch', tag: 'de-DE', short: 'DE' },
  zh: { name: 'Chinese (Mandarin)', native: '中文', tag: 'zh-CN', short: 'ZH' },
  ar: { name: 'Arabic', native: 'العربية', tag: 'ar-SA', short: 'AR', rtl: true },
  ja: { name: 'Japanese', native: '日本語', tag: 'ja-JP', short: 'JA' },
  ko: { name: 'Korean', native: '한국어', tag: 'ko-KR', short: 'KO' },
  it: { name: 'Italian', native: 'Italiano', tag: 'it-IT', short: 'IT' },
  pt: { name: 'Portuguese', native: 'Português', tag: 'pt-BR', short: 'PT' },
  ru: { name: 'Russian', native: 'Русский', tag: 'ru-RU', short: 'RU' },
  tr: { name: 'Turkish', native: 'Türkçe', tag: 'tr-TR', short: 'TR' },
  cs: { name: 'Czech', native: 'Čeština', tag: 'cs-CZ', short: 'CS' },
};

export function langOf(s) { const c = s?.profile?.lang; return LANGS[c] ? c : 'en'; }
export function lang(s) { return LANGS[langOf(s)]; }
export function isEnglish(s) { return langOf(s) === 'en'; }

// level per language: English keeps its placement test / plan level; others start where the learner says
export function langLevel(s, code = langOf(s)) {
  return (s.profile.langLevels || {})[code] || (code === 'en' ? s.profile.startLevel || 'B1' : 'A1');
}

const LEVELS = [['A1', 'Complete beginner', 'I know only a few words'], ['A2', 'Beginner', 'Simple sentences about my life'],
  ['B1', 'Intermediate', 'I can talk but make mistakes'], ['B2', 'Upper-intermediate', 'I speak well and want to sound natural'],
  ['C1', 'Advanced', 'Polish and confidence']];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function langList(cur) {
  return `<div class="list">${Object.entries(LANGS).map(([k, l]) => `<button class="li ${cur === k ? 'sel' : ''}" data-lang="${k}">
    <span class="ic lang">${l.short}</span><span class="grow"><b>${esc(l.name)}</b><span class="muted small">${k === 'en' ? 'Full course' : esc(l.native)}</span></span>
    ${cur === k ? '<span class="tickc">✓</span>' : '<span class="chev">›</span>'}</button>`).join('')}</div>`;
}

// Pick a language (and, for a new non-English language, a level). onDone(changed)
export function langPicker(ctx, onDone, { title = 'Which language do you want to speak?', back = true } = {}) {
  const s = ctx.store.s, cur = langOf(s);
  ctx.view.innerHTML = `${back ? '<button class="back" id="bk">‹ Back</button>' : ''}<h1>${esc(title)}</h1>
    <p class="lead">Switch any time. Progress is kept.</p>${langList(cur)}`;
  window.scrollTo(0, 0);
  if (back) ctx.view.querySelector('#bk').onclick = () => onDone(false);
  ctx.view.querySelectorAll('[data-lang]').forEach(b => (b.onclick = () => {
    const code = b.dataset.lang;
    const set = () => { s.profile.lang = code; ctx.store.save(); ctx.toast(`Now speaking ${LANGS[code].name}`); onDone(code !== cur); };
    if (code === 'en' || (s.profile.langLevels || {})[code]) return set();
    levelPick(ctx, code, set, () => langPicker(ctx, onDone, { title, back }));
  }));
}

export function levelPick(ctx, code, onDone, onBack) {
  const s = ctx.store.s, l = LANGS[code], cur = langLevel(s, code);
  ctx.view.innerHTML = `<button class="back" id="bk">‹ Back</button><h1>Your ${esc(l.name)} now?</h1>
    <p class="lead">Ava talks at this level. Beginners also get the English meaning.</p>
    <div class="list">${LEVELS.map(([k, t, sub]) => `<button class="li ${cur === k ? 'sel' : ''}" data-v="${k}"><span class="ic lang">${k}</span><span class="grow"><b>${esc(t)}</b><span class="muted small">${esc(sub)}</span></span><span class="chev">›</span></button>`).join('')}</div>`;
  window.scrollTo(0, 0);
  ctx.view.querySelector('#bk').onclick = onBack;
  ctx.view.querySelectorAll('[data-v]').forEach(b => (b.onclick = () => {
    (s.profile.langLevels ||= {})[code] = b.dataset.v; ctx.store.save(); onDone();
  }));
}
