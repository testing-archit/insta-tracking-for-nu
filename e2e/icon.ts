// Draws the app icon: node e2e/icon.ts. Three reel frames at different heights, the pattern of the sign-in page. No letter.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
const root = path.join(import.meta.dirname, '..');
const mark = '<rect x="8" y="30" width="25" height="45" rx="6" fill="#1fb3a3"/><rect x="37.500" y="14" width="25" height="45" rx="6" fill="#ffbe4d"/><rect x="67" y="38" width="25" height="45" rx="6" fill="#e0476b"/>';
const svg = (s: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${s}" height="${s}"><rect width="100" height="100" fill="#0b2f36"/><g transform="translate(9 9) scale(.82)">${mark}</g></svg>`;
// In a browser tab there are only 16 to 32 pixels, so the frames are bigger and the corners round.
const small = (s = 32) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${s}" height="${s}"><rect width="32" height="32" rx="7" fill="#0b2f36"/><rect x="4" y="10" width="7" height="15" rx="2" fill="#1fb3a3"/><rect x="12.5" y="5" width="7" height="15" rx="2" fill="#ffbe4d"/><rect x="21" y="12" width="7" height="15" rx="2" fill="#e0476b"/></svg>`;
fs.writeFileSync(path.join(root, 'public/favicon.svg'), small());
const b = await chromium.launch({ channel: 'chrome' });
for (const [name, s, art] of [['icon-180', 180, svg], ['icon-192', 192, svg], ['icon-512', 512, svg], ['favicon-32', 32, small]] as const) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>*{margin:0}svg{display:block}</style>${art(s)}`);
  await p.screenshot({ path: path.join(root, `public/${name}.png`), omitBackground: true });
}
await b.close();
