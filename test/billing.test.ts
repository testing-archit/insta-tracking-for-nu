import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ageing, duesOf, exact, forecast, invoiceSums, nextNumber, nudgeText, quarterOf, splitFee, upiLink, upiOk, yearName } from '../shared/areas/billing.ts';
import { centres, checkBytes, formatBits, qr, room, versionBits } from '../shared/areas/billing-qr.ts';
import { matches, readDate, readStatement } from '../shared/areas/billing-bank.ts';
import { start } from './harness.ts';

let t: Awaited<ReturnType<typeof start>>;
before(async () => { t = await start(); }, { timeout: 30_000 });
after(() => t.stop());
const deal = (x: object) => ({ id: 'd', brand: 'Leaf Tea', stage: 'Delivered', pay: 'Money', fee: '12000', payBy: '2026-12-10', paidOn: '', payments: [], held: [], ...x });

// Published values: the standard's own worked example, and its tables.
test('QR check bytes, format, version and layout match the standard', () => {
  assert.deepEqual(checkBytes([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((m) => formatBits(m).toString(2).padStart(15, '0')), ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000']);
  assert.equal(versionBits(7).toString(2).padStart(18, '0'), '000111110010010100');
  assert.deepEqual([2, 7, 14, 20].map(centres), [[6, 18], [6, 22, 38], [6, 26, 46, 66], [6, 34, 62, 90]]);
  assert.deepEqual([1, 5, 7, 10, 20].map(room), [26, 134, 196, 346, 1085]);
});
/** Reads a code back from its squares alone, the way a scanner does. */
function decode(m: boolean[][]) {
  const size = m.length, v = (size - 17) / 4, count = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16][v - 1], ecc = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26][v - 1];
  let f = 0; for (const [r, c] of [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]) f = f * 2 + Number(m[r][c]);
  const mask = [0, 1, 2, 3, 4, 5, 6, 7].find((k) => formatBits(k) === f); assert.notEqual(mask, undefined, 'format');
  const skip = (r: number, c: number) => r === 6 || c === 6 || (r < 9 && (c < 9 || c >= size - 8)) || (r >= size - 8 && c < 9) || (v > 6 && ((r < 6 && c >= size - 11) || (c < 6 && r >= size - 11))) || centres(v).some((a, i, all) => all.some((b, j) => !((i === 0 && j === 0) || (i === 0 && j === all.length - 1) || (i === all.length - 1 && j === 0)) && Math.abs(r - a) < 3 && Math.abs(c - b) < 3));
  const flip = [(r: number, c: number) => (r + c) % 2, (r: number) => r % 2, (_: number, c: number) => c % 3, (r: number, c: number) => (r + c) % 3, (r: number, c: number) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r: number, c: number) => ((r * c) % 2) + ((r * c) % 3), (r: number, c: number) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r: number, c: number) => (((r + c) % 2) + ((r * c) % 3)) % 2][mask!];
  const bits: number[] = []; let up = true;
  for (let c = size - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < size; i++) { const r = up ? size - 1 - i : i; for (const x of [c, c - 1]) if (!skip(r, x)) bits.push(Number(m[r][x] !== (flip(r, x) === 0))); } up = !up; }
  const all = Array.from({ length: room(v) }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2)), want = room(v) - ecc * count, small = Math.floor(want / count), long = want % count, blocks: number[][] = Array.from({ length: count }, () => []);
  let at = 0; for (let i = 0; i <= small; i++) for (let b = 0; b < count; b++) if (i < small || b >= count - long) blocks[b].push(all[at++]);
  const checks: number[][] = Array.from({ length: count }, () => []); for (let i = 0; i < ecc; i++) for (let b = 0; b < count; b++) checks[b].push(all[at++]);
  blocks.forEach((b, i) => assert.deepEqual(checkBytes(b, ecc), checks[i], `block ${i}`));
  const s = blocks.flat().map((b) => b.toString(2).padStart(8, '0')).join(''), len = v < 10 ? 8 : 16; assert.equal(s.slice(0, 4), '0100');
  const n = parseInt(s.slice(4, 4 + len), 2); return new TextDecoder().decode(Uint8Array.from({ length: n }, (_, i) => parseInt(s.slice(4 + len + i * 8, 12 + len + i * 8), 2)));
}
test('every size of QR code reads back as what went in', () => {
  const sizes = new Set<number>();
  for (let n = 1; n < 490; n += 9) { const text = `upi://pay?pa=a@b&pn=${'é9x'.repeat(200)}`.slice(0, n), m = qr(text); sizes.add(m.length); assert.equal(decode(m), text); }
  assert.ok(sizes.size > 17); assert.throws(() => qr('x'.repeat(700)), /too long/);
});
test('UPI IDs are checked and the link is the standard one', () => {
  for (const x of ['avni@okaxis', 'avni.sings-1@ybl', '9876543210@paytm']) assert.ok(upiOk(x), x);
  for (const x of ['', 'avni', 'avni@', '@ybl', 'avni@gmail.com', 'a b@ybl', 'avni@ybl&am=1']) assert.ok(!upiOk(x), x);
  assert.equal(upiLink({ id: 'avni@okaxis', name: 'Avni S & Co', amount: 10800, note: 'Invoice 2026-27/001' }), 'upi://pay?pa=avni@okaxis&pn=Avni%20S%20%26%20Co&am=10800.00&cu=INR&tn=Invoice%202026-27%2F001');
  assert.equal(upiLink({ id: 'nope', name: 'A', amount: 1 }), '');
});
test('GST splits in two in the same state, is one line elsewhere, and tax held back comes off the fee', () => {
  const lines = [{ amount: '9,999' }], same = invoiceSums({ lines, gst: 'Same state', gstRate: '18', held: '10' });
  assert.deepEqual(same.taxes.map((x) => [x.name, x.rate, x.amount]), [['CGST', 9, 899.91], ['SGST', 9, 899.91]]);
  assert.deepEqual([same.total, same.held, same.toPay], [11798.82, 999.9, 10798.92]);
  assert.deepEqual(invoiceSums({ lines, gst: 'Other state', gstRate: '18' }).taxes, [{ name: 'IGST', rate: 18, amount: 1799.82 }]);
  assert.deepEqual(invoiceSums({ lines, gst: 'Off', gstRate: '18' }), { base: 9999, taxes: [], total: 9999, held: 0, toPay: 9999 });
  assert.equal(exact(11798.82), '₹11,798.82'); assert.equal(exact(120000), '₹1,20,000');
});
test('invoice numbers follow the financial year', () => {
  assert.equal(yearName('2027-03-31'), '2026-27'); assert.equal(yearName('2027-04-01'), '2027-28'); assert.equal(yearName('2099-05-01'), '2099-00');
  assert.equal(nextNumber('2026-12-31', ['007', '2026-27/004', '2025-26/031']), '2026-27/005'); assert.equal(nextNumber('2026-12-31', [], [{ year: '2026-27', n: 9 }]), '2026-27/010'); assert.equal(nextNumber('2027-04-01', ['2026-27/004']), '2027-28/001');
  assert.deepEqual(['2026-04-01', '2026-09-30', '2026-12-31', '2027-03-31'].map(quarterOf), ['2026-27 Q1', '2026-27 Q2', '2026-27 Q3', '2026-27 Q4']);
});
test('splits always add up to the fee', () => { for (const fee of ['12001', '9999', '1']) for (const parts of [[50, 50], [40, 30, 30], [100]]) assert.equal(splitFee(fee, parts, { first: '', last: '' }).reduce((s, p) => s + Number(p.amount), 0), Number(fee)); });
test('late payments are grouped by how late, and reminders get firmer', () => {
  const dues = ['2026-12-31', '2026-12-30', '2026-12-24', '2026-12-23', '2026-11-30', '2026-10-31', ''].map((due) => ({ due }));
  assert.deepEqual(ageing(dues, '2026-12-31').map((g) => g.items.length), [2, 1, 1, 1]);
  const x = { brand: 'Leaf Tea', contact: 'Riya Shah', amount: '₹12,000', due: '10 December 2026', days: 21, what: 'one reel', me: 'Avni', payTo: 'UPI: avni@okaxis' };
  assert.match(nudgeText('Friendly', x), /^Hi Riya,[\s\S]*small reminder[\s\S]*avni@okaxis/); assert.match(nudgeText('Firm', x), /21 days late/); assert.match(nudgeText('Final', { ...x, contact: '' }), /^Hi Leaf Tea team,[\s\S]*final reminder/);
});
test('the forecast leaves out late and undated money, and says when spending isn’t known', () => {
  const dues = [deal({ id: 'a', payBy: '2027-01-15', held: [{ payId: 'whole', amount: '1200' }] }), deal({ id: 'b' }), deal({ id: 'c', payBy: '' }), deal({ id: 'e', payBy: '2027-06-01' }), deal({ id: 'f', stage: 'Talking', payBy: '2027-01-02' })].flatMap(duesOf), f = forecast(dues, [], '2026-12-31');
  assert.deepEqual(f.months.map((m) => [m.key, m.due]), [['2026-12', 0], ['2027-01', 10800], ['2027-02', 0]]); assert.equal(f.usual, null); assert.deepEqual([f.late.length, f.undated.length, f.later.length], [1, 1, 1]);
  assert.equal(forecast([], [{ date: '2026-11-03', amount: 3000 }, { date: '2026-10-03', amount: 1000 }, { date: '2026-12-03', amount: 9000 }], '2026-12-31').usual, 2000);
});

