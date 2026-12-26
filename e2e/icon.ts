// Draws the app icon: node e2e/icon.ts. An A cut from two folded strips, the right one standing in for a play mark.
import path from 'node:path';
import { chromium } from 'playwright-core';
const root = path.join(import.meta.dirname, '..');
const mark = '<path d="M46 20 14 80h21l24-45z" fill="#2ec4b2"/><path d="M46 20h15l25 60H65z" fill="#ffbe4d"/>';
const svg = (s: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${s}" height="${s}"><rect width="100" height="100" fill="#0b2f36"/><g transform="translate(9 9) scale(.82)">${mark}</g></svg>`;
const b = await chromium.launch({ channel: 'chrome' });
for (const s of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(s)}`);
  await p.screenshot({ path: path.join(root, `public/icon-${s}.png`) });
}
await b.close();
