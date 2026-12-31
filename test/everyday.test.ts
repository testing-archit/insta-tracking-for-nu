import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { start } from './harness.ts';
import { arrange, awayOn, daysIn, HOME, inBreak, mondayOf, morningEnd, planFor, quietAt, shift } from '../shared/areas/everyday.ts';

let t: Awaited<ReturnType<typeof start>>;
before(async () => { t = await start(); }, { timeout: 30_000 });
after(() => t.stop());

test('quiet hours, time off and weeks', () => {
  const night = { on: true, from: 22, to: 8 };
  assert.deepEqual([21, 22, 3, 7, 8].map((h) => quietAt(night, h)), [false, true, true, true, false]);
  assert.deepEqual([12, 13, 14].map((h) => quietAt({ on: true, from: 13, to: 14 }, h)), [false, true, false]);
  assert.equal(quietAt({ ...night, on: false }, 23), false); assert.equal(quietAt({ on: true, from: 9, to: 9 }, 9), false); assert.equal(quietAt(undefined, 23), false);
  assert.equal(morningEnd({ on: true, from: 22, to: 11 }, 7), 14); assert.equal(morningEnd(night, 9), 12);
  const off = { on: true, from: '2027-01-30', to: '2027-02-02' };
  assert.deepEqual(['2027-01-29', '2027-01-30', '2027-02-02', '2027-02-03'].map((d) => awayOn(off, d)), [false, true, true, false]);
  assert.equal(daysIn(off.from, off.to), 4); assert.equal(shift('2027-02-28', 1), '2027-03-01');
  assert.equal(mondayOf('2027-01-10'), '2027-01-04'); assert.equal(planFor('2027-01-10'), '2027-01-11', 'Sunday plans the coming week'); assert.equal(planFor('2027-01-09'), '2027-01-11'); assert.equal(planFor('2027-01-11'), '2027-01-11'); assert.equal(planFor('2027-01-13'), '2027-01-11');
});
test('Home keeps her order, drops nonsense and adds new parts', () => {
  const got = arrange(['list', 'nope', 'list', 'week']); assert.deepEqual(got.slice(0, 2), ['list', 'week']); assert.equal(got.length, HOME.length); assert.equal(new Set(got).size, HOME.length);
  assert.deepEqual(arrange([]), HOME.map((h) => h[0]));
});
test('time off lists what can move and never an approved post', () => {
  const p = (id: string, date: string, stage: string, shootDate = '') => ({ id, title: id, date, shootDate, stage, time: '' });
  const r = inBreak('2027-01-10', '2027-01-16', { projects: [p('a', '2027-01-12', 'Planning', '2027-01-10'), p('ok', '2027-01-13', 'Scheduled', '2027-01-11'), p('up', '2027-01-14', 'Published'), p('out', '2027-01-17', 'Planning')], shootdays: [{ id: 's', date: '2027-01-16', place: 'Terrace' }], stories: [], collabs: [{ id: 'c', date: '2027-01-15', name: 'Isha', stage: 'Posted' }], todos: [{ id: 't', date: '2027-01-11', title: 'Strings', done: false }, { id: 'd', date: '2027-01-11', done: true }] });
  assert.deepEqual(r.move.map((m) => [m.id, m.field]), [['a', 'shootDate'], ['t', 'date'], ['a', 'date'], ['s', 'date']]); assert.deepEqual(r.approved.map((x) => x.id), ['ok']);
});
test('a task is seen only by the people in it', async () => {
  const one = await t.member([]), two = await t.member(['money', 'post', 'inbox', 'agents']), as = (cookie: string) => ({ cookie });
  await t.put({ id: 'deal9', kind: 'deal', brand: 'Secret brand' }); await t.put({ id: 'pro9', kind: 'project', title: 'Terrace song', dealId: 'deal9' });
  const who = (await t.call('GET', '/api/tasks', undefined, as(one))).json.people; assert.equal(who.length, 3); assert.deepEqual(Object.keys(who[0]), ['id', 'name'], 'names only, no emails');
  const me1 = (await t.call('GET', '/api/me', undefined, as(one))).json.me.id;
  assert.equal((await t.call('POST', '/api/tasks', { title: ' ', forId: me1 })).status, 400); assert.equal((await t.call('POST', '/api/tasks', { title: 'x', forId: 'nobody' })).status, 400);
  const made = await t.call('POST', '/api/tasks', { title: 'Cut the reel', note: 'Keep the laugh', forId: me1, due: '2027-01-05', projectId: 'pro9' }); assert.equal(made.status, 200); const id = made.json.id;
  const seen = await t.call('GET', '/api/tasks', undefined, as(one)); assert.equal(seen.json.tasks.length, 1); assert.equal(seen.json.tasks[0].project, 'Terrace song'); assert.equal(seen.json.tasks[0].isNew, true); assert.ok(!/Secret|deal9/.test(seen.text), 'nothing about the deal');
  assert.deepEqual((await t.call('GET', '/api/tasks', undefined, as(two))).json.tasks, []);
  for (const [m, u, b] of [['POST', '', { done: true }], ['POST', '/seen', {}], ['POST', '/comments', { text: 'hi' }], ['DELETE', '', undefined]] as const) assert.equal((await t.call(m, `/api/tasks/${id}${u}`, b, as(two))).status, 404, `${m} ${u}`);
  assert.equal((await t.call('POST', `/api/tasks/${id}`, { title: 'Mine now' }, as(one))).status, 403); assert.equal((await t.call('DELETE', `/api/tasks/${id}`, undefined, as(one))).status, 403);
  assert.equal((await t.call('POST', `/api/tasks/${id}/seen`, {}, as(one))).status, 200); assert.equal((await t.call('GET', '/api/tasks', undefined, as(one))).json.tasks[0].isNew, false);
  const said = (await t.call('POST', `/api/tasks/${id}/comments`, { text: 'Which take?' }, as(one))).json.tasks[0]; assert.equal(said.comments[0].text, 'Which take?'); assert.equal(said.comments[0].mine, true);
  const admin = (await t.call('GET', '/api/tasks')).json.tasks[0]; assert.equal(admin.isNew, true, 'a comment she hasn’t read'); assert.equal(admin.comments[0].by, 'Member');
  await t.call('POST', `/api/tasks/${id}/comments`, { text: 'The second' }); const cid = (await t.call('GET', '/api/tasks')).json.tasks[0].comments[1].id; assert.equal((await t.call('DELETE', `/api/tasks/${id}/comments/${cid}`, undefined, as(one))).status, 403);
  assert.ok((await t.call('POST', `/api/tasks/${id}`, { done: true }, as(one))).json.tasks[0].done); assert.equal((await t.call('POST', `/api/tasks/${id}`, { done: false }, as(one))).json.tasks[0].done, null);
  assert.equal((await t.call('GET', '/api/tasks', undefined, { cookie: '' })).status, 401);
  assert.ok(!(await t.call('POST', '/api/sync', { since: 0, changes: [] }, as(two))).text.includes('Cut the reel'), 'tasks are not in the shared records');
});
test('the number on the icon counts what each person can clear', async () => {
  const none = await t.member([]), before = (await t.call('GET', '/api/waiting')).json; await t.put({ id: 'rev1', kind: 'project', title: 'Ready', stage: 'Ready for review' });
  assert.equal((await t.call('GET', '/api/waiting')).json.review, before.review + 1); assert.deepEqual((await t.call('GET', '/api/waiting', undefined, { cookie: none })).json, { comments: 0, review: 0, tasks: 0, total: 0 });
  const id = (await t.call('GET', '/api/me', undefined, { cookie: none })).json.me.id; await t.call('POST', '/api/tasks', { title: 'New one', forId: id }); assert.equal((await t.call('GET', '/api/waiting', undefined, { cookie: none })).json.total, 1);
  const { badgeFor } = await import('../server/areas/everyday.ts'); assert.equal(badgeFor(id), 1); await t.put({ id: 'prefs', kind: 'prefs', badge: false }); assert.equal(badgeFor(id), 0); await t.put({ id: 'prefs', kind: 'prefs', badge: true });
});
test('reminders wait in quiet hours and time off, and a task reaches only its own person', async () => {
  const key = path.join(t.dir, 'k.pem'), cert = path.join(t.dir, 'c.pem'), got: string[] = []; execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  const box = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (q, r) => { q.resume(); got.push(q.url!); r.writeHead(201).end(); }); await new Promise<void>((r) => box.listen(0, '127.0.0.1', r));
  const old = process.env.NODE_TLS_REJECT_UNAUTHORIZED; process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  try {
    const more = await import('../server/more.ts'), mine = await import('../server/areas/everyday.ts'), dh = crypto.createECDH('prime256v1'), keys = { p256dh: dh.generateKeys().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') }, at = `https://localhost:${(box.address() as any).port}`;
    const link = (await t.call('POST', '/api/team', { email: 'second@example.com', name: 'Second', role: 'admin', access: [] })).json.link, second = (await t.call('POST', '/api/join', { invite: link.split('invite=')[1], name: 'Second', password: t.PASS }, { cookie: '' })).headers.get('set-cookie')!.split(';')[0];
    await t.call('POST', '/api/reminders', { endpoint: `${at}/first`, keys, name: 'Phone' }); await t.call('POST', '/api/reminders', { endpoint: `${at}/second`, keys, name: 'Phone' }, { cookie: second });
    const id2 = (await t.call('GET', '/api/me', undefined, { cookie: second })).json.me.id, day = '2027-02-10', ist = (h: string, d = day) => Date.parse(`${d}T${h}:00+05:30`); await t.put({ id: 'q1', kind: 'project', title: 'Song', date: day, stage: 'Planning' });
    const prefs = (p: object) => t.put({ id: 'prefs', kind: 'prefs', ...p }), quiet = { on: true, from: 22, to: 11 };
    await prefs({ quiet, away: { on: false, from: '', to: '' } }); await more.remind(ist('09:10')); assert.equal(got.length, 0, 'quiet');
    await prefs({ quiet, away: { on: true, from: day, to: day } }); await more.remind(ist('11:10')); assert.equal(got.length, 0, 'time off');
    await prefs({ quiet, away: { on: false, from: '', to: '' } }); await more.remind(ist('12:10')); assert.deepEqual([...got].sort(), ['/first', '/second'], 'the morning note comes once quiet hours end');
    got.length = 0; const at9 = { quiet: { on: false, from: 22, to: 8 }, away: { on: false, from: '', to: '' } }; await prefs(at9);
    await t.call('POST', '/api/tasks', { title: 'Upload the cover', forId: id2, due: day }); await t.until(() => got.length > 0); assert.deepEqual(got, ['/second'], 'only the person it’s for');
    got.length = 0; await mine.often(ist('09:20')); assert.deepEqual(got, ['/second'], 'due today'); await mine.often(ist('09:25')); assert.equal(got.length, 1, 'said once');
    got.length = 0; const sunday = '2027-02-14'; await prefs({ ...at9, sunday: { on: false, hour: 18 } }); await mine.often(ist('18:05', sunday)); assert.equal(got.length, 0, 'switched off'); await prefs({ ...at9, sunday: { on: true, hour: 18 } }); await t.put({ id: 'week-2027-02-15', kind: 'weekplan', week: '2027-02-15', done: true }); await mine.often(ist('18:05', sunday)); assert.equal(got.length, 0, 'already planned');
    await mine.often(ist('18:05', '2027-02-21')); assert.equal(got.length, 2, 'the Sunday nudge'); await mine.often(ist('18:10', '2027-02-21')); assert.equal(got.length, 2);
  } finally { if (old === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; else process.env.NODE_TLS_REJECT_UNAUTHORIZED = old; box.close(); box.closeAllConnections(); }
});
test('time off never touches an approved post on the server', async () => {
  await t.put({ id: 'sch', kind: 'project', title: 'Approved', date: '2027-03-02', stage: 'Scheduled' }); await t.put({ id: 'prefs', kind: 'prefs', away: { on: true, from: '2027-03-01', to: '2027-03-05' } });
  const p = t.db.getItem('project', 'sch') as any; assert.equal(p.date, '2027-03-02'); assert.equal(p.stage, 'Scheduled');
});
test('tasks are in the copy she can take, and go when everything is wiped', async () => {
  const m = await import('../server/areas/everyday.ts'), c = m.copies() as any; assert.ok(c['tasks.json'].length >= 3); assert.ok(c['task-comments.json'].length >= 2);
  m.wipe(); assert.deepEqual(m.copies(), { 'tasks.json': [], 'task-comments.json': [] });
});