const BANKS: Record<string, string> = {
  HDFC: 'HDFC BANK Ltd.,,,\nStatement From : 01/12/2026 To : 31/12/2026\n\nDate,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance\n********,****,***,**,**,**,**\n12/12/26,"NEFT CR-LEAF TEA PVT LTD-AVNI",N123,12/12/26,,"12,000.00","52,000.00"\n13/12/26,UPI-UBER INDIA,456,13/12/26,350.50,,"51,649.50"\n',
  ICICI: ',S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount (INR ),Deposit Amount (INR ),Balance (INR )\n,1,12/12/2026,12/12/2026,-,NEFT-LEAF TEA PVT LTD,0.0,12000.0,52000.0\n,2,13/12/2026,13/12/2026,-,UPI/UBER INDIA,350.5,0.0,51649.5\n',
  SBI: 'Account Name\t:\tMs A\nTxn Date\tValue Date\tDescription\tRef No./Cheque No.\t        Debit\tCredit\tBalance\n12 Dec 2026\t12 Dec 2026\tTO TRANSFER-LEAF TEA\t123\t \t12,000.00\t52,000.00\n13 Dec 2026\t13 Dec 2026\tUPI/DR/UBER\t456\t350.50\t \t51,649.50\n',
  Axis: 'Tran Date,CHQNO,PARTICULARS,DR,CR,BAL,SOL\n12-12-2026,,NEFT/LEAF TEA PVT LTD, ,12000.00,52000.00,12\n13-12-2026,,UPI/UBER,350.50, ,51649.50,12\n',
  Kotak: '"Sl. No.","Transaction Date","Value Date","Description","Chq / Ref No.","Amount","Dr / Cr","Balance","Dr / Cr"\n"1","12-12-2026 10:20","12-12-2026","NEFT LEAF TEA PVT","N1","12,000.00","CR","52,000.00","CR"\n"2","13-12-2026 11:00","13-12-2026","UPI/Uber","U2","350.50","DR","51,649.50","CR"\n',
};
test('statements from five banks read the same', () => {
  for (const [bank, csv] of Object.entries(BANKS)) { const s = readStatement(csv); assert.deepEqual(s.entries.map((e) => [e.date, e.amount, e.out]), [['2026-12-12', 12000, false], ['2026-12-13', 350.5, true]], bank); assert.equal(new Set(s.entries.map((e) => e.key)).size, 2, bank); }
  assert.throws(() => readStatement('hello\nthere'), /CSV/);
  assert.deepEqual(['01/02/27', '1-Feb-2027', '2027-02-01', '31/02/2027', 'Total'].map(readDate), ['2027-02-01', '2027-02-01', '2027-02-01', '', '']);
  const twice = readStatement('Date,Description,Debit,Credit\n01/12/2026,Tea,20,\n01/12/2026,Tea,20,\n'); assert.equal(new Set(twice.entries.map((e) => e.key)).size, 2);
});
test('payments are matched by brand and amount, short ones suggest tax held back, and strangers aren’t', () => {
  const entries = readStatement(BANKS.HDFC).entries, full = matches(entries, duesOf(deal({})));
  assert.equal(full.length, 1); assert.ok(full[0].sure); assert.equal(full[0].held, 0);
  const short = matches(entries, duesOf(deal({ fee: '13333' }))); assert.equal(short[0].held, 1333); assert.ok(!short[0].sure);
  assert.equal(matches(entries, duesOf(deal({ brand: 'Other brand', fee: '13333' }))).length, 0);
  const same = matches(entries, duesOf(deal({ brand: 'Other brand' }))); assert.ok(same.length === 1 && !same[0].sure, 'an amount alone is only a maybe');
  assert.equal(matches(entries, [...duesOf(deal({ id: 'a' })), ...duesOf(deal({ id: 'b' }))]).length, 1, 'one deposit pays for one thing');
});

