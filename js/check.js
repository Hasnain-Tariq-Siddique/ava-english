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

// did the learner really say this word? Its normal forms count (use, uses, used, using), longer words do not
// (art is not in article). A phrase needs its words side by side, and the first word may change its form.
export function saidWord(word, text) {
  const want = normWords(word), said = normWords(text);
  if (!want.length) return false;
  const forms = w => {
    const f = new Set([w, w + 's', w + 'es', w + 'ed', w + 'd', w + 'ing', w + "'s", w + 'ly']);
    if (w.endsWith('e')) f.add(w.slice(0, -1) + 'ing');
    if (/[^aeiou]y$/.test(w)) for (const e of ['ies', 'ied', 'ily']) f.add(w.slice(0, -1) + e);
    if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) for (const e of ['ed', 'ing']) f.add(w + w.at(-1) + e);
    return f;
  };
  const first = forms(want[0]), last = forms(want.at(-1));
  return said.some((_, i) => want.every((w, k) => said[i + k] === w || (k === 0 && first.has(said[i + k])) || (k === want.length - 1 && last.has(said[i + k]))));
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

export function repeatMatches(target, said, required = [], threshold = 0.8, original = '', correct = '') {
  const ratio = similarity(target, said);
  const s = new Set(normWords(said)), line = ` ${normWords(said).join(' ')} `;
  const hasFix = required.every(w => s.has(w));
  const missing = normWords(target).filter(w => !s.has(w));
  // the old mistake said again is never right (also when the fix only removes a word, like "I am agree" to "I agree")
  const o = normWords(original).join(' '), c = normWords(correct).join(' ');
  const oldAgain = !!o && o !== c && line.includes(` ${o} `) && !(c && c.includes(o) && line.includes(` ${c} `));
  const fixSaid = !c || line.includes(` ${c} `) || hasFix && required.length > 0;
  return { ok: ratio >= threshold && hasFix && fixSaid && !oldAgain, ratio, missing, oldAgain };
}
// what to repeat: the one corrected sentence that holds the fix, not the whole answer
export function drillTarget(m) {
  const full = String(m.corrected || '').trim(), fix = normWords(m.correct).join(' ');
  const parts = full.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
  const hit = parts.find(p => ` ${normWords(p).join(' ')} `.includes(` ${fix} `));
  let t = hit || (full && normWords(full).length <= 18 ? full : '') || m.correct;
  const w = t.split(/\s+/);
  if (w.length > 22) {   // a very long sentence: keep the words around the fix
    const nw = normWords(t), fw = normWords(m.correct), at = Math.max(0, nw.findIndex((x, i) => fw.every((y, k) => nw[i + k] === y)));
    t = w.slice(Math.max(0, at - 6), at + fw.length + 8).join(' ');
  }
  return stripFillers(t);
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
