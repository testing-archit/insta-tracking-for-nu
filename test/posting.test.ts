// Post extras, pausing, the first comment and the ad label check, against a stand-in Instagram.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { adCheck, labelSeconds, optionProblems, optionsOf, rescues, setResults } from '../shared/areas/posting.ts';
import { blank } from '../shared/constants.ts';
import { start } from './harness.ts';

let t: Awaited<ReturnType<typeof start>>, video: any, wide: any;
const upload = async (file: string) => { const data = fs.readFileSync(file), f = (await t.call('POST', '/api/files', { name: path.basename(file), size: data.length })).json; await t.call('PUT', `/api/files/${f.id}?offset=0`, new Uint8Array(data)); return t.until(async () => { const x = (await t.call('GET', `/api/files/${f.id}`)).json; return x.status !== 'processing' && x; }); };
const project = (id: string, extra: object) => t.put({ ...blank.project, id, kind: 'project', title: id, format: 'Reel', stage: 'Ready for review', caption: 'Hello', finalIds: [video.id], ...extra });
const look = async (id: string) => (await t.call('GET', `/api/publish/${id}`)).json;
const approve = async (id: string, when = 'now') => t.call('POST', `/api/publish/${id}`, { fingerprint: (await look(id)).fingerprint, when });
const attempt = (id: string) => t.db.all('SELECT * FROM publish_attempts WHERE project_id = ? ORDER BY created DESC, rowid DESC', id)[0];
const ended = (id: string) => t.until(() => { const a = attempt(id); return ['published', 'failed'].includes(a?.state) && a; });
const due = (id: string) => { const a = attempt(id); t.db.run('UPDATE publish_attempts SET run_at = 1 WHERE id = ?', a.id); t.db.run("UPDATE jobs SET run_at = 1 WHERE type = 'publish' AND subject = ?", a.id); };
const sent = (route: string) => t.calls.filter((c) => c.method === 'POST' && c.path === route);
const pause = (on: boolean) => t.call('POST', '/api/posting/pause', { on });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  t = await start(); t.say['POST /901/comments'] = [{ id: '5001' }]; await t.connect();
  await t.until(async () => (await t.call('GET', '/api/instagram')).json.can.publish);
  const mp4 = path.join(t.dir, 'clip.mp4'), png = path.join(t.dir, 'wide.png'), f = (a: string[]) => execFileSync('ffmpeg', ['-loglevel', 'error', ...a]);
  f(['-f', 'lavfi', '-i', 'testsrc=s=360x640:r=30:d=6', '-f', 'lavfi', '-i', 'sine=f=440:d=6', '-shortest', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-c:a', 'aac', mp4]); f(['-f', 'lavfi', '-i', 'color=red:s=400x1000', '-frames:v', '1', png]);
  [video, wide] = await Promise.all([upload(mp4), upload(png)]);
}, { timeout: 40_000 });
after(() => t.stop());

