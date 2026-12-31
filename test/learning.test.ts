import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { start } from './harness.ts';
import { around, at, bunch, enrich, lengthName, rateNow, recap, recapDue, shareRate, usualPace, watchShare } from '../shared/areas/learning-sums.ts';
import type { Post } from '../shared/results.ts';

const post = (key: string, date: string, metrics: object, more: object = {}): Post => ({ key, title: key, date, time: '19:00', pillar: '', series: '', format: 'Reel', hookType: '', lengthSec: null, brand: false, metrics, source: 'Instagram', updatedAt: '', sample: false, projectId: '', igMediaId: key, url: '', ...more });
const day = (n: number, from = '2026-12-01') => new Date(Date.parse(`${from}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

let t: Awaited<ReturnType<typeof start>>;
before(async () => { t = await start(); }, { timeout: 30_000 });
after(() => t.stop());

test('rates need both numbers, and a missing one stays missing', () => {
  assert.equal(shareRate(post('a', '2026-12-01', { views: 2000, shares: 30 })), 15);
  assert.equal(shareRate(post('a', '2026-12-01', { views: 2000 })), undefined); assert.equal(shareRate(post('a', '2026-12-01', { shares: 3 })), undefined);
  assert.equal(watchShare(post('a', '2026-12-01', { avgWatch: 9 }, { lengthSec: 30 })), 30); assert.equal(watchShare(post('a', '2026-12-01', { avgWatch: 9 })), undefined);
  const r = rateNow([post('new', '2026-12-30', { views: 10, shares: 10 }), post('old', '2026-12-01', { views: 1000, shares: 5 })], '2026-12-31'); assert.equal(r.n, 1, 'a day-old post waits'); assert.equal(r.now, 5); assert.equal(r.before, undefined);
});
test('groups stand against her middle post, and small ones say so', () => {
  const songs = [{ id: 's', title: 'Kesariya', mood: 'Rainy, slow' }], tags = ['a', 'b', 'c'].map((k) => ({ id: `tag-${k}`, songId: 's', mood: '', sang: 'Unplugged', lengthSec: '20', collabId: '' }));
  const list = enrich([post('a', '2026-12-01', { views: 300 }), post('b', '2026-12-02', { views: 200 }), post('c', '2026-12-03', { views: 400 }), post('d', '2026-12-04', { views: 100 })], { projects: [], tags, songs, collabs: [] });
  assert.deepEqual([list[0].song, list[0].moods, list[0].lengthSec], ['Kesariya', ['Rainy', 'Slow'], 20]);
  const b = bunch(list, (p) => [p.song], 'views'); assert.equal(b.usual, 250); assert.equal(b.left, 1); assert.deepEqual(b.rows, [{ name: 'Kesariya', n: 3, value: 300, times: 1.2, enough: true }]);
  assert.equal(bunch(list, (p) => [p.key], 'views').rows.every((x) => !x.enough), true);
  assert.deepEqual([14, 15, 59, 90, null].map(lengthName), ['Under 15 sec', '15 to 30 sec', '45 to 60 sec', 'Over 90 sec', '']);
});
test('a project’s own labels win over ones typed on the post', () => {
  const [p] = enrich([post('a', '2026-12-01', {}, { projectId: 'p1' })], { projects: [{ id: 'p1', songId: '', mood: 'Funny', sang: 'Own song', lengthSec: '31' }], tags: [{ id: 'tag-a', songId: '', mood: 'Sad', sang: 'Unplugged', lengthSec: '9', collabId: '' }], songs: [], collabs: [{ id: 'c', date: '', projectId: 'p1', name: 'R', handle: '', stage: 'Posted' }] });
  assert.deepEqual([p.moods, p.sang, p.lengthSec, p.collabId], [['Funny'], 'Own song', 31, 'c']);
});
test('the usual pace needs three posts, and gaps between checks aren’t guessed over', () => {
  const line = [{ h: 1, v: 100 }, { h: 3, v: 300 }, { h: 20, v: 900 }];
  assert.equal(at(line, 2), 200); assert.equal(at(line, 10), undefined); assert.equal(at(line, 30), undefined);
  assert.deepEqual(usualPace([line, line], 3), []); assert.deepEqual(usualPace([line, line, [{ h: 1, v: 50 }, { h: 3, v: 90 }]], 2).map((p) => p.v), [0, 100, 200]);
});
test('followers around a day are set beside quiet days', () => {
  const days = Array.from({ length: 40 }, (_, i) => ({ day: day(i), value: 1000 + i + (i >= 20 ? 30 : 0) })), a = around(days, day(20));
  assert.equal(a.gain, 34); assert.equal(a.usual, 4); assert.equal(around(days.slice(0, 21), day(20)).gain, undefined, 'the days after haven’t come yet'); assert.equal(around(days.slice(0, 6), day(2)).usual, undefined);
});
test('a recap is due early in the month and in mid December', () => {
  assert.deepEqual(recapDue('2027-01-02'), { key: '2026-12', name: 'December' }); assert.deepEqual(recapDue('2026-12-31'), { key: '2026', name: '2026' }); assert.equal(recapDue('2027-01-09'), null);
  const r = recap(enrich([post('a', '2026-11-01', { views: 5 }), post('b', '2026-12-01', {})], { projects: [], tags: [], songs: [], collabs: [] }), '2026', []); assert.equal(r.views, 5); assert.equal(r.shares, null); assert.equal(r.followers, null); assert.equal(r.months[10].posts, 1);
});
test('new posts’ numbers are kept each time the usual check brings them in, with no extra calls', async () => {
  const stamp = (h: number) => new Date(Date.now() - h * 36e5).toISOString().replace(/\.\d+Z/, '+0000'), views = (n: number) => { t.say['GET /801/insights'] = [{ data: [{ name: 'views', values: [{ value: n }] }, { name: 'shares', values: [{ value: 2 }] }] }]; };
  const media = (id: string, h: number, type = 'REELS') => ({ id, caption: id, media_type: 'VIDEO', media_product_type: type, permalink: `https://www.instagram.com/reel/${id}/`, timestamp: stamp(h) });
  t.say['GET /77/media'] = [{ data: [media('801', 2), media('802', 24 * 30)] }]; t.say['GET /802/insights'] = [{ data: [{ name: 'views', values: [{ value: 9 }] }] }]; views(120);
  await t.connect(); const ig = await import('../server/instagram.ts');
  await t.until(() => t.db.one('SELECT 1 FROM ig_media WHERE id = ?', '801')); const first = t.db.all('SELECT * FROM ig_pace');
  assert.equal(first.length, 1); assert.equal(first[0].media_id, '801'); assert.ok(Math.abs(first[0].hours - 2) < 0.1);
  await t.until(() => !t.db.one("SELECT 1 FROM jobs WHERE status IN ('queued', 'running')")); const calls = () => t.calls.filter((c) => c.path === '/801/insights').length, before = calls();
  await ig.newest(); assert.equal(calls(), before, 'asked less than an hour ago'); assert.equal(t.db.all('SELECT * FROM ig_pace').length, 1);
  t.db.run('UPDATE ig_media SET fetched = ? WHERE id = ?', Date.now() - 36e5, '801'); views(300); await ig.newest(); assert.equal(calls(), before + 1);
  const got = (await t.call('GET', '/api/learning/pace')).json; assert.equal(got.length, 1); assert.deepEqual(got[0].points.map((p: any) => p.metrics.views), [120, 300]);
  assert.equal((await t.call('GET', '/api/learning/pace', undefined, { cookie: '' })).status, 401);
});
test('a recap is announced once, and not when it is switched off', async () => {
  const { often } = await import('../server/areas/learning.ts'), noon = Date.parse('2026-12-20T06:30:00Z'), told = () => t.db.all("SELECT * FROM told WHERE what LIKE 'recap%'").length;
  await t.put({ id: 'p9', kind: 'project', title: 'Song', stage: 'Published', publishedOn: '2026-12-10' });
  await often(noon); assert.equal(told(), 0, 'no device, nothing said');
  t.db.run('INSERT INTO push_devices (endpoint, keys, name, added, user_id) VALUES (?, ?, ?, ?, ?)', 'https://127.0.0.1:1/x', JSON.stringify({ p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' }), 'Phone', 1, t.db.one('SELECT id FROM users')!.id);
  await t.put({ id: 'prefs', kind: 'prefs', recap: false }); await often(noon); assert.equal(told(), 0);
  await t.put({ id: 'prefs', kind: 'prefs', recap: true }); await often(noon); await often(noon); assert.equal(told(), 1);
});
test('notes and creators are saved whole', async () => {
  await t.put({ id: 'n1', kind: 'chartnote', date: '2026-12-01', text: 'Open mic' }); await t.put({ id: 'c1x', kind: 'creator', name: 'R', seen: [{ id: '1', date: '2026-12-01', followers: '12000' }], learned: [{ id: '2', date: '', text: 'Starts on the chorus', link: '' }] });
  assert.equal((t.db.getItem('chartnote', 'n1') as any).text, 'Open mic'); assert.equal((t.db.getItem('creator', 'c1x') as any).seen[0].followers, '12000');
  assert.equal((await t.put({ id: 'tag-801', kind: 'posttag', sang: 'Whistling' })).json.refused.length, 1);
});
