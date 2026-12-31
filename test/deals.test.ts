import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { start } from './harness.ts';
import { blank } from '../shared/constants.ts';
import { brandKey, brandRecord, cancelWords, clashes, dealEvents, oddities, priceLines } from '../shared/areas/deals.ts';

let t: Awaited<ReturnType<typeof start>>;
const out = { cookie: '' }, from = (ip: string) => ({ cookie: '', 'x-forwarded-for': ip }), CODE = 'a'.repeat(32), PRIVATE = 'b'.repeat(32);
const kit = { id: 'kit', kind: 'kit', name: 'Avni', handle: 'damnitavni', bio: 'Main words', about: 'Main secret', email: 'singer@example.com', stats: [{ label: 'Followers', value: '1,700' }], work: [{ brand: 'Main client', what: 'Reel' }], rates: [{ what: 'One reel', price: '₹9,999' }] };
before(async () => { t = await start(); }, { timeout: 30_000 });
after(() => t.stop());
const see = (q: string) => t.call('GET', `/api/kits/view?${q}`, undefined, out);
const form = { brand: 'Leaf Tea', email: 'hi@leaftea.example', asks: 'One reel about our monsoon tea.' };

test('nothing opens while the kits are private, and a separate kit opens alone', async () => {
  await t.put({ ...kit, published: false }); await t.put({ id: 'v1', kind: 'kitver', title: 'Music', slug: 'music-abc123', published: false, bio: 'Music words', showStats: false, rates: [{ what: 'A song', price: '₹5,000' }] });
  await t.put({ id: 'l1', kind: 'kitlink', name: 'Leaf Tea', code: CODE, kitId: 'kit' });
  for (const q of ['', 'k=music-abc123', `c=${CODE}`, 'c=nope', 'k=nope', 'c=']) assert.equal((await see(q)).status, 404, q);
  assert.equal((await t.call('POST', '/api/kits/enquiry', form, from('9.9.9.1'))).status, 404, 'no form either');
  await t.put({ id: 'v1', kind: 'kitver', title: 'Music', slug: 'music-abc123', published: true, bio: 'Music words', showStats: false, rates: [{ what: 'A song', price: '₹5,000' }] });
  const got = await see('k=music-abc123');
  assert.equal(got.json.bio, 'Music words'); assert.doesNotMatch(got.text, /Main|1,700|5,000|9,999/); assert.equal(got.json.form, true);
  assert.equal((await see('')).status, 404, 'the main one stays private'); assert.equal((await see(`c=${CODE}`)).status, 404);
});
test('a private link opens one kit until its date, with rates only if she chose that', async () => {
  const link = (p: object) => t.put({ id: 'l2', kind: 'kitlink', name: 'Secret Co', code: PRIVATE, kitId: 'kit', secret: true, until: '2099-01-01', ...p });
  await link({}); let got = await see(`c=${PRIVATE}`);
  assert.equal(got.status, 200); assert.doesNotMatch(got.text, /9,999|Secret Co/); assert.equal(got.json.form, false, 'no form while the kit is private');
  assert.equal((await t.call('POST', '/api/kits/enquiry', { ...form, c: PRIVATE }, from('9.9.9.1'))).status, 404);
  await link({ showRates: true }); assert.match((await see(`c=${PRIVATE}`)).text, /9,999/); assert.equal((await see('')).status, 404);
  await link({ until: '2020-01-01' }); assert.equal((await see(`c=${PRIVATE}`)).status, 404, 'closed after its date');
  await link({ until: '' }); assert.equal((await see(`c=${PRIVATE}`)).status, 404, 'needs a date');
  await link({ kitId: 'gone' }); assert.equal((await see(`c=${PRIVATE}`)).status, 404, 'a deleted kit doesn’t fall back to the main one');
  await link({ deleted: true }); assert.equal((await see(`c=${PRIVATE}`)).status, 404);
});
test('views are counted by link, without the team’s own and without who looked', async () => {
  await t.put({ ...kit, published: true });
  await t.call('POST', '/api/kits/seen', { c: CODE }, from('8.8.8.8')); await t.call('POST', '/api/kits/seen', { c: CODE }, from('8.8.4.4')); await t.call('POST', '/api/kits/seen', {}, from('8.8.8.8')); await t.call('POST', '/api/kits/seen', { c: CODE });
  const rows = (await t.call('GET', '/api/kits/views')).json;
  assert.deepEqual(rows.map((r: any) => [r.link, r.kit, r.n]).sort(), [['', 'kit', 1], ['l1', 'kit', 2]]);
  assert.deepEqual(t.db.all('PRAGMA table_info(kit_views)').map((c: any) => c.name), ['day', 'link', 'kit', 'n']);
  const cookie = await t.member(['post', 'inbox']); assert.equal((await t.call('GET', '/api/kits/views', undefined, { cookie })).status, 403); assert.equal((await t.call('GET', '/api/kits/views', undefined, out)).status, 401);
  const kinds = new Set((await t.call('POST', '/api/sync', { since: 0, changes: [] }, { cookie })).json.items.map((x: any) => x.kind)); for (const k of ['kit', 'kitver', 'kitlink', 'quote', 'brandnote', 'deal']) assert.ok(!kinds.has(k), k);
});
test('the form makes one careful inquiry and nothing else', async () => {
  const deals = () => t.db.allItems('deal'), send = (b: object, ip = '7.7.7.7') => t.call('POST', '/api/kits/enquiry', { ...form, ...b }, from(ip));
  assert.equal((await send({ website: 'http://spam' })).status, 200); assert.equal(deals().length, 0, 'the trap says thanks and saves nothing');
  assert.equal((await send({ email: 'nope' })).status, 400); assert.equal((await send({ asks: 'x'.repeat(1501) })).status, 400); assert.equal((await send({ brand: { a: 1 } })).status, 400); assert.equal(deals().length, 0);
  assert.equal((await send({ c: CODE, contact: 'Rhea\u0000\u202e', budget: '20k', stage: 'Paid', fee: '1', paidOn: '2026-01-01' })).status, 200);
  const [d] = deals() as any[]; assert.equal(d.stage, 'Inquiry'); assert.equal(d.fee, ''); assert.equal(d.paidOn, ''); assert.equal(d.via, 'l1'); assert.equal(d.source, 'kit'); assert.equal(d.contact, 'Rhea'); assert.match(d.brief, /monsoon tea[\s\S]*20k/); assert.doesNotMatch(d.brief, /leaftea|Rhea/);
  for (let i = 0; i < 3; i++) assert.equal((await send({})).status, 200); assert.equal((await send({})).status, 429); assert.equal((await send({}, '6.6.6.6')).status, 200, 'others can still write');
});
const deal = (p: object) => ({ ...(blank as any).deal, id: Math.random().toString(36), kind: 'deal', updatedAt: 1, ...p });
test('promises that clash are found both ways, and only while they overlap', () => {
  const tea = deal({ id: 'a', brand: 'Leaf Tea', stage: 'Agreed', category: 'Food and drink', exclusive: [{ id: 'x', areas: ['Food and drink'], rivals: 'Kohl Co', from: '2027-01-01', until: '2027-03-31' }] });
  const cafe = (p: object) => deal({ id: 'b', brand: 'Cafe', stage: 'Talking', category: 'Food and drink', due: '2027-02-10', ...p });
  assert.equal(clashes(cafe({}), [tea], '2027-01-05').length, 1); assert.equal(clashes(cafe({ due: '2027-04-10' }), [tea], '2027-01-05').length, 0); assert.equal(clashes(cafe({ category: 'Beauty' }), [tea], '2027-01-05').length, 0);
  assert.equal(clashes(cafe({ category: '', brand: 'kohl co ' }), [tea], '2027-01-05').length, 1, 'by name'); assert.equal(clashes(cafe({ brand: 'LEAF TEA' }), [tea], '2027-01-05').length, 0, 'same brand');
  assert.match(clashes(deal({ id: 'c', brand: 'New Tea', stage: 'Inquiry', exclusive: [{ id: 'y', areas: ['Food and drink'], rivals: '', from: '', until: '' }] }), [tea], '2027-01-05')[0].text, /want you to avoid/);
});
test('rights that end and products to send back are remembered in time', () => {
  const d = deal({ id: 'a', brand: 'Leaf Tea', stage: 'Paid', pay: 'Barter', product: 'Kettle', returnBy: '2027-02-01', usage: [{ id: 'u', what: 'Ads', from: '', until: '2027-03-31', fee: '', settled: false }, { id: 'w', what: 'Web', from: '', until: '2027-03-31', fee: '', settled: true }] });
  assert.deepEqual(dealEvents([d]).map((e) => e.date), ['2027-03-24', '2027-02-01']); assert.deepEqual(dealEvents([{ ...d, returned: '2027-01-30', usage: [] }]), []); assert.deepEqual(dealEvents([{ id: 'old', brand: 'Old', stage: 'Agreed' }]), [], 'records from before this');
});
test('odd messages are pointed out, ordinary ones are not', () => {
  const signs = (p: object) => oddities({ brand: 'Leaf Tea', email: 'hi@leaftea.com', brief: '', ...p }).length;
  for (const ok of ['We’d love one reel. We pay 50% advance and the rest on posting.', 'Fee is 20,000. We need your GST number and address for shipping the tea.', 'You will be paid within 30 days. Please share your verified Instagram handle.']) assert.equal(signs({ brief: ok }), 0, ok);
  for (const no of ['Pay a refundable security deposit of 999.', 'You need to pay for the outfit first', 'Share the OTP you get', 'See bit.ly/abc123 for the brief', 'Install brief.apk']) assert.equal(signs({ brief: no }), 1, no);
  assert.equal(signs({ email: 'leaftea@gmail.com' }), 1); assert.equal(signs({ email: 'hi@leafteaa.com' }), 1); assert.equal(signs({ email: 'x@agency.in' }), 0);
});
test('sums', () => {
  assert.deepEqual(priceLines(5000, [{ what: 'Ads', percent: 50 }, { what: 'Rush', percent: 0 }], 7500, 'Work'), [{ what: 'Work', amount: 5000 }, { what: 'Ads', amount: 2500 }]);
  assert.match(cancelWords('50%'), /50% of/); assert.equal(cancelWords(''), ''); assert.equal(brandKey(' Leaf  Tea!'), 'leaf-tea');
  const r = brandRecord([deal({ id: 'a', stage: 'Paid', fee: '1000', payBy: '2027-01-10', paidOn: '2027-01-15' }), deal({ id: 'b', stage: 'Agreed', fee: '500' })], [{ dealId: 'a', date: '2027-01-01', status: 'Sent' }], Number);
  assert.deepEqual([r.paid, r.owed, r.waits, r.late], [1000, 500, 14, 5]); assert.equal(brandRecord([], [], Number).late, null);
});
