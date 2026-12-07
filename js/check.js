// Grounding and checking rules (never trust the AI blindly):
// - a correction's quote must exist in the learner's own words and differ from the fix (span verification)
// - fillers never count; words speech recognition was unsure about are never graded
// - "repeat" passes only if the fixed words were actually said

export const FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'er', 'erm', 'ah', 'ahh', 'hmm', 'mm', 'eh']);
export const CATEGORIES = ['articles', 'verb_tense', 'subject_verb_agreement', 'plurals', 'prepositions',
  'word_order', 'missing_word', 'extra_word', 'wrong_word', 'verb_form', 'pronouns', 'question_form', 'gender_case', 'other'];

// Words in any script. Chinese and Japanese have no spaces, so each character counts as a word there.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
export function normWords(s) {
  const toks = String(s || '').toLowerCase().normalize('NFC').replace(/’/g, "'").match(/[\p{L}\p{M}\p{N}']+/gu) || [];
  return toks.flatMap(t => (CJK.test(t) ? [...t] : [t])).filter(w => !FILLERS.has(w));
}

function contains(hay, needle) {
  if (!needle.length) return false;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

export function verifyMistake(m, text, unsure = []) {
  const o = normWords(m.original), c = normWords(m.correct);
  if (!o.length) return 'empty or filler-only quote';
  if (!contains(normWords(text), o)) return 'quote not found in what you said';
  if (o.join(' ') === c.join(' ')) return 'correction identical to original';
  if (!CATEGORIES.includes(m.category)) return 'unknown category';
  const u = new Set(unsure.flatMap(normWords));
  if (o.some(w => u.has(w))) return 'touches words the recogniser was unsure about';
  return null;
}

export function fixWords(original, correct) {
  const o = new Set(normWords(original));
  return normWords(correct).filter(w => !o.has(w));
}

// word-level LCS ratio (like difflib.SequenceMatcher.ratio on word lists)
export function similarity(a, b) {
  const x = normWords(a), y = normWords(b);
  if (!x.length && !y.length) return 1;
  const dp = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = 1; i <= x.length; i++)
    for (let j = 1; j <= y.length; j++)
      dp[i][j] = x[i - 1] === y[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return (2 * dp[x.length][y.length]) / (x.length + y.length);
}

export function repeatMatches(target, said, required = [], threshold = 0.8) {
  const ratio = similarity(target, said);
  const s = new Set(normWords(said));
  const hasFix = required.every(w => s.has(w));
  const missing = normWords(target).filter(w => !s.has(w));
  return { ok: ratio >= threshold && hasFix, ratio, missing };
}

export function stripFillers(s) {
  const t = String(s || '').replace(/\b(u+m+|u+h+|e+r+m*|a+h+|h+m+)\b[,.]?\s*/gi, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

// Fluency metrics from word timestamps (code-computed, never AI-estimated).
export function fluency(words) {
  // words: [{word, start, end}]
  const toks = words.map(w => ({ w: (String(w.word).toLowerCase().match(/[\p{L}\p{M}']+/u) || [''])[0], s: w.start, e: w.end }))
    .filter(t => t.w);
  if (!toks.length) return { words: 0, wpm: 0, fillers: 0, fillersPerMin: 0, longPauses: 0, longestRunS: 0, speakingS: 0 };
  const fillers = toks.filter(t => FILLERS.has(t.w)).length;
  const content = toks.length - fillers;
  const speakingS = Math.max(0.01, toks[toks.length - 1].e - toks[0].s);
  let longPauses = 0, runStart = toks[0].s, longest = 0;
  for (let i = 0; i < toks.length - 1; i++) {
    const gap = toks[i + 1].s - toks[i].e;
    if (gap > 2) longPauses++;
    if (gap > 1) { longest = Math.max(longest, toks[i].e - runStart); runStart = toks[i + 1].s; }
  }
  longest = Math.max(longest, toks[toks.length - 1].e - runStart);
  return { words: content, speakingS, wpm: (content / speakingS) * 60, fillers,
    fillersPerMin: (fillers / speakingS) * 60, longPauses, longestRunS: longest };
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// learner/AI text placed inside <tag>…</tag> in a prompt must not be able to close or open tags
export function safeTag(s) { return String(s ?? '').replace(/[<>]/g, ''); }
