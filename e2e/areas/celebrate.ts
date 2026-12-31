import type { Page } from 'playwright-core';
import type { Tools } from '../tools.ts';

export const size: 'phone' | 'desktop' = 'phone';
export const online = false;
export const pages: string[] = [];
export async function checks({ p, ctx, ok, shot, open, press, watch, local, settle, items }: Tools) {
  const party = (q = p) => q.locator('.party'), gone = (q = p) => party(q).waitFor({ state: 'detached', timeout: 3000 });
  /** Sets the page's clock, lets things play by themselves, and starts afresh. */
  const at = async (when: string, q: Page = p) => { await q.goto(`${local}/#/home`); /* the new page forgets it has played: the old one can still note it on its way out */ await q.evaluate((w) => { sessionStorage.setItem('at', String(Date.parse(w) - Date.now())); sessionStorage.setItem('first', '1'); }, when); await q.reload(); await q.waitForSelector('.head'); };
  const clock = () => { const d = Number(sessionStorage.getItem('at') ?? NaN); if (sessionStorage.getItem('first')) { sessionStorage.removeItem('first'); localStorage.removeItem('avni-newyear'); } if (d === d) { (window as any).avniNow = () => Date.now() + d; (window as any).avniCelebrate = true; } };
  const rate = (q = p) => q.evaluate(() => new Promise<{ fps: number; worst: number }>((r) => { const t: number[] = []; const f = (x: number) => { t.push(x); if (x - t[0] < 3000) requestAnimationFrame(f); else { const g = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); r({ fps: Math.round(g.length / ((t.at(-1)! - t[0]) / 1000)), worst: Math.round(g[Math.floor(g.length * 0.95)]) }); } }; requestAnimationFrame(f); }));
  await ctx.addInitScript(clock);

  await at('2026-12-31T20:15:00+05:30'); await p.waitForTimeout(500); ok('the evening counts down', /2027 begins in/.test(await p.locator('.festive').innerText()) && /03/.test(await p.locator('.festive-clock').innerText())); ok('no party before midnight', !(await party().count())); await shot('ny-countdown');
  await at('2026-12-31T23:59:51+05:30'); await party().waitFor(); await p.waitForTimeout(600); ok('the last seconds fill the screen', Number(await p.locator('.party-count').innerText()) >= 5); await shot('ny-ten');
  await p.waitForSelector('.party-year', { timeout: 11_000 }); await p.waitForTimeout(2600); ok('midnight greets her by name', (await p.locator('.party h2').getAttribute('aria-label')) === 'Happy New Year, Singer' || /^Happy New Year, \S+/.test((await p.locator('.party h2').getAttribute('aria-label'))!)); await shot('ny-party-phone');
  const least = process.env.ALONE ? 50 : 10; // eight browsers share the machine in a full run, so only a run of its own can judge smoothness
  const r = await rate(); ok(`smooth on a phone screen: ${r.fps} a second, 95% within ${r.worst} ms`, r.fps >= least);
  await shot('ny-party-phone-later'); await p.mouse.click(195, 300); await gone(); ok('a tap closes it', true); ok('the canvas goes too', !(await p.locator('canvas').count()));
  await p.reload(); await p.waitForTimeout(1500); ok('it plays by itself once', !(await party().count())); ok('the band stays', /Happy New Year/.test(await p.locator('.festive').innerText())); await shot('ny-band', true);
  await press('Play it again'); await party().waitFor(); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await gone(); ok('it plays again when asked, and Escape closes it', true);
  await press('Play it again'); await party().waitFor(); await gone().catch(() => {}); await party().waitFor({ state: 'detached', timeout: 14_000 }); ok('it ends by itself', true);
  await at('2027-01-04T10:00:00+05:30'); await party().waitFor(); ok('a first visit later that week gets it too', true); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await gone();
  await at('2026-12-31T23:59:47+05:30'); await p.locator('#cap').focus(); await p.waitForSelector('.festive.new', { timeout: 16_000 }); await p.waitForTimeout(1200); ok('it waits while she types', !(await party().count())); await p.locator('#cap').blur(); await party().waitFor(); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await gone();
  await at('2027-01-09T10:00:00+05:30'); await p.waitForTimeout(1200); ok('after the week it’s gone', !(await p.locator('.festive').count()) && !(await party().count()));

  // wins
  await settle(); const day = await p.evaluate(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })); await p.evaluate(() => sessionStorage.setItem('at', '0')); await p.reload(); await p.waitForTimeout(1500);
  await p.evaluate((d) => fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: [{ kind: 'deal', id: 'w1', brand: 'Leaf Tea', fee: '9000', stage: 'Paid', pay: 'Money', paidOn: d, updatedAt: Date.now() }] }) }).then(() => {}), day);
  if (await party().count()) { await p.keyboard.press('Escape'); await gone(); }
  await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForSelector('canvas.pop', { state: 'attached' }); ok('a paid deal gets confetti', /Leaf Tea has paid/.test(await p.locator('.toast').innerText())); await p.waitForTimeout(450); await shot('ny-win');
  await p.waitForSelector('canvas.pop', { state: 'detached', timeout: 6000 }); ok('and it clears itself away', true); await p.reload(); await p.waitForTimeout(1500); ok('once only', !(await p.locator('canvas.pop').count()) && (await items('deal')).some((d) => d.id === 'w1'));
  if (await party().count()) { await p.keyboard.press('Escape'); await gone(); }

  // off, and calm
  await open('profile/account'); await p.getByRole('switch', { name: /Celebrations and motion/ }).uncheck(); await p.waitForTimeout(100); await shot('ny-switch', true); await at('2027-01-02T10:00:00+05:30'); await p.waitForTimeout(1500); ok('switched off, nothing plays', !(await party().count()) && !(await p.locator('.festive').count()));
  await open('profile/account'); await p.getByRole('switch', { name: /Celebrations and motion/ }).check();
  await p.emulateMedia({ reducedMotion: 'reduce' }); await at('2027-01-02T10:00:00+05:30'); await party().waitFor(); ok('a calm device gets a still card', !(await p.locator('.party canvas').count()) && /Happy/.test((await party().getAttribute('aria-label'))!)); await p.waitForTimeout(400); await shot('ny-calm'); await p.keyboard.press('Escape'); await gone(); await p.emulateMedia({ reducedMotion: null });

  // a computer, and a slow phone
  const wide = await ctx.browser()!.newContext({ viewport: { width: 1280, height: 860 }, storageState: await ctx.storageState() }), q = await wide.newPage(); watch(q); await wide.addInitScript(clock); await q.goto(local); await at('2027-01-01T09:00:00+05:30', q); await party(q).waitFor(); await q.waitForTimeout(3000); await q.screenshot({ path: `${process.env.SHOTS || '/tmp'}/ny-party-desktop.png` }); const w = await rate(q); ok(`smooth on a computer: ${w.fps} a second, 95% within ${w.worst} ms`, w.fps >= least); await q.keyboard.press('Escape'); await gone(q); await q.waitForTimeout(500); await q.screenshot({ path: `${process.env.SHOTS || '/tmp'}/ny-home-desktop.png` }); await wide.close();
  await at('2027-01-01T09:00:00+05:30'); const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await party().waitFor(); await p.waitForTimeout(3500); const s = await rate(); console.log(`       with the processor four times slower: ${s.fps} a second, 95% within ${s.worst} ms`); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}
