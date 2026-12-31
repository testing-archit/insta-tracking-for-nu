import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { addsUp, isIsrc, letterFor, planFrom, shift, showIsrc, webUrl } from '../shared/areas/stage.ts';
import { eventsOf } from '../shared/plan.ts';
import { start } from './harness.ts';

let t: Awaited<ReturnType<typeof start>>, admin = '';
const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
before(async () => {
  t = await start();
  const r = await t.call('POST', '/api/team', { email: 'other@example.com', name: 'Other', role: 'admin' });
  admin = (await t.call('POST', '/api/join', { invite: r.json.link.split('invite=')[1], name: 'Other', password: t.PASS }, { cookie: '' })).headers.get('set-cookie')!.split(';')[0];
}, { timeout: 30_000 });
after(() => t.stop());

const who = (...s: string[]) => s.map((song, i) => ({ id: String(i), name: '', role: '', song, recording: '', agreed: false }));
test('splits say when they don’t add up', () => {
  assert.equal(addsUp(who('50', '50%'), 'song').ok, true); assert.equal(addsUp(who('33.33', '33.33', '33.33'), 'song').ok, true); assert.equal(addsUp(who('33.34', '33.33', '33.33'), 'song').total, 100);
  assert.match(addsUp(who('50', '40'), 'song').say, /90%, 10% still to share/); assert.match(addsUp(who('60', '60'), 'song').say, /20% too much/);
  assert.equal(addsUp(who('50', 'half'), 'song').ok, false); assert.equal(addsUp(who('50', '50'), 'recording').empty, true);
});
test('ISRC codes are checked and written the usual way', () => {
  for (const x of ['IN-ABC-27-00001', 'inabc2700001', 'ISRC IN-A1C-27-00001']) assert.ok(isIsrc(x), x);
  for (const x of ['', 'IN-ABC-27-0001', '12-ABC-27-00001', 'IN-ABC-2X-00001']) assert.ok(!isIsrc(x), x);
  assert.equal(showIsrc('inabc2700001'), 'IN-ABC-27-00001');
});
test('open steps move with the release and finished ones stay', () => {
  let n = 0; const steps = planFrom('2027-03-01', () => String(n++)), at = steps.findIndex((s) => s.text === 'Launch post'); steps[0].done = true;
  const moved = shift(steps, '2027-03-01', '2027-03-08'); assert.equal(moved[at].due, '2027-03-08'); assert.equal(moved[0].due, steps[0].due);
  assert.ok(planFrom('2027-03-10', () => 'x', '2027-03-01').every((s) => s.due >= '2027-03-01'), 'nothing starts out late');
  assert.equal(shift(planFrom('', () => 'x'), '', '2027-03-01')[at].due, '2027-03-01');
});
test('only real web addresses go on the public page', () => {
  assert.equal(webUrl('spotify.com/x'), 'https://spotify.com/x');
  for (const x of ['javascript:alert(1)', 'data:text/html,x', 'JAVASCRIPT:alert(1)', 'nope', '']) assert.equal(webUrl(x), '', x);
});
test('a letter’s file name says when it opens', () => {
  assert.deepEqual(letterFor('2027-05-14.txt'), { day: '2027-05-14' }); assert.deepEqual(letterFor('followers-10000.txt'), { followers: 10000 });
  for (const x of ['2027-02-30.txt', '2027-13-01.txt', 'followers-.txt', 'birthday.txt', '../2027-05-14.txt']) assert.equal(letterFor(x), null, x);
});
test('a gig and its setlist show once in the calendar', () => {
  const list = { id: 's', date: '2027-02-01', title: 'Set', place: '', items: [] } as any, gig = { id: 'g', date: '2027-02-01', start: '20:00', soundCheck: '', title: 'Open mic', place: 'Cafe', stage: 'Confirmed', setlistId: 's' } as any, release = { id: 'r', date: '2027-02-05', title: 'Chhat', steps: [{ id: 'a', text: 'Artwork', due: '2027-02-02', done: false }, { id: 'b', text: 'Mix', due: '2027-02-02', done: true }] } as any;
  const run = (g: any[]) => eventsOf([], [], { shootdays: [], stories: [], collabs: [], setlists: [list], gigs: g, releases: [release] }).map((e) => e.key);
  assert.deepEqual(run([gig]), ['g-show', 'r-a', 'r-out']); assert.deepEqual(run([{ ...gig, stage: 'Cancelled' }]), ['s-gig', 'r-a', 'r-out']);
});