test('an invoice number stays taken after its invoice is deleted', async () => {
  const claim = async (...claims: object[]) => (await t.call('POST', '/api/billing/numbers', { claims })).json;
  assert.ok((await claim({ id: 'i1', number: '2026-27/001', date: '2026-12-31' })).answers[0].ok); assert.ok((await claim({ id: 'i1', number: '2026-27/001', date: '2026-12-31' })).answers[0].ok, 'asking again is fine');
  await t.put({ id: 'i1', kind: 'invoice', deleted: true });
  const r = await claim({ id: 'i2', number: '2026-27/001', date: '2026-12-31' }); assert.deepEqual(r.answers[0], { id: 'i2', ok: false, free: '2026-27/002' }); assert.deepEqual(r.used, [{ year: '2026-27', n: 1 }]);
  assert.equal((await t.call('POST', '/api/billing/numbers', { claims: [{ id: 'x' }] })).status, 400);
});
test('invoices from before keep their numbers, even two the same', () => {
  const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE items (id TEXT, kind TEXT, data TEXT, updated_at INTEGER, seq INTEGER)');
  for (const [id, x] of [['a', { number: '001' }], ['b', { number: '001' }], ['c', { number: '002', deleted: true }], ['d', { number: '003', sample: true }], ['e', { number: '' }]] as const) db.prepare('INSERT INTO items VALUES (?, ?, ?, 1, 1)').run(id, 'invoice', JSON.stringify(x));
  db.exec(fs.readFileSync(path.join(import.meta.dirname, '../server/migrations/011_billing.sql'), 'utf8'));
  assert.deepEqual(db.prepare('SELECT number, invoice_id FROM invoice_numbers ORDER BY invoice_id').all().map((r: any) => [r.number, r.invoice_id]), [['001', 'a'], ['001', 'b']]);
});
test('billing records and routes are only for people who see money', async () => {
  await t.put({ id: 'billing', kind: 'billing', upi: 'avni@okaxis' }); await t.put({ id: 'c1', kind: 'client', brand: 'Leaf Tea' });
  const out = await t.member(['post', 'inbox', 'agents']), inn = await t.member(['money']), kinds = async (cookie: string) => (await t.call('POST', '/api/sync', { since: 0, changes: [] }, { cookie })).json.items.map((i: any) => i.kind);
  assert.ok(!(await kinds(out)).some((k: string) => ['billing', 'client', 'deal'].includes(k))); assert.ok((await kinds(inn)).includes('billing'));
  for (const u of ['numbers', 'receipt']) assert.equal((await t.call('POST', `/api/billing/${u}`, {}, { cookie: out })).status, 403);
});
test('a receipt is read, checked and kept private', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), f = (await t.call('POST', '/api/files', { name: 'bill.png', size: png.length })).json;
  await t.call('PUT', `/api/files/${f.id}?offset=0`, new Uint8Array(png)); await t.until(async () => (await t.call('GET', `/api/files/${f.id}`)).json.status !== 'processing');
  t.ai.answer = { shop: 'Mic shop', total: 'Rs. 4,500.50', date: '2026-12-20', category: 'Equipment' };
  assert.deepEqual((await t.call('POST', '/api/billing/receipt', { id: f.id })).json, { what: 'Mic shop', amount: '4500.5', date: '2026-12-20', category: 'Equipment' });
  t.ai.answer = { shop: 'Mic shop', total: 'about 45', date: '2099-01-01', category: 'Equipment' }; const vague = (await t.call('POST', '/api/billing/receipt', { id: f.id })).json; assert.deepEqual([vague.amount, vague.date], ['', '']);
  await t.put({ id: 'm1', kind: 'money', what: 'Mic', fileIds: [f.id] }); const cookie = await t.member(['agents']); assert.equal((await t.call('GET', `/api/files/${f.id}/original`, undefined, { cookie })).status, 403);
  assert.equal((await t.call('POST', '/api/billing/receipt', { id: 'none' })).status, 400);
});
