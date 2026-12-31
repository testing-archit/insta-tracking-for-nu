import type { Tools } from '../tools.ts';

/** Phone or desktop size for the checks below. */
export const size: 'phone' | 'desktop' = 'desktop';
/** Give this part the stand-in Instagram and an https address. */
export const online = false;
/** Pages for the layout tour. */
export const pages: string[] = ['brands/quote/none', 'brands/brand/none'];
export async function checks({ p, ctx, url, ok, open, field, press, settle, shot, item, items, day, watch }: Tools) {
  const small = { width: 390, height: 844 }, big = { width: 1280, height: 860 }, sheet = () => p.locator('.sheet'), fits = () => p.evaluate(() => { const s = document.querySelector('.sheet')!; return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; });
  const sync = (changes: object[]) => p.evaluate((c) => fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: c }) }).then(() => {}), changes);
  // The kit, its links and the form
  await open('profile/kit'); const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'); await p.locator('.kit-pdf input[type=file]').setInputFiles({ name: 'Avni kit.pdf', mimeType: 'application/pdf', buffer: pdf }); await p.waitForSelector('.kit-pdf strong'); const pdfId = (await item('kit')).pdfId, got = await ctx.request.get(`${url}/api/files/${pdfId}/original?download`);
  ok('the kit’s PDF can be downloaded', got.ok() && (await got.body()).equals(pdf)); ok('and shared', await p.getByRole('button', { name: 'Share Avni kit.pdf' }).isVisible()); await shot('deals-kit-pdf', true);
  { const out = await ctx.browser()!.newContext(); ok('nobody else can open it', (await out.request.get(`${url}/api/files/${pdfId}/original`)).status() === 401); await out.close(); }
  await open('profile/kit'); await press('New link'); await field('Who is it for?').fill('Leaf Tea'); ok('a link to a private kit says it’s closed', /isn’t public/.test(await sheet().innerText()));
  await p.getByRole('switch', { name: /Private link/ }).click(); await p.getByRole('switch', { name: /Show rates on this link/ }).click(); await shot('deals-link'); await press('Done'); await settle();
  const code = (await items('kitlink'))[0].code, guest = await ctx.browser()!.newContext({ viewport: small }), q = await guest.newPage();
  await q.goto(`${url}/kit?c=${code}`); await q.waitForSelector('.kit'); ok('a private link opens the kit, without the form', !(await q.locator('.enquiry').count()));
  await q.goto(`${url}/kit`); await q.waitForSelector('text=isn’t public'); ok('the kit itself stays private', true);
  await p.getByRole('switch', { name: /Make my media kit public/ }).click(); await settle(); watch(q); await q.goto(`${url}/kit?c=${code}`); await q.waitForSelector('.enquiry');
  await field('Brand', q).fill('Leaf Tea'); await field('Your name', q).fill('Rhea'); await field('Your email', q).fill('leaftea@gmail.com'); await field('What would you like made?', q).fill('One reel with our monsoon tea. You need to pay a small deposit first.'); await field('Budget', q).fill('20,000'); await q.screenshot({ path: (process.env.SHOTS || '/tmp') + '/deals-form.png', fullPage: true });
  await q.getByRole('button', { name: 'Send' }).click(); await q.waitForSelector('text=Thank you'); ok('a brand can write from the kit', true);
  await open('profile/kit'); await p.waitForTimeout(500); await press('Music'); await field('What you post').fill('Songs only'); await shot('deals-kit-version'); await press('Done'); await settle(); await open('home'); await open('profile/kit'); await p.waitForTimeout(600); ok('views are counted for the brand’s link', /Leaf Tea[\s\S]*1\s*view/.test(await p.locator('.kit-sharing').innerText())); ok('a separate kit starts private', (await items('kitver'))[0]?.published === false); await shot('deals-kit', true);
  // What needs a look
  await sync([{ kind: 'deal', id: 'd1', brand: 'Brew House', stage: 'Agreed', fee: '20000', category: 'Food and drink', usage: [{ id: 'u1', what: 'Ads on Instagram', from: day(-40), until: day(5), fee: '6000' }], exclusive: [{ id: 'x1', areas: ['Food and drink'], rivals: '', from: day(-40), until: day(50) }], updatedAt: Date.now() }, { kind: 'deal', id: 'd2', brand: 'Brew House', stage: 'Paid', fee: '15000', payBy: day(-30), paidOn: day(-22), updatedAt: Date.now() }, { kind: 'deal', id: 'd3', brand: 'Clay Pots', stage: 'Delivered', pay: 'Barter', product: 'Lamp', worth: '3000', returnBy: day(3), updatedAt: Date.now() }]);
  await p.reload(); await p.waitForTimeout(1200); await open('brands/deals'); await p.waitForSelector('.watch'); const look = await p.locator('.watch').innerText();
  ok('new enquiries, ending rights and returns are listed', /through your media kit/.test(look) && /Charge to renew/.test(look) && /Send back Lamp/.test(look) && /check first/.test(look)); ok('rights and exclusivity are drawn', (await p.locator('.lane u').count()) === 2); await shot('deals-page', true);
  // Inside a deal
  await p.locator('.stages ~ .cols .row', { hasText: 'Leaf Tea' }).click(); await p.waitForTimeout(300); ok('odd signs are explained', /personal gmail.com address/.test(await sheet().innerText()) && /you paying/.test(await sheet().innerText())); await shot('deals-sheet-check');
  await field('Kind of brand').selectOption('Food and drink'); await p.waitForTimeout(200); ok('a clash with an earlier promise is caught', /promised Brew House/.test(await sheet().innerText())); await press('I’ve checked, it’s fine');
  await p.locator('.fold summary', { hasText: 'Rounds of changes' }).click(); await field('Rounds included').fill('1'); await press('They asked for changes'); await press('They asked for changes'); ok('an extra round is pointed out', /1 round more than agreed/.test(await sheet().innerText()));
  await p.locator('.fold summary', { hasText: 'If they cancel' }).click(); await field('Percent of the fee').fill('50'); await press('Suggest wording'); ok('cancellation wording is suggested', /50% of the agreed fee/.test(await field('Wording').inputValue()));
  await p.locator('.folds').scrollIntoViewIfNeeded(); await shot('deals-terms'); await p.setViewportSize(small); await p.waitForTimeout(200); ok('the deal fits a phone', await fits()); await shot('deals-terms-phone'); await p.setViewportSize(big);
  // Quote
  await press('Make a quote'); await p.waitForSelector('.quote'); await press('Edit'); await sheet().getByLabel('Rupees').first().fill('18000'); await press('Add ad use'); await sheet().getByLabel('Rupees').last().fill('5000'); await shot('deals-quote-edit'); await press('Done'); await p.waitForTimeout(200);
  ok('a quote adds up its separate prices', /23,000/.test(await p.locator('.quote tfoot').innerText()) && /Use in ads/.test(await p.locator('.quote').innerText())); await shot('deals-quote', true);
  await press('They said yes'); await settle(); const d = (await items('deal')).find((x) => x.brand === 'Leaf Tea'); ok('accepting it updates the deal', d.stage === 'Agreed' && d.fee === '23000');
  await open('brands/rates'); await field('Rupees an hour for your time').fill('500'); await field('May they use it in ads?').selectOption('50'); await field('Is it urgent?').selectOption('25'); ok('the calculator shows each price', /Use in ads/.test(await p.locator('main').innerText()) && /Rush/.test(await p.locator('.figures').first().innerText())); await shot('deals-rates', true); await press('Make a quote from this'); await p.waitForSelector('.quote'); ok('and makes a quote from it', /7,000/.test(await p.locator('.quote tfoot').innerText())); await p.keyboard.press('Escape');
  // Brand history
  await open('brands/deals'); await p.locator('.row', { hasText: 'pays about 8 days late' }).click(); await p.waitForSelector('text=Would you work with them again?'); await p.getByRole('radio', { name: 'Maybe' }).check({ force: true }); await p.waitForTimeout(200); ok('a brand’s history shows how it pays', /8 days late/.test(await p.locator('.stats').innerText()) && (await items('brandnote')).some((n) => n.again === 'Maybe')); await shot('deals-brand', true);
  await p.setViewportSize(small); for (const r of ['brands/deals', 'brands/rates', 'brands/brand/brew-house', 'profile/kit']) { await open(r); await p.waitForTimeout(250); const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${r} fits a phone`, over <= 0); await shot(`deals-phone-${r.replace(/\//g, '-')}`, true); }
  await guest.close();
}
