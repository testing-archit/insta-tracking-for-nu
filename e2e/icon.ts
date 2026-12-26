// Draws the app icon: node e2e/icon.ts
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
const root = path.join(import.meta.dirname, '..'), font = fs.readFileSync(path.join(root, 'node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')).toString('base64');
const b = await chromium.launch({ channel: 'chrome' });
for (const s of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>@font-face{font-family:I;src:url(data:font/woff2;base64,${font});font-weight:400 700}*{margin:0}body{width:${s}px;height:${s}px;background:#BE1650;display:grid;place-items:center}span{font:600 ${s * 0.6}px/1 I;color:#fff;letter-spacing:-.03em}</style><span>A</span>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
  await p.screenshot({ path: path.join(root, `public/icon-${s}.png`) });
}
await b.close();
