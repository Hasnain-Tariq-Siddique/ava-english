// Daily listening: one real English video a day from trusted learning channels, matched to the learner's level.
// Before watching: the words to listen for (AI, from the video title and description).
// After watching: the words go into "My words", and the learner tells Ava what they learned, using the new words.
// Videos come from the channels' own YouTube feeds (read on the phone) or, when that fails, a built-in list.
import { escapeHtml as esc, safeTag } from './check.js';
import { plugin, isNative } from './native.js';
import { today } from './store.js';

const $ = id => document.getElementById(id);
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const CHANNELS = [
  { id: 'UCeTVoczn9NOZA9blls3YgUg', name: 'EnglishClass101', lv: ['A1', 'A2'] },
  { id: 'UCKyTokYo0nK2OA-az-sDijA', name: 'VOA Learning English', lv: ['A1', 'A2', 'B1'] },
  { id: 'UCxJGMJbjokfnr2-s4_RXPxQ', name: 'Speak English With Vanessa', lv: ['A2', 'B1'] },
  { id: 'UCHaHD477h-FeBbVh9Sh7syA', name: 'BBC Learning English', lv: ['A2', 'B1', 'B2'] },
  { id: 'UCz4tgANd4yy8Oe0iXCdSWfA', name: 'English with Lucy', lv: ['B1', 'B2'] },
  { id: 'UCIiFsAO2Gh_vu8OStpjl16A', name: 'Business English Pod', lv: ['B1', 'B2', 'C1'] },
  { id: 'UCsooa4yRKGN_zEE8iknghZA', name: 'TED-Ed', lv: ['B2', 'C1', 'C2'] },
  { id: 'UCAuUUnT6oDeKwE6v1NGQxug', name: 'TED', lv: ['C1', 'C2'] },
  { id: 'UCWo4IA01TXzBeGJJKWHOG9g', name: 'Harvard Business Review', lv: ['C1', 'C2'] },
];
export const channelName = id => (CHANNELS.find(c => c.id === id) || {}).name || 'YouTube';
export const videoUrl = id => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
export const thumbUrl = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;

