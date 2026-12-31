import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { paidBy, slides } from '../shared/areas/newyear.ts';
import { recap } from '../shared/areas/learning-sums.ts';
import { start } from './harness.ts';

let t: Awaited<ReturnType<typeof start>>, admin = '';
before(async () => {
  t = await start();
  const r = await t.call('POST', '/api/team', { email: 'other@example.com', name: 'Other', role: 'admin' });
  admin = (await t.call('POST', '/api/join', { invite: r.json.link.split('invite=')[1], name: 'Other', password: t.PASS }, { cookie: '' })).headers.get('set-cookie')!.split(';')[0];
}, { timeout: 30_000 });
after(() => t.stop());

test('the film only has slides with something on them', () => {
  const none = recap([], '2026', []);
  assert.deepEqual(slides(none, [], null, false).map((s) => s.kind), ['intro', 'end']);
  assert.deepEqual(slides(none, [], { photos: ['Us', ''], voice: true, wishes: [] }, true).map((s) => s.kind), ['intro', 'photo', 'photo', 'voice', 'wish', 'letter']);
  const fewer = recap([], '2026', [{ day: '2026-10-01', value: 50 }, { day: '2026-12-31', value: 40 }]); assert.ok(!slides(fewer, [], null, false).some((s) => s.kind === 'followers'), 'a drop isn’t shown');
  const more = slides(recap([], '2026', [{ day: '2026-10-01', value: 50 }, { day: '2026-12-31', value: 90 }]), ['Leaf Tea'], null, false); assert.deepEqual(more[1], { kind: 'followers', up: 40, now: 90, since: '2026-10-01' }); assert.equal(more[2].kind, 'brands');
});
test('brands are counted once, and only when they paid that year', () => {
  const d = (brand: string, paidOn: string, more = {}) => ({ brand, pay: 'Money', paidOn, payments: [], ...more });
  assert.deepEqual(paidBy([d('A', '2026-02-01'), d('A', '2026-05-01'), d('B', '2025-02-01'), d('C', '', { payments: [{ paidOn: '2026-03-01' }] }), d('D', '2026-01-01', { sample: true }), d('E', '2026-01-01', { pay: 'Barter' })], 2026), ['A', 'C']);
});
test('photos, voice and the wish are only for the owner, and the wish stays sealed', async () => {
  const dir = path.join(t.dir, 'newyear'), year = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 4)) + 1; fs.mkdirSync(dir);
  for (const f of ['10.jpg', '2.jpg', 'voice.m4a', '.DS_Store']) fs.writeFileSync(path.join(dir, f), f); fs.writeFileSync(path.join(dir, 'captions.txt'), 'made-up-second\nmade-up-tenth\n');
  assert.deepEqual((await t.call('GET', '/api/newyear')).json, { photos: ['made-up-second', 'made-up-tenth'], voice: true, lanterns: false, wishes: [] });
  assert.equal((await t.call('GET', '/api/newyear/lanterns')).status, 404); fs.writeFileSync(path.join(dir, 'lanterns.html'), 'made-up-page'); const page = await t.call('GET', '/api/newyear/lanterns'); assert.equal(page.text, 'made-up-page'); assert.match(page.headers.get('content-security-policy')!, /^default-src 'none'/); assert.equal((await t.call('GET', '/api/newyear')).json.lanterns, true);
  assert.equal((await t.call('GET', '/api/newyear/photo/0')).text, '2.jpg'); assert.equal((await t.call('GET', '/api/newyear/photo/2')).status, 404); assert.equal((await t.call('GET', '/api/newyear/voice')).headers.get('content-type'), 'audio/mp4');
  assert.equal((await t.call('POST', '/api/newyear/wish', { year, text: ' ' })).status, 400); assert.equal((await t.call('POST', '/api/newyear/wish', { year: year + 5, text: 'x' })).status, 400);
  const sealed = await t.call('POST', '/api/newyear/wish', { year, text: 'made-up-wish' }); assert.deepEqual(sealed.json.wishes, [{ year, opens: `${year}-12-31`, text: '' }]); assert.ok(!sealed.text.includes('made-up-wish'));
  assert.equal((await t.call('POST', '/api/newyear/wish', { year, text: 'another' })).status, 409);
  t.db.run('INSERT INTO wishes VALUES (?, ?, ?)', year - 2, 'made-up-old', 1); assert.equal((await t.call('GET', '/api/newyear')).json.wishes[1].text, 'made-up-old');
  for (const [m, u] of [['GET', '/api/newyear'], ['GET', '/api/newyear/photo/0'], ['GET', '/api/newyear/voice'], ['GET', '/api/newyear/lanterns'], ['POST', '/api/newyear/wish']]) assert.equal((await t.call(m, u, m === 'POST' ? { year, text: 'x' } : undefined, { cookie: admin })).status, 404, u);
  for (const cookie of [admin, t.cookie]) assert.ok(!/made-up-/.test((await t.call('GET', '/api/export', undefined, { cookie })).text));
  assert.equal((await t.call('POST', '/api/erase', { password: t.PASS })).status, 200); assert.ok(!fs.existsSync(dir)); assert.equal(t.db.all('SELECT * FROM wishes').length, 0);
});
