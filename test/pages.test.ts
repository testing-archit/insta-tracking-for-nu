import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';
import { start } from './harness.ts';

let t: Awaited<ReturnType<typeof start>>;
before(async () => { t = await start(); });
after(() => t.stop());
const open = (url: string) => t.call('GET', url, undefined, { cookie: '' });
const kit = { id: 'kit', kind: 'kit', name: 'Avni Test', handle: 'damnitavni', bio: 'Sings at night', email: 'hi@example.com', rates: [{ what: 'One reel', price: '₹9,999' }], showRates: false };

test('the media kit is closed until she publishes it, up to date after every change, and closed again at once', async () => {
  assert.match((await open('/kit')).text, /isn’t public/);
  await t.put({ ...kit, published: false }); const off = await open('/kit'); assert.match(off.text, /isn’t public/); assert.doesNotMatch(off.text, /Avni Test|One reel/);
  await t.put({ ...kit, published: true }); const on = await open('/kit');
  assert.match(on.text, /Avni Test/); assert.match(on.text, /<title>Avni Test, media kit<\/title>/); assert.match(on.text, /One reel/); assert.doesNotMatch(on.text, /9,999/, 'rates stay hidden');
  assert.equal((await open('/kit')).headers.get('x-nextjs-cache'), 'HIT', 'the next visitor gets the ready-made page');
  await t.put({ ...kit, published: true, bio: 'Sings in the morning' }); const next = (await open('/kit')).text; assert.match(next, /in the morning/); assert.doesNotMatch(next, /at night/);
  await t.put({ ...kit, published: false }); assert.match((await open('/kit')).text, /isn’t public/);
});

test('an address with a private link never shows or stores the kit in the page itself', async () => {
  await t.put({ ...kit, published: true });
  for (const at of ['/kit?c=anything-at-all-here', '/kit?k=other']) assert.doesNotMatch((await open(at)).text, /Avni Test|One reel/);
});

test('the link page shows only what is ticked, and only while it is public', async () => {
  assert.match((await open('/links')).text, /isn’t public/);
  const page = { id: 'linkpage', kind: 'linkpage', name: 'Avni Links', published: true, links: [{ id: 'a', name: 'Shown', url: 'https://example.com/a', show: true }, { id: 'b', name: 'Hidden one', url: 'https://example.com/b', show: false }], releaseIds: [], gigIds: [] };
  await t.put(page); const on = (await open('/links')).text; assert.match(on, /Shown/); assert.doesNotMatch(on, /Hidden one|example\.com\/b/);
  await t.put({ ...page, published: false }); assert.doesNotMatch((await open('/links')).text, /Avni Links/);
});

test('the data behind a page is not kept anywhere either', async () => {
  const ask = (at: string) => t.call('GET', at, undefined, { cookie: '', rsc: '1' }); let r = await ask('/kit'); if (r.status === 307) r = await ask(r.headers.get('location')!); assert.match(r.headers.get('content-type')!, /x-component/); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-cache');
});

test('every page allows only its own scripts, and is never kept by a browser or a CDN', async () => {
  for (const at of ['/', '/kit', '/links', '/kit?c=x']) {
    const { status, headers, text } = await open(at), rule = headers.get('content-security-policy')!, scripts = [...text.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)];
    assert.equal(status, 200, at); assert.equal(headers.get('cache-control'), 'no-cache', at); assert.ok(scripts.length, at);
    assert.doesNotMatch(rule.split(';').find((x) => x.includes('script-src'))!, /unsafe/);
    for (const [, code] of scripts) assert.ok(rule.includes(`'sha256-${crypto.createHash('sha256').update(code).digest('base64')}'`), at);
  }
});

test('the app’s own files can be kept for good, and the offline worker lists them all', async () => {
  const js = (await open('/')).text.match(/\/_next\/static\/[^"]+\.js/)![0], file = await open(js), sw = await open('/sw.js');
  assert.match(file.headers.get('cache-control')!, /immutable/); assert.ok(sw.text.includes(js)); assert.doesNotMatch(sw.text, /'BUILD'|'FILES'/);
  for (const f of JSON.parse(sw.text.match(/FILES = (\[.*?\]);/)![1])) assert.equal((await open(f)).status, 200, f);
});

test('nobody else can ask for the pages to be made again, and missing files are missing', async () => {
  assert.equal((await t.call('POST', '/remake', {}, { cookie: '' })).status, 404);
  assert.equal((await open('/remake')).status >= 400, true); assert.equal((await open('/nothing.js')).status, 404);
  assert.equal((await open('/some/old/address')).status, 200);
});