test('a post without extras keeps the approval it had before extras existed', async () => {
  await project('plain', {});
  const { createHash } = await import('node:crypto'), old = createHash('sha256').update(JSON.stringify({ format: 'Reel', caption: 'Hello', files: [video.id], cover: '' })).digest('hex');
  assert.equal((await look('plain')).fingerprint, old);
});
test('every extra is part of the approval', async () => {
  const seen = new Set<string>(); await project('fp', {}); seen.add((await look('fp')).fingerprint);
  const each: object[] = [{ trial: 'By hand' }, { invites: ['one'] }, { placeId: '12' }, { tagged: [{ id: 'a', fileId: video.id, name: 'two', x: 0.5, y: 0.5 }] }, { audioName: 'Mine' }, { aiMade: true }, { firstComment: 'Hi' }, { coverAt: 2 }];
  for (const x of each) { await project('fp', x); seen.add((await look('fp')).fingerprint); }
  await project('fp', { format: 'Photo', finalIds: [wide.id] }); seen.add((await look('fp')).fingerprint); await project('fp', { format: 'Photo', finalIds: [wide.id], alts: [{ fileId: wide.id, text: 'Red' }] }); seen.add((await look('fp')).fingerprint);
  assert.equal(seen.size, each.length + 3);
});
test('a reel carries its extras, then one first comment', async () => {
  t.calls.length = 0;
  await project('full', { trial: 'Automatic', invites: ['@Friend.One', 'two'], placeId: '1234', placeName: 'Cafe', tagged: [{ id: 'a', fileId: video.id, name: '@guitar', x: 0.2, y: 0.3 }], audioName: 'Terrace song', aiMade: true, firstComment: 'Lyrics below', coverAt: 2.5 });
  assert.equal((await approve('full')).status, 200); assert.equal((await ended('full')).state, 'published');
  const b = sent('/77/media')[0].body;
  assert.deepEqual(JSON.parse(b.get('collaborators')!), ['friend.one', 'two']); assert.equal(b.get('location_id'), '1234'); assert.deepEqual(JSON.parse(b.get('user_tags')!), [{ username: 'guitar' }]);
  assert.equal(b.get('audio_name'), 'Terrace song'); assert.equal(b.get('is_ai_generated'), 'true'); assert.equal(b.get('thumb_offset'), '2500'); assert.deepEqual(JSON.parse(b.get('trial_params')!), { graduation_strategy: 'SS_PERFORMANCE' });
  await t.until(() => attempt('full').comment_state === 'sent'); assert.equal(sent('/901/comments').length, 1); assert.equal(sent('/901/comments')[0].body.get('message'), 'Lyrics below');
  assert.equal((await t.call('POST', '/api/posting/comment/full', {})).status, 409, 'it can’t be sent twice');
  t.jobs.enqueue('publish-comment', attempt('full').id); await wait(150); assert.equal(sent('/901/comments').length, 1);
});
test('tags move with a photo that gets white edges, and alt text goes along', async () => {
  t.calls.length = 0;
  await project('photo', { format: 'Photo', finalIds: [wide.id], tagged: [{ id: 'a', fileId: wide.id, name: 'x', x: 0, y: 0.25 }], alts: [{ fileId: wide.id, text: 'A red wall' }], trial: 'By hand', audioName: 'no' });
  await approve('photo'); assert.equal((await ended('photo')).state, 'published');
  const b = sent('/77/media')[0].body; assert.deepEqual(JSON.parse(b.get('user_tags')!), [{ username: 'x', x: 0.25, y: 0.25 }]); assert.equal(b.get('alt_text'), 'A red wall'); assert.equal(b.has('trial_params'), false); assert.equal(b.has('audio_name'), false);
});
test('a carousel puts tags and alt text on the slides and the rest on the post', async () => {
  t.calls.length = 0;
  await project('car', { format: 'Carousel', finalIds: [wide.id, video.id], invites: ['two'], aiMade: true, tagged: [{ id: 'a', fileId: wide.id, name: 'x', x: 0.5, y: 0.5 }], alts: [{ fileId: wide.id, text: 'Red' }] });
  await approve('car'); assert.equal((await ended('car')).state, 'published');
  const [one, two, all] = sent('/77/media').map((c) => c.body);
  assert.equal(one.get('alt_text'), 'Red'); assert.ok(one.has('user_tags')); assert.equal(one.has('collaborators'), false); assert.equal(one.has('is_ai_generated'), false); assert.equal(two.has('user_tags'), false);
  assert.equal(all.get('media_type'), 'CAROUSEL'); assert.ok(all.has('collaborators')); assert.equal(all.get('is_ai_generated'), 'true');
  const many = Array.from({ length: 21 }, () => wide.id); await project('car21', { format: 'Carousel', finalIds: many.slice(0, 20) }); assert.deepEqual((await look('car21')).problems, []);
});
test('when Instagram refuses an extra the post stops and says which extras it had', async () => {
  t.calls.length = 0; const was = t.say['POST /77/media']; t.say['POST /77/media'] = [{ error: { message: 'Invalid location', code: 100 } }, 400];
  await project('no', { placeId: '9', placeName: 'Nowhere', invites: ['two'] }); await approve('no'); const a = await ended('no'); t.say['POST /77/media'] = was;
  assert.equal(a.state, 'failed'); assert.match(a.error, /nothing went out.*collaborators, location.*Invalid location/); assert.equal(sent('/77/media').length, 1, 'it isn’t tried again without them'); assert.equal(sent('/77/media_publish').length, 0);
});
test('changing an extra after approval stops the post', async () => {
  await project('chg', { date: '2099-01-01', time: '10:00', firstComment: 'One' }); await approve('chg', 'scheduled');
  await project('chg', { date: '2099-01-01', time: '10:00', firstComment: 'Two', stage: 'Scheduled' }); due('chg'); assert.match((await ended('chg')).error, /changed after you approved/);
});
test('a refused comment can be sent again, a lost answer can’t', async () => {
  t.calls.length = 0; t.say['POST /901/comments'] = [{ error: { message: 'Too fast', code: 4 } }, 400];
  await project('c1', { firstComment: 'Hey' }); await approve('c1'); await t.until(() => attempt('c1').comment_state === 'failed'); assert.match(attempt('c1').comment_error, /Too fast/); assert.equal(attempt('c1').state, 'published');
  t.say['POST /901/comments'] = [{ id: '1' }]; assert.equal((await t.call('POST', '/api/posting/comment/c1', {})).status, 200); await t.until(() => attempt('c1').comment_state === 'sent');
  t.say['POST /901/comments'] = [{ error: { message: 'oops', code: 2 } }, 500]; t.calls.length = 0;
  await project('c2', { firstComment: 'Hey' }); await approve('c2'); await t.until(() => attempt('c2').comment_state === 'unsure'); assert.equal((await t.call('POST', '/api/posting/comment/c2', {})).status, 409); await wait(150); assert.equal(sent('/901/comments').length, 1);
  t.say['POST /901/comments'] = [{ id: '1' }];
});
test('pausing holds approved posts, and starting again asks about the ones that came due', async () => {
  t.calls.length = 0; const at = { date: '2099-01-01', time: '10:00' };
  await project('h1', at); await project('h2', at); await project('h3', at); for (const x of ['h1', 'h2', 'h3']) assert.equal((await approve(x, 'scheduled')).status, 200);
  assert.equal((await pause(true)).json.waiting.length, 3); due('h1'); void t.jobs.tick(); await t.until(() => attempt('h1').held === 1);
  assert.equal(attempt('h1').state, 'approved'); assert.equal(sent('/77/media').length, 0);
  await project('h4', {}); assert.match((await approve('h4')).json.error, /paused/); assert.equal((await t.call('POST', '/api/posting/held/h1', { when: 'now' })).status, 409);
  t.db.run('UPDATE publish_attempts SET run_at = 1 WHERE project_id = ?', 'h2'); // due, but its job hasn't run
  const s = (await pause(false)).json; assert.deepEqual(s.held.map((x: any) => x.projectId).sort(), ['h1', 'h2']); assert.deepEqual(s.waiting.map((x: any) => x.projectId), ['h3']);
  await wait(200); assert.equal(sent('/77/media').length, 0, 'nothing overdue goes out by itself');
  assert.equal((await t.call('POST', '/api/posting/held/h1', { when: 'now' })).status, 200); assert.equal((await t.call('POST', '/api/posting/held/h1', { when: 'now' })).status, 409); assert.equal((await ended('h1')).state, 'published'); assert.equal(sent('/77/media_publish').length, 1);
  assert.equal((await t.call('POST', '/api/posting/held/h2', { when: 'scheduled' })).status, 200); assert.equal(attempt('h2').run_at, Date.parse('2099-01-01T04:30:00Z'));
  assert.equal((await t.call('DELETE', '/api/publish/h2')).status, 200);
});
test('pausing stops a post Instagram is still processing', async () => {
  t.calls.length = 0; t.say['GET /c1'] = [{ status_code: 'IN_PROGRESS' }]; await project('mid', {}); await approve('mid'); await t.until(() => attempt('mid').state === 'processing'); await pause(true); t.say['GET /c1'] = [{ status_code: 'FINISHED' }];
  await t.until(() => attempt('mid').held === 1); assert.equal(sent('/77/media_publish').length, 0); await pause(false); await t.call('POST', '/api/posting/held/mid', { when: 'now' }); assert.equal((await ended('mid')).state, 'published');
});
test('only people who may post can pause or release', async () => {
  const cookie = await t.member(['inbox']);
  for (const u of ['pause', 'held/h1', 'comment/c1']) assert.equal((await t.call('POST', `/api/posting/${u}`, { on: true }, { cookie })).status, 403);
});
test('places come from Pages with an address, and a refusal is said plainly', async () => {
  t.say['GET /pages/search'] = [{ data: [{ id: '1', name: 'Cafe', location: { city: 'Pune', country: 'India' } }, { id: '2', name: 'No address' }] }];
  assert.deepEqual((await t.call('GET', '/api/posting/places?q=cafe')).json, [{ id: '1', name: 'Cafe', where: 'Pune, India' }]);
  t.say['GET /pages/search'] = [{ error: { message: '(#10) needs permission', code: 10 } }, 400]; const r = await t.call('GET', '/api/posting/places?q=cafe'); assert.equal(r.status, 409); assert.match(r.json.error, /type a Page number/);
});
test('alt text is a suggestion for a finished photo only', async () => {
  t.ai.answer = { text: 'A red wall' }; await project('alt', { format: 'Photo', finalIds: [wide.id] });
  assert.equal((await t.call('POST', '/api/posting/alt', { projectId: 'alt', fileId: wide.id })).json.text, 'A red wall'); assert.ok(t.ai.asked.file); assert.equal((await t.call('POST', '/api/posting/alt', { projectId: 'alt', fileId: video.id })).status, 400);
});
test('the ad check reaches the last look for brand work', async () => {
  await t.put({ ...blank.deal, id: 'd1', kind: 'deal', brand: 'Tea' }); await project('ad', { dealId: 'd1' });
  const r = await look('ad'); assert.ok(r.reminders.some((x: string) => /doesn’t say so/.test(x))); assert.deepEqual(r.problems, []);
});

