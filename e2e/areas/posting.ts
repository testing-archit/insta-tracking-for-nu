import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { Tools } from '../tools.ts';

/** Phone or desktop size for the checks below. */
export const size: 'phone' | 'desktop' = 'phone';
/** Give this part the stand-in Instagram and an https address. */
export const online = true;
/** Pages for the layout tour. */
export const pages: string[] = ['calendar/grid', 'content/hashtags'];
export async function checks({ p, dir, ok, shot, open, field, press, settle, step, day, item, items, posts, wrote }: Tools) {
  const ff = (...a: string[]) => execFileSync('ffmpeg', ['-loglevel', 'error', ...a]), clip = path.join(dir, 'Reel.mp4'), photo = path.join(dir, 'Wall.png');
  ff('-f', 'lavfi', '-i', 'testsrc2=s=360x640:r=30:d=4', '-f', 'lavfi', '-i', 'sine=f=330:d=4', '-shortest', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', clip); ff('-f', 'lavfi', '-i', 'testsrc2=s=800x1000', '-frames:v', '1', photo);
  const wide = async (name: string) => { await p.setViewportSize({ width: 1280, height: 860 }); await p.waitForTimeout(250); await shot(`${name}-wide`, true); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(150); };
  const fits = async (name: string) => ok(`${name} fits a phone`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const make = async (title: string, file: string) => { await open('content/projects'); await press('New project'); await p.locator('.title').fill(title); const id = (await items('project')).find((x) => x.title === title)!.id; await step('Edit'); await p.locator('input[type=file]').first().setInputFiles(file); await p.waitForSelector('.files .grid img', { timeout: 20_000 }); await press('Post this one'); return id as string; };
  await open('home'); await press('Connect Instagram'); await p.waitForSelector('text=Connected as', { timeout: 10_000 }); await p.waitForTimeout(1200);

  // Hashtags
  await open('content/hashtags'); await press('New set'); await p.locator('.sheet').getByLabel('Name', { exact: true }).fill('Covers'); await p.locator('.sheet').getByLabel('Hashtags', { exact: true }).fill('#hindicover #terrace'); await p.locator('.sheet').getByRole('button', { name: 'Done' }).click(); ok('a hashtag set is saved', (await items('tagset'))[0]?.tags === '#hindicover #terrace'); await fits('hashtags'); await shot('posting-hashtags', true); await wide('posting-hashtags');

  // A photo: alt text and a tag where she taps
  const pic = await make('Red wall', photo);
  await step('Details'); await field('Format').selectOption('Photo'); await step('Post'); await press(/^Along with the post/); await field('Alt text').fill('Coloured bars on a wall'); await p.locator('.tag-photo').click({ position: { x: 60, y: 90 } }); await field('Tag a person or brand').fill('@guitar.guy'); await p.getByRole('button', { name: 'Tag', exact: true }).click();
  const t = (await item(pic)).tagged[0]; ok('the tag sits where she tapped', t.name === 'guitar.guy' && t.x < 0.4 && t.y < 0.4); ok('alt text is saved for that photo', (await item(pic)).alts[0].text.startsWith('Coloured')); await p.locator('.extras .switch', { hasText: 'Keep as a spare' }).click(); await shot('posting-photo', true);

  // A reel with everything
  const id = await make('Terrace song', clip);
  await step('Post'); await field('Caption').fill(`Singing to the scooters ${'and the evening traffic '.repeat(8)}`); await press('Hashtag sets'); await p.getByRole('button', { name: 'Add to first comment' }).click(); ok('a set goes into the first comment', (await item(id)).firstComment === '#hindicover #terrace');
  if (!(await p.locator('.extras').count())) await press(/^Along with the post/); await p.locator('.extras .choice label', { hasText: 'By hand' }).click(); await field('Invite collaborators').fill('@friend.one'); await p.getByRole('button', { name: 'Invite', exact: true }).click(); await field('Name for the sound').fill('Terrace version');
  await field('Location').fill('Cafe'); await press('Find'); await p.waitForSelector('text=No place with an address'); await fits('the project'); await shot('posting-project', true); await wide('posting-project');
  await press(/cover$/i); await p.waitForFunction(() => document.querySelectorAll('.frame-strip > div button').length === 10, null, { timeout: 15_000 }); await p.locator('.frame-strip > div button').nth(6).click(); await p.waitForTimeout(300); ok('the cover maker fits a phone', await p.evaluate(() => [...document.querySelectorAll('.sheet input[type=range], .frame-strip button')].every((x) => x.getBoundingClientRect().right <= innerWidth))); await shot('posting-cover'); await press('Use the frame as it is'); const cover = (await item(id)).coverAt; ok('the chosen frame is the cover', cover > 2 && cover < 3.2);
  await settle(); await press('Preview and approve'); await p.waitForSelector('text=Post to @damnitavni'); const seen = await p.locator('main').innerText(); ok('the last look lists every extra', ['Trial reel', '@friend.one', 'Terrace version', '#hindicover #terrace', 'The frame at'].every((x) => seen.includes(x)));
  ok('a long caption is cut at more', await p.locator('.cap-fold').getByRole('button', { name: 'more' }).isVisible()); await p.locator('.phone .switch').click(); ok('covered parts can be shown', await p.locator('.hides').isVisible()); await fits('the last look'); await shot('posting-review', true); await wide('posting-review');
  await field('Post on').fill(day(3)); await field('Time').fill('19:30'); await field('I’ve watched it through and I’m happy with it.').check(); await press(/^Approve for/); await p.waitForSelector('text=Cancel the schedule');

  // Pause, grid, spare
  await open('calendar'); await press('Pause all posts'); await p.waitForSelector('text=Posting is paused'); ok('pausing keeps the approval', (await item(id)).stage === 'Scheduled'); await shot('posting-paused', true); await wide('posting-paused');
  await open(`content/review/${id}`); await p.waitForSelector('.pausebar.on'); await press('Start posting again'); await p.waitForSelector('text=Posting is paused', { state: 'detached' });
  await p.evaluate((d) => { const now = Date.now(); return fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: [{ kind: 'project', id: 'late', title: 'Unfinished vlog', stage: 'Planning', format: 'Reel', date: d, time: '18:00', updatedAt: now }] }) }); }, day(1)); await p.reload(); await p.waitForTimeout(1200);
  await open('calendar'); await p.waitForSelector('.rescue'); await shot('posting-spare', true); await wide('posting-spare'); await p.locator('.spare').click(); await p.waitForTimeout(300); ok('the spare takes the day', (await item(pic)).date === day(1) && (await item('late')).date === ''); await p.keyboard.press('Escape');
  await open('calendar/grid'); await p.waitForSelector('.ig-grid button'); ok('the grid leaves out trial reels', (await p.locator('.ig-grid button').count()) === 1 && /trial reel is left out/.test(await p.locator('main').innerText())); await p.locator('.ig-grid button').first().click(); await fits('the grid'); await shot('posting-grid', true); await wide('posting-grid');

  // Brand work
  await p.evaluate((pid) => { const now = Date.now(); return fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: [{ kind: 'deal', id: 'd1', brand: 'Leaf Tea', updatedAt: now }, { kind: 'project', id: 'brand', title: 'Tea reel', format: 'Reel', stage: 'Ready for review', dealId: 'd1', caption: 'Tea time #collab', finalIds: [pid], updatedAt: now }] }) }); }, (await item(id)).finalIds[0]); await p.reload(); await p.waitForTimeout(1200);
  await open('content/project/brand'); await step('Post'); await p.waitForSelector('.ad-check'); ok('a weak label is pointed out', /only says “#collab”/.test(await p.locator('.ad-check').innerText())); await field('Caption').fill('Ad: tea time'); await field('Words on screen').fill('Ad'); await field('Seconds it stays up').fill('3'); ok('a plain early label passes', (await p.locator('.ad-check .look').count()) === 0); await p.locator('.ad-check').scrollIntoViewIfNeeded(); await shot('posting-ad');

  // Post it, with one comment after
  await open(`content/review/${id}`); await press('Cancel the schedule'); await p.waitForSelector('text=Approve and post now'); await field('I’ve watched it through and I’m happy with it.').check(); await press('Approve and post now'); await p.waitForSelector('h2:has-text("Posted")', { timeout: 25_000 }); await p.waitForSelector('text=First comment added', { timeout: 15_000 });
  ok('posted once, with one comment', posts.length === 1 && wrote.filter((x) => x === 'POST /901/comments').length === 1); await shot('posting-done', true);
  await open('calendar/log'); await p.locator('.row', { hasText: 'Terrace song' }).first().click(); ok('the log shows the comment', /First comment added/.test(await p.locator('main').innerText())); await shot('posting-log', true);
}
