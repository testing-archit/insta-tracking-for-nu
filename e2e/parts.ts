import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { areas } from './areas/index.ts';

const part = process.argv[2], area = part.startsWith('area-') ? areas[part.slice(5)] : undefined, dir = fs.mkdtempSync(path.join(os.tmpdir(), `avni-ui-${part}-`)), shots = process.env.SHOTS || path.join(os.tmpdir(), 'avni-shots');
fs.mkdirSync(shots, { recursive: true });
const port = await new Promise<number>((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => r(p)); }); });
const online = area ? area.online : ['firstday', 'publish', 'instagram', 'inbox'].includes(part), local = `http://localhost:${port}`, url = online ? 'https://studio.test' : local;
// A stand-in for Instagram, so the whole connect, approve and post path runs without touching a real account.
let blocked = false; if (part === 'firstday') fs.writeFileSync(path.join(dir, 'letter.txt'), 'A made-up letter for the test.');
const posts: string[] = [], wrote: string[] = [], fresh: object[] = [];
const past = (h: number) => new Date(Date.now() - h * 36e5).toISOString().replace(/\.\d+Z/, '+0000');
const insta = http.createServer(async (req, res) => {
  let raw = ''; for await (const b of req) raw += String(b);
  const u = new URL(req.url!, 'http://x'), at = u.pathname.replace('/v27.0', ''), say = (o: unknown) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (blocked) { res.writeHead(400, { 'Content-Type': 'application/json' }); return void res.end(JSON.stringify({ error: { message: 'API access blocked.', type: 'OAuthException', code: 200 } })); }
  if (at === '/oauth/access_token') return say({ access_token: 'EAstandinstandinstandinstandin', token_type: 'bearer' });
  if (at === '/me/assigned_instagram_accounts') return say({ data: [{ id: '77', username: 'damnitavni' }] });
  if (at === '/debug_token') return say({ data: { is_valid: true, expires_at: 0, scopes: ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights', 'instagram_manage_comments', 'instagram_manage_messages'] } });
  if (req.method !== 'GET') wrote.push(`${req.method} ${at}`);
  if (at === '/77/insights') { const m = u.searchParams.get('metric')!, by = u.searchParams.get('breakdown'), days = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ value: f(i), end_time: past((n - i) * 24) }));
    const who: Record<string, [string, number][]> = { age: [['18-24', 46.2], ['25-34', 33.1], ['35-44', 12.4], ['13-17', 5.1]], gender: [['F', 58.3], ['M', 39.4], ['U', 2.3]], country: [['IN', 88.1], ['AE', 3.2], ['US', 2.9]], city: [['Mumbai, Maharashtra', 24.5], ['Pune, Maharashtra', 9.8], ['Delhi, Delhi', 8.1]] };
    const more: Record<string, [string[], number][]> = { follow_type: m === 'follows_and_unfollows' ? [[['FOLLOWER'], 96], [['NON_FOLLOWER'], 41]] : [[['NON_FOLLOWER'], 31200], [['FOLLOWER'], 17010]], media_product_type: [[['REEL'], 40100], [['STORY'], 5200], [['CAROUSEL_CONTAINER'], 2910]], 'age,gender': ['13-17', '18-24', '25-34', '35-44'].flatMap((g, i): [string[], number][] => [[[g, 'F'], [3, 28, 19, 6][i]], [[g, 'M'], [2, 20, 15, 7][i]]]) };
    if (by && more[by]) return say({ data: [{ name: m, total_value: { breakdowns: [{ results: more[by].map(([dimension_values, value]) => ({ dimension_values, value })) }] } }] });
    if (m === 'online_followers') return say({ data: [{ values: days(10, () => 0).map((d) => ({ ...d, value: Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, 300 + Math.round(200 * Math.sin((h / 24) * 6.28))])) })) }] });
    if (by) return say({ data: [{ name: m, total_value: { breakdowns: [{ results: who[by].map(([k, value]) => ({ dimension_values: [k], value })) }] } }] });
    if (u.searchParams.get('metric_type') === 'time_series') return say({ data: [{ name: m, values: days(28, (i) => (m === 'reach' ? 300 + ((i * 137) % 420) : 2 + (i % 5))) }] });
    const now = Number(u.searchParams.get('until')) > Date.now() / 1000 - 9e4, all: Record<string, number> = { views: 48210, reach: 19430, accounts_engaged: 1622, total_interactions: 3904, likes: 3110, comments: 214, saves: 402, shares: 178 };
    return say({ data: m.split(',').filter((k) => all[k]).map((name) => ({ name, total_value: { value: Math.round(all[name] * (now ? 1 : 0.86)) } })) }); }
  if (at === '/77/tags') return say({ data: [{ id: '700', caption: 'Open mic with @damnitavni last night', username: 'terracecafe', permalink: 'https://www.instagram.com/p/tag/', timestamp: past(30) }] });
  if (at === '/77/conversations') return say({ data: [{ id: 'chat1', updated_time: past(2) }, { id: 'chat2', updated_time: past(50) }] });
  if (at === '/chat1' || at === '/chat2') { const id = at === '/chat1' ? 'p1' : 'p2', h = id === 'p1' ? 2 : 50; return say({ messages: { data: [{ id: `${id}-2`, created_time: past(h), from: { id, username: id === 'p1' ? 'rhea.sings' : 'old.friend' }, to: { data: [{ id: '77', username: 'damnitavni' }] }, message: 'Are you singing this weekend?' }, { id: `${id}-1`, created_time: past(h + 1), from: { id: '77', username: 'damnitavni' }, to: { data: [{ id }] }, message: 'Hey, thanks for coming!' }] } }); }
  if (at === '/77/messages') return say({ message_id: 'sent1' });
  if (at === '/55' || at === '/900') return say({ success: true });
  if (at === '/77') return say({ id: '77', username: 'damnitavni', name: 'Avni', biography: 'Singing on terraces', followers_count: 1700, follows_count: 312, media_count: 41 });
  if (at === '/77/media' && req.method === 'GET') return say({ data: [...fresh, { id: '900', is_comment_enabled: true, caption: 'Older terrace song', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/abc/', timestamp: '2026-12-20T13:30:00+0000', like_count: 40, comments_count: 1 }] });
  if (at === '/900/insights') return say({ data: (u.searchParams.get('metric') ?? '').split(',').filter((k) => k !== 'reels_skip_rate').map((name) => ({ name, values: [{ value: 500 }] })) });
  if (at === '/900/comments' && req.method === 'POST') return say({ id: '99' });
  if (at === '/900/comments' && part === 'inbox') return say({ data: [{ id: '61', text: 'Please sing Kesariya', timestamp: past(4), username: 'rhea.k' }, { id: '62', text: 'What mic do you use?', timestamp: past(9), username: 'rhea.k' }, { id: '63', text: 'Which song is this?', timestamp: past(300), username: 'old.fan' }, { id: '64', text: 'So good', timestamp: past(2), username: 'neha' }] });
  if (at === '/900/comments') return say({ data: [{ id: '55', text: 'Which song is this?', timestamp: '2026-12-21T10:00:00+0000', username: 'fan' }] });
  if (at === '/55/replies') return say({ id: '56' });
  if (at === '/77/media') return say({ id: 'c1' });
  if (at === '/c1') return say({ status_code: posts.length ? 'PUBLISHED' : 'FINISHED' });
  if (at === '/77/media_publish') { posts.push(raw); return say({ id: '901' }); }
  if (at === '/901') return say({ permalink: 'https://www.instagram.com/reel/new/' });
  say({ data: [] });
});
await new Promise<void>((r) => insta.listen(0, '127.0.0.1', r));
const graph = `http://127.0.0.1:${(insta.address() as net.AddressInfo).port}`;
const env: NodeJS.ProcessEnv = { ...process.env, DATA_DIR: dir, PORT: String(port), PUBLIC_URL: url, NODE_ENV: 'test', ADMIN_EMAILS: 'singer@example.com', RETRY_MS: '20', GEMINI_API_KEY: '', DEEPGRAM_API_KEY: '', INSTAGRAM_TEST_TOKEN: '', META_WEBHOOK_TOKEN: '', BACKUP_URL: '', ...(online ? { META_APP_ID: '1', META_APP_SECRET: 'stand-in', META_CONFIG_ID: '2', INSTAGRAM_GRAPH_URL: graph } : { META_APP_ID: '', META_APP_SECRET: '', META_CONFIG_ID: '', INSTAGRAM_GRAPH_URL: '' }) };
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(import.meta.dirname, 'server.ts')], { env, stdio: ['ignore', 'ignore', 'pipe'] });
let log = ''; server.stderr.on('data', (d) => { log += d; });
for (let i = 0; i < 80; i++) { try { await fetch(`${local}/api/health`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

let bad = 0;
const ok = (name: string, v: unknown) => { console.log(v ? '  ok   ' : '  FAIL ', name); if (!v) bad++; };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, desktop = { viewport: { width: 1280, height: 860 } };
const ctx = await browser.newContext({ ...((area ? area.size === 'phone' : ['firstday', 'tour-phone', 'create', 'publish', 'instagram', 'inbox', 'making'].includes(part)) ? phone : desktop), ...(online ? { serviceWorkers: 'block' as const } : {}) });
if (online) {
  await ctx.route('https://studio.test/**', async (r) => { const u = new URL(r.request().url()); await r.fulfill({ response: await r.fetch({ url: local + u.pathname + u.search, maxRedirects: 0 }) }); });
  await ctx.route('https://www.facebook.com/dialog/oauth**', (r) => r.fulfill({ status: 302, headers: { location: `https://studio.test/api/instagram/callback?code=abc&state=${new URL(r.request().url()).searchParams.get('state')}` } }));
}
ctx.setDefaultTimeout(6000);
const p = await ctx.newPage(), errors: string[] = [];
const watch = (q: Page) => { q.on('pageerror', (e) => errors.push(`page: ${e.message}`)); q.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text()) && !/instagram\/thumb/.test(m.location().url)) errors.push(`console: ${m.text()} ${m.location().url}`); }); };
watch(p);
const shot = (n: string, full = false) => p.screenshot({ path: path.join(shots, `${n}.png`), fullPage: full });
const shot2 = (q: Page, n: string) => q.screenshot({ path: path.join(shots, `${n}.png`), fullPage: true });
const open = async (r: string, q = p) => { await q.evaluate((h) => { location.hash = h; }, `#/${r}`); await q.waitForTimeout(250); };
const field = (n: string | RegExp, q = p) => q.getByLabel(n, { exact: typeof n === 'string' });
const press = (n: string | RegExp) => p.getByRole('button', { name: n, exact: typeof n === 'string' }).first().click();
/** Opens a step of the project on screen, if it isn't open already. */
const step = async (n: 'Idea' | 'Film' | 'Edit' | 'Post' | 'Details', q = p) => { const b = q.locator('.pstep h2 button').filter({ has: q.locator('span', { hasText: new RegExp(`^${n}`) }) }); await b.waitFor(); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click(); await q.waitForTimeout(80); };
const settle = () => p.waitForTimeout(1100); // changes sync 700 ms after the last key
const day = (n: number) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const item = (id: string) => p.evaluate((k) => JSON.parse(localStorage.getItem('avni-data')!).items[k], id);
const items = (kind: string) => p.evaluate((k) => Object.values(JSON.parse(localStorage.getItem('avni-data')!).items as Record<string, any>).filter((i) => i.kind === k && !i.deleted), kind) as Promise<any[]>;