test('letters open on their day or number, and only for the owner', async () => {
  const dir = path.join(t.dir, 'letters'), put = (n: string, text: string) => fs.writeFileSync(path.join(dir, n), text); fs.mkdirSync(dir);
  put(`${day(0)}.txt`, 'made-up-today'); put(`${day(3)}.txt`, 'made-up-later'); put('followers-10000.txt', 'made-up-many'); put('notes.txt', 'made-up-stray'); put(`${day(-1)}.txt`, '  ');
  const read = async () => (await t.call('GET', '/api/letters')).json as any[];
  assert.deepEqual((await read()).map((l) => l.text), ['made-up-today']);
  t.db.run('INSERT INTO ig_days VALUES (?, ?)', day(-2), 9990); assert.equal((await read()).length, 1);
  t.db.run('INSERT INTO ig_days VALUES (?, ?)', day(-1), 10_020); assert.deepEqual((await read()).map((l) => l.text).sort(), ['made-up-many', 'made-up-today']);
  assert.equal((await t.call('POST', `/api/letters/${day(3)}`, {})).status, 404, 'not before its day');
  assert.ok((await t.call('POST', '/api/letters/followers-10000', {})).json.find((l: any) => l.followers).opened > 0);
  t.db.run('DELETE FROM ig_days WHERE followers > 10000'); assert.ok((await read()).some((l) => l.followers), 'an opened one stays hers');
  const gone = await t.call('GET', '/api/no-such-thing', undefined, { cookie: admin });
  for (const [m, u] of [['GET', '/api/letters'], ['POST', `/api/letters/${day(0)}`], ['GET', '/api/firsts'], ['POST', '/api/firsts/new'], ['DELETE', '/api/firsts/post']]) { const r = await t.call(m, u, m === 'POST' ? { title: 'x' } : undefined, { cookie: admin }); assert.equal(r.status, 404); assert.equal(r.text, gone.text, 'looks like any address that isn’t there'); }
  for (const cookie of [admin, t.cookie]) for (const u of ['/api/export', '/api/instagram/overview']) assert.ok(!/made-up-|letters/.test((await t.call('GET', u, undefined, { cookie })).text), u);
  assert.ok(!/made-up-/.test((await t.call('POST', '/api/sync', { since: 0, changes: [] }, { cookie: admin })).text));
  const out = execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.ts', 'letters'], { env: process.env, encoding: 'utf8' });
  assert.ok(!out.includes('made-up-')); assert.match(out, /notes\.txt {2}name not understood/); assert.match(out, /followers-10000\.txt {2}opened/); assert.match(out, new RegExp(`${day(3)}\\.txt {2}not yet`)); assert.match(out, new RegExp(`${day(0)}\\.txt {2}waiting`));
});
test('firsts come from her records and stay hers to change', async () => {
  await t.put({ id: 'd1', kind: 'deal', brand: 'Leaf Tea', stage: 'Paid', paidOn: day(-20), fee: '9000' }); await t.put({ id: 'd2', kind: 'deal', brand: 'Later Brand', stage: 'Paid', paidOn: day(-5), fee: '9000' }); await t.put({ id: 'd3', kind: 'deal', brand: 'Made up', stage: 'Paid', paidOn: day(-90), sample: true });
  await t.put({ id: 'g1', kind: 'gig', title: 'Open mic', stage: 'Done', date: day(-9) }); await t.put({ id: 'g2', kind: 'gig', title: 'Not yet', stage: 'Confirmed', date: day(4) });
  t.db.run('INSERT INTO ig_days VALUES (?, ?)', day(-8), 990); t.db.run('INSERT INTO ig_days VALUES (?, ?)', day(-7), 1003); t.db.run('INSERT OR REPLACE INTO ig_days VALUES (?, ?)', day(-2), 1100);
  let all = (await t.call('GET', '/api/firsts')).json as any[]; const get = (k: string) => all.find((f) => f.key === k);
  assert.equal(get('paid').note, 'Leaf Tea'); assert.equal(get('gig').day, day(-9)); assert.equal(get('followers-1000').day, day(-7)); assert.equal(get('followers-2000'), undefined);
  all = (await t.call('POST', '/api/firsts/paid', { state: 'kept', note: 'We had cake' })).json; assert.equal(get('paid').state, 'kept'); assert.equal(get('paid').note, 'We had cake'); assert.equal(get('paid').day, day(-20));
  all = (await t.call('POST', '/api/firsts/gig', { state: 'hidden' })).json; assert.equal(get('gig').state, 'hidden');
  all = (await t.call('POST', '/api/firsts/new', { title: 'First mic', day: '2025-01-02' })).json; assert.equal(all[0].title, 'First mic');
  assert.equal((await t.call('POST', '/api/firsts/new', { title: ' ' })).status, 400); assert.equal((await t.call('POST', '/api/firsts/new', { title: 'x', day: 'soon' })).status, 400); assert.equal((await t.call('POST', '/api/firsts/unknown', { title: 'x' })).status, 404);
  all = (await t.call('DELETE', '/api/firsts/gig')).json; assert.equal(get('gig').state, 'suggested');
  assert.ok(!(await t.call('GET', '/api/export')).text.includes('First mic'));
});
test('the link page is off until she turns it on, and shows only what she ticked', async () => {
  const read = () => t.call('GET', '/api/links', undefined, { cookie: '' });
  assert.equal((await read()).status, 404);
  await t.put({ id: 'r1', kind: 'release', title: 'Chhat', date: day(-3), notes: 'private-note', isrc: 'INABC2700001', links: [{ id: 'a', name: 'Spotify', url: 'https://spotify.com/x' }, { id: 'b', name: 'Bad', url: 'javascript:alert(1)' }] }); await t.put({ id: 'r2', kind: 'release', title: 'Unticked song', date: day(-3) });
  await t.put({ id: 'g3', kind: 'gig', title: 'Terrace night', stage: 'Confirmed', date: day(5), place: 'Cafe', travel: 'private-travel', address: 'private-address' }); await t.put({ id: 'g4', kind: 'gig', title: 'Maybe gig', stage: 'Asked', date: day(6) }); await t.put({ id: 'gigfee-g3', kind: 'gigfee', gigId: 'g3', fee: '7777', phone: '99999' });
  const page = { id: 'linkpage', kind: 'linkpage', name: 'Avni', email: 'private@example.com', showEmail: false, instagram: 'damnitavni', links: [{ id: 'x', name: 'Shown', url: 'example.com', show: true }, { id: 'y', name: 'Hidden link', url: 'https://hidden.example', show: false }], releaseIds: ['r1'], gigIds: ['g3', 'g4', 'g1'] };
  await t.put(page); assert.equal((await read()).status, 404);
  await t.put({ ...page, published: true }); const r = await read(); assert.equal(r.status, 200);
  assert.deepEqual(r.json.links, [{ name: 'Shown', url: 'https://example.com/' }]); assert.deepEqual(r.json.releases[0].links.map((l: any) => l.name), ['Spotify']); assert.deepEqual(r.json.gigs.map((g: any) => g.title), ['Terrace night']);
  assert.ok(!/private|Hidden|Unticked|Maybe|7777|99999|INABC|damnitavni/.test(r.text)); assert.equal((await t.call('GET', '/api/links/art/r2', undefined, { cookie: '' })).status, 404);
});
test('fees, contacts, permissions and the link page need money access', async () => {
  await t.put({ id: 'p1', kind: 'permission', title: 'A cover', askedOf: 'Some label', fileIds: ['proof1'] });
  const kindsOf = async (cookie: string) => new Set((await t.call('POST', '/api/sync', { since: 0, changes: [] }, { cookie })).json.items.map((x: any) => x.kind)), no = await t.member([]), yes = await t.member(['money']);
  const a = await kindsOf(no), b = await kindsOf(yes); for (const k of ['gigfee', 'permission', 'linkpage']) { assert.ok(!a.has(k), k); assert.ok(b.has(k), k); } assert.ok(a.has('gig') && a.has('release'));
  assert.equal((await t.call('GET', '/api/files/proof1', undefined, { cookie: no })).status, 403); assert.equal((await t.call('GET', '/api/files/proof1', undefined, { cookie: yes })).status, 404);
});
test('deleting everything clears letters and firsts', async () => {
  assert.equal((await t.call('POST', '/api/erase', { password: t.PASS })).status, 200);
  assert.ok(!fs.existsSync(path.join(t.dir, 'letters'))); assert.deepEqual((await t.call('GET', '/api/letters')).json, []); assert.ok(!(await t.call('GET', '/api/firsts')).text.includes('First mic'));
});
