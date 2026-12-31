import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Tools } from '../tools.ts';

export const size: 'phone' | 'desktop' = 'phone';
export const online = false;
export const pages: string[] = [];
export async function checks({ p, ctx, dir, ok, shot, open, press, local, day, item, field }: Tools) {
  const at = path.join(dir, 'newyear'), make = (out: string, ...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', ...a, path.join(at, out)]); fs.mkdirSync(at);
  make('1.jpg', '-i', 'testsrc2=s=900x1200', '-frames:v', '1'); make('2.jpg', '-i', 'testsrc2=s=1400x900', '-frames:v', '1'); make('voice.m4a', '-i', 'sine=d=2'); fs.writeFileSync(path.join(at, 'captions.txt'), 'A made-up caption\n'); fs.writeFileSync(path.join(dir, 'letter.txt'), 'Hello,\n\nA made-up first line.\n\nA made-up last line.');
  await p.evaluate((d) => fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: [{ kind: 'deal', id: 'ny1', brand: 'Leaf Tea', fee: '9000', stage: 'Paid', pay: 'Money', paidOn: d, updatedAt: Date.now() }] }) }).then(() => {}), '2026-12-20');
  await ctx.addInitScript((d) => { (window as any).avniNow = () => Date.now() + d; }, Date.parse('2027-01-01T09:00:00+05:30') - Date.now());
  const film = p.locator('.nyf'), gone = () => film.waitFor({ state: 'detached' }), next = async (sel: string) => { await press('Next'); await p.waitForSelector(sel); await p.waitForTimeout(700); };
  await p.goto(`${local}/#/home`); await p.reload(); await p.waitForSelector('.festive');

  await press('Play it again'); await p.waitForSelector('.party-year'); await p.waitForTimeout(500); await p.mouse.click(195, 300); await film.waitFor(); ok('the film follows the fireworks', true);
  await p.getByRole('button', { name: 'Start' }).waitFor(); await p.waitForTimeout(500); await shot('film-intro'); await press('Start'); await p.waitForSelector('.k-brands'); await p.waitForTimeout(700); ok('her brands are there, and slides with nothing are left out', /Leaf Tea/.test(await film.innerText())); await shot('film-brands');
  await next('.k-photo'); ok('a photo with its caption', await p.locator('.nyf-photo img').evaluate((i: HTMLImageElement) => i.naturalWidth === 900) && /made-up caption/.test(await film.innerText())); await p.waitForTimeout(900); await shot('film-photo');
  await p.locator('.nyf-stage').click({ position: { x: 20, y: 200 } }); await p.waitForFunction(() => document.querySelector<HTMLImageElement>('.nyf-photo img')?.naturalWidth === 1400); ok('a tap goes on', true);
  await next('.k-voice'); ok('the voice note can play', await p.locator('.nyf audio').evaluate(async (a: HTMLAudioElement) => { a.muted = true; await a.play(); return a.duration > 1; })); await shot('film-voice');
  await next('.k-wish'); await shot('film-wish'); await p.getByLabel('Write it here').fill('A made-up wish'); await press('Seal it'); await p.waitForSelector('text=Your wish for 2027 is sealed.'); await shot('film-sealed'); ok('a sealed wish doesn’t come back', !/made-up wish/.test(await p.evaluate(() => fetch('/api/newyear').then((r) => r.text()))));
  await next('.k-letter'); await shot('film-envelope'); await press('Open your letter'); await p.waitForSelector('.nyf-paper'); await p.waitForTimeout(4500); ok('the letter is last', /made-up last line/.test(await p.locator('.nyf-paper').innerText())); await shot('film-letter');
  await press('Done'); await gone(); ok('opened there counts as opened', !(await p.locator('text=There’s a letter for you.').count())); await shot('film-band');
  await press('Your 2026'); await film.waitFor(); await p.keyboard.press('Escape'); await gone(); ok('it opens again from Home, and Escape closes it', true);
  await press('Play it again'); await p.waitForSelector('.party-year'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(700); ok('closing the fireworks skips the film', !(await film.count()));
  await open('profile/account'); await p.waitForSelector('text=Your 2027 wish is sealed until'); await shot('film-account', true); ok('the wish is listed under her account', true);
  await open('home'); ok('no lanterns until there is a page', !(await p.getByRole('link', { name: '2027 lanterns' }).count())); fs.writeFileSync(path.join(at, 'lanterns.html'), process.env.LANTERNS ? fs.readFileSync(process.env.LANTERNS) : '<!doctype html><title>x</title><h1></h1><a id="back" href="/">Wapas</a><script>document.querySelector("h1").textContent = "It runs"</script>');
  await p.reload(); await p.getByRole('link', { name: '2027 lanterns' }).click(); await p.waitForFunction(() => /It runs|Avni/.test(document.querySelector('h1')?.textContent ?? '')); ok('the page opens and its script runs', true); await p.goBack(); await press('Your 2026'); await film.waitFor(); await p.getByRole('button', { name: 'Start' }).waitFor(); while (await p.getByRole('button', { name: 'Next' }).count() || await p.getByRole('button', { name: 'Start' }).count()) { await p.getByRole('button', { name: /^(Next|Start)$/ }).click(); await p.waitForTimeout(120); } await p.getByRole('link', { name: 'There’s one more thing' }).click(); await p.waitForFunction(() => /It runs|Avni/.test(document.querySelector('h1')?.textContent ?? '')); ok('the film leads on to that page', true); await p.waitForTimeout(500); await shot('film-lanterns');
  if (process.env.LANTERNS) { await p.locator('.l').first().click(); await p.click('#fly'); await p.waitForTimeout(3400); ok('a lantern flies', (await p.locator('.l.up').count()) === 1); await shot('film-lantern-up'); }
  await p.click('#back'); await p.waitForSelector('.festive'); ok('and there is a way back', true);
  await p.setViewportSize({ width: 1280, height: 860 }); await open('home'); await press('Your 2026'); await p.getByRole('button', { name: 'Start' }).click(); await next('.k-photo'); await p.waitForTimeout(900); await shot('film-photo-desktop'); await p.keyboard.press('Escape'); await gone();
}
