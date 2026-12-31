// Runs the real server against a stand-in for Instagram and a stand-in writer, in a temporary folder.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avni-test-'));
const calls: { method: string; path: string; query: URLSearchParams; body: URLSearchParams; auth: string }[] = [];
let ig: { onPublish: 'ok' | 'drop' | 'refuse'; published: Set<string>; statuses: string[]; shared: { id: string; username: string }[]; scopes: string[]; refuse: string; extra: object[]; followers: number; say: Record<string, [object, number?]> };
const reset = () => { calls.length = 0; ig = { onPublish: 'ok', published: new Set(), statuses: [], shared: [{ id: '77', username: 'damnitavni' }], scopes: ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights', 'instagram_manage_comments'], refuse: '', extra: [], followers: 1632, say: {} }; };
reset();
const stub = http.createServer(async (req, res) => {
  let raw = ''; for await (const b of req) raw += String(b);
  const url = new URL(req.url!, 'http://x'), route = url.pathname.replace('/v27.0', ''), say = (o: unknown, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  calls.push({ method: req.method!, path: route, query: url.searchParams, body: new URLSearchParams(raw), auth: req.headers.authorization ?? '' });
  if (route === '/oauth/access_token') return say({ access_token: 'EAlonglonglonglonglonglonglong', token_type: 'bearer' });
  if (route === '/me/assigned_instagram_accounts') return say({ data: ig.shared });
  if (route === '/debug_token') return say({ data: { is_valid: true, expires_at: 0, scopes: ig.scopes } });
  if (ig.say[`${req.method} ${route}`]) return say(...ig.say[`${req.method} ${route}`]);
  if (route === '/77' && !url.searchParams.get('fields')?.startsWith('mentioned')) return say({ id: '77', username: 'damnitavni', name: 'Avni', biography: 'Songs', followers_count: ig.followers, media_count: 12 });
  if (route === '/77/media' && req.method === 'GET') return say({ data: [...ig.extra, { id: '900', caption: 'Terrace song\nmore', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/abc/', timestamp: '2026-12-20T13:30:00+0000', like_count: 40, comments_count: 1 }] });
  if (ig.refuse && route.endsWith(ig.refuse)) return say({ error: { message: '(#10) App is missing the permission for this', code: 10 } }, 400);
  if (route === '/900/insights') { const m = url.searchParams.get('metric')!; return m.includes(',') ? say({ error: { message: 'metric not supported', code: 100 } }, 400) : m === 'shares' ? say({ error: { message: 'no', code: 100 } }, 400) : say({ data: [{ name: m, values: [{ value: m === 'ig_reels_avg_watch_time' ? 6500 : 120 }] }] }); }
  if (route === '/900/comments') return say({ data: [{ id: '55', text: 'Love this', timestamp: '2026-12-21T10:00:00+0000', username: 'fan' }] });
  if (route === '/55/replies') return say({ id: '56' });
  if (route === '/77/media') return say({ id: 'c1' });
  if (route === '/c1') return say({ status_code: ig.published.has('c1') ? 'PUBLISHED' : ig.statuses.shift() ?? 'FINISHED' });
  if (route === '/77/media_publish') {
    if (ig.onPublish === 'refuse') return say({ error: { message: 'Not allowed. access_token=EAlonglonglonglonglonglonglong', code: 10 } }, 400);
    ig.published.add('c1');
    if (ig.onPublish === 'drop') return void res.destroy();
    return say({ id: '901' });
  }
  if (route === '/901') return say({ permalink: 'https://www.instagram.com/reel/new/' });
  say({ error: { message: `unexpected ${route}`, code: 1 } }, 404);
});

let base = '', cookie = '', mods: any;
const call = async (method: string, url: string, body?: unknown, extra: Record<string, string> = {}) => {
  const res = await fetch(base + url, { method, redirect: 'manual', headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), 'x-avni': '1', ...extra }, body: (body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body)) as BodyInit | undefined });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
};
const until = async <T>(f: () => Promise<T | false | undefined | null> | T | false | undefined | null, ms = 12_000): Promise<T> => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error('Timed out waiting'); await new Promise((r) => setTimeout(r, 40)); } };
let clock = Date.now();
const put = (item: object) => call('POST', '/api/sync', { since: 0, changes: [{ updatedAt: (clock = Math.max(Date.now(), clock + 1)), ...item }] });
const upload = async (file: string, name = path.basename(file)) => {
  const data = fs.readFileSync(file), f = (await call('POST', '/api/files', { name, size: data.length })).json;
  await call('PUT', `/api/files/${f.id}?offset=0`, new Uint8Array(data));
  return until(async () => { const x = (await call('GET', `/api/files/${f.id}`)).json; return x.status !== 'processing' && x; });
};
const project = (id: string, extra: object) => put({ id, kind: 'project', title: id, format: 'Reel', stage: 'Ready for review', caption: 'Hello', ...extra });

const PASS = 'test-pass-1';
let video: any, picture: any;
before(async () => {
  await new Promise<void>((r) => stub.listen(0, '127.0.0.1', r));
  const at = `http://127.0.0.1:${(stub.address() as any).port}`;
  Object.assign(process.env, { NODE_ENV: 'test', ADMIN_EMAILS: 'singer@example.com, helper@example.com', DATA_DIR: dir, PUBLIC_URL: 'https://studio.test', RETRY_MS: '20', META_APP_ID: '1', META_APP_SECRET: 'very-secret', META_CONFIG_ID: '2468', INSTAGRAM_GRAPH_URL: at, INSTAGRAM_TEST_TOKEN: '', MAX_FILE_MB: '20', AI_MONTHLY_BUDGET_USD: '1', GEMINI_API_KEY: '', DEEPGRAM_API_KEY: '', AI_PROVIDER: 'fake', TRANSCRIBE_PROVIDER: 'fake' });
  const provider = await import('../server/ai/provider.ts');
  mods = { provider, app: await import('../server/app.ts'), db: await import('../server/db.ts'), jobs: await import('../server/jobs.ts'), work: await import('../server/work.ts'), pub: await import('../server/publish.ts'), config: await import('../server/config.ts') };
  provider.registerWriter('fake', { name: 'Fake', ready: () => true, estimate: () => 0.01, ask: async (a) => { mods.asked = a; return { json: mods.answer, tokensIn: 100, tokensOut: 50, usd: 0.01 }; } });
  provider.registerListener('fake', { name: 'Fake', ready: () => true, estimate: () => 0.01, hear: async () => ({ model: 'fake', usd: 0.01, words: [{ start: 0.2, end: 0.6, text: 'Hello' }, { start: 0.7, end: 1.1, text: 'terrace.' }, { start: 2, end: 2.5, text: 'Again' }] }) });
  mods.jobs.start();
  await new Promise<void>((r) => mods.app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${mods.app.server.address().port}`;
  (await import('../server/people.ts')).addFirstAdmins();
  const links = fs.readFileSync(path.join(dir, 'invite.txt'), 'utf8').trim().split('\n').map((l) => l.split('invite=')[1]);
  assert.equal(links.length, 2); assert.equal((await call('POST', '/api/join', { invite: 'wrong', name: 'X', password: PASS })).status, 403);
  assert.deepEqual((await call('POST', '/api/invite', { invite: links[0] })).json, { email: 'singer@example.com', name: 'singer', role: 'admin', back: false });
  assert.equal((await call('POST', '/api/join', { invite: links[0], name: 'Singer', password: 'short' })).status, 400);
  const r = await call('POST', '/api/join', { invite: links[0], name: 'Singer', password: PASS });
  cookie = r.headers.get('set-cookie')!.split(';')[0];
  assert.match(r.headers.get('set-cookie')!, /HttpOnly; SameSite=Lax; .*Secure/);
  assert.equal((await call('POST', '/api/join', { invite: links[0], name: 'Again', password: PASS })).status, 403, 'a link works once');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=s=360x640:r=30:d=6', '-f', 'lavfi', '-i', "sine=f=440:d=6,volume='if(between(t,2.2,3.8),0,1)':eval=frame", '-shortest', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-c:a', 'aac', path.join(dir, 'clip.mp4')]);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=400x900', '-frames:v', '1', path.join(dir, 'tall.png')]);
  [video, picture] = await Promise.all([upload(path.join(dir, 'clip.mp4')), upload(path.join(dir, 'tall.png'))]);
}, { timeout: 40_000 });
after(() => { mods.jobs.stop(); mods.app.server.close(); mods.app.server.closeAllConnections(); stub.close(); stub.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); });

test('nothing private is readable without signing in', async () => {
  const keep = cookie; cookie = '';
  for (const [m, u] of [['POST', '/api/sync'], ['GET', '/api/files'], ['GET', `/api/files/${video.id}/original`], ['GET', '/api/export'], ['GET', '/api/results'], ['POST', '/api/ai/hooks'], ['POST', '/api/erase'], ['GET', '/api/instagram']] as const) assert.equal((await call(m, u, m === 'POST' ? {} : undefined)).status, 401, u);
  assert.equal((await call('GET', '/api/kit')).status, 404); assert.equal((await call('GET', '/api/photo')).status, 404); assert.equal((await call('GET', '/api/instagram/picture')).status, 401); assert.equal((await call('GET', '/api/icon/64.png')).headers.get('content-type'), 'image/png'); assert.equal((await call('GET', '/api/icon/9999.png')).status, 404);
  // A photo picked for the icon is used in its place, on every size, and taking it away brings the drawn one back.
  const png = async (name: string) => Buffer.from(await (await fetch(`${base}/api/icon/${name}.png`)).arrayBuffer()), ig = path.join(dir, 'ig'), put = (name: string) => fs.copyFileSync(path.join(import.meta.dirname, '../public/icon-192.png'), path.join(ig, name));
  const drawn = await png('180'); fs.mkdirSync(ig, { recursive: true }); put('icon-photo.jpg'); const after = await png('180'); assert.ok(!after.equals(drawn)); assert.equal(after.readUInt32BE(16), 180); fs.rmSync(path.join(ig, 'icon-photo.jpg')); assert.ok((await png('180')).equals(drawn));
  // The photo of the day: the tab shows it to anyone, the picture itself needs signing in.
  assert.ok((await png('today')).equals(await png('64'))); put('face-1.jpg'); const day = await png('today'); assert.equal(day.readUInt32BE(16), 64); assert.ok(!day.equals(drawn)); assert.equal((await call('GET', '/api/photo/today')).status, 401); fs.rmSync(path.join(ig, 'face-1.jpg'));
  assert.equal((await call('GET', '/m/x/post.mp4/9999999999999/bad.mp4')).status, 404);
  cookie = keep;
});
test('guessing a password gets blocked, and says the same for an unknown email', async () => {
  const from = { 'x-forwarded-for': '9.9.9.9' }, no = [];
  for (let i = 0; i < 8; i++) { const r = await call('POST', '/api/login', { email: i % 2 ? 'singer@example.com' : 'nobody@example.com', password: 'nope' }, from); assert.equal(r.status, 403); no.push(r.json.error); }
  assert.equal(new Set(no).size, 1);
  assert.equal((await call('POST', '/api/login', { email: 'singer@example.com', password: PASS }, from)).status, 429);
  assert.equal((await call('POST', '/api/login', { email: ' Singer@Example.com ', password: PASS })).status, 200);
  assert.equal((await call('POST', '/api/login', { email: 'helper@example.com', password: '' })).status, 403, 'no password set yet');
});
test('a team member gets only what an admin switched on', async () => {
  const boss = cookie, as = async (c: string, f: () => Promise<void>) => { cookie = c; try { await f(); } finally { cookie = boss; } };
  fs.writeFileSync(path.join(dir, 'letter.txt'), 'Only for her');
  await put({ id: 'deal-x', kind: 'deal', brand: 'Secret brand' }); await put({ id: 'idea-x', kind: 'idea', title: 'Shared idea' }); await put({ id: 'con-x', kind: 'contract', title: 'Terms', fileIds: [picture.id] });
  const made = (await call('POST', '/api/team', { name: 'Editor', email: 'Editor@Example.com', role: 'member', access: ['nonsense'] })).json, invite = made.link.split('invite=')[1], id = made.id;
  assert.match(made.link, /^https:\/\/studio\.test\/#invite=/); assert.equal(JSON.stringify(made.people).includes('scrypt') || 'pass' in made.people[0] || 'link' in made.people[0], false, 'no hashes leave the server');
  assert.equal((await call('POST', '/api/team', { name: 'Twice', email: 'editor@example.com' })).status, 409);
  assert.equal((await call('POST', '/api/team', { name: 'Bad', email: 'not an email' })).status, 400);
  const joined = await call('POST', '/api/join', { invite, name: 'Ed', password: 'editor-pass' }), ed = joined.headers.get('set-cookie')!.split(';')[0];
  assert.equal(joined.json.me.role, 'member'); assert.deepEqual(joined.json.me.access, []);
  const kinds = async (since = 0) => new Set((await call('POST', '/api/sync', { since, changes: [] })).json.items.map((x: any) => x.kind));
  await as(ed, async () => {
    const got = (await call('POST', '/api/sync', { since: 0, changes: [{ id: 'deal-x', kind: 'deal', brand: 'Changed', updatedAt: Date.now() + 5000 }, { id: 'idea-ed', kind: 'idea', title: 'From the editor', updatedAt: Date.now() }] })).json;
    assert.equal(JSON.stringify(got).includes('Secret brand'), false); assert.equal(got.letter, ''); assert.ok(got.items.some((x: any) => x.id === 'idea-x') && got.items.some((x: any) => x.id === 'idea-ed'));
    for (const [m, u] of [['GET', '/api/team'], ['POST', '/api/team'], ['POST', `/api/team/${id}`], ['POST', `/api/team/${id}/link`], ['DELETE', `/api/team/${id}`], ['GET', '/api/comments'], ['GET', '/api/instagram/messages'], ['GET', '/api/instagram/mentions'], ['POST', '/api/instagram/messages/1'], ['POST', '/api/comments/1/reply'], ['POST', '/api/publish/x'], ['DELETE', '/api/publish/x'], ['GET', '/api/export'], ['POST', '/api/erase'], ['POST', '/api/limits'], ['POST', '/api/instagram/connect'], ['POST', '/api/instagram/disconnect'], ['GET', '/api/agents'], ['POST', '/api/chat'], ['GET', '/api/calendar'], ['GET', '/api/reminders'], ['POST', '/api/ai/contract'], ['POST', '/api/ai/dealreply'], ['GET', `/api/files/${picture.id}/original`]] as const)
      assert.equal((await call(m, u, m === 'POST' ? { role: 'admin' } : undefined)).status, 403, `${m} ${u}`);
    assert.equal((await call('GET', '/api/files')).json.files.some((f: any) => f.id === picture.id), false, 'contract pages are not listed');
    assert.equal((await call('GET', '/api/instagram/overview')).status, 200);
  });
  assert.equal((await call('POST', '/api/sync', { since: 0, changes: [] })).json.items.find((x: any) => x.id === 'deal-x').brand, 'Secret brand');
  assert.equal((await call('POST', '/api/sync', { since: 0, changes: [] })).json.letter, 'Only for her');
  // Both admins can read the letter. A team member never gets it.
  assert.equal((await call('POST', `/api/team/${id}`, { role: 'admin' })).status, 200); await as(ed, async () => assert.equal((await call('POST', '/api/sync', { since: 0, changes: [] })).json.letter, 'Only for her'));
  assert.equal((await call('POST', `/api/team/${id}`, { role: 'member' })).status, 200); await as(ed, async () => assert.equal((await call('POST', '/api/sync', { since: 0, changes: [] })).json.letter, ''));
  // The tutorial is the same: admins only, sent in pieces so a phone can play it, and nothing is said when there is no file.
  assert.equal((await call('GET', '/api/tutorial')).json.ready, false); assert.equal((await call('GET', '/api/tutorial/video')).status, 404);
  fs.writeFileSync(path.join(dir, 'tutorial.mp4'), 'made-up video'); assert.equal((await call('GET', '/api/tutorial')).json.ready, true);
  const piece = await call('GET', '/api/tutorial/video', undefined, { range: 'bytes=0-6' }); assert.equal(piece.status, 206); assert.equal(piece.headers.get('content-range'), 'bytes 0-6/13');
  await as(ed, async () => { for (const u of ['/api/tutorial', '/api/tutorial/video']) assert.equal((await call('GET', u)).status, 403); }); await as('', async () => assert.equal((await call('GET', '/api/tutorial/video')).status, 401));
  fs.rmSync(path.join(dir, 'tutorial.mp4'));
  assert.equal((await call('POST', `/api/team/${id}`, { access: ['money'] })).status, 200);
  await as(ed, async () => { assert.ok((await kinds()).has('deal'), 'counts at once'); assert.equal((await call('GET', '/api/comments')).status, 403); });
  // A forgotten password: the old one works until the link is used, then every device is signed out.
  const again = (await call('POST', `/api/team/${id}/link`, {})).json.link.split('invite=')[1];
  await as(ed, async () => assert.equal((await call('POST', '/api/sync', { since: 0, changes: [] })).status, 200));
  const back = await call('POST', '/api/join', { invite: again, name: 'Ed', password: 'editor-pass-2' });
  await as(ed, async () => assert.equal((await call('GET', '/api/files')).status, 401));
  assert.equal((await call('DELETE', `/api/team/${id}`)).status, 200);
  await as(back.headers.get('set-cookie')!.split(';')[0], async () => assert.equal((await call('GET', '/api/files')).status, 401, 'removed means signed out'));
  assert.equal((await call('POST', '/api/login', { email: 'editor@example.com', password: 'editor-pass-2' })).status, 403);
  // Nobody can lock the studio: not yourself, and not its owner.
  const me = (await call('GET', '/api/me')).json.me; assert.equal(me.owner, true);
  assert.equal((await call('DELETE', `/api/team/${me.id}`)).status, 403); assert.equal((await call('POST', `/api/team/${me.id}`, { role: 'member' })).status, 403);
  (await import('../server/people.ts')).addFirstAdmins(); assert.equal((await call('GET', '/api/team')).json.people.length, 2, 'a restart adds nobody twice'); assert.ok(fs.existsSync(path.join(dir, 'invite.txt')), 'an unused link survives a restart');
  for (const x of ['deal-x', 'idea-x', 'idea-ed', 'con-x']) await put({ id: x, kind: x.startsWith('deal') ? 'deal' : x.startsWith('con') ? 'contract' : 'idea', deleted: true });
  fs.rmSync(path.join(dir, 'letter.txt'));
});
test('changing a password signs out other devices', async () => {
  const other = (await call('POST', '/api/login', { email: 'singer@example.com', password: PASS })).headers.get('set-cookie')!.split(';')[0];
  assert.equal((await call('POST', '/api/password', { current: 'wrong', next: 'another-pass' })).status, 403);
  const r = await call('POST', '/api/password', { current: PASS, next: PASS }), old = cookie; cookie = other;
  assert.equal((await call('GET', '/api/files')).status, 401); cookie = old; cookie = r.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await call('GET', '/api/files')).status, 200);
});
test('sync keeps the newest edit, fills defaults and refuses bad records without losing the good ones', async () => {
  const r = (await call('POST', '/api/sync', { since: 0, changes: [{ id: 's1', kind: 'idea', title: 'New', updatedAt: 2000 }, { id: 'bad', kind: 'idea', title: 5, updatedAt: 1 }, { id: 'x', kind: 'nope', updatedAt: 1 }] })).json;
  assert.deepEqual(r.refused.map((x: any) => x.id), ['bad', 'x']);
  assert.equal(r.items.find((x: any) => x.id === 's1').status, 'New');
  const old = (await call('POST', '/api/sync', { since: r.seq, changes: [{ id: 's1', kind: 'idea', title: 'Old', updatedAt: 1000 }] })).json;
  assert.equal(old.items.find((x: any) => x.id === 's1').title, 'New');
});
test('numbers are read from a screenshot, checked, and give way to newer ones from Instagram', async () => {
  const none = { title: '', posted: '', views: '', reach: '', likes: '', comments: '', shares: '', saves: '', follows: '', avgWatch: '' };
  mods.answer = { ...none, title: 'Roof song', posted: '2099-01-01', views: '12.3K', likes: '1,204', saves: 'lots', avgWatch: '0:07' };
  assert.deepEqual((await call('POST', '/api/ai/numbers', { id: picture.id })).json, { title: 'Roof song', posted: '', metrics: { views: '12300', likes: '1204', avgWatch: '7' } });
  assert.ok(mods.asked.file.data.length > 0);
  mods.answer = none; assert.equal((await call('POST', '/api/ai/numbers', { id: picture.id })).status, 422);
  assert.equal((await call('POST', '/api/ai/numbers', { id: video.id })).status, 400); assert.equal((await call('POST', '/api/ai/numbers', {})).status, 400);
  const now = Date.now(), seen = () => mods.work.posts().find((p: any) => p.key === 'shot1');
  mods.db.run('INSERT INTO ig_media (id, data, metrics, fetched) VALUES (?, ?, ?, ?)', 'shot1', JSON.stringify({ id: 'shot1', caption: 'Roof', media_type: 'VIDEO', timestamp: '2026-12-20T13:30:00+0000' }), JSON.stringify({ views: 500, likes: 40 }), now - 5000);
  await put({ id: 'metric-shot1', kind: 'metric', projectId: '', views: '900' });
  assert.deepEqual([seen().metrics.views, seen().metrics.likes, seen().source], [900, 40, 'Entered by you']);
  mods.db.run('UPDATE ig_media SET fetched = ?, metrics = ? WHERE id = ?', Date.now() + 60_000, JSON.stringify({ views: 950 }), 'shot1');
  assert.deepEqual([seen().metrics.views, seen().source], [950, 'Instagram']);
  mods.db.run('DELETE FROM ig_media WHERE id = ?', 'shot1'); await put({ id: 'metric-shot1', kind: 'metric', deleted: true });
});
test('earlier drafts are kept', async () => {
  await put({ id: 'v1', kind: 'project', title: 'Draft', script: 'First words' });
  await put({ id: 'v1', kind: 'project', title: 'Draft', script: 'Second words' });
  const v = (await call('GET', '/api/versions/v1')).json;
  assert.equal(v[0].data.script, 'First words');
});
test('uploads carry on after a break and refuse the wrong kinds', async () => {
  const data = fs.readFileSync(path.join(dir, 'clip.mp4')), half = data.length >> 1, f = (await call('POST', '/api/files', { name: '../../evil.mp4', size: data.length })).json;
  assert.equal(f.name.includes('/'), false);
  await call('PUT', `/api/files/${f.id}?offset=0`, new Uint8Array(data.subarray(0, half)));
  assert.equal((await call('PUT', `/api/files/${f.id}?offset=5`, new Uint8Array(data.subarray(half)))).status, 409);
  const done = (await call('PUT', `/api/files/${f.id}?offset=${half}`, new Uint8Array(data.subarray(half)))).json;
  assert.equal(done.received, data.length);
  assert.equal(Buffer.compare(fs.readFileSync(path.join(dir, 'files', f.id, 'original.mp4')), data), 0);
  assert.equal((await call('POST', '/api/files', { name: 'page.html', size: 10 })).status, 415);
  assert.equal((await call('POST', '/api/files', { name: 'big.mp4', size: 21e6 })).status, 413);
  const part = await call('GET', `/api/files/${video.id}/original`, undefined, { range: 'bytes=0-9' });
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-length'), '10');
});
test('recordings are measured, transcribed, cut and exported', async () => {
  assert.equal(video.info.width, 360); assert.equal(video.info.peaks.length, 600);
  assert.ok(Math.abs(video.info.silences[0].start - 2.2) < 0.2 && Math.abs(video.info.silences[0].end - 3.8) < 0.2, JSON.stringify(video.info.silences));
  const t = await until(async () => { const x = (await call('GET', `/api/files/${video.id}`)).json.transcript; return x?.status === 'done' && x; });
  assert.equal(t.result.text, 'Hello terrace. Again');
  assert.equal((await call('GET', '/api/transcripts?q=TERRACE')).json[0].fileId, video.id);
  await put({ id: `take-${video.id}`, kind: 'take', fileId: video.id, title: 'Take 1', cues: t.result.cues, cuts: [{ id: 'a', start: 0, end: 2, label: '', keep: true }, { id: 'b', start: 2, end: 4, label: 'Pause', keep: false }, { id: 'c', start: 4, end: 5.5, label: '', keep: true }] });
  assert.match((await call('GET', `/api/files/${video.id}/export/edl`)).text, /002 .*00:00:04:00 00:00:05:15 00:00:02:00 00:00:03:15/);
  assert.match((await call('GET', `/api/files/${video.id}/export/cut.srt`)).text, /Hello terrace\./);
  const { job } = (await call('POST', `/api/files/${video.id}/render`, { shape: 'vertical', subtitles: true })).json;
  const j = await until(async () => { const x = (await call('GET', `/api/jobs/${job}`)).json; return ['done', 'failed'].includes(x.status) && x; }, 30_000);
  assert.equal(j.error, '');
  const cut = await until(async () => { const x = (await call('GET', `/api/files/${j.result.fileId}`)).json; return x.status === 'ready' && x; });
  assert.ok(Math.abs(cut.info.duration - 3.5) < 0.15, `cut is ${cut.info.duration}s`);
  assert.deepEqual([cut.info.width, cut.info.height], [1080, 1920]);
});
test('a damaged file is reported, not fatal', async () => {
  const f = path.join(dir, 'broken.mp4'); fs.writeFileSync(f, 'not a video');
  const r = await upload(f);
  assert.equal(r.status, 'broken'); assert.match(r.error, /could not be read/);
});
test('AI answers are checked, counted and stopped at the limit', async () => {
  await put({ id: 'ai1', kind: 'project', title: 'Terrace', script: 'Hello there' });
  mods.answer = { options: ['One'] };
  assert.deepEqual((await call('POST', '/api/ai/hooks', { id: 'ai1' })).json, { options: ['One'] });
  assert.match(mods.asked.system, /has not described her voice yet/);
  await put({ id: 'voice', kind: 'voice', examples: ['Yaar listen'], sound: 'dry' });
  await call('POST', '/api/ai/hooks', { id: 'ai1' });
  assert.match(mods.asked.system, /<example>Yaar listen/);
  mods.answer = { nonsense: true };
  const bad = await call('POST', '/api/ai/hooks', { id: 'ai1' });
  assert.equal(bad.status, 502);
  const u = (await call('GET', '/api/usage')).json;
  assert.ok(u.written >= 0.04 - 1e-9, 'failed answers are counted too'); assert.equal(u.features.some((f: any) => f.feature === 'hooks'), true);
  await call('POST', '/api/limits', { budget: 0.02, transcribeBudget: 5, off: [] });
  mods.answer = { options: ['x'] };
  assert.equal((await call('POST', '/api/ai/hooks', { id: 'ai1' })).status, 402);
  await call('POST', '/api/limits', { budget: 5, transcribeBudget: 5, off: ['hooks'] });
  assert.equal((await call('POST', '/api/ai/hooks', { id: 'ai1' })).status, 403);
  await call('POST', '/api/limits', { budget: 5, transcribeBudget: 5, off: [] });
  assert.equal((await call('POST', '/api/ai/constructor', {})).status, 404);
});

test('connecting to Instagram checks the state and hides the token', async () => {
  assert.equal((await call('POST', '/api/publish/none', { fingerprint: '', when: 'now' })).status, 404);
  const { url } = (await call('POST', '/api/instagram/connect', {})).json, state = new URL(url).searchParams.get('state')!;
  const dialog = new URL(url); assert.equal(dialog.origin + dialog.pathname, 'https://www.facebook.com/dialog/oauth'); assert.deepEqual([dialog.searchParams.get('client_id'), dialog.searchParams.get('config_id'), dialog.searchParams.has('scope')], ['1', '2468', false]);
  assert.equal(new URL(url).searchParams.get('redirect_uri'), 'https://studio.test/api/instagram/callback');
  assert.match((await call('GET', '/api/instagram/callback?code=x&state=forged')).headers.get('location')!, /expired$/);
  assert.match((await call('GET', `/api/instagram/callback?code=x&state=${state}`)).headers.get('location')!, /expired$/, 'a state is spent by any attempt');
  const again = new URL((await call('POST', '/api/instagram/connect', {})).json.url).searchParams.get('state');
  assert.match((await call('GET', `/api/instagram/callback?code=x&state=${again}`)).headers.get('location')!, /connected$/);
  const s = await call('GET', '/api/instagram');
  assert.equal(s.json.account.username, 'damnitavni'); assert.equal(s.json.can.publish, true);
  const swap = calls.find((c) => c.path === '/oauth/access_token')!; assert.deepEqual([swap.query.get('client_secret'), swap.query.get('redirect_uri')], ['very-secret', 'https://studio.test/api/instagram/callback']);
  assert.equal(calls.some((c) => c.path !== '/debug_token' && [...c.query.values()].some((v) => v.startsWith('EAlong'))), false, 'the token stays out of addresses');
  assert.equal(/EAlong|very-secret/.test(s.text), false);
  assert.equal(mods.db.getSetting('ig_token').includes('EAlong'), false, 'stored encrypted');
  const p = await until(async () => (await call('GET', '/api/results')).json.posts.find((x: any) => x.igMediaId === '900' && x.metrics.views));
  assert.deepEqual([p.title, p.time, p.metrics.avgWatch, p.metrics.shares, p.source], ['Terrace song', '19:00', 6.5, undefined, 'Instagram']);
});
test('replies need her press and go once', async () => {
  const list = (await call('POST', '/api/comments/refresh', {})).json;
  assert.equal(list[0].username, 'fan');
  assert.equal((await call('POST', '/api/comments/55/reply', { message: 'Thank you' })).status, 200);
  assert.equal((await call('POST', '/api/comments/55/reply', { message: 'Thank you' })).status, 409);
});
const approve = async (id: string, when = 'now') => call('POST', `/api/publish/${id}`, { fingerprint: (await call('GET', `/api/publish/${id}`)).json.fingerprint, when });
const attempt = (id: string) => mods.pub.attempts().find((a: any) => a.project_id === id);
const ended = (id: string) => until(() => { const a = attempt(id); return ['published', 'failed'].includes(a?.state) && a; });
test('an approved reel is posted once, even if approved twice at the same moment', async () => {
  reset(); ig.statuses = ['IN_PROGRESS', 'IN_PROGRESS'];
  await project('p1', { finalIds: [video.id] });
  const rs = await Promise.all([approve('p1'), approve('p1'), approve('p1')]);
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409, 409]);
  assert.equal((await ended('p1')).state, 'published');
  assert.equal(calls.filter((c) => c.path === '/77/media_publish').length, 1);
  const made = calls.find((c) => c.path === '/77/media' && c.method === 'POST')!;
  assert.equal(made.body.get('media_type'), 'REELS'); assert.equal(made.body.has('access_token'), false); assert.match(made.auth, /^Bearer EAlong/);
  const link = new URL(made.body.get('video_url')!), keep = cookie; cookie = '';
  assert.equal((await call('GET', link.pathname)).status, 200, 'Instagram can fetch the file');
  assert.equal((await call('GET', link.pathname.replace('post.mp4', 'original.mp4'))).status, 404);
  cookie = keep;
  assert.equal((await approve('p1')).status, 409);
  await until(() => mods.db.getItem('project', 'p1').url);
  assert.equal(mods.db.getItem('project', 'p1').stage, 'Published');
});
test('no answer from Instagram never leads to a second post', async () => {
  reset(); ig.onPublish = 'drop';
  await project('p2', { finalIds: [video.id] });
  assert.equal((await approve('p2')).status, 200);
  assert.equal((await ended('p2')).state, 'published');
  assert.equal(calls.filter((c) => c.path === '/77/media_publish').length, 1);
});
test('a post changed after approval is not sent', async () => {
  reset();
  await project('p3', { finalIds: [video.id], date: '2099-01-01', time: '10:00' });
  assert.equal((await approve('p3', 'scheduled')).status, 200);
  assert.equal(attempt('p3').run_at, Date.parse('2099-01-01T04:30:00Z'), 'times are hers, not the server’s');
  await project('p3', { finalIds: [video.id], caption: 'Different', date: '2099-01-01', time: '10:00', stage: 'Scheduled' });
  mods.db.run("UPDATE jobs SET run_at = 0 WHERE type = 'publish' AND subject = ?", attempt('p3').id);
  assert.match((await ended('p3')).error, /changed after you approved/);
  assert.equal(calls.length, 0);
  const stale = (await call('GET', '/api/publish/p3')).json.fingerprint;
  await project('p3', { finalIds: [video.id], caption: 'Again' });
  assert.equal((await call('POST', '/api/publish/p3', { fingerprint: stale, when: 'now' })).status, 409);
});
test('a refusal is logged in plain words without the token, and can be retried', async () => {
  reset(); ig.onPublish = 'refuse';
  await project('p4', { finalIds: [video.id] });
  await approve('p4');
  const a = await ended('p4');
  assert.match(a.error, /Not allowed/); assert.equal(JSON.stringify(a).includes('EAlong'), false);
  ig.onPublish = 'ok';
  assert.equal((await approve('p4')).status, 200);
  await until(() => attempt('p4')?.state === 'published' || mods.pub.live('p4')?.state === 'published');
});
test('posts Instagram would refuse are stopped early, and photos are fitted', async () => {
  reset();
  await project('p5', { finalIds: [picture.id] });
  assert.match((await call('GET', '/api/publish/p5')).json.problems[0], /needs a video/);
  await project('p5', { finalIds: [picture.id], format: 'Photo', sample: true });
  assert.equal((await approve('p5')).status, 400, 'samples never go out');
  await project('p5', { finalIds: [picture.id], format: 'Photo', sample: false });
  await approve('p5'); assert.equal((await ended('p5')).state, 'published');
  const size = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(dir, 'files', picture.id, 'post.jpg')]).toString().trim().split(',').map(Number);
  assert.ok(size[0] / size[1] >= 0.795 && size[0] / size[1] <= 1.91, String(size));
});
test('a scheduled post can be withdrawn', async () => {
  await project('p6', { finalIds: [video.id], date: '2099-01-01', time: '10:00' });
  await approve('p6', 'scheduled');
  assert.equal((await call('DELETE', '/api/publish/p6', undefined, { 'x-avni': '' })).status, 400);
  assert.equal((await call('DELETE', '/api/publish/p6')).status, 200);
  assert.equal(attempt('p6').state, 'cancelled');
});
test('the memo rests on counted facts', async () => {
  mods.answer = { hypotheses: [{ text: 'Maybe evenings help', because: [1, 999] }, { text: 'No basis', because: [999] }], experiments: [{ title: 'Try', change: 'x', measure: 'views', why: 'y' }] };
  const now = mods.config.dayIn();
  await project('m1', { stage: 'Published', publishedOn: now }); await put({ id: 'metric-m1', kind: 'metric', projectId: 'm1', date: now, views: '1,234' });
  const { job } = (await call('POST', '/api/memo', {})).json;
  const j = await until(async () => { const x = (await call('GET', `/api/jobs/${job}`)).json; return ['done', 'failed'].includes(x.status) && x; });
  const memo = mods.db.getItem('memo', j.result.id);
  assert.ok(memo.facts.some((f: string) => f.includes('1,234')));
  assert.deepEqual(memo.hypotheses, [{ text: 'Maybe evenings help', because: [1] }]);
});
test('agents only suggest, point at real things, and leave approved posts alone', async () => {
  const blank = { why: 'Because', ref: '', date: '', shootDate: '', format: 'Reel', pillar: '', hook: '', shots: [], text: '', measure: 'views' };
  const work = async (id: string) => { const { job } = (await call('POST', `/api/agents/${id}/run`, {})).json; return until(async () => { const x = (await call('GET', `/api/jobs/${job}`)).json; return ['done', 'failed'].includes(x.status) && x; }); };
  const offers = (agent: string) => mods.db.allItems('suggestion').filter((s: any) => s.agent === agent && s.state === 'waiting');
  await put({ id: 'ag-sample', kind: 'project', title: 'Pretend sample post', stage: 'Planning', sample: true });
  await put({ id: 'ag-live', kind: 'project', title: 'Already approved', stage: 'Scheduled', date: '2099-01-01' });
  await put({ id: 'ag1', kind: 'project', title: 'Fresh terrace post', stage: 'Planning' });
  mods.answer = { note: 'Start here.', suggestions: [
    { ...blank, why: 'P1 is free on 2099-02-02.', action: 'schedule', title: 'x', ref: 'P1', date: '2099-02-02' }, { ...blank, action: 'schedule', title: 'x', ref: 'P999', date: '2099-02-02' }, { ...blank, action: 'schedule', title: 'x', ref: 'P1', date: '2001-01-01' },
    { ...blank, action: 'todo', title: 'Charge the mic', date: 'soon' }, { ...blank, action: 'todo', title: ' ' }] };
  assert.deepEqual((await work('planner')).result, { made: 2, note: 'Start here.' });
  assert.match(mods.asked.prompt, /P1: “Fresh terrace post”/); assert.equal(/Pretend sample post|P\d+: “Already approved”/.test(mods.asked.prompt), false);
  assert.equal(mods.db.getItem('project', 'ag1').date, '', 'nothing changes until she accepts');
  const [todo, move] = ['todo', 'schedule'].map((a) => offers('planner').find((s: any) => s.action === a));
  assert.deepEqual([move.ref, move.date, todo.date], ['ag1', '2099-02-02', '']); assert.equal(move.why, '“Fresh terrace post” is free on 2 February.');
  await put({ ...todo, state: 'dismissed' });
  await work('planner');
  assert.match(mods.asked.prompt, /said no to these.*Charge the mic/); assert.equal(offers('planner').length, 2, 'unanswered suggestions are replaced, not piled up');
  mods.asked = null;
  assert.match((await work('brands')).result.note, /on track/); assert.equal(mods.asked, null, 'no AI is used when nothing is due');
  await put({ id: 'ag-deal', kind: 'deal', brand: 'Kohl Co', stage: 'Delivered', email: 'secret@kohl.example', payments: [{ id: 'p', label: 'Final', amount: '4000', due: '2020-01-01' }] });
  mods.answer = { note: 'One late.', suggestions: [{ ...blank, action: 'message', title: '', ref: 'D1', text: 'Hi, about the payment' }] };
  assert.equal((await work('brands')).result.made, 1); assert.match(mods.asked.prompt, /Final of ₹4000 is \d+ days late/); assert.equal(mods.asked.prompt.includes('secret@'), false);
  assert.equal((await call('POST', '/api/agents/constructor/run', {})).status, 404);
});
test('reports only keep points backed by her own numbers', async () => {
  const work = async (id: string) => { const { job } = (await call('POST', `/api/agents/${id}/run`, {})).json; return until(async () => { const x = (await call('GET', `/api/jobs/${job}`)).json; return ['done', 'failed'].includes(x.status) && x; }); };
  const ago = (n: number) => mods.config.dayIn(Date.now() - n * 864e5), latest = (agent: string) => mods.db.allItems('report').find((r: any) => r.agent === agent);
  mods.asked = null; assert.match((await work('working')).result.note, /at least five posts/); assert.equal(mods.asked, null, 'no AI without enough posts');
  for (const [i, v] of [100, 110, 120, 900, 10].entries()) { await put({ id: `rp${i}`, kind: 'project', title: `Seen ${i}`, stage: 'Published', publishedOn: ago(5 + i) }); await put({ id: `metric-rp${i}`, kind: 'metric', projectId: `rp${i}`, views: String(v) }); }
  await put({ id: 'rp-sample', kind: 'project', title: 'Pretend hit', stage: 'Published', publishedOn: ago(6), sample: true }); await put({ id: 'metric-rp-sample', kind: 'metric', projectId: 'rp-sample', views: '99999', sample: true });
  mods.answer = { note: 'x', points: [] }; assert.match((await work('working')).result.note, /back up with evidence/);
  const label = (t: string) => new RegExp(`(F\\d+): “${t}”`).exec(mods.asked.prompt)![1], hit = label('Seen 3'), low = label('Seen 4');
  mods.answer = { note: `Seen 3 did best (${hit}).`, points: [
    { section: 'working', text: `The big one may show what people like (${hit}).`, because: [hit, 'F99'] }, { section: 'working', text: 'Upside down', because: [low] }, { section: 'not_working', text: 'Made up', because: ['F77'] }, { section: 'unsure', text: 'No evidence', because: [] }] };
  assert.equal((await work('working')).result.made, 1);
  const r = latest('working'); assert.equal(r.note, 'Seen 3 did best.');
  assert.deepEqual(r.sections.map((x: any) => x.items.length), [1, 0, 0]); assert.equal(r.sections[0].items[0].text, 'The big one may show what people like.');
  assert.match(r.sections[0].items[0].because.join(), /“Seen 3”.*900 views/); assert.equal(mods.asked.prompt.includes('Pretend hit'), false);
  await work('working'); assert.equal(mods.db.allItems('report').filter((x: any) => x.agent === 'working').length, 1, 'one report a day');
  mods.answer = { note: 'Go.', points: [{ section: 'do', text: 'Film another', because: [hit] }, { section: 'dont', text: 'Leave dates to slip', because: ['H1'] }] };
  assert.equal((await work('dos')).result.made, 2); assert.deepEqual(latest('dos').sections.map((x: any) => x.items.length), [1, 1]);
});
test('feedback reads comments without names, and says when there are too few', async () => {
  const work = async () => { const { job } = (await call('POST', '/api/agents/feedback/run', {})).json; return until(async () => { const x = (await call('GET', `/api/jobs/${job}`)).json; return ['done', 'failed'].includes(x.status) && x; }); };
  const had = ['ig_token', 'ig_account'].map((k) => [k, mods.db.getSetting(k)] as const);
  for (const k of ['ig_token', 'ig_account']) mods.db.delSetting(k);
  mods.asked = null; assert.match((await work()).result.note, /Connect Instagram first/);
  const { seal } = mods.config, { SCOPES } = await import('../server/instagram.ts');
  mods.db.setSetting('ig_token', seal('EAfeedbackfeedbackfeedback')); mods.db.setSetting('ig_account', JSON.stringify({ userId: '77', username: 'damnitavni', followers: null, permissions: Object.values(SCOPES), denied: [], expires: 0, followersAt: 0 }));
  mods.db.run('DELETE FROM ig_comments');
  assert.match((await work()).result.note, /fewer than five/); assert.equal(mods.asked, null);
  for (let i = 0; i < 6; i++) mods.db.run('INSERT INTO ig_comments (id, media_id, data, replied, fetched) VALUES (?, ?, ?, 0, 0)', `fb${i}`, '999', JSON.stringify({ id: `fb${i}`, text: `Sound is low ${i}`, username: `viewer_${i}`, timestamp: `2026-12-2${i}T10:00:00+0000` }));
  mods.answer = { note: 'Sound.', points: [{ section: 'poor', text: 'Some people find the sound low.', because: ['C1', 'C2'] }] };
  assert.equal((await work()).result.made, 1); assert.equal(mods.asked.prompt.includes('viewer_'), false); assert.match(mods.asked.prompt, /C1: “Sound is low 5”/);
  mods.db.run("DELETE FROM ig_comments WHERE id LIKE 'fb%'"); for (const [k, v] of had) v === null || v === undefined ? mods.db.delSetting(k) : mods.db.setSetting(k, v);
});
test('agents run by themselves only when switched on', async () => {
  const { runDue } = await import('../server/agents.ts'), count = () => mods.db.one("SELECT COUNT(*) AS n FROM jobs WHERE type = 'agent' AND subject = 'planner'").n, before = count();
  runDue(1); assert.equal(count(), before);
  assert.equal((await call('POST', '/api/agents/planner', { on: true })).json.find((a: any) => a.id === 'planner').on, true);
  runDue(2); assert.equal(count(), before); runDue(1); assert.equal(count(), before + 1);
  await call('POST', '/api/agents/planner', { on: false }); await until(() => mods.jobs.latest('agent', 'planner').status !== 'queued' && mods.jobs.latest('agent', 'planner').status !== 'running');
});
test('Ask looks things up before answering', async () => {
  mods.answer = { lookups: [{ what: 'projects', query: 'terrace' }], reply: 'Film it on Sunday.', suggestions: [] };
  const r = await call('POST', '/api/chat', { messages: [{ by: 'her', text: 'What about the terrace one?' }] });
  assert.equal(r.status, 200); assert.deepEqual(r.json, { reply: 'Film it on Sunday.', suggestions: [], looked: ['projects'] });
  assert.match(mods.asked.prompt, /projects for “terrace”:[\s\S]*Fresh terrace post/);
  assert.equal((await call('POST', '/api/chat', { messages: [] })).status, 400);
});
test('a job cut off by a restart is picked up again', async () => {
  const id = mods.jobs.enqueue('nothing', 'x', {}, Date.now() + 1e9);
  mods.db.run("UPDATE jobs SET status = 'running' WHERE id = ?", id);
  mods.jobs.stop(); mods.jobs.start();
  await until(() => mods.jobs.getJob(id).status === 'failed'); // no handler, so it ran
});
test('a test token from the dashboard connects without a web address, once', async () => {
  const ig2 = await import('../server/instagram.ts'); reset();
  mods.db.setSetting('ig_owner', 'someone-else');
  mods.config.IG.testToken = 'EAtesttesttesttesttesttest';
  assert.equal(await ig2.useTestToken(), true);
  const s = await call('GET', '/api/instagram');
  assert.equal(s.json.account.username, 'damnitavni'); assert.equal(s.text.includes('EAtest'), false); assert.equal(mods.db.getSetting('ig_token').includes('EAtest'), false);
  assert.equal(calls.find((c) => c.path === '/me/assigned_instagram_accounts')!.auth, 'Bearer EAtesttesttesttesttesttest');
  await until(() => mods.jobs.latest('ig-import', 'instagram')?.status === 'done');
  assert.equal(mods.db.one('SELECT COUNT(*) AS n FROM ig_media').n, 1, 'another account’s posts are cleared first');
  await call('POST', '/api/instagram/disconnect', {});
  assert.equal(await ig2.useTestToken(), false, 'disconnecting sticks');
});
test('a token that shares no account, or several, is not used', async () => {
  const ig2 = await import('../server/instagram.ts'); reset(); mods.db.delSetting('ig_owner');
  for (const [shared, says] of [[[], /creator or business/], [[{ id: '77', username: 'a' }, { id: '78', username: 'b' }], /just one/]] as const) {
    ig.shared = [...shared]; mods.config.IG.testToken = `EAtesttesttesttesttest${shared.length}`;
    assert.equal(await ig2.useTestToken(), false);
    const s = (await call('GET', '/api/instagram')).json; assert.equal(s.connected, false); assert.match(s.problem, says); assert.equal(mods.db.getSetting('ig_token') ?? null, null);
  }
});
test('with only a token, permissions are learned from what Meta refuses', async () => {
  const ig2 = await import('../server/instagram.ts'), secret = mods.config.IG.secret; reset(); mods.config.IG.secret = ''; ig.refuse = '/insights'; mods.config.IG.testToken = 'EAtesttesttesttesttestlearn';
  assert.equal(await ig2.useTestToken(), true);
  let s = (await call('GET', '/api/instagram')).json; assert.deepEqual([s.account.checked, s.can.insights, s.can.comments, s.problem], [false, true, true, '']);
  assert.equal(calls.some((c) => c.path === '/debug_token'), false);
  await until(() => mods.jobs.latest('ig-import', 'instagram')?.status === 'done' && !ig2.status().can.insights);
  assert.equal(mods.db.one('SELECT COUNT(*) AS n FROM ig_media').n, 1, 'posts still come in');
  ig.refuse = '/comments'; assert.equal((await call('POST', '/api/comments/refresh', {})).status, 409);
  s = (await call('GET', '/api/instagram')).json; assert.equal(s.can.comments, false);
  // Once the app can ask Meta, the real list replaces the guesses.
  mods.config.IG.secret = secret; ig.refuse = ''; ig.scopes = ['instagram_basic', 'instagram_manage_comments'];
  await call('POST', '/api/instagram/import', {}); await until(async () => ig2.status().account?.checked && mods.jobs.latest('ig-import', 'instagram')?.status === 'done');
  s = (await call('GET', '/api/instagram')).json; assert.deepEqual([s.can.comments, s.can.insights, s.can.publish], [true, false, false]);
  assert.match(mods.config.plain(new Error('bad token EAtesttesttesttesttestlearn input_token=abc')), /bad token … input_token=…/);
  await call('POST', '/api/instagram/disconnect', {});
});
const insight = (q: URLSearchParams, refuse: string[] = []) => { const names = q.get('metric')!.split(','); return refuse.some((x) => names.includes(x)) ? null : names.map((name) => ({ name, total_value: { value: 100 } })); };
const online = async (scopes: string[]) => { const ig2 = await import('../server/instagram.ts'); reset(); ig.scopes = scopes; mods.db.run("DELETE FROM jobs WHERE type LIKE 'ig-%'"); mods.config.IG.testToken = `EAtest${Math.random().toString(36).slice(2)}aaaaaaaaaaaaaaaa`; assert.equal(await ig2.useTestToken(), true); await until(() => ['ig-import', 'ig-account'].every((t) => ['done', 'failed'].includes(mods.jobs.latest(t, 'instagram')?.status))); return ig2; };
const ALL = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights', 'instagram_manage_comments', 'instagram_manage_messages'];
test('account numbers show what Instagram sent and nothing it did not', async () => {
  const social = await import('../server/social.ts');
  await online(ALL);
  let o = (await call('GET', '/api/instagram/overview')).json;
  assert.deepEqual([o.profile.name, o.profile.followers, o.profile.following, o.profile.posts], ['Avni', 1632, null, 12]);
  assert.deepEqual([o.stats?.now ?? {}, o.stats?.audience ?? {}], [{}, {}], 'a refused number is missing, not zero');
  assert.equal(o.growth.length, 1);
  // One unsupported number must not hide the others.
  const at = `GET /77/insights`; ig.say = {}; const old = stub.listeners('request')[0] as any;
  stub.removeAllListeners('request'); stub.on('request', (req, res) => { const u = new URL(req.url!, 'http://x'); if (`${req.method} ${u.pathname.replace('/v27.0', '')}` !== at) return old(req, res); calls.push({ method: 'GET', path: '/77/insights', query: u.searchParams, body: new URLSearchParams(), auth: '' });
    const m = u.searchParams.get('metric')!, by = u.searchParams.get('breakdown'), data = by ? (by === 'city' ? [] : [{ name: m, total_value: { breakdowns: [{ results: [{ dimension_values: ['25-34'], value: 41.5 }, { dimension_values: ['18-24'], value: 30 }] }] } }]) : u.searchParams.get('metric_type') === 'time_series' ? [{ name: m, values: [{ value: 7, end_time: '2026-12-24T08:00:00+0000' }, { value: 9, end_time: '2026-12-25T08:00:00+0000' }] }] : insight(u.searchParams, ['profile_views']);
    res.writeHead(data ? 200 : 400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data ? { data } : { error: { message: 'metric not supported', code: 100 } })); });
  try {
    mods.jobs.enqueue('ig-account', 'instagram'); await until(async () => (await call('GET', '/api/instagram/overview')).json.stats?.now.views === 100);
    o = (await call('GET', '/api/instagram/overview')).json;
    assert.equal(o.stats.now.profile_views, undefined); assert.equal(o.stats.now.saves, 100);
    assert.deepEqual(o.stats.reach.map((x: any) => [x.day, x.value]), [['2026-12-23', 7], ['2026-12-24', 9]]);
    assert.deepEqual(o.stats.audience.age.map((x: any) => x.name), ['18-24', '25-34']); assert.equal(o.stats.audience.city, undefined);
    const facts = social.accountFacts().join(' '); assert.match(facts, /100 accounts reached, against 100/); assert.match(facts, /New followers.*16/); assert.doesNotMatch(facts, /profile visits/);
    // Under 100 followers there is no audience, and the app does not even ask.
    ig.followers = 40; calls.length = 0; const was = o.stats.at; mods.jobs.enqueue('ig-account', 'instagram'); await until(async () => (await call('GET', '/api/instagram/overview')).json.stats.at > was);
    o = (await call('GET', '/api/instagram/overview')).json; assert.deepEqual([o.stats.audience, o.stats.gained], [{}, []]); assert.equal(calls.some((c) => /demographics|follows_and|online/.test(c.query.get('metric') ?? '')), false);
  } finally { stub.removeAllListeners('request'); stub.on('request', old); }
});
test('daily numbers, who watches, active hours and stories are kept as Instagram sent them', async () => {
  await online(ALL); mods.db.run('DELETE FROM ig_daily'); mods.db.run('DELETE FROM ig_stories'); calls.length = 0;
  const old = stub.listeners('request')[0] as any, cut = (name: string, rows: [string[], number][]) => ({ data: [{ name, total_value: { breakdowns: [{ results: rows.map(([dimension_values, value]) => ({ dimension_values, value })) }] } }] });
  stub.removeAllListeners('request'); stub.on('request', (req, res) => { const u = new URL(req.url!, 'http://x'), at = u.pathname.replace('/v27.0', ''), q = u.searchParams, m = q.get('metric') ?? '', by = q.get('breakdown');
    const say = (o: unknown, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }, no = () => say({ error: { message: 'metric not supported', code: 100 } }, 400);
    if (at === '/77/stories') return say({ data: [{ id: '8001', media_type: 'VIDEO', permalink: 'https://www.instagram.com/stories/x/', timestamp: new Date(Date.now() - 36e5).toISOString().replace(/\.\d+Z/, '+0000') }] });
    if (at === '/8001/insights') return m === 'navigation' ? say(cut(m, [[['TAP_EXIT'], 3]])) : say({ data: [{ name: 'views', values: [{ value: 21 }] }] });
    if (at !== '/77/insights') return old(req, res);
    calls.push({ method: 'GET', path: at, query: q, body: new URLSearchParams(), auth: '' });
    if (m === 'online_followers') return say({ data: [{ values: [3, 2, 1].map((d) => ({ value: Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, h === 6 ? 500 : 100])), end_time: new Date(Math.floor(Date.now() / 864e5 - d) * 864e5 + 8 * 36e5).toISOString().replace('.000Z', '+0000') })) }] });
    if (by === 'follow_type') return m === 'follows_and_unfollows' ? say(cut(m, [[['FOLLOWER'], 12], [['NON_FOLLOWER'], 5]])) : say(cut(m, [[['FOLLOWER'], 30], [['NON_FOLLOWER'], 70]]));
    if (by === 'media_product_type') return m === 'views' ? say(cut(m, [[['REEL'], 80], [['STORY'], 20]])) : no();
    if (by === 'age,gender') return say(cut(m, [[['18-24', 'F'], 40]]));
    if (by || q.get('metric_type') === 'time_series') return no();
    return m.split(',').includes('replies') ? no() : say({ data: m.split(',').map((name) => ({ name, total_value: { value: name === 'views' ? 9 : 1 } })) }); });
  try {
    for (const j of ['ig-account', 'ig-days', 'ig-watch']) mods.jobs.enqueue(j, 'instagram');
    await until(async () => { const x = (await call('GET', '/api/instagram/overview')).json; return x.daily.length === 90 && x.stats?.online && x.stories[0]?.metrics.tap_exit !== undefined; });
    await until(() => mods.jobs.latest('ig-days', 'instagram').status === 'done');
    const o = (await call('GET', '/api/instagram/overview')).json, last = o.daily.at(-1);
    assert.deepEqual([last.views, last.likes, 'replies' in last, 'reach' in last], [9, 1, false, false], 'a number Instagram refused is left out, and the rest still arrive');
    assert.equal(new Set(o.daily.map((d: any) => d.day)).size, 90);
    assert.deepEqual(o.stats.by.viewsWho, [{ name: 'NON_FOLLOWER', value: 70 }, { name: 'FOLLOWER', value: 30 }]); assert.deepEqual(o.stats.by.actsFormat, []);
    assert.deepEqual(o.stats.moved, { followed: 12, left: 5 }); assert.deepEqual(o.stats.people, [{ age: '18-24', gender: 'F', value: 40 }]); assert.deepEqual(o.stats.engaged, {});
    assert.equal(o.stats.online.days, 3); assert.equal(o.stats.online.hours.filter((x: number) => x === 500).length, 1); assert.equal(o.stats.online.hours.indexOf(500), 19, 'hour 6 of a California day is 7:30 in the evening in India');
    assert.deepEqual([o.stories[0].id, o.stories[0].live, o.stories[0].metrics.views, o.stories[0].metrics.tap_exit], ['8001', true, 21, 3]);
  } finally { stub.removeAllListeners('request'); stub.on('request', old); mods.db.run('DELETE FROM ig_stories'); }
});
test('exchange rates come from a live service, then a second one, then the last good answer', async () => {
  const money = await import('../server/money.ts'), real = globalThis.fetch, asked: string[] = []; let up = [true, true];
  const units = { USD: 1, INR: 90, EUR: 0.9, GBP: 0.75, AED: 3.6725, SGD: 1.3, AUD: 1.5, CAD: 1.4 };
  globalThis.fetch = (async (u: any, o: any) => { const h = new URL(String(u)).hostname; if (!/er-api|frankfurter/.test(h)) return real(u, o); asked.push(h); if (!up[/er-api/.test(h) ? 0 : 1]) throw new Error('down'); return new Response(JSON.stringify(/er-api/.test(h) ? { time_last_update_unix: 1798243200, rates: units } : { date: '2026-12-24', rates: { ...units, INR: 91 } })); }) as any;
  try {
    await money.freshRates(true); let r = money.rates()!; assert.equal(r.inr.USD, 90); assert.equal(Math.round(r.inr.GBP), 120); assert.match(r.source, /er-api/);
    up = [false, true]; await money.freshRates(true); r = money.rates()!; assert.equal(r.inr.USD, 91); assert.match(r.source, /frankfurter/); assert.equal(r.date, '2026-12-24');
    up = [false, false]; await money.freshRates(true); assert.equal(money.rates()!.inr.USD, 91, 'an outage keeps the old rate');
    assert.equal((await call('GET', '/api/usage')).json.rates.inr.USD, 91); assert.ok(asked.length >= 5);
  } finally { globalThis.fetch = real; }
});
test('a reel posted on Instagram comes in by itself', async () => {
  await online(ALL); const { check } = await import('../server/social.ts');
  assert.deepEqual((await call('GET', '/api/instagram/posts')).json.map((m: any) => [m.id, m.type, m.isNew]), [['900', 'Reel', false]], 'posts from before connecting are not called new');
  ig.extra = [{ id: '950', caption: 'Brand new', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/new2/', timestamp: new Date().toISOString().replace(/\.\d+Z/, '+0000'), like_count: 2, comments_count: 0 }];
  check(); await until(() => mods.db.one("SELECT 1 FROM ig_media WHERE id = '950'"));
  const m = (await call('GET', '/api/instagram/posts')).json[0]; assert.deepEqual([m.id, m.isNew, m.metrics.likes, 'views' in m.metrics], ['950', true, 2, false]);
  await until(() => mods.jobs.latest('ig-watch', 'instagram').status === 'done');
  assert.ok((await call('GET', '/api/results')).json.fresh.some((x: any) => x.id === '950'));
  assert.ok((await call('GET', '/api/results')).json.posts.some((x: any) => x.title === 'Brand new'), 'it joins the results the agents read');
  // Meta's limit pauses background checks instead of hammering it.
  ig.say['GET /77/media'] = [{ error: { message: 'Application request limit reached', code: 4 } }, 400]; check(); await until(() => (mods.db.getSetting('ig_rest') ?? 0) > Date.now());
  await until(() => !mods.db.one("SELECT 1 FROM jobs WHERE type LIKE 'ig-%' AND status NOT IN ('done', 'failed')")); calls.length = 0; check(); await new Promise((r) => setTimeout(r, 150)); assert.equal(calls.length, 0);
  assert.equal((await call('POST', '/api/instagram/refresh', {})).status, 429); assert.equal((await call('GET', '/api/instagram/overview')).json.resting, true); mods.db.delSetting('ig_rest');
});
test('comments can be answered once, hidden and deleted, only when she asks', async () => {
  await online(ALL); mods.db.run('DELETE FROM ig_comments');
  const talk = (extra = {}) => ({ data: [{ id: '55', text: 'Love this', timestamp: '2026-12-21T10:00:00+0000', username: 'fan', ...extra }] });
  ig.say['GET /900/comments'] = [talk()]; ig.say['POST /55'] = [{ success: true }]; ig.say['DELETE /55'] = [{ success: true }]; ig.say['POST /900'] = [{ success: true }];
  const wrote = () => calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path} ${c.body}`);
  assert.equal((await call('POST', '/api/comments/refresh', {})).json.length, 1); assert.deepEqual(wrote(), [], 'reading sends nothing');
  await call('POST', '/api/comments/55/hide', { hidden: true }); assert.equal((await call('GET', '/api/comments')).json[0].hidden, true);
  assert.equal((await call('POST', '/api/comments/55/reply', { message: 'Thanks' })).status, 409, 'hidden comments cannot be answered');
  await call('POST', '/api/comments/55/hide', { hidden: false });
  const two = await Promise.all([1, 2].map(() => call('POST', '/api/comments/55/reply', { message: 'Thanks' }))); assert.deepEqual(two.map((x) => x.status).sort(), [200, 409]);
  assert.deepEqual((await call('GET', '/api/comments')).json[0].replies.map((x: any) => x.text), ['Thanks']);
  assert.equal((await call('POST', '/api/instagram/posts/900/comments', { on: false })).status, 200); assert.equal((await call('GET', '/api/instagram/posts')).json.find((m: any) => m.id === '900').commentsOn, false);
  assert.equal((await call('DELETE', '/api/comments/55')).status, 200); assert.equal((await call('GET', '/api/comments')).json.length, 0);
  assert.deepEqual(wrote(), ['POST /55 hide=true', 'POST /55 hide=false', 'POST /55/replies message=Thanks', 'POST /900 comment_enabled=false', 'DELETE /55 ']);
  // No answer from Instagram: say so, and do not mark it done.
  await call('POST', '/api/comments/refresh', {}); ig.say['POST /55/replies'] = [{ error: { message: 'down', code: 2 } }, 503];
  const lost = await call('POST', '/api/comments/55/reply', { message: 'Hi' }); assert.equal(lost.status, 504); assert.match(lost.json.error, /Look on Instagram/); assert.equal((await call('GET', '/api/comments')).json[0].replied, false);
  ig.say['GET /900/comments'] = [{ data: [] }]; await call('POST', '/api/comments/refresh', {}); assert.equal((await call('GET', '/api/comments')).json.length, 0, 'one deleted on Instagram goes here too');
});
test('mentions and messages follow Instagram’s rules', async () => {
  await online(ALL); const now = Date.now(), iso = (h: number) => new Date(now - h * 36e5).toISOString().replace(/\.\d+Z/, '+0000');
  ig.say['GET /77/tags'] = [{ data: [{ id: '700', caption: 'With Avni', username: 'cafe', permalink: 'https://www.instagram.com/p/x/', timestamp: iso(5) }] }];
  ig.say['GET /77/conversations'] = [{ data: [{ id: 'c-new', updated_time: iso(1) }, { id: 'c-old', updated_time: iso(60) }] }];
  const from = (who: string) => ({ from: { id: who, username: who }, to: { data: [{ id: '77', username: 'damnitavni' }] } });
  const other = [{ story: { reply_to: { id: '1', link: '' } }, message: 'So good' }, { story: { mention: { id: '2', link: '' } } }, { attachments: { data: [{ image_data: { url: 'https://x' } }] } }, { is_unsupported: true, reactions: { data: [{ reaction: '😍', users: [] }] } }].map((x, i) => ({ id: `k${i}`, created_time: iso(70 - i), message: '', ...from('p2'), ...x }));
  const chat = (who: string, h: number) => [{ messages: { data: [...(who === 'p2' ? other : []), { id: `m-${who}`, created_time: iso(h), from: { id: who, username: who }, to: { data: [{ id: '77', username: 'damnitavni' }] }, message: 'Hello' }] } }] as [object];
  ig.say['GET /c-new'] = chat('p1', 1); ig.say['GET /c-old'] = chat('p2', 60); ig.say['POST /77/messages'] = [{ message_id: 'm-out' }];
  assert.equal((await call('POST', '/api/instagram/refresh', {})).status, 200); await until(async () => (await call('GET', '/api/instagram/messages')).json.length === 2 && (await call('GET', '/api/instagram/mentions')).json.length === 1);
  const [a, b] = (await call('GET', '/api/instagram/messages')).json; assert.deepEqual([a.username, a.until > now, b.username, b.until], ['p1', true, 'p2', 0]);
  assert.deepEqual(b.messages.map((m: any) => [m.kind, m.text, m.reaction]), [['story', 'So good', ''], ['mention', '', ''], ['photo', '', ''], ['hidden', '', '😍'], ['', 'Hello', '']], 'what is not text says what it is, as far as Instagram tells');
  assert.equal(calls.some((c) => c.method === 'POST' && c.path === '/77/messages'), false);
  assert.equal((await call('POST', '/api/instagram/messages/p2', { message: 'Hi' })).status, 409, 'after 24 hours only the Instagram app may');
  assert.equal((await call('POST', '/api/instagram/messages/p1', { message: 'Hi' })).status, 200);
  assert.deepEqual(JSON.parse(calls.find((c) => c.path === '/77/messages')!.body.get('recipient')!), { id: 'p1' });
  assert.equal((await call('POST', '/api/instagram/mentions/tag-700/reply', { message: 'Hi' })).status, 409);
  // A refusal is shown in Instagram's own words.
  await until(() => mods.jobs.latest('ig-watch', 'instagram').status === 'done'); ig.say['GET /77/tags'] = [{ error: { message: '(#3) Not available for this app', code: 3 } }, 400]; await call('POST', '/api/instagram/refresh', {});
  await until(async () => /Not available for this app/.test((await call('GET', '/api/instagram/overview')).json.notes.mentions));
});
test('notifications count only when Meta signed them', async () => {
  await online(ALL); const crypto = await import('node:crypto'); mods.config.IG.hook = 'pick-a-word';
  const saved = cookie; cookie = '';
  assert.equal((await call('GET', '/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42')).status, 403);
  assert.equal((await call('GET', '/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=pick-a-word&hub.challenge=42')).text, '42');
  const raw = JSON.stringify({ object: 'instagram', entry: [{ id: '77', messaging: [{ sender: { id: 'p9' }, recipient: { id: '77' }, timestamp: Date.now(), message: { mid: 'hook-1', text: 'Namaste' } }], changes: [{ field: 'comments', value: { id: '55', media: { id: '900' } } }, { field: 'mentions', value: { media_id: '800', comment_id: '801' } }] }] });
  const send = (sig: string) => fetch(`${base}/api/instagram/webhook`, { method: 'POST', body: raw, headers: { 'x-hub-signature-256': sig } }), good = `sha256=${crypto.createHmac('sha256', 'very-secret').update(raw).digest('hex')}`;
  ig.say['GET /77'] = [{ mentioned_comment: { id: '801', text: '@damnitavni sing this', username: 'host', timestamp: '2026-12-25T10:00:00+0000', media: { id: '800' } } }]; ig.say['POST /77/mentions'] = [{ id: '802' }];
  assert.equal((await send('sha256=00')).status, 403); assert.equal((await send('')).status, 403); assert.equal((await send(good)).status, 200); assert.equal((await send(good)).status, 200, 'sent twice, kept once');
  cookie = saved;
  await until(async () => (await call('GET', '/api/instagram/mentions')).json.some((m: any) => m.id === 'comment-801')); await until(() => mods.jobs.latest('ig-comments', '900')?.status === 'done');
  const t = (await call('GET', '/api/instagram/messages')).json; assert.deepEqual(t.filter((x: any) => x.person === 'p9').map((x: any) => [x.messages.length, x.messages[0].text]), [[1, 'Namaste']]);
  assert.equal((await call('POST', '/api/instagram/mentions/comment-801/reply', { message: 'Soon' })).status, 200); assert.equal(calls.find((c) => c.path === '/77/mentions')!.body.get('comment_id'), '801');
  mods.config.IG.hook = ''; assert.equal((await call('GET', '/api/instagram/webhook?hub.mode=subscribe&hub.verify_token=&hub.challenge=42')).status, 403);
  await call('POST', '/api/instagram/disconnect', {}); assert.deepEqual((await call('GET', '/api/instagram/messages')).json, []); assert.equal((await call('POST', '/api/instagram/refresh', {})).status, 409);
  assert.equal((await call('POST', '/api/instagram/mentions/comment-801/reply', { message: 'x' })).status, 409);
});
test('sorting comments sends words only, and answers go once', async () => {
  await online(ALL); mods.db.run('DELETE FROM ig_comments'); const iso = (h: number) => new Date(Date.now() - h * 36e5).toISOString().replace(/\.\d+Z/, '+0000');
  ig.say['GET /900/comments'] = [{ data: [{ id: '61', text: 'Sing Kesariya please @someoneelse', timestamp: iso(5), username: 'rhea.k' }, { id: '62', text: 'Which mic is this?', timestamp: iso(200), username: 'rhea.k' }, { id: '63', text: 'follow me', timestamp: iso(3), username: 'bot1' }] }];
  await call('POST', '/api/comments/refresh', {}); const shown = (await call('GET', '/api/comments')).json.map((c: any) => c.id), kinds: Record<string, [string, string, string]> = { 61: ['Song request', 'Kesariya', ''], 62: ['Question', '', 'What mic she uses'], 63: ['Spam', '', ''] };
  mods.answer = { comments: shown.map((id: string, i: number) => ({ n: i + 1, sort: kinds[id][0], song: kinds[id][1], needs: kinds[id][2] })) };
  await call('POST', '/api/comments/sort', {}); await until(async () => (await call('GET', '/api/comments')).json.every((c: any) => c.sort));
  assert.doesNotMatch(mods.asked.prompt, /rhea\.k|bot1|someoneelse/); const by = Object.fromEntries((await call('GET', '/api/comments')).json.map((c: any) => [c.id, [c.sort, c.about]])); assert.deepEqual(by, { 61: ['Song request', 'Kesariya'], 62: ['Question', 'What mic she uses'], 63: ['Spam', ''] });
  assert.equal((await call('POST', '/api/comments/sort', {})).status, 400, 'nothing left to sort');
  const regulars = (await call('GET', '/api/instagram/people')).json; assert.deepEqual(regulars.map((x: any) => [x.username, x.comments, x.posts]), [['rhea.k', 2, 1]]);
  assert.equal(calls.filter((c) => c.method !== 'GET').length, 0, 'sorting sends nothing to Instagram');
  ig.say['POST /77/messages'] = [{ message_id: 'x' }]; ig.say['POST /900/comments'] = [{ id: '99' }];
  const two = await Promise.all([1, 2].map(() => call('POST', '/api/comments/61/private', { message: 'Soon!' }))); assert.deepEqual(two.map((x) => x.status).sort(), [200, 409]);
  assert.deepEqual(JSON.parse(calls.find((c) => c.path === '/77/messages')!.body.get('recipient')!), { comment_id: '61' });
  assert.equal((await call('POST', '/api/comments/62/private', { message: 'Hi' })).status, 409, 'too old for a private message'); assert.equal((await call('POST', '/api/comments/63/private', { message: ' ' })).status, 400);
  assert.equal((await call('POST', '/api/instagram/posts/900/write', { message: 'Thank you all' })).status, 200); assert.equal((await call('POST', '/api/instagram/posts/123/write', { message: 'x' })).status, 404);
  assert.deepEqual(calls.filter((c) => c.method !== 'GET').map((c) => c.path), ['/77/messages', '/900/comments']);
  // Sorting survives the next refresh.
  await call('POST', '/api/comments/refresh', {}); assert.equal((await call('GET', '/api/comments')).json.find((c: any) => c.id === '61').sort, 'Song request');
});
test('openings are written out from her own reels, and licensed music is skipped', async () => {
  await online(ALL); await until(async () => (await call('GET', '/api/results')).json.posts.some((x: any) => x.igMediaId === '900' && x.metrics.views));
  const film = http.createServer((_q, r) => r.end(fs.readFileSync(path.join(dir, 'clip.mp4')))); await new Promise<void>((r) => film.listen(0, '127.0.0.1', r));
  const done = async () => { const { job } = (await call('POST', '/api/instagram/openings', {})).json; return (await until(async () => { const j = (await call('GET', `/api/jobs/${job}`)).json; return ['done', 'failed'].includes(j.status) && j; })).result; };
  ig.say['GET /900'] = [{ id: '900' }]; assert.equal((await done()).closed >= 1, true);
  ig.say['GET /900'] = [{ id: '900', media_url: `http://127.0.0.1:${(film.address() as any).port}/v.mp4` }]; assert.equal((await done()).read, 1); film.close();
  assert.equal(mods.db.getItem('posttag', 'tag-900').opening, 'Hello terrace. Again'); assert.deepEqual(fs.readdirSync(path.join(dir, 'tmp')).filter((x) => x.startsWith('900')), []);
});
test('the calendar link is private, can be replaced, and keeps India time', async () => {
  await put({ id: 'cal1', kind: 'project', title: 'Rain, song; one', date: '2027-01-05', time: '19:30', stage: 'Planning' }); await put({ id: 'day1', kind: 'shootday', date: '2027-01-06', start: '10:00', place: 'Terrace', items: [{ id: 'i', projectId: 'cal1', minutes: 30, place: '', outfit: '' }] });
  const { url } = (await call('GET', '/api/calendar')).json, at = new URL(url).pathname, saved = cookie; cookie = '';
  assert.equal((await call('GET', '/api/calendar')).status, 401); assert.equal((await call('GET', '/api/calendar/nope.ics')).status, 404);
  const r = await call('GET', at); assert.equal(r.status, 200); assert.match(r.headers.get('content-type')!, /text\/calendar/); assert.match(r.text, /DTSTART:20270105T140000Z/); assert.match(r.text, /Rain\\, song\\; one/); assert.match(r.text, /20270106/); assert.ok(r.text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  cookie = saved; const next = (await call('POST', '/api/calendar', {})).json.url; assert.notEqual(next, url); cookie = ''; assert.equal((await call('GET', at)).status, 404); cookie = saved;
  for (const id of ['cal1']) await put({ id, kind: 'project', deleted: true });
});
test('reminders say each thing once and forget devices that are gone', async () => {
  const https = await import('node:https'), cr = await import('node:crypto'), key = path.join(dir, 'k.pem'), cert = path.join(dir, 'c.pem'), got: { path: string; auth: string; size: number }[] = [];
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  const box = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, async (q, r) => { let n = 0; for await (const b of q) n += b.length; got.push({ path: q.url!, auth: q.headers.authorization ?? '', size: n }); r.writeHead(q.url === '/gone' ? 410 : 201).end(); }); await new Promise<void>((r) => box.listen(0, '127.0.0.1', r));
  const old = process.env.NODE_TLS_REJECT_UNAUTHORIZED; process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  try {
    const more = await import('../server/more.ts'), at = `https://localhost:${(box.address() as any).port}`, dh = cr.createECDH('prime256v1'), keys = { p256dh: dh.generateKeys().toString('base64url'), auth: cr.randomBytes(16).toString('base64url') };
    assert.equal((await call('POST', '/api/reminders', { endpoint: 'http://plain.test', keys, name: 'x' })).status, 400);
    for (const n of ['/here', '/gone']) assert.equal((await call('POST', '/api/reminders', { endpoint: at + n, keys, name: 'Phone' })).status, 200);
    assert.equal((await call('POST', '/api/reminders/test', {})).status, 200); assert.equal((await call('GET', '/api/reminders')).json.devices.length, 1, 'the gone device is dropped'); assert.match(got[0].auth, /^vapid /);
    got.length = 0; const day = '2027-02-10', when = Date.parse(`${day}T09:20:00+05:30`); await put({ id: 'rem1', kind: 'project', title: 'Morning song', date: day, time: '10:00', stage: 'Planning' });
    await more.remind(when); const first = got.length; assert.ok(first >= 2, 'the morning note and the one an hour before'); await more.remind(when + 3e5); assert.equal(got.length, first, 'nothing is said twice');
    await put({ kind: 'prefs', id: 'prefs', remind: { morning: false, posts: false, winners: false, inbox: false, hour: 9 } }); await put({ id: 'rem2', kind: 'project', title: 'Next', date: '2027-02-11', time: '10:00', stage: 'Planning' }); await more.remind(when + 864e5); assert.equal(got.length, first, 'and nothing when it is off');
    const id = (await call('GET', '/api/reminders')).json.devices[0].id; assert.equal((await call('DELETE', `/api/reminders/${id}`)).json.devices.length, 0); assert.equal((await call('POST', '/api/reminders/test', {})).status, 502);
  } finally { if (old === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; else process.env.NODE_TLS_REJECT_UNAUTHORIZED = old; box.close(); box.closeAllConnections(); }
});
test('she can take everything out, and delete everything', async () => {
  const keep = await fetch(`${base}/api/export?files`, { headers: { cookie } }), zip = Buffer.from(await keep.arrayBuffer());
  assert.equal(zip.subarray(0, 2).toString(), 'PK'); assert.ok(zip.includes('records.json') && zip.includes('clip.mp4')); assert.equal(zip.includes('EAlong'), false);
  assert.ok(fs.statSync(mods.db.backup()).size > 1000);
  assert.equal((await call('POST', '/api/erase', { password: 'wrong!' })).status, 403);
  assert.equal((await call('POST', '/api/erase', { password: PASS })).status, 200);
  assert.equal((await call('POST', '/api/sync', { since: 0, changes: [] })).json.items.length, 0);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'files')), []);
  assert.equal((await call('GET', '/api/instagram')).json.connected, false);
});
