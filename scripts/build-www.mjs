// Copies the web app into www/ for the Android build (no bundler needed).
import { cpSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const p of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'data', 'icons']) cpSync(p, `www/${p}`, { recursive: true });
// lesson data ships without spaces: smaller app, faster start
let saved = 0;
for (const n of readdirSync('www/data').filter(n => n.endsWith('.json'))) {
  const p = `www/data/${n}`, raw = readFileSync(p, 'utf8'), min = JSON.stringify(JSON.parse(raw));
  saved += raw.length - min.length; writeFileSync(p, min);
}
console.log(`www/ ready (data ${Math.round(saved / 1024)} KB smaller)`);
