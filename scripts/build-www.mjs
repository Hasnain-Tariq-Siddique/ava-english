// Copies the web app into www/ for the Android build (no bundler needed).
import { cpSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { transformSync, buildSync } from 'esbuild';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const p of ['index.html', 'update.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'data', 'icons']) cpSync(p, `www/${p}`, { recursive: true });
// lesson data ships without spaces: smaller app, faster start
let saved = 0;
for (const n of readdirSync('www/data').filter(n => n.endsWith('.json'))) {
  const p = `www/data/${n}`, raw = readFileSync(p, 'utf8'), min = JSON.stringify(JSON.parse(raw));
  saved += raw.length - min.length; writeFileSync(p, min);
}
// code and styles ship minified: less to read and parse when the app opens on a slow phone
let codeSaved = 0;
const mini = (p, loader) => { const raw = readFileSync(p, 'utf8'); const out = transformSync(raw, { loader, minify: true, charset: 'utf8', legalComments: 'none', target: loader === 'css' ? 'chrome90' : 'es2020', ...(loader === 'js' ? { format: 'esm' } : {}) }).code; codeSaved += raw.length - out.length; writeFileSync(p, out); };
for (const n of readdirSync('www/css').filter(n => n.endsWith('.css'))) mini(`www/css/${n}`, 'css');
// all code in one file: the phone opens one file instead of about 55, so Ava starts faster
buildSync({ entryPoints: ['js/app.js'], bundle: true, format: 'esm', minify: true, charset: 'utf8', legalComments: 'none', target: 'es2020', outfile: 'www/js/app.js', allowOverwrite: true });
// the separate code files are inside the bundle now: shipping them too only made the app bigger
let dropped = 0;
for (const n of readdirSync('www/js').filter(n => n !== 'app.js' && n !== 'tap.js')) { rmSync(`www/js/${n}`, { recursive: true }); dropped++; }
writeFileSync('www/sw.js', readFileSync('www/sw.js', 'utf8').replace(/'js\/(?!(?:app|tap)\.js')[\w-]+\.js',?\s*/g, ''));
console.log(`one code file: ${Math.round(readFileSync('www/js/app.js', 'utf8').length / 1024)} KB, ${dropped} separate files left out`);
console.log(`www/ ready (data ${Math.round(saved / 1024)} KB smaller, code ${Math.round(codeSaved / 1024)} KB smaller)`);
