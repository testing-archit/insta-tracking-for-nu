import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { start } from './harness.ts';
import { blank } from '../shared/constants.ts';

let t: Awaited<ReturnType<typeof start>>;
before(async () => { t = await start(); }, { timeout: 30_000 });
after(() => t.stop());

test('records from before an update get the new fields', async () => {
  t.db.run('INSERT INTO items VALUES (?, ?, ?, ?, ?)', 'old', 'deal', JSON.stringify({ id: 'old', kind: 'deal', updatedAt: 1, brand: 'Older brand' }), 1, 900);
  const d = t.db.getItem('deal', 'old') as any;
  assert.equal(d.brand, 'Older brand');
  for (const k of Object.keys(blank.deal)) assert.notEqual(d[k], undefined, k);
});
test('every kind of record accepts its own starting values', async () => {
  const { kinds } = await import('../shared/schema.ts');
  for (const [k, v] of Object.entries(blank)) { const r = (kinds as any)[k].safeParse({ ...v, id: 'x', kind: k, updatedAt: 1 }); assert.ok(r.success, `${k}: ${r.error?.message}`); for (const f of Object.keys(v)) assert.ok(f in r.data, `${k}.${f} is missing from the schema, so it would be dropped`); }
});
test('Instagram connects in the harness', async () => { assert.match((await t.connect()).headers.get('location')!, /connected/); });
test('only admins can get reminders, which can name brand payments', async () => {
  const cookie = await t.member(['post', 'inbox', 'money', 'agents']);
  for (const [m, u] of [['GET', '/api/reminders'], ['POST', '/api/reminders'], ['POST', '/api/reminders/test']]) assert.equal((await t.call(m, u, m === 'POST' ? {} : undefined, { cookie })).status, 403);
});
test('tests can’t reach the real Instagram, whatever is in .env', async () => {
  const { execFileSync } = await import('node:child_process'), { INSTAGRAM_GRAPH_URL: _, INSTAGRAM_TEST_TOKEN: __, ...env } = process.env;
  const out = execFileSync(process.execPath, ['-e', "import('./server/config.ts').then((c) => console.log(JSON.stringify([c.IG.graph, c.IG.testToken])))"], { env: { ...env, NODE_ENV: 'test' }, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(out), ['http://127.0.0.1:9', '']);
});

test('no two areas style the same class name, which would change each other’s screens', () => {
  const by = new Map<string, Set<string>>(), files = [...fs.readdirSync('src/areas').filter((f) => f.endsWith('.css')).map((f) => `src/areas/${f}`), 'src/styles.css', 'src/look.css'];
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)) for (const s of m[1].split(',')) if (/^\.[\w-]+$/.test(s.trim())) by.set(s.trim(), (by.get(s.trim()) ?? new Set()).add(f));
  // The message at the bottom of the screen is moved up on purpose, to clear the round button.
  const clashes = [...by].filter(([name, at]) => name !== '.toast' && at.size > 1 && [...at].some((f) => f.includes('/areas/'))).map(([name, at]) => `${name}: ${[...at].join(', ')}`);
  assert.deepEqual(clashes, []);
});