async function drag(from: string, to: string) {
  const a = p.locator(from).first(), b = p.locator(to).first();
  await a.scrollIntoViewIfNeeded();
  const x = (await a.boundingBox())!, wide = p.viewportSize()!.width; let y = (await b.boundingBox())!;
  await p.mouse.move(x.x + 12, x.y + 8); await p.mouse.down(); await p.mouse.move(x.x + 30, x.y + 24, { steps: 4 });
  if (y.x + y.width / 2 > wide - 60) { await p.mouse.move(wide - 24, x.y + 40, { steps: 5 }); for (let i = 0; i < 60 && y.x + y.width / 2 > wide - 60; i++) { await p.waitForTimeout(50); y = (await b.boundingBox())!; }  // hold at the edge until it scrolls into view
    await p.mouse.move(wide / 2, x.y + 40, { steps: 3 }); await p.waitForTimeout(80); y = (await b.boundingBox())!; }
  await p.mouse.move(y.x + y.width / 2, y.y + Math.min(y.height / 2, 60), { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
}

const tools = { p, ctx, dir, local, url, ok, shot, watch, open, field, press, settle, step, day, item, items, posts, wrote, fresh };
const parts: Record<string, () => Promise<void>> = {
  async offline() {
    const heads = [['home', /Good |Home/], ['content', 'Projects'], ['calendar', 'Calendar'], ['music', 'Songs'], ['agents', 'Agents'], ['brands', 'Deals'], ['insights', 'Results'], ['team', 'Team'], ['profile', 'Account']] as const;
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => { const c = (await caches.keys())[0]; return !!c && !!(await (await caches.open(c)).match('/')); });
    await p.reload(); await p.waitForSelector('main h1');
    await ctx.setOffline(true); await p.reload(); await p.waitForSelector('main h1'); ok('the studio opens with no connection', true);
    for (const [at, name] of heads) { await open(at); const h = await p.locator('main h1').first().innerText({ timeout: 4000 }).catch(() => ''); ok(`${at} opens with no connection (${h})`, typeof name === 'string' ? h === name : name.test(h)); }
    ok('nothing says it didn’t open', !(await p.getByText('This part didn’t open').count())); await ctx.setOffline(false);
    // One section's file can't be fetched: the rest of the app stays, and there is a way to try again.
    const cut = await browser.newContext({ ...phone, serviceWorkers: 'block', storageState: await ctx.storageState() }), c = await cut.newPage(); let stop = false, held = 0;
    await cut.route('**/_next/static/**', (r) => { if (stop) { held++; return r.abort(); } return r.continue(); });
    await c.goto(`${local}/#/home`); await c.waitForSelector('main h1'); stop = true; await c.evaluate(() => { location.hash = '#/team'; });
    const again = c.getByRole('button', { name: 'Try again' }); await again.waitFor(); ok('a section that can’t be fetched says so, and the menu still works', held > 0 && (await c.locator('.tabbar').isVisible()));
    stop = false; await again.click(); await c.waitForSelector('main h1'); ok('trying again opens it', (await c.locator('main h1').first().innerText()) === 'You'); await cut.close();
  },
  async firstday() {
    const main = () => p.locator('main').innerText(), sync = (changes: object[]) => p.evaluate((c) => fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: c }) }).then(() => {}), changes);
    await p.waitForSelector('text=There’s a letter for you'); await p.waitForTimeout(400); ok('the letter comes first, on its own', !(await p.locator('.welcome').count())); await shot('first-letter');
    await press('Open it'); ok('the letter opens', /made-up letter/.test(await main())); await press('Close'); await p.waitForSelector('.welcome'); ok('then four first steps', (await p.locator('.welcome li').count()) === 4); await shot('first-steps', true);
    await press(/^Show me how/); ok('it says how to add the app to a phone', /Add to Home Screen/.test(await p.locator('.sheet').innerText())); await p.waitForTimeout(350); await shot('first-howto'); await p.keyboard.press('Escape');
    await press(/^Add one/); await p.locator('.sheet').getByRole('textbox').first().fill('Sing on the roof'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('a step ticks itself off', (await p.locator('.welcome li.done').count()) === 1);
    await press(/^Add some/); await p.waitForTimeout(250); ok('the voice step opens the right page', /How you sound/.test(await main())); await open('home'); await press(/^Set up/); await p.waitForTimeout(250); ok('the reminder step opens the right page', /Reminders/.test(await main()));
    await open('home'); await press('Hide this'); await settle(); await p.reload(); await p.waitForSelector('.capture'); await p.waitForTimeout(400); ok('hiding the steps lasts', !(await p.locator('.welcome').count()));

    await open('insights/results/add'); const png = await p.screenshot(); await p.locator('.sheet input[type=file]').setInputFiles({ name: 'insights.png', mimeType: 'image/png', buffer: png });
    await p.waitForSelector('text=Check these', { timeout: 10_000 }); ok('a screenshot fills in the figures', (await field('Views').inputValue()) === '12300' && (await field('Likes').inputValue()) === '1204' && (await field('Average seconds watched').inputValue()) === '7' && (await field('Saves').inputValue()) === ''); await p.waitForTimeout(300); await shot('first-numbers');
    await field('What was it?').fill('Roof song'); await field('Views').fill('12400'); await press('Save these numbers'); await p.waitForSelector('table.posts >> text=Roof song'); ok('her corrected number is what counts', /12,400/.test(await main()));
    ok('the screenshot isn’t kept', !(await p.evaluate(async () => (await (await fetch('/api/files')).json()).files.length)));

    await sync([{ kind: 'deal', id: 'q1', brand: 'Leaf Tea', stage: 'Talking', updatedAt: Date.now() - 8 * 864e5 }, { kind: 'deal', id: 'q2', brand: 'Fresh Co', stage: 'Talking', updatedAt: Date.now() }]); await open('home'); await p.reload(); await p.waitForSelector('text=Leaf Tea has gone quiet'); ok('only the quiet brand is mentioned', !/Fresh Co has/.test(await main()));
    await p.locator('.row', { hasText: 'Leaf Tea' }).click(); await p.waitForTimeout(350); await shot('first-followup'); await press('I’ve followed up'); await p.waitForTimeout(200); ok('a follow-up is noted', /^Followed up on /.test((await item('q1')).notes)); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('and the reminder goes away', !/gone quiet/.test(await main()));

    await press('Connect Instagram'); await p.waitForSelector('text=Connected as', { timeout: 10_000 });
    for (let i = 0; i < 40 && !(await p.evaluate(async () => { const o = await (await fetch('/api/instagram/overview')).json(); return o.stats && o.imported; })); i++) await p.waitForTimeout(150);
    blocked = true; await p.evaluate(() => fetch('/api/instagram/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: '{}' }));
    for (let i = 0; i < 40 && !(await p.evaluate(async () => (await (await fetch('/api/instagram/overview')).json()).problem)); i++) await p.waitForTimeout(150);
    await open('home'); await p.reload(); await p.waitForSelector('.notice.stuck'); ok('a block is said plainly, with the last numbers dated and kept', /hasn’t sent new numbers since/.test(await main()) && /Your Instagram, as of/.test(await main())); await p.waitForTimeout(500); await shot('first-stuck', true);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok('it fits a phone', wide <= 0);
    await p.setViewportSize(desktop.viewport); await p.waitForTimeout(500); await shot('first-stuck-desktop', true); errors.splice(0, errors.length, ...errors.filter((e) => !/40[09]|502/.test(e)));
  },
  async create() {
    ok('starts with labelled samples', await p.locator('.samplebar').isVisible() && (await items('project')).every((x) => x.sample));
    await field('Capture an idea').fill('Sing to the scooter\nIt honks in tune'); await press('Save as idea'); await p.waitForTimeout(150);
    ok('samples clear once she adds something', !(await items('project')).length && (await items('idea')).length === 1);
    await field('Capture an idea').fill('Buy batteries'); await press('Add to my list'); ok('list item added', await p.getByText('Buy batteries').isVisible());
    await press('Voice note'); await p.waitForTimeout(1300); await press(/^Stop/); await p.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('avni-data')!).items as any).filter((i: any) => i.kind === 'idea' && !i.deleted).length === 2); ok('voice note becomes an idea', true);
    await open('content/ideas'); await p.locator('.ideas-wall button', { hasText: 'Sing to the scooter' }).click();
    { await p.waitForSelector('.sheet .field'); const asked = await p.locator('.sheet .field label').allInnerTexts(); ok(`an idea starts with the idea and its note, nothing else: ${asked.join(', ')}`, asked.length === 2); } await press(/^Add details/); await p.locator('.sheet .choice label', { hasText: 'Music' }).click(); await field('Board').fill('Street'); await field('Link').fill('https://example.com/x');
    await press('Suggest concepts'); await p.waitForSelector('.concepts li'); await shot('create-idea');
    const many = await p.locator('.concepts > li').count(); await p.locator('.concepts > li').first().getByRole('button', { name: 'Reject' }).click(); ok('a concept can be rejected', (await p.locator('.concepts > li').count()) === many - 1);
    await p.locator('.concepts > li').first().getByRole('button', { name: 'Edit', exact: true }).click(); await p.locator('.concepts > li').first().getByLabel('Title').fill('Scooter duet'); await press('Done editing');
    await p.locator('.concepts > li', { hasText: 'Scooter duet' }).getByRole('button', { name: 'Make this one' }).click(); await p.waitForSelector('.project .title');
    const pid = (await items('project'))[0].id; ok('concept becomes a project with its shots', (await item(pid)).title === 'Scooter duet' && (await item(pid)).shots.length > 0);
    ok('only one step is open', (await p.locator('.pstep-in').count()) === 1); await step('Idea'); await field('Script').fill('Walk in.\nLook up.\nSing one line.'); await press('Sharpen the opening'); await p.waitForSelector('.suggest li'); const before = (await item(pid)).hook;
    ok('nothing changes until she says so', before === (await item(pid)).hook);
    await p.locator('.suggest li textarea').first().fill('My own twist'); await press('Use this'); await p.waitForTimeout(400); ok('an edited suggestion is used', (await item(pid)).hook === 'My own twist');
    await press('What’s weak or unclear?'); await p.waitForSelector('.notes q'); await p.locator('.notes').getByRole('button', { name: 'Use this' }).first().click(); await p.waitForTimeout(400); ok('a fix lands on the quoted line only', /^Walk in\.\nSuggested fix \d+\nSing one line\.$/.test((await item(pid)).script));
    await step('Details'); await press('Earlier versions'); await p.waitForSelector('.sheet .rows li'); await p.locator('.sheet .rows button.row').last().click(); await p.getByRole('button', { name: 'Go back to this' }).click(); await p.waitForTimeout(300); ok('an earlier version comes back', (await item(pid)).hook === before);
    await step('Post'); await press('Draft captions'); await p.waitForSelector('.suggest li'); await p.locator('.suggest li').getByRole('button', { name: 'Use this' }).first().click(); await p.waitForTimeout(300); ok('caption used', !!(await item(pid)).caption);
    await field('Post on').fill(day(2)); await shot('create-project', true); await settle();
    await ctx.setOffline(true); await field('Words on the cover').fill('Made offline'); await settle(); ok('offline is shown', await p.locator('.offline').first().isVisible()); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await step('Post'); ok('opens with no connection, change still there', (await field('Words on the cover').inputValue()) === 'Made offline'); await ctx.setOffline(false); await p.evaluate(() => dispatchEvent(new Event('online'))); await settle();
    const c2 = await browser.newContext(desktop), q = await c2.newPage(); await q.goto(url); const enter = async (pass: string) => { await q.fill('#email', 'singer@example.com'); await q.fill('#password', pass); await q.locator('form button.solid').click(); }; await enter('wrong-one'); ok('wrong password refused', await q.locator('.error').isVisible().catch(() => false) || await q.waitForSelector('.error'));
    watch(q); await enter('test-pass-1'); await q.waitForSelector('.sidebar'); await open(`content/project/${pid}`, q); await step('Post', q); ok('the change made offline reached another device', (await field('Words on the cover', q).inputValue()) === 'Made offline');
    ok('files need sign-in', (await (await browser.newContext()).request.get(`${url}/api/files`)).status() === 401);
    await open('music/songs'); await press('New song'); await p.getByRole('textbox', { name: 'Song', exact: true }).fill('Test song'); await field('Original artist').fill('Someone'); await p.locator('.sheet .choice label', { hasText: 'Asked' }).first().click().catch(() => {}); await shot('create-song'); await press('Start a cover project'); await p.waitForSelector('.project .title');
    ok('cover project is linked to its song', (await items('project')).some((x) => x.songId && x.pillar === 'Music')); await step('Post'); await press('Fill from song'); ok('credits come from the song', /Someone/.test(await field('Credits').inputValue()));
  },
  async studio() {
    const clip = path.join(dir, 'Take one.mp4');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=540x960:r=30:d=8', '-f', 'lavfi', '-i', "sine=f=330:d=8,volume='if(between(t,2.2,3.8),0,1)':eval=frame", '-shortest', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', clip]);
    await open('music/recordings'); await p.locator('input[type=file]').first().setInputFiles(clip); await p.waitForSelector('.grid a'); await p.waitForSelector('.grid img', { timeout: 20_000 }); await shot('studio-list');
    await p.locator('.grid a').first().click(); await p.waitForSelector('.wave canvas'); const fid = (await p.evaluate(() => location.hash)).split('/')[3], tid = `take-${fid}`;
    await press('Find pauses and ums'); await p.waitForTimeout(200); ok('pauses become cuts', (await item(tid)).cuts.some((c: any) => !c.keep)); await shot('studio-cuts', true);
    await p.getByRole('tab', { name: 'Subtitles' }).click(); await press('Use what was heard'); await p.waitForTimeout(150); await p.locator('.cues input').first().fill('Hello, terrace'); ok('subtitles can be corrected', (await item(tid)).cues[0].text === 'Hello, terrace'); await shot('studio-subtitles', true);
    await p.getByRole('tab', { name: 'Cuts' }).click(); await press('Find other openings'); await p.waitForSelector('.concepts li'); await press('Put it first'); ok('another opening can go first', (await item(tid)).cuts[0].label === 'Opening');
    await p.getByRole('tab', { name: 'Take notes' }).click(); await field('Note at this moment').fill('Nice breath'); await press('Add'); ok('time-coded note added', (await item(tid)).marks.length === 1);
    await open('content/projects'); await press('New project'); await p.locator('.title').fill('Terrace test'); const pid = (await items('project')).find((x) => x.title === 'Terrace test')!.id;
    await open(`music/take/${fid}`); await p.getByRole('tab', { name: 'Take notes' }).click(); await field('Project').selectOption(pid);
    await p.getByRole('switch', { name: 'Burn in subtitles' }).click().catch(async () => { await field('Burn in subtitles').click(); }); await field('Subtitle look').selectOption('One word at a time'); await field('Where').selectOption('Middle'); await field('Shape').selectOption('vertical'); await press('Make the finished video'); await p.waitForSelector('text=Post this in its project', { timeout: 30_000 }); ok('finished video rendered', true); await shot('studio-done', true);
    await press('Post this in its project'); ok('it becomes the file to post', (await item(pid)).finalIds.length === 1); await settle();
    for (const x of ['srt', 'vtt', 'edl', 'csv', 'cut.srt']) { const r = await ctx.request.get(`${url}/api/files/${fid}/export/${x}`); ok(`export ${x}`, r.ok() && (await r.text()).length > 20); }
    await open('music/recordings'); await field('Find something you said').fill('second line'); await p.waitForSelector('a.row'); ok('speech search finds the line', /Second line/.test(await p.locator('a.row').first().innerText()));
    await open(`content/review/${pid}`); await p.waitForSelector('text=Post it by hand'); await p.waitForTimeout(500); await shot('studio-review', true); ok('no approve button without Instagram', !(await p.getByRole('button', { name: /^Approve/ }).count()));
    await press('I’ve posted it'); await p.waitForSelector('#numbers'); await field('Views').fill('1200'); await field('Saves').fill('40'); await settle();
    await open('insights/results'); await p.waitForSelector('text=Every post'); ok('her own numbers show with their source', /1,200/.test(await p.locator('table.posts').innerText()) && /ntered by/i.test(await p.locator('main').innerText()) && !/Made up/.test(await p.locator('main').innerText()));
    await open('insights/memo'); await press('Write this week’s'); await p.waitForSelector('.memo', { timeout: 15_000 }); ok('memo separates facts from guesses', /What happened/.test(await p.locator('.memo').innerText()) && /might mean/.test(await p.locator('.memo').innerText())); await shot('studio-memo', true);
  },
  async takes() {
    // Two takes of the same four notes: one in tune, one drifting flat by the end.
    const sing = (name: string, drift: number) => { const sr = 22050, f = [262, 294, 330, 392], b = Buffer.alloc(44 + sr * 20), out = path.join(dir, name); b.write('RIFF'); b.writeUInt32LE(36 + sr * 20, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(sr * 20, 40); for (let n = 0; n < sr * 10; n++) { const t = n / sr, i = Math.floor(t * 2); if (t - i / 2 < 0.4) b.writeInt16LE(Math.round(12000 * Math.sin(2 * Math.PI * f[i % 4] * 2 ** ((-drift * i) / 20 / 12) * t)), 44 + n * 2); } fs.writeFileSync(out, b); return out; };
    await open('music/recordings'); await p.locator('input[type=file]').first().setInputFiles([sing('Steady.wav', 0), sing('Sagging.wav', 0.5)]); await p.waitForFunction(() => document.querySelectorAll('.grid a').length === 2); await p.waitForTimeout(2500); await p.reload(); await p.waitForSelector('.grid a');
    await open('music/songs'); await press('New song'); await p.getByRole('textbox', { name: 'Song', exact: true }).fill('Four notes'); await p.keyboard.press('Escape'); const sid = (await items('song')).find((x) => x.title === 'Four notes')!.id;
    await open('music/recordings'); await p.locator('.grid a', { hasText: 'Steady' }).click(); await p.getByRole('tab', { name: 'Take notes' }).click(); await field('Song').selectOption(sid); await press('Check this take'); await p.waitForSelector('.check', { timeout: 20_000 }); const t = await p.locator('.check').innerText(); ok(`a steady take reads as in tune, C4 to G4: ${t.replace(/\s+/g, ' ').slice(0, 60)}`, /100%/.test(t) && /C4 to G4/.test(t) && /Holds/.test(t) && /Tight/.test(t)); await shot('takes-check', true);
    await press(/^Use these notes/); await p.waitForTimeout(150); ok('its notes go to the song', (await item(sid)).low === 'C4' && (await item(sid)).high === 'G4');
    await open('music/recordings'); await p.getByRole('link', { name: 'Compare two takes' }).click(); await press('Compare pitch and timing'); await p.waitForFunction(() => document.querySelectorAll('.check').length === 2, null, { timeout: 25_000 }); ok('the sagging one is told apart', /Goes flat/.test(await p.locator('main').innerText()) && /Holds/.test(await p.locator('main').innerText())); await press('This one’s better'); await p.waitForTimeout(150); ok('one can be marked best', (await items('take')).filter((x) => x.best).length === 1); await shot('takes-compare', true);
    await p.evaluate(() => { const now = Date.now(); return fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: [{ kind: 'range', id: 'r1', date: new Date(now).toISOString().slice(0, 10), low: 57, high: 74, updatedAt: now }] }) }); }); await p.reload(); await p.waitForTimeout(1000); await open('music/range'); ok('a song that fits says so', /Fits you now/.test(await p.locator('main').innerText())); await shot('takes-range', true);
  },
  async publish() {
    const clip = path.join(dir, 'Reel.mp4');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=360x640:r=30:d=4', '-f', 'lavfi', '-i', 'sine=f=330:d=4', '-shortest', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', clip]);
    await open('home'); await press('Connect Instagram'); await p.waitForSelector('text=Connected as', { timeout: 10_000 }); ok('connecting comes back to Settings', /damnitavni/.test(await p.locator('main').innerText())); await p.waitForTimeout(1200); await shot('publish-settings', true);
    await open('content/projects'); await press('New project'); await p.locator('.title').fill('First post'); const pid = (await items('project')).find((x) => x.title === 'First post')!.id;
    await step('Edit'); await p.locator('input[type=file]').first().setInputFiles(clip); await p.waitForSelector('.files .grid img', { timeout: 20_000 }); await press('Post this one'); await step('Post'); await field('Caption').fill('Singing to the scooters'); await settle();
    await press('Preview and approve'); await p.waitForSelector('text=Post to @damnitavni'); ok('approve is locked until she says she has watched it', await p.getByRole('button', { name: 'Approve and post now' }).isDisabled()); ok('nothing has gone out yet', posts.length === 0);
    await field('Post on').fill(day(3)); await field('Time').fill('19:30'); await field('I’ve watched it through and I’m happy with it.').check(); await shot('publish-ready', true); await press(/^Approve for/); await p.waitForSelector('text=Cancel the schedule'); ok('scheduled for the day she chose', (await item(pid)).stage === 'Scheduled'); await shot('publish-scheduled');
    await press('Cancel the schedule'); await p.waitForSelector('text=Approve and post now'); ok('cancelling takes it back', (await item(pid)).stage !== 'Scheduled' && posts.length === 0);
    await field('I’ve watched it through and I’m happy with it.').check(); await press('Approve and post now'); await p.waitForSelector('h2:has-text("Posted")', { timeout: 25_000 }); ok('posted exactly once', posts.length === 1);
    await p.waitForTimeout(3000); await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForTimeout(500); ok('the project knows it is published', (await item(pid)).stage === 'Published' && /reel\/new/.test((await item(pid)).url)); await open('calendar/log'); await p.locator('.row', { hasText: 'First post' }).last().click(); await shot('publish-log', true); ok('both attempts are in the log', (await p.locator('.row', { hasText: 'First post' }).count()) === 2);
    await open('insights/results'); await p.waitForSelector('text=Older terrace song'); ok('imported numbers name Instagram as the source', /numbers from Instagram/.test(await p.locator('.every').innerText())); await p.locator('.row', { hasText: 'Older terrace song' }).click(); await p.locator('.sheet .choice label', { hasText: 'Music' }).click(); await p.locator('.sheet').getByRole('button', { name: 'Done' }).click();
  },
  async instagram() {
    await open('home'); await press('Connect Instagram'); await p.waitForSelector('text=Connected as', { timeout: 10_000 });
    for (let i = 0; i < 40 && !(await p.evaluate(async () => { const o = await (await fetch('/api/instagram/overview')).json(); return o.stats && o.imported; })); i++) await p.waitForTimeout(150);
    await open('insights/comments'); ok('the old address still works', /Instagram/.test(await p.locator('h1').innerText())); await press('Get new comments'); await p.waitForSelector('text=Which song is this?'); const badge = p.locator('.tabbar .count'); await badge.waitFor(); const due = Number(await badge.innerText()), tabs = await p.locator('.tabbar a svg').evaluateAll((xs) => xs.map((x) => x.getBoundingClientRect().top)); ok(`the comment count doesn’t push its tab out of line: ${tabs.map((y) => y.toFixed(1)).join(' ')}`, due > 0 && Math.max(...tabs) - Math.min(...tabs) < 0.6); await shot('ig-comments-phone'); await p.locator('.row', { hasText: 'Which song is this?' }).click(); await press('Suggest replies'); await p.waitForSelector('.suggest li'); await p.locator('.suggest li').getByRole('button', { name: 'Use this' }).first().click(); await press('Post reply on Instagram'); await p.waitForSelector('text=Reply posted'); ok('a reviewed reply is posted', true); ok('and the tab bar counts it at once', (await badge.count() ? Number(await badge.innerText()) : 0) === due - 1);
    const main = () => p.locator('main').innerText(), sent = () => wrote.filter((w) => !/media/.test(w));
    ok('one reply went out, only the one she pressed', sent().join() === 'POST /55/replies');
    await open('instagram/overview'); await p.waitForSelector('.versus li'); const text = await main(); ok('account numbers come from Instagram', /48,210/.test(text) && /1,700/.test(text) && /88%/.test(text)); ok('a number Instagram left out says so', /Profile visits\s+Not available/.test(text)); await shot('ig-overview-phone', true);
    await open('instagram/posts'); await p.locator('.media button', { hasText: 'Older terrace song' }).click(); await p.waitForSelector('.sheet .figures'); ok('a post shows every number or why not', /Views\s+500/.test(await p.locator('.sheet').innerText()) && /Skipped in the first 3 seconds\s+Not available/.test(await p.locator('.sheet').innerText())); await p.waitForTimeout(350); await shot('ig-post-phone');
    await p.locator('.sheet input[role=switch]').click(); await p.waitForSelector('text=Comments are off for this post'); ok('comments can be turned off for a post', sent().at(-1) === 'POST /900'); await p.keyboard.press('Escape');
    fresh.push({ id: '960', caption: 'Posted in the Instagram app', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/fresh/', timestamp: past(0), like_count: 3, comments_count: 0 });
    await press('Check now'); await p.waitForTimeout(5600); await open('home'); await open('instagram/posts'); await p.waitForSelector('.media em:has-text("New")'); ok('a new reel arrives and is marked', /Posted in the Instagram app/.test(await main())); await shot('ig-posts-phone', true);
    await open('home'); await p.waitForSelector('text=from Instagram'); ok('Home mentions it', true);
    await open('instagram/comments'); await p.getByLabel('Show', { exact: true }).selectOption('all'); await p.locator('.row', { hasText: 'Which song is this?' }).click(); await press('Hide'); await p.waitForSelector('em:has-text("Hidden")'); const n = sent().length; await press('Delete'); ok('deleting asks first', sent().length === n && await p.getByRole('button', { name: 'Delete it for good' }).isVisible()); await shot('ig-comments-phone', true); await press('Keep it');
    await open('instagram/mentions'); await p.waitForSelector('text=terracecafe'); await p.locator('.row').first().click(); await shot('ig-mentions-phone', true);
    await open('instagram/messages'); await p.locator('.dm-row', { hasText: 'old.friend' }).click(); await p.waitForSelector('.dm-closed'); ok('after 24 hours there is no send button', !(await p.getByRole('button', { name: 'Send on Instagram' }).count()) && /24 hours/.test(await main())); await p.getByLabel('All messages').click(); await p.locator('.dm-row', { hasText: 'rhea.sings' }).click(); await field('Your message').fill('Yes, Saturday!'); ok('nothing is sent while typing', !sent().includes('POST /77/messages')); await shot('ig-messages-phone', true); await press('Send on Instagram'); await p.waitForSelector('.dm-talk p:has-text("Saturday")'); ok('one message is sent', sent().filter((w) => w === 'POST /77/messages').length === 1);
    await p.setViewportSize(desktop.viewport); for (const t of ['overview', 'posts', 'comments', 'messages']) { await open(`instagram/${t}`); await p.waitForTimeout(350); await shot(`ig-${t}-desktop`, true); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`instagram ${t} fits a computer`, wide <= 0); }
  },
  async inbox() {
    await open('home'); await press('Connect Instagram'); await p.waitForSelector('text=Connected as', { timeout: 10_000 }); for (let i = 0; i < 40 && !(await p.evaluate(async () => { const o = await (await fetch('/api/instagram/overview')).json(); return o.stats && o.imported; })); i++) await p.waitForTimeout(150);
    await open('instagram/comments'); await p.getByLabel('Show', { exact: true }).selectOption('all'); await press('Get new comments'); await p.waitForSelector('.row:has-text("Kesariya")'); const sent = () => wrote.filter((w) => !/oauth/.test(w)), start = sent().length;
    await press('Sort comments'); await p.waitForSelector('.filters button:has-text("Song request")', { timeout: 15_000 }); ok('comments are sorted into kinds', true); await shot('inbox-sorted', true);
    await p.locator('.filters button', { hasText: 'Song request' }).click(); ok('and can be filtered', (await p.locator('.rows .row').count()) === 1);
    await p.locator('.row', { hasText: 'Kesariya' }).click(); await field(/^Your reply/).fill('Working on it!'); await press('Save this one'); ok('typing and saving a reply sends nothing', sent().length === start); await shot('inbox-reply', true);
    await press('Send it as a private message'); await p.waitForSelector('.toast:has-text("Private message sent")'); ok('one private message goes out', sent().slice(start).join() === 'POST /77/messages');
    await p.locator('.filters button', { hasText: 'Question' }).click(); await p.locator('.row', { hasText: 'Which song' }).click(); await p.waitForTimeout(200); ok('an old comment has no private message button', !(await p.getByRole('button', { name: 'Send it as a private message' }).count()));
    await press('Saved replies'); await press('Working on it!'); ok('a saved reply fills the box', (await field(/^Your reply/).inputValue()) === 'Working on it!');
    await open('instagram/questions'); await press('Group the questions'); await p.waitForSelector('.hook'); await press('Save the answer'); await p.waitForTimeout(200); ok('a common answer is kept', (await items('snippet')).some((x) => x.type === 'faq')); await shot('inbox-questions', true);
    await open('instagram/people'); await p.waitForSelector('text=@rhea.k'); ok('regulars are people who came back', !/neha|old\.fan/.test(await p.locator('main').innerText())); await shot('inbox-people', true);
    await open('music/requests'); await p.waitForSelector('text=Kesariya'); await press('Add to songs'); await p.waitForSelector('text=In your songs'); ok('a request becomes a song', (await items('song')).some((x) => x.title === 'Kesariya' && !x.sample)); await shot('inbox-requests', true);
    await open('instagram/posts'); await p.locator('.media button', { hasText: 'Older terrace song' }).click(); await field('Add a comment as @damnitavni').fill('Thank you all'); const n = sent().length; await press('Post comment on Instagram'); await p.waitForSelector('.toast:has-text("Comment posted")'); ok('a comment under a post goes once', sent().slice(n).join() === 'POST /900/comments'); await p.keyboard.press('Escape');
    for (const w of [390, 1280]) { await p.setViewportSize({ width: w, height: 860 }); for (const r of ['instagram/comments', 'instagram/questions', 'instagram/people', 'insights/goal', 'insights/review', 'insights/remake', 'insights/times']) { await open(r); await p.waitForTimeout(250); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${r} fits ${w}`, wide <= 0); } }
    await open('insights/goal'); await field('Followers to reach').fill('2,000'); await press('Set this goal'); await p.waitForSelector('text=300 to go'); ok('a goal starts from the real count', (await items('goal'))[0].from === 1700); await shot('inbox-goal', true);
    await open('profile/settings'); await p.waitForSelector('text=Copy the link'); const link = await p.getByRole('link', { name: 'Download once' }).getAttribute('href'); const ics = await (await browser.newContext()).request.get(`${local}${new URL(link!).pathname}`); ok('the calendar link opens without signing in', (await ics.text()).startsWith('BEGIN:VCALENDAR')); await shot('inbox-settings', true);
  },
  async making() {
    await open('content/hooks'); await field('Save an opening').fill('Nobody sings this one'); await press('Save'); await press('Start a project with it'); await p.waitForSelector('.project .title'); const pid = (await items('project')).find((x) => x.hook === 'Nobody sings this one')!.id; ok('an opening starts a project', true);
    await p.locator('.title').fill('Terrace medley'); await step('Idea'); await field('Script').fill('One. Two.'); await step('Details'); await press('Save as template'); await open('content/templates'); await p.locator('.row', { hasText: 'Terrace medley' }).click(); await p.waitForTimeout(300); await shot('making-template'); await press('Start a project'); await p.waitForTimeout(300); ok('a template starts another', (await items('project')).filter((x) => x.script === 'One. Two.').length === 2);
    await open('content/carousels'); await press('New carousel'); await field('Name').fill('Five lines'); await field('Slide 1 title').fill('Songs for a rainy evening'); await press('Add a slide'); await field('Slide 2 title').fill('Start with something slow'); await p.locator('.sheet').getByLabel('Text').last().fill('Then let the room settle before the big one.'); await p.locator('.sheet .choice label', { hasText: 'Rose' }).click(); await p.waitForTimeout(500); await shot('making-carousel'); await p.locator('.deck canvas').first().screenshot({ path: path.join(shots, 'making-slide.png') });
    await press('Save to a project'); await p.waitForSelector('.project .title', { timeout: 20_000 }); const car = (await items('project')).find((x) => x.title === 'Five lines')!; ok('slides become pictures in a carousel project', car.format === 'Carousel' && car.finalIds.length === 2);
    await p.waitForTimeout(1200); await open(`content/project/${pid}`); await p.evaluate(async ([id, f]) => { await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: [{ ...JSON.parse(localStorage.getItem('avni-data')!).items[id], fileIds: [f], updatedAt: Date.now() + 5 }] }) }); }, [pid, car.finalIds[0]]); await p.reload(); await p.waitForTimeout(1200);
    await step('Post'); await press('Make a cover'); await p.locator('.sheet').getByLabel('Title').fill('Rainy evening songs'); await p.waitForTimeout(500); await shot('making-cover'); await press('Use this cover'); await p.waitForSelector('.toast:has-text("Cover saved")'); ok('a cover is saved to the project', !!(await item(pid)).coverId);
    await field('Caption').fill('Terrace songs tonight'); await press('Translate'); await p.waitForSelector('.translate .suggest li'); ok('a caption can be put in another language', true);
    await open('content/boards'); await press('New moodboard'); await field('Name').fill('Rooftop'); await press('Add a prop or note'); await field('Note').fill('Fairy lights'); ok('a moodboard keeps notes', (await items('board'))[0].items[0].note === 'Fairy lights'); await shot('making-board'); await p.keyboard.press('Escape');
    { // Like an app: a panel pulls down to close, and a cover grows into its page
      const cdp = await ctx.newCDPSession(p), pull = async (by: number) => { const b = (await p.locator('.sheet[open] header h2').boundingBox())!, x = b.x + 20, y = b.y + 8; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (by * i) / 8 }] }); await p.waitForTimeout(40); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(450); };
      await open('content/boards'); await p.locator('.row', { hasText: 'Rooftop' }).click(); await p.waitForTimeout(300); await pull(16); ok('a small pull leaves the panel open', (await p.locator('.sheet[open]').count()) === 1); await pull(240); ok('pulling it down closes it', (await p.locator('.sheet[open]').count()) === 0);
      await open('content/projects'); await p.waitForTimeout(400); await p.evaluate(() => { const w = window as any; w.moved = []; const go = document.startViewTransition.bind(document); document.startViewTransition = ((x: any) => { const t = go(x); void t.ready.then(() => w.moved.push(...document.getAnimations().map((a) => (a.effect as any)?.pseudoElement ?? ''))).catch(() => {}); return t; }) as any; });
      await p.locator('.wall button').first().click(); await p.waitForSelector('.project .title'); await p.waitForTimeout(500); const moved: string[] = await p.evaluate(() => (window as any).moved); ok('a cover grows into its page', moved.some((x) => /group\(cover-/.test(x)));
    }
    await open('content/boards'); await press('New moodboard'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('an untouched one isn’t kept', (await items('board')).length === 1);
    await open('content/stories'); await press('New story plan'); await field('Name').fill('Behind the reel'); await field('What we see').fill('Mic check'); await field('Sticker').selectOption('Poll'); await p.locator('.sheet .agree input').check(); ok('a story plan tracks what is posted', (await items('storyplan'))[0].frames[0].done); await shot('making-stories'); await p.keyboard.press('Escape');
    await open('content/collabs'); await press('New collab'); await field('Name').fill('Rhea'); await field('Filming day').fill(day(3)); await press('Make it a project'); await p.waitForSelector('.project .title'); ok('a collab becomes a project', (await items('project')).some((x) => x.title === 'With Rhea' && x.shootDate === day(3)));
    await open('music/originals'); await press('New song'); await field('Title').fill('Chhat'); await field('Words').fill('Line one\nLine two'); ok('her own songs are kept', (await items('original'))[0].text.includes('Line two')); await shot('making-original'); await p.keyboard.press('Escape');
    await open('music/setlists'); await press('New setlist'); await field('Name').fill('Open mic'); await field('Add to the setlist').selectOption('other'); await field('What is it?').fill('Hello'); await press('Open to print'); await p.waitForSelector('.invoice'); ok('a setlist can be printed', /4 min/.test(await p.locator('.invoice').innerText())); await shot('making-setlist', true);
    await open('music/range'); await press('Start'); await p.waitForTimeout(3500); await shot('making-range', true); ok('range listens to the microphone', !(await p.locator('.error').count())); await press('Stop listening').catch(() => {});
    await open('calendar/filming'); await press('Plan a filming day'); for (const t of ['Terrace medley', 'Five lines'] ) { const o = p.getByLabel('Add a project').locator('option', { hasText: t }).first(); if (await o.count()) await p.getByLabel('Add a project').selectOption((await o.getAttribute('value'))!); } await p.locator('.sheet').getByLabel('Place').first().fill('Terrace'); await shot('making-filming'); await press('Set this as their shoot day'); await p.waitForTimeout(200); ok('a filming day sets the shoot days', (await items('project')).some((x) => x.shootDate === day(1))); await p.keyboard.press('Escape');
    await open('calendar/dates'); ok('key dates are listed', (await p.locator('.rows li').count()) === 12); await p.getByRole('button', { name: 'Plan a post' }).nth(1).click(); await p.waitForSelector('.project .title'); ok('and can be planned', (await items('project')).some((x) => /^For /.test(x.title)));
  },
  async business() {
    await p.evaluate(() => fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: [{ kind: 'deal', id: 'd1', brand: 'Leaf Tea', fee: '12000', stage: 'Paid', pay: 'Money', paidOn: new Date().toISOString().slice(0, 10), updatedAt: Date.now() }, { kind: 'project', id: 'pr1', dealId: 'd1', title: 'Tea on the terrace', stage: 'Published', format: 'Reel', publishedOn: new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10), updatedAt: Date.now() }, { kind: 'metric', id: 'metric-pr1', projectId: 'pr1', views: '5400', likes: '300', updatedAt: Date.now() }] }) })); await p.reload(); await p.waitForTimeout(1200);
    await open('brands/money'); ok('a paid deal counts as income by itself', /12,000/.test(await p.locator('.stats').innerText())); await press('Add an entry'); await field('What was it?').fill('Mic'); await field('Rupees').fill('4,500'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('expenses come off', /7,500/.test(await p.locator('.stats').innerText())); await shot('biz-money', true);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20_000 }), press('Download for my accountant')]); const csvText = fs.readFileSync((await dl.path())!, 'utf8'); ok('the sheet holds both', /Mic/.test(csvText) && /Leaf Tea/.test(csvText));
    await open('brands/rates'); await field('Rupees an hour for your time').fill('500'); await field('Costs').fill('1000'); await field('May they use it in ads?').selectOption('50'); ok('the fee is worked out from her own numbers', /7,500/.test(await p.locator('.big-number').first().innerText()) && /12,000/.test(await p.locator('main').innerText()) && /below your usual/.test(await p.locator('main').innerText())); await shot('biz-rates', true);
    await open('brands/contracts'); await press('New contract'); await field('Name').fill('Tea contract'); await field('Or paste the text').fill('The creator will make one reel. Payment within 45 days. The brand may use the reel in advertising for twelve months across all channels.'); await press('Explain it to me'); await p.waitForSelector('.contract h3', { timeout: 10_000 }); ok('a contract is explained', true); await shot('biz-contract', true); await p.keyboard.press('Escape');
    await open('brands/reports'); await p.locator('.row', { hasText: 'Leaf Tea' }).click(); await p.waitForSelector('.paper'); const t = await p.locator('.paper').innerText(); ok('a report shows her numbers and says they were typed in', /5,400/.test(t) && /entered by hand/.test(t) && !/Reach\s+0/.test(t)); await shot('biz-report', true);
    await p.evaluate(() => { const now = Date.now(); return fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: Array.from({ length: 24 }, (_, i) => [{ kind: 'project', id: `g-${i}`, title: `Reel ${i}`, stage: 'Published', format: 'Reel', time: ['08:30', '13:00', '18:30', '21:00'][i % 4], publishedOn: new Date(now - (i ? 5 + i * 9 : 1) * 864e5).toISOString().slice(0, 10), updatedAt: now }, { kind: 'metric', id: `metric-g-${i}`, projectId: `g-${i}`, views: String(i === 23 || !i ? 9000 : 900 + ((i * 733) % 2100) + (i % 4 === 2 ? 1500 : 0)), saves: String(20 + i), likes: String(100 + i * 7), updatedAt: now }]).flat() }) }); }); await p.reload(); await p.waitForTimeout(1200);
    await open('insights/times'); await p.waitForSelector('.heat'); ok('best times come from her posts', /Evening|No clear one/.test(await p.locator('.stats').innerText())); await shot('biz-times', true);
    await open('insights/remake'); ok('an old hit is worth remaking', /Reel 23/.test(await p.locator('main').innerText())); await shot('biz-remake', true);
    await open('insights/review'); await p.waitForTimeout(500); await shot('biz-review', true); const [pic] = await Promise.all([p.waitForEvent('download', { timeout: 20_000 }), press('Save as a picture')]); ok('the review saves as a picture', fs.statSync((await pic.path())!).size > 20_000);
    await open('home'); ok('Home points out a post that is ahead', await p.getByText(/is ahead of your usual/).first().isVisible()); await shot('biz-home', true);
    await open('music/songs');
  },
  async plan() {
    await open('calendar/calendar'); const start = await items('project'), me = start.find((x) => x.id === 'sample-project-2'), month = day(0).slice(0, 7), target = `${month}-${me.date.slice(8) === '11' ? '12' : '11'}`;
    if (me.date.startsWith(month)) { await drag(`[data-drag="post:${me.id}"]`, `[data-drop="${target}"]`); ok('dragging moves the post day', (await item(me.id)).date === target); }
    else { await field('Next month').click(); await p.waitForTimeout(200); const t2 = `${me.date.slice(0, 7)}-${me.date.slice(8) === '15' ? '16' : '15'}`; await drag(`[data-drag="post:${me.id}"]`, `[data-drop="${t2}"]`); ok('dragging moves the post day', (await item(me.id)).date === t2); }
    await press('Undo'); ok('and can be undone', (await item(me.id)).date === me.date);
    await p.setViewportSize({ width: 820, height: 860 }); await open('calendar/pipeline'); await drag(`[data-drag="${me.id}"]`, '[data-drop="Ready for review"]'); ok('dragging moves the stage', (await item(me.id)).stage === 'Ready for review'); await shot('plan-pipeline');
    await drag(`[data-drag="${me.id}"]`, '[data-drop="Scheduled"]'); ok('scheduling goes through review', /content\/review/.test(await p.evaluate(() => location.hash)) && (await item(me.id)).stage === 'Ready for review');
    await p.setViewportSize(desktop.viewport); await open('brands/deals'); await field('Paste it here').fill('Hi, we would love one reel for our jewellery brand, budget 6000.'); await press('Turn it into a deal'); await p.waitForSelector('.reply'); ok('a message becomes a deal with a draft reply', (await items('deal')).some((d) => !d.sample)); await shot('plan-inquiry', true);
    await p.locator('.row').first().click(); await press('Split into payments'); await p.locator('.sheet').getByLabel('Amount').fill('6000'); await press('Add a deliverable'); await shot('plan-deal'); await press('Make a project for it'); await p.waitForTimeout(150); ok('deliverable gets a linked project', (await items('project')).some((x) => x.dealId && !x.sample));
    await press('Make an invoice'); await p.waitForSelector('.invoice'); ok('cannot be saved before it is checked', !(await p.getByRole('button', { name: 'Save as PDF' }).count())); await press('Edit'); await field('How to pay you').fill('UPI test'); await field('To').fill('Test brand'); await p.locator('.sheet').getByRole('button', { name: 'Done' }).click(); await press('I’ve checked every detail'); ok('after checking it can be saved', await p.getByRole('button', { name: 'Save as PDF' }).isVisible()); await shot('plan-invoice', true);
    await press('Edit'); await field('Number').fill('009'); await p.locator('.sheet').getByRole('button', { name: 'Done' }).click(); ok('editing asks for a new check', await p.getByRole('button', { name: 'I’ve checked every detail' }).isVisible());
    const kit = await browser.newContext(phone), q = await kit.newPage(); await q.goto(`${url}/kit`); await q.waitForTimeout(400); ok('media kit is private at first', /isn’t public/.test(await q.innerText('body')));
    await open('profile/kit'); await p.getByRole('switch', { name: /Make my media kit public/ }).click(); await settle(); await q.reload(); await q.waitForSelector('.kit'); ok('and public only when she says so', true); await q.screenshot({ path: path.join(shots, 'plan-kit-public.png'), fullPage: true });
    await open('profile/voice'); await field('Add an example').fill('kya scene hai'); await press('Add example'); ok('voice example saved', (await item('voice')).examples.length === 1);
    await open('profile/settings'); await press('Change limits'); await field('Writing limit, rupees a month').fill('0'); await press('Save limits'); await p.waitForTimeout(300); await open('content/projects'); await press('New project'); await p.locator('.title').fill('Limit test'); await step('Film'); await press('Suggest a shot list'); ok('the spending limit stops AI', await p.waitForSelector('.toast:has-text("limit")').catch(() => null)); errors.splice(0, errors.length, ...errors.filter((e) => !/402/.test(e)));
    await open('insights/experiments'); await press('New experiment'); await field('Name').fill('Shorter'); await p.locator('.sheet').getByRole('button', { name: 'Done' }).click(); ok('experiment saved', (await items('experiment')).some((x) => x.title === 'Shorter'));
    await open('profile/settings'); await press('Delete everything'); await field('Type your password to confirm').fill('wrong'); await press('Delete everything for good'); await p.waitForTimeout(400); ok('deleting needs the right password', (await items('deal')).length > 0); errors.splice(0, errors.length, ...errors.filter((e) => !/40[13]|429/.test(e)));
  },
  async team() {
    await settle(); await open('team'); await field('Name').fill('Editor One'); await field('Email').fill('editor@example.com'); await shot('team-invite', true); await press('Create invite link'); await p.waitForSelector('#link');
    const link = await p.locator('#link').inputValue(); ok('an invite link is made', /#invite=/.test(link)); ok('they show as still to join', await p.getByText('1 still to join').isVisible()); await p.waitForTimeout(300); await shot('team', true);
    await open('brands/deals'); await press('New deal'); await field('Brand').fill('Quiet brand'); await press('Done'); await settle();
    const c2 = await browser.newContext(desktop), q = await c2.newPage(); watch(q); await q.goto(link); await q.waitForSelector('#new-password'); await shot2(q, 'team-welcome'); await q.fill('#new-password', 'editor-pass'); await q.click('text=Save and open the studio'); await q.waitForSelector('.sidebar');
    const nav = () => q.locator('.sidebar nav').innerText(); ok('a member sees no brands, agents or team', !/Brands|Agents|Team/.test(await nav()) && /Create/.test(await nav())); ok('greeted by their own name', /Editor/.test(await q.locator('h1').innerText()));
    await q.waitForTimeout(900); const kept = () => q.evaluate(() => localStorage.getItem('avni-data') ?? ''); ok('the deal never reaches their device', !/Quiet brand/.test(await kept())); await shot2(q, 'team-member-home');
    for (const r of ['brands/deals', 'team', 'profile/settings', 'agents/ask', 'instagram/messages', 'calendar/calendar', 'music/requests', 'insights/results', 'profile/voice', 'content/projects']) { await open(r, q); await q.waitForTimeout(150); ok(`${r} shows no deal`, !/Quiet brand/.test(await q.locator('main').innerText())); }
    await open('team'); await p.getByRole('button', { name: 'Change Editor One' }).click(); await p.locator('.sheet').getByRole('switch', { name: /Brands and money/ }).click(); await p.waitForTimeout(300); await shot('team-person'); await press('Done');
    await q.evaluate(() => dispatchEvent(new Event('online'))); await q.waitForSelector('.sidebar a[href="#/brands"]'); await open('brands/deals', q); ok('access arrives without signing in again', await q.getByText('Quiet brand').first().waitFor({ timeout: 5000 }).then(() => true, () => false));
    await p.getByRole('button', { name: 'Change Editor One' }).click(); await press('Remove…'); await press('Remove Editor One'); await p.waitForTimeout(300); ok('removed from the list', !(await p.locator('.people').innerText()).includes('Editor One'));
    await q.evaluate(() => dispatchEvent(new Event('online'))); await q.waitForSelector('#password'); ok('they are signed out and nothing is left behind', !/Quiet brand/.test(await kept())); errors.splice(0, errors.length, ...errors.filter((e) => !/401/.test(e))); await shot2(q, 'signin');
    await open('profile/account'); await shot('account');
  },
  async agents() {
    await open('content/projects'); await press('New project'); await p.locator('.title').fill('Terrace evening'); await settle(); const pid = (await items('project')).find((x) => x.title === 'Terrace evening')!.id;
    await open('agents/team'); await p.waitForSelector('.agents li'); ok('nine agents, none running by themselves', (await p.locator('.agents > li').count()) === 9 && !(await p.locator('.agents input:checked').count()));
    ok('the comment helper waits for Instagram', await p.getByRole('button', { name: 'Run Comment helper' }).isDisabled());
    await press('Run Planner'); await p.waitForSelector('.proposals > li', { timeout: 10_000 }); await p.waitForTimeout(400); await shot('agents-team', true);
    ok('nothing changes before she accepts', !(await item(pid)).date && !(await items('todo')).length && (await items('suggestion')).length === 3);
    await press('Change the dates'); await p.waitForTimeout(300); ok('accepted dates are set', !!(await item(pid)).date); await p.locator('.toast').getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(300); ok('and can be undone', !(await item(pid)).date && (await p.locator('.proposals > li').count()) === 3);
    await press('Add to my list'); await p.waitForTimeout(300); ok('a task goes on her list', (await items('todo')).length === 1);
    await press('Start this project'); await p.waitForTimeout(300); ok('a project starts with its shots', (await items('project')).some((x) => x.id !== pid && x.shots.length === 3));
    await p.locator('.agents > li', { hasText: 'suggests a realistic week' }).locator('label').click(); await p.waitForSelector('text=Planner will run every Monday'); ok('an agent can be switched on', (await p.locator('.agents input:checked').count()) === 1);
    await press('Run Results coach'); await p.waitForSelector('text=Not enough numbers yet'); ok('an agent says when there is nothing to do', true);
    ok('the feedback agent waits for Instagram', await p.getByRole('button', { name: 'Run Audience feedback' }).isDisabled());
    await press('Run What’s working'); await p.waitForSelector('text=It needs at least five posts'); ok('no report without enough posts', !(await items('report')).length);
    await p.evaluate(async () => { const now = Date.now(), views = [100, 200, 300, 400, 2000, 90]; await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: views.flatMap((v, i) => [{ kind: 'project', id: `seen-${i}`, title: `Posted ${i}`, stage: 'Published', format: 'Reel', publishedOn: new Date(now - (6 + i * 3) * 864e5).toISOString().slice(0, 10), updatedAt: now }, { kind: 'metric', id: `metric-seen-${i}`, projectId: `seen-${i}`, views: String(v), saves: '9', updatedAt: now }]) }) }); });
    await open('agents/reports/dos'); await press('Run'); await p.waitForSelector('.findings li', { timeout: 10_000 }); await p.locator('.findings summary').first().click(); await p.waitForTimeout(300);
    ok('a report shows her real numbers as evidence', /Posted \d.*views/.test(await p.locator('.findings').innerText())); await shot('agents-report', true);
    const before = (await items('todo')).length; await p.locator('.findings .good').getByRole('button', { name: 'Add to my list' }).first().click(); await p.waitForTimeout(200); ok('a do can go on her list', (await items('todo')).length === before + 1);
    await open('home'); ok('Home keeps the dos and don’ts out of the way', !(await p.locator('.brief-dos').count())); await press('Arrange Home'); await p.locator('.sheet').getByRole('checkbox', { name: 'Dos and don’ts' }).check(); await press('Done'); ok('and shows them once asked', (await p.locator('.brief-dos li').count()) >= 2);
    await open('agents/ask'); await field('Your question').fill('What should I film?'); await p.keyboard.press('Enter'); await p.waitForSelector('.talk .agent .proposals > li', { timeout: 15_000 }); ok('Ask answers with suggestions', /Suggested reply/.test(await p.locator('.talk').innerText())); await p.waitForTimeout(400); await shot('agents-ask');
    await open('home'); ok('Home says suggestions are waiting', await p.getByText(/suggestions? from your agents/).isVisible()); await shot('agents-home', true);
    await open('agents/ask'); ok('the conversation is still there', (await p.locator('.talk .her').count()) === 1);
  },
};
const PAGES = ['home', 'content/projects', 'content/ideas', 'content/project/sample-project-1', 'content/review/sample-project-1', 'music/songs', 'music/recordings', 'music/practice', 'music/originals', 'music/setlists', 'music/range', 'music/requests', 'content/hooks', 'content/templates', 'content/boards', 'content/carousels', 'content/stories', 'content/collabs', 'calendar/calendar', 'calendar/pipeline', 'calendar/filming', 'calendar/dates', 'calendar/log', 'team', 'profile/account', 'agents/team', 'agents/reports', 'agents/reports/dos', 'agents/ask', 'brands/deals', 'brands/invoices', 'brands/money', 'brands/rates', 'brands/contracts', 'brands/reports', 'insights/times', 'insights/remake', 'insights/review', 'insights/goal', 'insights/results', 'insights/memo', 'insights/experiments', 'instagram/overview', 'instagram/posts', 'instagram/comments', 'profile/kit', 'profile/voice', 'profile/settings'];
async function tour() {
  const size = part.split('-')[1];
  await settle();
  await open('home'); await press('Connect Instagram'); await p.waitForSelector('text=Signing in isn’t switched on yet'); ok('connecting explains what is missing', (await p.locator('.sheet .status-list .no').count()) === 2); await p.waitForTimeout(400); await shot(`${part.slice(5)}-connect`); await press('Done');
  for (const r of [...PAGES, ...Object.values(areas).flatMap((a) => a.pages)]) {
    await open(r); await p.waitForTimeout(250); await shot(`${size}-${r.replace(/\//g, '-')}`, true);
    const faults = await p.evaluate(() => {
      const out: string[] = [], wide = document.documentElement.scrollWidth - innerWidth;
      if (wide > 0) out.push(`page is ${wide}px too wide`);
      for (const el of document.querySelectorAll<HTMLElement>('main button, main a, main input, main select, main textarea')) {
        if (!el.offsetParent) continue;
        const r = el.getBoundingClientRect(), name = el.getAttribute('aria-label') || (el as HTMLInputElement).labels?.[0]?.textContent || el.textContent?.trim();
        if (!name) out.push(`no name: ${el.outerHTML.slice(0, 80)}`);
        if (r.height < 30 && r.width && getComputedStyle(el).display !== 'inline' && !['checkbox', 'radio', 'range'].includes((el as HTMLInputElement).type) && !el.closest('.strip')) out.push(`small target ${Math.round(r.height)}px: ${name}`);
      }
      const loud = [...new Set([...document.querySelectorAll<HTMLElement>('main .btn.solid')].filter((b) => b.offsetParent && !b.closest('.kit') && !(b as HTMLButtonElement).disabled).map((b) => b.textContent!.trim()))];
      if (loud.length > 1) out.push(`${loud.length} main buttons: ${loud.join(', ')}`);
      return out;
    });
    ok(`${r}${faults.length ? `: ${[...new Set(faults)].slice(0, 4).join('; ')}` : ''}`, !faults.length);
  }
  for (const [r, b] of [['content/ideas', '.ideas-wall button'], ['music/songs', '.rows button.row'], ['brands/deals', '.rows button.row'], ['insights/experiments', '.rows button.row']]) { await open(r); await p.locator(b).first().click(); await p.waitForTimeout(350); await shot(`${size}-sheet-${r.split('/')[1]}`); const wide = await p.evaluate(() => { const s = document.querySelector('.sheet')!; return s.scrollWidth - s.clientWidth; }); ok(`${r} sheet fits`, wide <= 0); }
}
try {
  await p.goto(fs.readFileSync(path.join(dir, 'invite.txt'), 'utf8').split('\n')[0]); await p.waitForSelector('#new-password'); if (part.startsWith('tour')) await shot(`${part.split('-')[1]}-door`);
  await p.fill('#new-password', 'test-pass-1'); await p.click('text=Save and open the studio'); await p.waitForSelector('.samplebar');
  await (area ? area.checks(tools) : (parts[part] ?? tour)());
} catch (e) { ok(`stopped: ${(e as Error).message.split('\n').slice(0, 9).join(' | ')}`, false); await shot(`${part}-stopped`).catch(() => {}); }
ok(`no browser errors${errors.length ? `: ${[...new Set(errors)].slice(0, 5).join(' | ')}` : ''}`, !errors.length);
const serious = log.split('\n').filter((l) => /Error|at .*\.ts/.test(l)); if (serious.length) console.log(serious.slice(0, 8).join('\n'));
await ctx.unrouteAll({ behavior: 'ignoreErrors' }); insta.close(); await browser.close(); server.kill('SIGTERM'); fs.rmSync(dir, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
