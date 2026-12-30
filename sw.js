// Caches the app shell so it opens instantly and installs as an app. AI calls always go to the network.
const CACHE = 'ava-v59';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/more.js', 'js/features.js', 'js/native.js', 'js/homework.js', 'js/ielts2.js', 'js/program.js', 'js/icons.js', 'js/langs.js', 'js/topics.js', 'js/comms.js', 'js/offline.js', 'js/career.js', 'js/easy.js', 'js/roadmap.js', 'js/rolepacks.js', 'js/interview.js', 'js/docread.js', 'js/levels.js', 'js/listen.js', 'js/levelcheck.js', 'js/secure.js', 'js/schedule.js', 'js/rmplan.js', 'js/path.js', 'js/trends.js', 'js/propack.js', 'js/phrases.js', 'js/myanswers.js', 'js/help.js', 'js/celebrate.js', 'js/langpath.js', 'js/check.js', 'js/groq.js', 'js/mic.js', 'js/opus.js', 'js/tap.js',
  'js/store.js', 'js/tutor.js', 'js/tts.js', 'js/vad.js', 'js/wav.js', 'manifest.webmanifest', 'icons/icon.svg',
  'icons/icon-192.png', 'icons/icon-512.png',
  ...['grammar_rules', 'quickfire', 'topics', 'words', 'chunks', 'shadowing', 'benchmark', 'placement',
    'scenarios', 'ielts', 'pronunciation', 'stories', 'ielts2', 'program', 'videos'].map(n => `data/${n}.json`)];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;           // never cache AI traffic
  // network first (so updates arrive), cache as fallback
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request)));
});