// ---------------------------------------------------------------- feed (pure parts are unit-tested)
const dec = s => String(s || '').replace(/&#(\d+);/g, (m, n) => (+n < 32 ? ' ' : String.fromCharCode(+n)))
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
// readable text: no links, no lines of dashes, no hashtags
export const cleanDesc = s => dec(s).replace(/https?:\/\/\S+/g, '').replace(/[-_=*]{3,}/g, ' ').replace(/#\w+/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
export function parseFeed(xml, ch) {
  return String(xml).split('<entry>').slice(1).map(e => ({
    id: (e.match(/<yt:videoId>([^<]+)/) || [])[1],
    title: cleanDesc((e.match(/<title>([^<]*)/) || [])[1]),
    link: (e.match(/<link rel="alternate" href="([^"]+)/) || [])[1] || '',
    at: ((e.match(/<published>([^<]+)/) || [])[1] || '').slice(0, 10),
    desc: cleanDesc((e.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1]),
    ch, raw: e,
  })).filter(v => v.id && /^[\w-]{6,20}$/.test(v.id) && !/\/shorts\//.test(v.link) && !/#shorts/i.test(v.raw))
    .map(({ link, raw, ...v }) => v);
}
export function channelsFor(level) {
  const i = Math.max(0, LV.indexOf(level));
  const near = CHANNELS.filter(c => c.lv.includes(LV[i]));
  return near.length ? near : CHANNELS;
}
// today's video: the same all day, never one already watched, newest first, rotating through the channels
// YouTube titles carry the channel name, emoji and shouting: keep the clear part only
export function niceTitle(t) {
  let x = String(t || '').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/\s+/g, ' ').trim();
  const bar = x.split(/\s+\|\s+|\s+:\s+/);
  if (bar.length > 1 && bar[0].length >= 12) x = bar[0];
  const dash = x.split(/\s+-\s+/);
  if (dash.length > 1) x = dash.reduce((a, b) => (b.length > a.length ? b : a));
  x = x.replace(/\s*\b(6 Minute English|BBC Learning English|English Class with Sian)$/i, '');
  x = x.replace(/\s*:\s*$/, '').replace(/!+$/, '').trim();
  if (x.length > 8 && x === x.toUpperCase()) x = x.charAt(0) + x.slice(1).toLowerCase();
  // a shouted word inside a normal title: FOOD becomes Food (short ones like BBC or IELTS stay)
  else x = x.replace(/\b[A-Z]{4,}\b/g, w => (/^(IELTS|TOEFL|NASA|UNESCO)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
  return x || String(t || '');
}

export function pickVideo(videos, opts) { const v = pickVideo0(videos, opts); return v && { ...v, title: niceTitle(v.title) }; }
function pickVideo0(videos, { level, seen = {}, day = today(), skip = [] }) {
  const chans = channelsFor(level).map(c => c.id);
  const pool = videos.filter(v => chans.includes(v.ch) && !seen[v.id] && !skip.includes(v.id));
  const any = pool.length ? pool : videos.filter(v => !skip.includes(v.id));
  if (!any.length) return null;
  const n = Math.floor(new Date(day + 'T12:00:00') / 864e5);
  const ch = chans[n % chans.length];
  const mine = any.filter(v => v.ch === ch).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  return mine[0] || any.sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0];
}

async function fetchText(url) {
  const H = isNative ? plugin('CapacitorHttp') : null;   // the phone reads the feed directly (no browser limits)
  if (H?.get) { const r = await H.get({ url, responseType: 'text', connectTimeout: 8000, readTimeout: 8000 }); if (r.status !== 200) throw new Error('feed ' + r.status); return typeof r.data === 'string' ? r.data : String(r.data || ''); }
  throw new Error('no native http');   // a web page cannot read YouTube feeds: the built-in list is used
}
// all videos we know: the live feeds (refreshed twice a day) plus the built-in list
export async function library(ctx) {
  const L = (ctx.store.s.listen ||= { days: {}, seen: {}, words: [], notes: {} });
  const base = ctx.DATA.videos?.videos || [];
  const fresh = L.feed && Date.now() - L.feed.at < 12 * 3600e3, tried = L.feedTry && Date.now() - L.feedTry < 30 * 60e3;
  if (isNative && !fresh && !tried) {
    L.feedTry = Date.now();
    const chans = channelsFor(ctx.store.level());
    const got = await Promise.allSettled(chans.map(c => fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${c.id}`).then(x => parseFeed(x, c.id))));
    const items = got.flatMap(g => (g.status === 'fulfilled' ? g.value : []));
    if (items.length) { L.feed = { at: Date.now(), items: items.slice(0, 120) }; ctx.store.save(); }
  }
  const seenIds = new Set();
  return [...(L.feed?.items || []), ...base].filter(v => !seenIds.has(v.id) && seenIds.add(v.id));
}

// a video taken down from YouTube answers 404 here; any other answer (or no internet) keeps it
export async function isGone(id, http = isNative ? plugin('CapacitorHttp') : null) {
  if (!http?.get) return false;
  try { const r = await http.get({ url: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl(id))}`, connectTimeout: 6000, readTimeout: 6000 }); return r.status === 404 || r.status === 400; }
  catch { return false; }
}

export async function todayVideo(ctx, { another = false } = {}) {
  const L = (ctx.store.s.listen ||= { days: {}, seen: {}, words: [], notes: {} }), d = today();
  const all = await library(ctx);
  const cur = L.days[d] && all.find(v => v.id === L.days[d]);
  if (cur && !another) return cur;
  const skip = [...(another && cur ? [cur.id] : []), ...(L.skipped || []), ...(L.gone || [])];
  let v = pickVideo(all, { level: ctx.store.level(), seen: L.seen, day: d, skip });
  // up to 3 tries: a deleted video is remembered and the next one is picked
  for (let k = 0; v && k < 3 && await isGone(v.id); k++) { L.gone = [...(L.gone || []), v.id].slice(-100); skip.push(v.id); v = pickVideo(all, { level: ctx.store.level(), seen: L.seen, day: d, skip }); }
  if (another && cur) { L.skipped = [...(L.skipped || []), cur.id].slice(-50); }
  if (v) { L.days[d] = v.id; L.lib = { ...(L.lib || {}), [v.id]: v }; ctx.store.save(); }
  return v;
}

// the words to listen for, made from the title and description (cached per video)
export async function videoWords(api, v, { level, model }) {
  const j = await api.chatJson([
    { role: 'system', content: `You prepare a learner of English at level ${level} to watch an English video. From the title and description, choose the 8 most useful English words or phrases the video is likely to use, good for speaking at work and in daily life, a little above the learner level. Return JSON only: {"words":[{"word":"word or phrase","meaning":"simple English meaning","example":"a natural example sentence"}],"listen":["3 questions to think about while watching"],"talk":"one question to discuss after watching"}.` },
    { role: 'user', content: `Channel: ${channelName(v.ch)}\nTitle: <t>${safeTag(v.title)}</t>\nDescription: <d>${safeTag(v.desc || '')}</d>` }],
  { model, temperature: 0.4, maxTokens: 1200 });
  const words = (j.words || []).map(w => ({ word: String(w.word || '').trim(), meaning: String(w.meaning || '').trim(), example: String(w.example || '').trim() })).filter(w => w.word && w.meaning).slice(0, 10);
  if (!words.length) throw new Error('Could not prepare the words right now. Please try again.');
  return { words, listen: (j.listen || []).map(String).slice(0, 3), talk: String(j.talk || `What did you learn from "${v.title}"?`) };
}

export function listenStreak(L, d = today()) {
  const days = new Set(Object.values(L.seen || {}));
  let n = 0, t = new Date(d + 'T12:00:00');
  if (!days.has(d)) t = new Date(t - 864e5);
  while (days.has(t.toISOString().slice(0, 10))) { n++; t = new Date(t - 864e5); }
  return n;
}

// ---------------------------------------------------------------- screens
function view(ctx, html) { ctx.view.innerHTML = html; window.scrollTo(0, 0); }
const say = (ctx, t) => { ctx.voice.stop(); ctx.voice.rate = ctx.S().rate; ctx.voice.pick(ctx.S().voiceURI); ctx.voice.say(t); };
const open = url => { location.href = url; };   // Android opens YouTube

export async function listenView(ctx, backTo, opts = {}) {
  const st = ctx.store, L = (st.s.listen ||= { days: {}, seen: {}, words: [], notes: {} });
  const again = () => listenView(ctx, backTo);
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Listening</div><h1>Today's video</h1>
    <p class="lead">One real English video a day, chosen for your level. Learn the words first, watch, then talk about it with Ava.</p><div id="lv"><div class="card center muted">Finding today's video…</div></div>`);
  $('bk').onclick = backTo;
  let v;
  try { v = await todayVideo(ctx, { another: !!opts.another }); } catch { v = null; }
  if (!$('lv')) return;
  if (!v) { $('lv').innerHTML = '<div class="card">No video found right now. Check your internet and try again.</div>'; return; }
  const watched = !!L.seen[v.id], streak = listenStreak(L);
  $('lv').innerHTML = `<section class="card vidcard"><button class="thumb" id="watch" aria-label="Watch on YouTube"><img src="${thumbUrl(v.id)}" alt="" loading="lazy"><span class="play"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M8 5v14l11-7z" fill="#fff"/></svg></span></button>
      <div class="vidmeta"><span class="pill">${esc(channelName(v.ch))}</span>${streak ? `<span class="muted small">${streak} day listening streak</span>` : ''}</div>
      <h2 class="h2">${esc(v.title)}</h2>${v.desc ? `<p class="muted small clamp3">${esc(v.desc)}</p>` : ''}
      <button class="btn primary big" id="watch2">Watch on YouTube</button>
      <div class="btnrow"><button class="btn" id="seen">${watched ? '✓ Watched' : 'I watched it'}</button><button class="btn" id="another">Another video</button></div></section>
    <div class="sect">Words to listen for</div><div id="words"><div class="card center muted">Preparing the words…</div></div>
    <div class="sect">After you watch</div>
    <div class="list"><button class="li" id="talk"><span class="ic">🎙</span><span class="grow"><b>Tell Ava what you learned</b><span class="muted small">Use the new words in your answers</span></span><span class="chev">›</span></button>
      <button class="li" id="mine"><span class="ic">🧠</span><span class="grow"><b>My words</b><span class="muted small">${L.words.length} words from your videos</span></span><span class="chev">›</span></button>
      <button class="li" id="past"><span class="ic">🕘</span><span class="grow"><b>Past videos</b><span class="muted small">${Object.keys(L.seen).length} watched</span></span><span class="chev">›</span></button></div>`;
  const watch = () => { if (!L.opened?.[v.id]) { L.opened = { ...(L.opened || {}), [v.id]: today() }; st.save(); } open(videoUrl(v.id)); };
  $('watch').onclick = watch; $('watch2').onclick = watch;
  $('another').onclick = () => listenView(ctx, backTo, { another: true });
  $('mine').onclick = () => wordsView(ctx, again);
  $('past').onclick = () => pastView(ctx, again);
  let N = L.notes[v.id];
  const markSeen = () => {
    if (!L.seen[v.id]) {
      L.seen[v.id] = today();
      const have = new Set(L.words.map(w => w.word.toLowerCase()));
      for (const w of N?.words || []) if (!have.has(w.word.toLowerCase())) L.words.push({ ...w, from: v.id, at: today() });
      L.words = L.words.slice(-400);
      st.save(); ctx.feat?.addXp?.(ctx, 10, 'listen');
    }
  };
  $('seen').onclick = () => { markSeen(); $('seen').textContent = '✓ Watched'; ctx.toast(N ? `${N.words.length} words saved to My words` : 'Nice. Now tell Ava what you learned', 3000); };
  $('talk').onclick = () => {
    markSeen();
    const ws = (N?.words || []).map(w => w.word);
    ctx.talk({ scenario: { id: 'listen_' + v.id, icon: '🎧', title: v.title.slice(0, 60), goal: 'Retell the video and use the new words',
      opener: N?.talk || `I hear you watched "${v.title}". What was it about?`,
      role: `a friendly English coach. The learner just watched a video called "${v.title}" from ${channelName(v.ch)}. About the video: ${v.desc || 'no description'}. Ask them what it was about, what they learned and what they think, one question at a time. Encourage them to use these new words: ${ws.join(', ') || 'any new words from the video'}. When they use one correctly, praise it briefly.` } });
  };
  const showWords = () => {
    if (!$('words')) return;
    $('words').innerHTML = `<div class="card">${N.words.map((w, i) => `<button class="wrow" data-w="${i}"><span class="grow"><b>${esc(w.word)}</b><span class="muted small">${esc(w.meaning)}</span><span class="small">${esc(w.example)}</span></span><span class="ic">🔊</span></button>`).join('')}</div>
      ${N.listen.length ? `<div class="card"><div class="lbl2" style="margin-top:0">Think about while you watch</div><ol class="qlist">${N.listen.map(q => `<li>${esc(q)}</li>`).join('')}</ol></div>` : ''}`;
    $('words').querySelectorAll('[data-w]').forEach(b => (b.onclick = () => { const w = N.words[+b.dataset.w]; say(ctx, `${w.word}. ${w.example}`); }));
  };
  if (N) return showWords();
  let api; try { api = ctx.api(); } catch { $('words').innerHTML = '<div class="card muted small">Add your free key in Me to get the words for every video.</div>'; return; }
  try {
    N = await videoWords(api, v, { level: st.level(), model: ctx.S().chatModel });
    L.notes[v.id] = N; const k = Object.keys(L.notes); if (k.length > 60) delete L.notes[k[0]];
    st.save(); showWords();
  } catch (e) { if ($('words')) $('words').innerHTML = `<div class="card"><p class="small">${esc(e.message)}</p><button class="btn small" id="wagain">Try again</button></div>`; if ($('wagain')) $('wagain').onclick = again; }
}

function wordsView(ctx, backTo) {
  const st = ctx.store, L = st.s.listen, ws = [...L.words].reverse();
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Listening</div><h1>My words</h1>
    <p class="lead">${ws.length} words from the videos you watched. Tap a word to hear it.</p>
    ${ws.length ? `<button class="btn primary" id="use">🎙 Practise my words with Ava</button>
      <div class="card" style="margin-top:14px">${ws.map((w, i) => `<button class="wrow" data-w="${i}"><span class="grow"><b>${esc(w.word)}</b><span class="muted small">${esc(w.meaning)}</span></span><span class="ic">🔊</span></button>`).join('')}</div>`
      : '<div class="card muted">Watch your first video to start your word list.</div>'}`);
  $('bk').onclick = backTo;
  ctx.view.querySelectorAll('[data-w]').forEach(b => (b.onclick = () => { const w = ws[+b.dataset.w]; say(ctx, `${w.word}. ${w.example || ''}`); }));
  if ($('use')) $('use').onclick = () => {
    const pick = ws.slice(0, 40).sort(() => Math.random() - 0.5).slice(0, 8).map(w => w.word);
    ctx.talk({ scenario: { id: 'listen_words', icon: '🧠', title: 'Use my new words', goal: 'Use your new words in real sentences', opener: `Let us use your new words. First one: ${pick[0]}. Can you tell me something about your day using it?`,
      role: `a friendly English coach. Help the learner use these words in their own sentences, one word at a time, with questions about their life and work: ${pick.join(', ')}. Correct the use gently and move to the next word.` } });
  };
}

function pastView(ctx, backTo) {
  const L = ctx.store.s.listen, lib = L.lib || {};
  const list = Object.entries(L.seen).sort((a, b) => b[1].localeCompare(a[1])).map(([id, d]) => ({ ...(lib[id] || { id, title: 'Video', ch: '' }), d }));
  view(ctx, `<button class="back" id="bk">‹ Back</button><div class="eyebrow">Listening</div><h1>Past videos</h1>
    ${list.length ? `<div class="list">${list.map((v, i) => `<button class="li" data-v="${i}"><img class="tmini" src="${thumbUrl(v.id)}" alt="" loading="lazy"><span class="grow"><b class="clamp">${esc(niceTitle(v.title))}</b><span class="muted small">${esc(channelName(v.ch))}<span class="sep"></span>${esc(v.d)}</span></span><span class="chev">›</span></button>`).join('')}</div>` : '<div class="card muted">No videos watched yet.</div>'}`);
  $('bk').onclick = backTo;
  ctx.view.querySelectorAll('[data-v]').forEach(b => (b.onclick = () => open(videoUrl(list[+b.dataset.v].id))));
}

// small card for Home
export function homeCard(ctx) {
  const L = ctx.store.s.listen || {}, id = L.days?.[today()], v = id && L.lib?.[id];
  const done = id && L.seen?.[id];
  return `<button class="li solo listencard" id="listen"><span class="ic">🎧</span><span class="grow"><b>${done ? 'Listening done for today' : 'Today\'s listening'}</b><span class="muted small clamp">${v ? esc(v.title) : 'One English video with the words to learn'}</span></span><span class="chev">›</span></button>`;
}
