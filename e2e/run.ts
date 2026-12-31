// Browser checks in real Chrome. Each part has its own server and data, and up to eight run at once: npm run test:ui [part…]
import { spawn } from 'node:child_process';
import path from 'node:path';
const all = ['firstday', 'create', 'studio', 'plan', 'publish', 'instagram', 'inbox', 'making', 'takes', 'business', 'team', 'agents', 'offline', 'tour-phone', 'tour-desktop', 'area-safety', 'area-posting', 'area-deals', 'area-billing', 'area-singing', 'area-stage', 'area-learning', 'area-fans', 'area-everyday', 'area-celebrate'];
const asked = process.argv.slice(2), share = /^(\d+)\/(\d+)$/.exec(asked[0] ?? ''); // 1/4 runs the first of four shares, so several machines can split the work
const parts = share ? all.filter((_, i) => i % Number(share[2]) === Number(share[1]) - 1) : asked.length ? asked : all;
// Eight browsers at a time: more than that and slow starts look like failures.
const waiting = [...parts], codes: number[] = [], took: [number, string][] = [];
const check = (p: string) => new Promise<number>((done) => {
  const c = spawn(process.execPath, [path.join(import.meta.dirname, 'parts.ts'), p], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_ENV: 'test', ...(parts.length === 1 ? { ALONE: '1' } : {}) } });
  const began = Date.now(); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
  c.on('close', (code) => { console.log(`\n${p}\n${out.trimEnd()}`); took.push([Math.round((Date.now() - began) / 1000), p]); done(code ?? 1); });
});
await Promise.all(Array.from({ length: 8 }, async () => { for (let p = waiting.shift(); p; p = waiting.shift()) codes.push(await check(p)); }));
console.log(`\nSeconds: ${took.sort((a, b) => b[0] - a[0]).map(([s, p]) => `${p} ${s}`).join(', ')}`);
process.exit(codes.some(Boolean) ? 1 : 0);
