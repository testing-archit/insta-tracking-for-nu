import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { start } from './harness.ts';

let t: Awaited<ReturnType<typeof start>>, safety: typeof import('../server/areas/safety.ts'), codes: typeof import('../server/areas/safety-codes.ts'), box: typeof import('../server/areas/safety-box.ts');
const sent: { url: string; headers: http.IncomingHttpHeaders; body: Buffer }[] = []; let answer = 200;
const store = http.createServer(async (q, r) => { const b: Buffer[] = []; for await (const x of q) b.push(x as Buffer); sent.push({ url: q.url!, headers: q.headers, body: Buffer.concat(b) }); r.writeHead(answer).end(); });
const SECRET = 'four random words here';
before(async () => {
  await new Promise<void>((r) => store.listen(0, '127.0.0.1', r));
  t = await start({ BACKUP_URL: `http://127.0.0.1:${(store.address() as any).port}/keep?sig=abc`, BACKUP_HEADERS: 'x-ms-blob-type: BlockBlob', BACKUP_PASSPHRASE: SECRET, BACKUP_FILES: 'yes' });
  [safety, codes, box] = await Promise.all([import('../server/areas/safety.ts'), import('../server/areas/safety-codes.ts'), import('../server/areas/safety-box.ts')]);
}, { timeout: 30_000 });
after(() => { t.stop(); store.close(); store.closeAllConnections(); });
const NONE = { cookie: '' }, live = () => t.db.allItems('project').map((p) => p.title).sort();

