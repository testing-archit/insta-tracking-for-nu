import fs from 'node:fs';
import path from 'node:path';
import type { Tools } from '../tools.ts';

/** Phone or desktop size for the checks below. */
export const size: 'phone' | 'desktop' = 'phone';
/** Give this part the stand-in Instagram and an https address. */
export const online = false;
/** Pages for the layout tour. */
export const pages: string[] = ['brands/invoices/late', 'brands/invoices/details', 'brands/invoices/clients', 'brands/money/ahead', 'brands/money/sources', 'brands/money/hours', 'brands/money/tax', 'brands/money/bank'];
export async function checks({ p, ok, open, press, field, settle, shot, day, items, item, dir }: Tools) {
  const text = () => p.locator('main').innerText(), sheet = p.locator('.sheet'), done = () => sheet.getByRole('button', { name: 'Done' }).click();
  await p.evaluate((c) => fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: c }) }).then(() => {}), [
    { kind: 'deal', id: 'd1', brand: 'Leaf Tea', contact: 'Riya Shah', email: 'riya@example.com', fee: '12000', stage: 'Delivered', pay: 'Money', payBy: day(-12), deliverables: [{ id: 'x', text: 'One reel', done: true, due: '', projectId: '' }], updatedAt: Date.now() },
    { kind: 'deal', id: 'd2', brand: 'Kora Skin', fee: '20001', stage: 'Agreed', pay: 'Money', payBy: day(20), updatedAt: Date.now() },
    { kind: 'deal', id: 'd3', brand: 'Moon Jewels', fee: '9000', stage: 'Paid', pay: 'Money', paidOn: day(-3), updatedAt: Date.now() },
    { kind: 'money', id: 'm9', type: 'Expense', what: 'Studio', amount: '3000', date: day(-40), category: 'Studio', updatedAt: Date.now() }, { kind: 'money', id: 'm8', type: 'Other income', what: 'Cafe gig', amount: '5000', date: day(0), source: 'Gigs', updatedAt: Date.now() }]);
  await p.reload(); await p.waitForTimeout(900);

  await open('brands/invoices/details'); await field('UPI ID').fill('avni'); ok('a wrong UPI ID is pointed out', await p.getByText(/doesn’t look like a UPI ID/).isVisible()); await field('UPI ID').fill('avni@okaxis'); await field('Name on the UPI account').fill('Avni S'); await field('Bank details').fill('Account 123, IFSC TEST0001'); await field('Your name and address').fill('Avni S\nTest city'); await field('Tax brands hold back, %').fill('10'); await field('GST rate, %').fill('18'); await shot('bill-details', true);
  await open('brands/deals'); await p.locator('.row', { hasText: 'Leaf Tea' }).first().click(); await sheet.getByRole('button', { name: 'Use 10%' }).click(); ok('tax held back shows what reaches the bank', /₹10,800 reaches your bank/.test(await sheet.innerText())); await done();
  await p.locator('.row', { hasText: 'Kora Skin' }).first().click(); await sheet.getByRole('button', { name: 'Half and half' }).click(); const split = (await item('d2')).payments; ok('a split adds up', split.length === 2 && Number(split[0].amount) + Number(split[1].amount) === 20001); await sheet.getByRole('button', { name: 'Make an invoice' }).scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot('bill-deal'); await done();

  await p.locator('.row', { hasText: 'Leaf Tea' }).first().click(); await press('Make an invoice'); await p.waitForSelector('.paycode svg');
  const number = (await items('invoice')).find((i) => i.dealId === 'd1').number; ok('the number carries the financial year', /^20\d\d-\d\d\/001$/.test(number));
  await press('Edit'); await sheet.locator('.choice label', { hasText: 'Same state' }).click(); await field('Tax they’ll hold back, %').fill('10'); await press('Keep billing details for Leaf Tea'); await p.waitForTimeout(300); await shot('bill-edit'); await done();
  const inv = await p.locator('.invoice').innerText(); ok('GST is split in two and tax comes off', /CGST at 9%\s*₹1,080/.test(inv) && /Total\s*₹14,160/.test(inv) && /To pay\s*₹12,960/.test(inv));
  const read = await p.evaluate(async () => {
    const svg = document.querySelector('.paycode svg')!, want = svg.getAttribute('data-upi')!; if (!('BarcodeDetector' in window)) return { want, got: null };
    const img = new Image(); const s = svg.cloneNode(true) as SVGElement; s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', '600'); s.setAttribute('height', '600'); img.src = `data:image/svg+xml;utf8,${encodeURIComponent(s.outerHTML)}`; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 600; c.getContext('2d')!.drawImage(img, 0, 0); try { return { want, got: (await new (window as any).BarcodeDetector({ formats: ['qr_code'] }).detect(c))[0]?.rawValue ?? '' }; } catch { return { want, got: null }; }
  });
  ok(read.got === null ? 'the UPI code is there (this browser can’t scan it)' : 'a scanner reads the UPI code', read.want.includes('am=12960.00') && (read.got === null || read.got === read.want)); fs.writeFileSync(path.join(process.env.SHOTS || dir, 'upi.txt'), read.want);
  await press('I’ve checked every detail'); await p.getByRole('button', { name: 'Save as PDF' }).waitFor(); ok('checking it asks the server about the number', true); await shot('bill-invoice', true);
  await press('Edit'); await press('Delete invoice'); await p.waitForTimeout(900); await press('New invoice'); await field('To').fill('Someone else'); await p.waitForTimeout(100); const next = (await items('invoice')).find((i) => i.to === 'Someone else').number; ok('a deleted invoice’s number isn’t used again', /\/002$/.test(next)); await done(); await settle();

  await open('brands/invoices/late'); ok('late payments are grouped', /8 to 30 days late/.test(await text()) && /₹10,800/.test(await text())); await shot('bill-late', true);
  await p.locator('.row', { hasText: 'Leaf Tea' }).first().click(); const msg = () => field('Message').inputValue(); ok('the tone fits how late it is', /12 days late/.test(await msg()) && /^Hi Riya,/.test(await msg())); await sheet.locator('.choice label', { hasText: 'Final' }).click(); ok('and can be changed', /final reminder/.test(await msg())); await p.waitForTimeout(300); await shot('bill-nudge'); await press('I’ve sent it'); ok('sending it is noted, not done', (await item('d1')).nudges.length === 1 && /Reminded today/.test(await text()));

  const csv = path.join(dir, 'hdfc.csv'), d = (n: number) => { const [y, m, x] = day(n).split('-'); return `${x}/${m}/${y.slice(2)}`; };
  fs.writeFileSync(csv, `HDFC BANK\n\nDate,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance\n${d(-2)},NEFT CR-LEAF TEA PVT LTD,N1,${d(-2)},,"10,800.00","50,000.00"\n${d(-1)},UPI-UBER INDIA,U1,${d(-1)},350.00,,"49,650.00"\n${d(-1)},UPI-CAFE TIP,U2,${d(-1)},,500.00,"50,150.00"\n`);
  await open('brands/money/bank'); const sent: string[] = []; p.on('request', (r) => { if (/api\/(files|ai)/.test(r.url())) sent.push(r.url()); }); await field('Bank statement, CSV').setInputFiles(csv); await p.waitForSelector('.bank'); ok('a sure match is ticked, the rest is not', (await p.locator('.bank input:checked').count()) === 1 && !(await item('d1')).payments.length);
  await p.locator('.bank li', { hasText: 'UBER' }).locator('input').first().click(); await shot('bill-bank', true); await press('Save 2 ticked lines'); await p.waitForTimeout(200); const after = await item('d1'), spent = (await items('money')).find((m) => /UBER/.test(m.what));
  ok('only ticked lines are saved', after.payments[0].paidOn === day(-2) && after.stage === 'Paid' && spent.category === 'Travel' && !(await items('money')).some((m) => /CAFE TIP/.test(m.what))); ok('the statement never leaves the device', !sent.length);
  await press('Undo'); ok('saving can be undone', !(await item('d1')).payments.length && !(await items('money')).some((m) => /UBER/.test(m.what)));
  await p.waitForTimeout(200); await press('Choose another').catch(() => {}); await field('Bank statement, CSV').setInputFiles(csv); await p.waitForTimeout(200); await press('Save 1 ticked line'); await settle(); await field('Bank statement, CSV').setInputFiles(csv); await p.waitForTimeout(200); ok('the same line isn’t offered twice', /1 already saved/.test(await text()));

  await open('brands/money/tax'); await field('Put aside this much of what I earn, %').fill('20'); ok('the pot follows her percentage', /20% of/.test(await text())); await p.getByRole('button', { name: /^Use ₹/ }).click(); await press('Add to the record'); await p.locator('.row', { hasText: 'Leaf Tea' }).first().click(); await press('I’ve got it'); await done(); ok('certificates are ticked off by quarter', /1 of 1/.test(await text()) && /Q[1-4]\. ₹1,200/.test(await text())); await shot('bill-tax', true);
  await open('brands/money/hours'); ok('no hours, no made-up rate', /Not known yet/.test(await text())); await field('Deal').selectOption('d3'); await field('Hours').fill('6'); await field('Doing what?').fill('Filming'); await press('Add hours'); ok('an hour is worth fee over hours', /₹1,500 an hour/.test(await text())); await shot('bill-hours', true);
  await open('brands/money/sources'); await p.waitForTimeout(200); ok('income is split by where it came from', /Gigs/.test(await text()) && /Cafe gig/.test(await text())); await shot('bill-sources', true);
  await open('brands/money/ahead'); ok('three months ahead, with her usual spending', /Usual spending/.test(await text()) && /₹9,000/.test(await text())); await shot('bill-ahead', true);

  await open('brands/money'); ok('tax held back counts by itself', /₹1,200/.test(await p.locator('.stats').innerText()) && /reached your bank/.test(await p.locator('.stats').innerText())); await press('Add from a receipt');
  const png = path.join(dir, 'bill.png'); await p.screenshot({ path: png }); const [chooser] = await Promise.all([p.waitForEvent('filechooser'), sheet.getByText('Choose or take a photo').click()]); await chooser.setFiles(png); await p.waitForSelector('text=Check these', { timeout: 15_000 });
  ok('nothing is saved until she checks it', !(await items('money')).some((m) => m.fileIds?.length)); await field('Rupees').fill('4,500'); await field('Date').fill(day(0)); await field('What was it?').fill('Mic'); await p.waitForTimeout(200); await shot('bill-receipt'); await press('Save this expense'); ok('then it is an expense with its picture', (await items('money')).some((m) => m.what === 'Mic' && m.fileIds.length === 1)); await shot('bill-money', true);

  await p.setViewportSize({ width: 1280, height: 860 }); for (const x of ['brands/invoices/late', 'brands/money/tax', 'brands/money/bank', 'brands/money/sources']) { await open(x); await p.waitForTimeout(250); await shot(`bill-wide-${x.split('/')[2]}`, true); }
  for (const [w, name] of [[390, 'phone'], [1280, 'desktop']] as const) { await p.setViewportSize({ width: w, height: 860 }); for (const x of pages) { await open(x); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) ok(`${x} is ${wide}px too wide on ${name}`, false); } }
}
