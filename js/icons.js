// One consistent line-icon set for the whole app (24×24, 2px stroke, round joins).
// Screens and data still name icons with emoji for readability in code; `iconize` turns them into these
// SVGs inside icon slots and removes stray emoji from text, so the interface looks the same everywhere.
const P = {
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  infinity: '<path d="M12 12c-2-2.7-4-4-6-4a4 4 0 0 0 0 8c2 0 4-1.3 6-4zm0 0c2 2.7 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.3-6 4z"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c.8-3.5 3.6-6 7-6s6.2 2.5 7 6"/><path d="M16 4a4 4 0 0 1 0 8M22 21c-.5-2.5-2-4.4-4-5.3"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5M22 9v6"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>',
  rocket: '<path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9-.8-.8-2.1-.8-2.9-.1z"/><path d="m12 15-3-3a22 22 0 0 1 2-4A13 13 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2z"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.6 1.5 2.8 2.5 2.8z"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21c1-4.5 4.3-7 8-7s7 2.5 8 7"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2zm0 0A2 2 0 0 0 6 22h14"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  puzzle: '<path d="M19.4 14.6a2.5 2.5 0 1 1 0 5H17v2H5a2 2 0 0 1-2-2v-4h1.5a2.5 2.5 0 1 0 0-5H3V6a2 2 0 0 1 2-2h4V2.5a2.5 2.5 0 1 1 5 0V4h3a2 2 0 0 1 2 2v3h1.5a2.5 2.5 0 0 1 0 5z"/>',
  arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  trophy: '<path d="M6 9H4a2 2 0 0 1 0-4h2M18 9h2a2 2 0 0 0 0-4h-2M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2C7.8 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1 1.2 1.2.6 2 2 2 3.8M18 2H6v7a6 6 0 0 0 12 0z"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  bank: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l8 5H4z"/>',
  scale: '<path d="m16 16 3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1zM2 16l3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1zM7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  smartphone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6C9.5 14.5 12 13 13 12"/>',
  mountain: '<path d="m8 3 4 8 5-5 5 15H2z"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 20 3-6 3 3v4M6 12l3-3 4 1 3 3 3 1M10 13l-1 7"/>',
  laptop: '<rect x="4" y="4" width="16" height="12" rx="2"/><path d="M2 20h20"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  store: '<path d="M3 9 5 3h14l2 6M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
  coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 2v2M10 2v2M14 2v2"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M8 16h8"/>',
  film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4M3 12h18"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  languages: '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  dot: '<circle cx="12" cy="12" r="3"/>',
  chevR: '<path d="m9 6 6 6-6 6"/>',
  chevL: '<path d="m15 6-6 6 6 6"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
  library: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M8 7h8M8 11h6"/>',
};

const E = {
  '🎙': 'mic', '▶': 'play', '🔊': 'volume', '♾': 'infinity', '🔁': 'repeat', '🔄': 'repeat', '🎭': 'users', '🎓': 'cap', '🗣': 'message',
  '💬': 'message', '🎯': 'target', '🎧': 'headphones', '🚀': 'rocket', '📅': 'calendar', '🗓': 'calendar', '🔥': 'flame', '🧑‍💼': 'briefcase',
  '🎉': 'star', '🌟': 'star', '💡': 'bulb', '⚡': 'zap', '📘': 'book', '📍': 'pin', '💼': 'briefcase', '🇵🇰': 'languages', '🇬🇧': 'languages',
  '🌐': 'languages', '🌍': 'globe', '👤': 'user', '⏱': 'clock', '✅': 'checkCircle', '🔤': 'type', '📊': 'chart', '📝': 'pen', '✍️': 'pen', '🤝': 'users', '🩺': 'heart',
  '📞': 'phone', '☎️': 'phone', '🧩': 'puzzle', '⬆': 'arrowUp', '⬇': 'download', '♻': 'refresh', '🔑': 'key', '⏸': 'pause', '🐢': 'leaf',
  '🗺': 'map', '🧭': 'compass', '📱': 'smartphone', '🏆': 'trophy', '😟': 'alert', '🐞': 'alert', '🍽': 'utensils', '🏫': 'building', '🏢': 'building',
  '💰': 'wallet', '🎤': 'mic', '✈️': 'plane', '🏦': 'bank', '⚖️': 'scale', '🔒': 'lock', '⌨': 'keyboard', '☀️': 'sun', '🌙': 'moon',
  '🔗': 'link', '🎬': 'film', '🧑‍🏫': 'users', '➕': 'plus', '🛂': 'globe', '🧠': 'layers', '🌱': 'leaf', '🌿': 'leaf', '🌳': 'leaf',
  '🏔': 'mountain', '🚶': 'walk', '💻': 'laptop', '📈': 'trend', '🏪': 'store', '🍎': 'book', '⚙️': 'gear', '🧑‍💻': 'laptop',
  '🏨': 'building', '🧑‍🎓': 'cap', '💪': 'star', '🏠': 'home', '🏡': 'home', '☁️': 'globe', '☕': 'coffee', '🛍': 'bag', '🗒': 'pen', '📦': 'box', '🎲': 'shuffle', '🕘': 'history', '🔔': 'bell', '🗑': 'trash', '📄': 'file', '📚': 'library', '📥': 'inbox',
};

