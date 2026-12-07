// Copies the web app into www/ for the Android build (no bundler needed).
import { cpSync, mkdirSync, rmSync } from 'node:fs';
rmSync('www', { recursive: true, force: true });
mkdirSync('www');
for (const p of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'data', 'icons']) cpSync(p, `www/${p}`, { recursive: true });
console.log('www/ ready');
