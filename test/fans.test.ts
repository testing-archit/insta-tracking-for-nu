import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { emailIn, enquiryWords, leftWords, nudgeNow, rankRequests, unkind } from '../shared/areas/fans.ts';
import { start } from './harness.ts';

let t: Awaited<ReturnType<typeof start>>;
const H = 36e5, message = (id: string, person: string, mine: number, text: string, at: number) => t.db.run('INSERT INTO ig_messages (id, person, mine, text, at) VALUES (?, ?, ?, ?, ?)', id, person, mine, text, at);
before(async () => {
  t = await start(); await t.connect();
  for (const [p, u] of [['p1', 'glowskin.in'], ['p2', 'rhea'], ['p3', 'late.one']]) t.db.run('INSERT INTO ig_threads (person, username) VALUES (?, ?)', p, u);
  message('a1', 'p1', 0, 'Hi! We loved your reel. Open to a paid collab for our launch? Write to hello@glowskin.example', Date.now() - 2 * H);
  message('b1', 'p2', 0, 'That song made my whole week', Date.now() - 1 * H); message('b2', 'p2', 1, 'Would love a brand campaign one day', Date.now() - 0.5 * H);
  message('c1', 'p3', 0, 'Are you singing on Sunday?', Date.now() - 22 * H);
}, { timeout: 30_000 });
after(() => t.stop());