export function svg(name, size = 22) {
  return `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.dot}</svg>`;
}
export function iconFor(emoji) { return E[emoji] || null; }

const EMOJI = /(\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*)️?/gu;
const HAS = new RegExp(EMOJI.source, 'u');
const SLOTS = '.iconbtn, .ic, .qi, .sic, .tick, .cb > span:first-child, .badge > span, .tile .ic, .qa .qi';

export function stripEmoji(text) {
  return String(text).replace(EMOJI, '').replace(/\s{2,}/g, ' ').replace(/^\s+|\s+$/g, m => (m.includes('\n') ? m : ''));
}

// Replace emoji under `root`: icon slots get the matching SVG; other text just loses the emoji.
export function iconize(root) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll(SLOTS).forEach(el => {
    if (el.querySelector('svg')) return;
    const t = el.textContent.trim(), m = t.match(HAS);
    if (!m || t.replace(EMOJI, '').trim()) return;   // a letter, number or ✓ stays as text
    const name = iconFor(m[0]) || iconFor(m[0].replace(/️/g, '')) || 'dot';
    el.innerHTML = svg(name); el.dataset.ic = name;   // the name picks the colour of the chip
  });
  // arrows and ticks become real icons
  root.querySelectorAll('.chev, .tickc, .back').forEach(el => {
    if (el.querySelector('svg')) return;
    if (el.classList.contains('chev')) el.innerHTML = svg('chevR', 20);
    else if (el.classList.contains('tickc')) el.innerHTML = svg('check', 16);
    else el.innerHTML = svg('chevL', 20) + '<span>' + el.textContent.replace(/^[‹←<\s]+/, '') + '</span>';
  });
  root.querySelectorAll?.('[placeholder]').forEach(el => { const v = el.getAttribute('placeholder'); if (SYM.test(v)) el.setAttribute('placeholder', plain(v)); });
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hit = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (HAS.test(n.nodeValue) || SYM.test(n.nodeValue)) hit.push(n);
  for (const n of hit) {
    const p = n.parentElement;
    if (!p || p.closest('script,style,textarea,input,[dir=rtl],.keep')) continue;
    let v = plain(n.nodeValue.replace(EMOJI, ''), true).replace(/ {2,}/g, ' ');
    if (n === p.firstChild) v = v.replace(/^ /, '');
    // write only a real change: writing the same text fires the observer again and would loop for ever (froze on "Q&A")
    if (v !== n.nodeValue) n.nodeValue = v;
  }
}

// typographic signs that make text look machine-made → plain words and punctuation
// separators become a clean gap (no dots, dashes or commas between label parts)
const SYM = /[—–·→←✎✓✔✗›‹…▾▴•“”"‘’|&]/;
const GAP = ', ';   // a separator reads as a comma, never as a blank gap
// edges: a piece of text between tags keeps one space at its ends, so 'level: <b>B1</b>' never becomes 'level:B1'
export function plain(t, edges = false) {
  return String(t)
    .replace(/(\b[A-C]?\d)\s*–\s*([A-C]?\d)/g, '$1 to $2').replace(/\s*[—–|]\s*/g, GAP).replace(/\s*·\s*/g, GAP)
    .replace(/\s*→\s*/g, ' to ').replace(/[←✎✓✔✗›‹▾▴•]/g, '').replace(/\.{3}|…/g, '')
    .replace(/\s*&\s*/g, ' and ').replace(/[“”"]/g, '').replace(/[‘’]/g, "'")
    .replace(/^[\s,]+/, m => (edges && /\s/.test(m) ? ' ' : '')).replace(/[\s,]+$/, m => (edges && /\s/.test(m) ? ' ' : '')).replace(/\s*,(\s*,)+/g, ',').replace(/,\s*([.!?:;])/g, '$1');
}

// keep every screen clean as it renders
export function watch(root) {
  iconize(root);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return; queued = true;
    queueMicrotask(() => { queued = false; iconize(root); });
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