const ad = (caption: string, x: object = {}, len: number | null = null) => adCheck({ caption, format: 'Reel', adOnScreen: '', adSeconds: '', ...x }, len).filter((y) => !y.ok).map((y) => y.text).join(' ');
test('the ad label has to be plain, early and long enough', () => {
  assert.equal(ad('Ad: my new tea'), ''); assert.equal(ad('Sponsored. Tea'), ''); assert.match(ad('I had tea'), /doesn’t say so/); assert.match(ad('Tea time #collab'), /only says “#collab”/); assert.match(ad('Thanks to Tea Co for this'), /Thanks to/); assert.match(ad('Glad I was sad, shade and adore'), /doesn’t say so/);
  assert.match(ad(`${'word '.repeat(40)} #ad`), /below “more”/); assert.match(ad('Tea\n\n\n#ad'), /below “more”/); assert.match(ad('#tea #chai #love #ad'), /lost among/);
  assert.deepEqual([10, 15, 30, 60, 120].map(labelSeconds), [3, 3, 10, 20, null]);
  assert.match(ad('Ad: tea', { adOnScreen: 'Ad', adSeconds: '5' }, 30), /at least 10/); assert.equal(ad('Ad: tea', { adOnScreen: 'Ad', adSeconds: '10' }, 30), ''); assert.match(ad('Ad: tea', { adOnScreen: 'Ad' }, 200), /whole part/); assert.match(ad('', { format: 'Story' }), /picture itself/);
});
test('bad extras are caught before Instagram sees them', () => {
  const o = (x: object) => optionProblems(optionsOf({ ...blank.project, finalIds: [], ...x } as any));
  assert.equal(o({}).length, 0); assert.match(o({ invites: ['a', 'b', 'c', 'd'] })[0], /3 collaborators/); assert.match(o({ invites: ['bad name'] })[0], /bad name/); assert.match(o({ placeId: 'Pune' })[0], /number/); assert.match(o({ invites: ['a', '@A'] })[0], /twice/);
  assert.deepEqual(optionsOf({ ...blank.project, format: 'Story', invites: ['a'], firstComment: 'x', aiMade: true } as any), {});
});
test('hashtag sets are counted from real posts, and missing numbers stay missing', () => {
  const p = (caption: string, views?: number) => ({ caption, type: 'Reel', metrics: { views } }), r = setResults('#Riyaz #singing', [p('a #riyaz #singing', 300), p('#singing #riyaz x', 100), p('#riyaz', 900), p('#riyaz #singing')]);
  assert.deepEqual(r, { used: 3, counted: 2, views: 200, usual: 300 }); assert.equal(setResults('#none', [p('x')]).views, null); assert.equal(setResults('', [p('x', 1)]).used, 0);
});
test('a finished spare is offered for a post that isn’t ready', () => {
  const p = (id: string, x: object) => ({ ...blank.project, id, updatedAt: 1, stage: 'Planning', ...x }) as any, r = rescues([p('late', { date: '2027-01-02' }), p('far', { date: '2027-01-09' }), p('done', { date: '2027-01-02', finalIds: ['f'] }), p('s1', { finalIds: ['f'], stage: 'Ready for review' }), p('s2', { finalIds: ['f'], spare: true }), p('s3', { finalIds: ['f'] })], '2027-01-01');
  assert.deepEqual([r.risky.map((x) => x.id), r.spares.map((x) => x.id)], [['late'], ['s2', 's1']]);
});