test('requests rank by different people, not by comments', () => {
  const c = (username: string, about: string, at = '2026-12-20T10:00:00+0000', sort = 'Song request') => ({ sort, about, text: `sing ${about}`, username, at, post: '' });
  const r = rankRequests([c('a', 'Tum Hi Ho'), c('a', 'Tum Hi Ho'), c('a', 'tum hi ho!'), c('b', 'Kesariya'), c('d', 'kesariya '), c('e', ''), c('f', ''), c('g', ''), c('h', 'Nothing', undefined, 'Praise')]);
  assert.deepEqual(r.map((x) => [x.key, x.people, x.asks]), [['kesariya', 2, 2], ['tum hi ho', 1, 3], ['', 3, 3]]);
});
test('covering goes by the sorting, her own words, and a short list until sorted', () => {
  assert.ok(unkind({ sort: 'Unkind', text: 'hm' }, '')); assert.ok(unkind({ sort: '', text: 'You are so STUPID!' }, ''));
  assert.ok(!unkind({ sort: 'Praise', text: 'stupid good' }, '')); assert.ok(unkind({ sort: 'Praise', text: 'nice nose' }, 'nose, voice'));
  assert.ok(!unkind({ sort: '', text: 'Beautiful' }, '')); assert.ok(!unkind({ sort: '', text: 'nosey' }, 'nose')); assert.ok(!unkind({ sort: '', text: 'hello' }, ' , '));
});
test('brand words need one clear sign or two weak ones', () => {
  assert.deepEqual(enquiryWords('Would you do a collab?'), ['collab']); assert.equal(enquiryWords('Which brand is your mic?').length, 0); assert.equal(enquiryWords('Our brand has a small budget').length, 2); assert.equal(enquiryWords('You sang so well').length, 0);
  assert.equal(emailIn('mail a.b@c.example please'), 'a.b@c.example');
});
test('the nudge waits for the last hours, and comes early if they end overnight', () => {
  const now = 1e12; assert.ok(nudgeNow(now + 2 * H, now, 14)); assert.ok(!nudgeNow(now + 8 * H, now, 14)); assert.ok(nudgeNow(now + 8 * H, now, 21)); assert.ok(!nudgeNow(now + 20 * H, now, 21)); assert.ok(!nudgeNow(now + 2 * H, now, 3)); assert.ok(!nudgeNow(now - 1, now, 14));
  assert.equal(leftWords(2.5 * H), '2 h 30 min'); assert.equal(leftWords(5.9 * H), '5 h'); assert.equal(leftWords(40 * 60_000), '40 min');
});
test('enquiries come from their words only, and stay dismissed until they write again', async () => {
  const get = async () => (await t.call('GET', '/api/fans/enquiries')).json, [e, ...rest] = await get();
  assert.equal(rest.length, 0); assert.equal(e.person, 'p1'); assert.equal(e.email, 'hello@glowskin.example'); assert.ok(e.words.includes('collab')); assert.equal(t.ai.asked, null, 'nothing went to the AI');
  assert.deepEqual((await t.call('POST', '/api/fans/enquiries/p1/not', {})).json, []); assert.deepEqual(await get(), []);
  message('a2', 'p1', 0, 'Following up on the campaign', Date.now()); const again = await get(); assert.equal(again.length, 1); assert.ok(!again[0].text.includes('collab'));
  assert.equal((await t.call('POST', '/api/fans/enquiries/nobody/not', {})).status, 404);
});
test('enquiries, notes and nice things need access to comments', async () => {
  const cookie = await t.member(['money']), other = await t.member(['inbox']);
  assert.equal((await t.call('GET', '/api/fans/enquiries', undefined, { cookie })).status, 403); assert.equal((await t.call('POST', '/api/fans/enquiries/p1/not', {}, { cookie })).status, 403);
  await t.put({ id: 'fan-rhea', kind: 'fan', username: 'rhea', note: 'Came to the open mic' }); await t.put({ id: 'k1', kind: 'kept', from: 'message', sourceId: 'x'.repeat(200), text: 'That song made my whole week', username: 'rhea', at: Date.now() });
  const seen = async (c: string) => (await t.call('POST', '/api/sync', { since: 0, changes: [] }, { cookie: c })).json.items.map((i: any) => i.kind);
  const no = await seen(cookie), yes = await seen(other); assert.ok(!no.includes('fan') && !no.includes('kept')); assert.ok(yes.includes('fan') && yes.includes('kept'));
  await t.call('POST', '/api/sync', { since: 0, changes: [{ id: 'fan-rhea', kind: 'fan', updatedAt: Date.now() + 9000, username: 'rhea', note: 'changed' }] }, { cookie }); assert.equal(t.db.getItem('fan', 'fan-rhea')!.note, 'Came to the open mic');
});
test('a kept message outlives the original', async () => { t.db.run("DELETE FROM ig_messages WHERE id = 'b1'"); assert.equal(t.db.getItem('kept', 'k1')!.text, 'That song made my whole week'); });
test('the message a deal came from never goes to the AI', async () => {
  await t.put({ id: 'd1', kind: 'deal', brand: 'glowskin.in', stage: 'Inquiry', igPerson: 'p1', igSaid: 'SECRET-WORDS from a message', contact: '@glowskin.in', asks: 'One reel' });
  t.ai.answer = { suggestions: ['a', 'b', 'c'] }; await t.call('POST', '/api/ai/dealreply', { id: 'd1' });
  assert.ok(t.ai.asked, 'the writer was asked'); assert.ok(!JSON.stringify(t.ai.asked).includes('SECRET-WORDS')); assert.match(JSON.stringify(t.ai.asked), /One reel/);
});
test('the reminder is off until switched on, says who but not what, and comes once', async () => {
  const { nudge } = await import('../server/areas/fans.ts'), now = Date.now(); // p3 wrote 22 hours ago, p1 only just now
  t.db.run("INSERT INTO push_devices (endpoint, keys, name, added) VALUES ('https://127.0.0.1:1/x', '{\"p256dh\":\"a\",\"auth\":\"b\"}', 'Test', 1)");
  assert.equal(await nudge(now, 14), 0); await t.put({ id: 'prefs', kind: 'prefs', windowRemind: true });
  assert.equal(await nudge(now, 3), 0, 'not at night'); assert.equal(await nudge(now, 14), 1); assert.equal(await nudge(now, 14), 0);
  assert.equal(t.db.all("SELECT what FROM told WHERE what LIKE 'window-p3-%'").length, 1);
});