test('codes match the standard, and work once', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // RFC 6238: "12345678901234567890"
  assert.equal(codes.codeAt(secret, 1), '287082'); assert.equal(codes.codeAt(secret, Math.floor(1111111109 / 30)), '081804');
  assert.equal(codes.check(secret, '287082', 0, 1), 1); assert.equal(codes.check(secret, '287082', 1, 1), 0, 'already used'); assert.equal(codes.check(secret, '287082', 0, 4), 0, 'too old');
});
test('requests to an S3 store are signed as Amazon documents', () => {
  const empty = crypto.createHash('sha256').update('').digest('hex');
  const h = box.sign('GET', new URL('https://examplebucket.s3.amazonaws.com/test.txt'), { Range: 'bytes=0-9' }, { id: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1' }, '20130524T000000Z', empty);
  assert.match(h.Authorization, /Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41$/);
});
test('two-step sign-in: on, used, recovered, and a password link gets someone back in', async () => {
  assert.equal((await t.call('POST', '/api/two-step', { password: 'nope-nope' })).status, 403);
  const { secret, link } = (await t.call('POST', '/api/two-step', { password: t.PASS })).json; assert.match(link, /^otpauth:\/\/totp\//);
  const login = (code?: string) => t.call('POST', '/api/login', { email: 'singer@example.com', password: t.PASS, ...(code ? { code } : {}) }, NONE);
  assert.ok((await login()).json.me, 'not on until a code is checked');
  assert.equal((await t.call('POST', '/api/two-step/finish', { code: '000000' })).status, 403);
  const step = codes.stepOf(), got = (await t.call('POST', '/api/two-step/finish', { code: codes.codeAt(secret, step) })).json; assert.equal(got.codes.length, 8);
  const half = await login(); assert.equal(half.json.needs, 'code'); assert.equal(half.headers.get('set-cookie'), null, 'no session before the code');
  assert.equal((await login(codes.codeAt(secret, step))).status, 403, 'the same code can’t be used twice');
  assert.ok((await login(codes.codeAt(secret, step + 1))).json.me);
  assert.ok((await login(got.codes[0].toLowerCase())).json.me); assert.equal((await login(got.codes[0])).status, 403, 'a recovery code works once');
  assert.equal((await t.call('GET', '/api/two-step')).json.left, 7);
  const kept = t.db.one("SELECT totp, recovery FROM users WHERE email = 'singer@example.com'")!; assert.ok(!kept.totp.includes(secret) && !kept.recovery.includes(got.codes[1].replace('-', '')));
  // locked out for good, with only the server left
  const out = execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.ts', 'link', 'singer@example.com'], { env: process.env }).toString();
  const back = await t.call('POST', '/api/join', { invite: out.trim().split('invite=')[1], name: 'Singer', password: t.PASS }, NONE);
  t.db.run('UPDATE sessions SET hash = ? WHERE hash = ?', 'unused', 'unused');
  const cookie = back.headers.get('set-cookie')!.split(';')[0]; assert.equal((await t.call('GET', '/api/two-step', undefined, { cookie })).json.on, false);
  // give the harness its own session back
  const { sha } = await import('../server/config.ts'), u = t.db.one<{ id: string }>("SELECT id FROM users WHERE owner = 1")!; t.db.run('INSERT INTO sessions (hash, user_id, expires, device) VALUES (?, ?, ?, ?)', sha(t.cookie.split('=')[1]), u.id, Date.now() + 1e9, 'Test');
});
test('too many wrong codes close the door, even with the right password each time', async () => {
  const cookie = await t.member([], 'codes@example.com'), { secret } = (await t.call('POST', '/api/two-step', { password: t.PASS }, { cookie })).json;
  await t.call('POST', '/api/two-step/finish', { code: codes.codeAt(secret, codes.stepOf()) }, { cookie });
  const got: number[] = []; for (let i = 0; i < 11; i++) got.push((await t.call('POST', '/api/login', { email: 'codes@example.com', password: t.PASS, code: '12345' }, NONE)).status);
  assert.deepEqual(got, [...Array(10).fill(403), 429]);
});
test('signed-in devices can be seen and signed out', async () => {
  const one = await t.member([], 'devices@example.com'), two = (await t.call('POST', '/api/login', { email: 'devices@example.com', password: t.PASS }, { ...NONE, 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0) AppleWebKit Version/27.0 Safari/604' })).headers.get('set-cookie')!.split(';')[0];
  const seen = (await t.call('GET', '/api/sessions', undefined, { cookie: one })).json; assert.equal(seen.length, 2); const phone = seen.find((s: any) => s.device === 'Safari on iPhone'); assert.ok(phone && !phone.here);
  assert.ok(!JSON.stringify(seen).includes(t.db.one<{ hash: string }>('SELECT hash FROM sessions ORDER BY started DESC')!.hash));
  await t.call('DELETE', `/api/sessions/${phone.id}`, undefined, { cookie: one }); assert.equal((await t.call('GET', '/api/usage', undefined, { cookie: two })).status, 401); assert.equal((await t.call('GET', '/api/usage', undefined, { cookie: one })).status, 200);
  const id = (await t.call('GET', '/api/team')).json.people.find((p: any) => p.email === 'devices@example.com').id; assert.equal((await t.call('POST', `/api/team/${id}/signout`, {}, { cookie: one })).status, 403);
  await t.call('POST', `/api/team/${id}/signout`, {}); assert.equal((await t.call('GET', '/api/usage', undefined, { cookie: one })).status, 401);
});
test('deleted records wait 30 days, and only people who may see them can bring them back', async () => {
  await t.put({ id: 'p1', kind: 'project', title: 'Terrace song', caption: 'Look up.' }); await t.put({ id: 'd1', kind: 'deal', brand: 'Quiet brand', fee: '9000' }); await t.put({ id: 'empty', kind: 'todo', title: '' });
  for (const [id, kind] of [['p1', 'project'], ['d1', 'deal'], ['empty', 'todo']]) await t.put({ id, kind, deleted: true });
  const all = (await t.call('GET', '/api/deleted')).json; assert.deepEqual(all.map((x: any) => x.title).sort(), ['Quiet brand', 'Terrace song']);
  const cookie = await t.member(); assert.deepEqual((await t.call('GET', '/api/deleted', undefined, { cookie })).json.map((x: any) => x.title), ['Terrace song']); assert.equal((await t.call('POST', '/api/deleted/d1', {}, { cookie })).status, 404);
  await t.call('POST', '/api/deleted/p1', {}); assert.equal(t.db.getItem('project', 'p1')!.caption, 'Look up.'); assert.equal((await t.call('GET', '/api/deleted')).json.length, 1);
  const device = (await t.call('POST', '/api/sync', { since: 0, changes: [] })).json.items.find((x: any) => x.id === 'p1'); assert.equal(device.title, 'Terrace song'); assert.ok(!device.deleted);
  t.db.run('UPDATE deleted_items SET at = ?', Date.now() - 31 * 864e5); assert.equal((await t.call('GET', '/api/deleted')).json.length, 0); safety.nightly(); assert.equal(t.db.all('SELECT * FROM deleted_items').length, 0);
});
test('the log says who did what, never the words, and only admins read it', async () => {
  await t.connect(); await t.db.run("INSERT OR IGNORE INTO ig_threads VALUES ('p9', 'rhea', '', '')");
  const now = Date.now(); t.db.run("INSERT INTO ig_messages (id, person, mine, text, at) VALUES ('m1', 'p9', 0, 'hi', ?)", now); t.say['POST /77/messages'] = [{ message_id: 'x' }]; t.say['POST /55'] = [{ success: true }];
  t.db.run("INSERT INTO ig_media (id, data, fetched) VALUES ('900', ?, ?)", JSON.stringify({ id: '900', caption: 'Terrace song\nsecret line' }), now); t.db.run("INSERT INTO ig_comments (id, media_id, data, fetched) VALUES ('55', '900', ?, ?)", JSON.stringify({ id: '55', text: 'unkind words' }), now);
  assert.equal((await t.call('POST', '/api/comments/55/hide', { hidden: true })).status, 200); const m = await t.call('POST', '/api/instagram/messages/p9', { message: 'my private reply' }); assert.equal(m.status, 200, m.text);
  await t.call('POST', '/api/login', { email: 'singer@example.com', password: 'wrong-wrong' }, NONE); await t.call('POST', '/api/comments/none/reply', { message: 'x' });
  const lines = (await t.call('GET', '/api/activity')).json, text = JSON.stringify(lines), has = (what: string) => lines.find((l: any) => l.what === what);
  assert.equal(has('Hid a comment').about, 'Terrace song'); assert.equal(has('Hid a comment').who, 'Singer'); assert.equal(has('Sent a message').about, 'to @rhea'); assert.ok(has('Signed in') && has('Wrong password for an account') && has('Invited someone') && has('Deleted a project')); assert.ok(!has('Replied to a comment'), 'nothing is written when it failed');
  assert.ok(!/my private reply|unkind words|secret line/.test(text)); assert.equal((await t.call('GET', '/api/activity', undefined, { cookie: await t.member(['post', 'inbox', 'money', 'agents']) })).status, 403);
  await t.put({ id: 'p1', kind: 'project', title: 'Terrace song', caption: 'a' }); await t.put({ id: 'p1', kind: 'project', title: 'Terrace song', caption: 'b' }); assert.equal((await t.call('GET', '/api/activity')).json.filter((l: any) => l.what === 'Changed a project').length, 1, 'edits within an hour are one line');
});
test('a locked backup opens only with its passphrase', async () => {
  const from = path.join(t.dir, 'plain'), locked = path.join(t.dir, 'locked'), out = path.join(t.dir, 'out'); fs.writeFileSync(from, crypto.randomBytes(300_000));
  await box.lock(from, locked, SECRET); await box.unlock(locked, out, SECRET); assert.ok(fs.readFileSync(out).equals(fs.readFileSync(from)));
  await assert.rejects(box.unlock(locked, out, 'something else'), /doesn’t open/); const b = fs.readFileSync(locked); b[5000] ^= 1; fs.writeFileSync(locked, b); await assert.rejects(box.unlock(locked, out, SECRET), /damaged/); assert.ok(!fs.existsSync(out));
});
test('backups can be tried, restored, and undone', async () => {
  const names = async () => (await t.call('GET', '/api/safety')).json.backups;
  await t.put({ id: 'p2', kind: 'project', title: 'Kept as it was', stage: 'Scheduled' }); await t.call('POST', '/api/safety/backup', {}); const name = (await names()).find((b: any) => !b.safety).name;
  const c = (await t.call('POST', '/api/safety/check', {})).json.check; assert.ok(c.ok, c.why); assert.equal(c.counts[0].backup, c.counts[0].now);
  await t.put({ id: 'p2', kind: 'project', title: 'Changed later' }); await t.put({ id: 'p3', kind: 'project', title: 'Added later' }); await t.put({ id: 'p1', kind: 'project', deleted: true });
  assert.equal((await t.call('POST', '/api/safety/restore', { name, password: 'wrong-wrong' })).status, 403); assert.equal((await t.call('POST', '/api/safety/restore', { name: '../avni.db', password: t.PASS })).status, 404);
  const seq = (await t.call('POST', '/api/sync', { since: 0, changes: [] })).json.seq, r = await t.call('POST', '/api/safety/restore', { name, password: t.PASS }); assert.equal(r.status, 200, r.text);
  assert.deepEqual(live(), ['Kept as it was', 'Terrace song']); assert.equal(t.db.getItem('project', 'p2')!.stage, 'Ready for review', 'nothing scheduled back then goes out now');
  const fresh = (await t.call('POST', '/api/sync', { since: seq, changes: [] })).json.items; assert.ok(fresh.some((x: any) => x.id === 'p3' && x.deleted) && fresh.some((x: any) => x.id === 'p1' && !x.deleted), 'devices that were up to date hear about it');
  await t.call('POST', '/api/safety/restore', { name: r.json.safety, password: t.PASS }); assert.deepEqual(live(), ['Added later', 'Changed later'], 'the restore itself can be undone');
  assert.equal((await t.call('GET', '/api/me')).json.me.name, 'Singer', 'accounts stay');
  const dl = await fetch(`${t.base}/api/safety/download`, { method: 'POST', headers: { cookie: t.cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: SECRET, password: t.PASS }) }), file = new Uint8Array(await dl.arrayBuffer()); assert.equal(dl.status, 200); assert.ok(!Buffer.from(file).includes('Added later'));
  await t.put({ id: 'p3', kind: 'project', deleted: true }); const up = async (secret: string) => { await t.call('PUT', '/api/safety/incoming', file); return t.call('POST', '/api/safety/restore', { secret, password: t.PASS }); };
  assert.equal((await up('not the passphrase')).status, 400); assert.deepEqual(live(), ['Changed later']); assert.equal((await up(SECRET)).status, 200); assert.deepEqual(live(), ['Added later', 'Changed later']);
  const left = () => fs.readdirSync(path.join(t.dir, 'tmp')); assert.deepEqual(left().filter((f) => !/-(day|month|file)\.locked$/.test(f)), [], 'nothing unlocked is left lying around'); await t.until(() => !left().length); // a locked copy may still be on its way out
  const cookie = await t.member(['money']); for (const [m, u] of [['GET', '/api/safety'], ['POST', '/api/safety/download'], ['PUT', '/api/safety/incoming'], ['POST', '/api/safety/restore']]) assert.equal((await t.call(m, u, m === 'GET' ? undefined : {}, { cookie })).status, 403, u);
});
test('copies go outside the server locked, recordings too, and a failure raises an alert', async () => {
  const data = new Uint8Array(Buffer.from('pretend pdf')), f = (await t.call('POST', '/api/files', { name: 'Contract.pdf', size: data.length })).json; await t.call('PUT', `/api/files/${f.id}?offset=0`, data);
  assert.equal((await t.call('GET', '/api/safety')).json.files.only[0].name, 'Contract.pdf');
  assert.equal((await t.call('POST', '/api/safety/send', {})).status, 200); await t.until(() => sent.length >= 3);
  const day = sent.find((s) => /^\/keep\/day-\d\d\.avnibackup\?sig=abc$/.test(s.url))!; assert.ok(day, sent.map((s) => s.url).join()); assert.equal(day.headers['x-ms-blob-type'], 'BlockBlob'); assert.equal(Number(day.headers['content-length']), day.body.length);
  const a = path.join(t.dir, 'got'), b = path.join(t.dir, 'got.db'); fs.writeFileSync(a, day.body); await box.unlock(a, b, SECRET); const d = new DatabaseSync(b, { readOnly: true }); assert.ok((d.prepare('SELECT COUNT(*) AS n FROM items').get() as any).n > 0); d.close();
  await t.until(async () => !(await t.call('GET', '/api/safety')).json.files.only.length); const rec = sent.find((s) => /\/files\//.test(s.url))!; fs.writeFileSync(a, rec.body); await box.unlock(a, b, SECRET); assert.equal(fs.readFileSync(b, 'utf8'), 'pretend pdf');
  assert.deepEqual(safety.alerts(), []); answer = 500; await t.call('POST', '/api/safety/send', {}); await t.until(() => safety.alerts().length); assert.match(safety.alerts()[0].title, /didn’t go through/); answer = 200;
});
test('only admins’ devices are told, each problem once', async () => {
  const { reachable } = await import('../server/more.ts'), told: string[] = [], tell = async (title: string) => { told.push(title); return { sent: 1, why: '' }; };
  const [boss, helper] = ['owner = 1', "role = 'member'"].map((w) => t.db.one<{ id: string }>(`SELECT id FROM users WHERE ${w}`)!.id);
  for (const [e, id] of [['https://push.test/boss', boss], ['https://push.test/helper', helper]]) t.db.run('INSERT INTO push_devices VALUES (?, ?, ?, ?, ?)', e, '{}', 'x', 1, id);
  const now = [{ key: 'disk', title: 'Full', text: 'x' }]; assert.deepEqual(reachable().map((d) => d.endpoint), ['https://push.test/boss']); await safety.warn(now, tell); await safety.warn(now, tell); assert.deepEqual(told, ['Full']); await safety.warn([], tell); await safety.warn(now, tell); assert.equal(told.length, 2, 'said again if it comes back');
});
test('an upload carries on for the same person and file', async () => {
  const data = new Uint8Array(Buffer.from('0123456789')), ask = { name: 'Take.pdf', size: 10, print: 'abc' }, one = (await t.call('POST', '/api/files', ask)).json; await t.call('PUT', `/api/files/${one.id}?offset=0`, data.slice(0, 4));
  const list = (await t.call('GET', '/api/uploads')).json; assert.deepEqual([list[0].id, list[0].received], [one.id, 4]);
  const cookie = await t.member(); assert.equal((await t.call('GET', '/api/uploads', undefined, { cookie })).json.length, 0); assert.notEqual((await t.call('POST', '/api/files', ask, { cookie })).json.id, one.id);
  const again = (await t.call('POST', '/api/files', ask)).json; assert.deepEqual([again.id, again.received], [one.id, 4]); assert.equal((await t.call('PUT', `/api/files/${one.id}?offset=4`, data.slice(4))).json.status, 'ready');
  assert.equal(fs.readFileSync(path.join(t.dir, 'files', one.id, 'original.pdf'), 'utf8'), '0123456789'); assert.notEqual((await t.call('POST', '/api/files', ask)).json.id, one.id, 'a finished one starts afresh');
});
test('deleting everything clears this too', async () => {
  assert.equal((await t.call('POST', '/api/erase', { password: t.PASS })).status, 200);
  assert.deepEqual((await t.call('GET', '/api/activity')).json.map((l: any) => l.what), ['Deleted everything in the studio']); assert.equal((await t.call('GET', '/api/safety')).json.backups.length, 0);
});
