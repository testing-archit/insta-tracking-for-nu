import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Tools } from '../tools.ts';

/** Phone or desktop size for the checks below. */
export const size: 'phone' | 'desktop' = 'phone';
/** Give this part the stand-in Instagram and an https address. */
export const online = true;
/** Pages for the layout tour. */
export const pages: string[] = ['instagram/nice', 'instagram/people'];
export async function checks({ p, dir, ok, open, press, field, shot, settle, items, wrote }: Tools) {
  await open('home'); await press('Connect Instagram'); await p.waitForSelector('text=Connected as', { timeout: 10_000 });
  for (let i = 0; i < 40 && !(await p.evaluate(async () => { const o = await (await fetch('/api/instagram/overview')).json(); return o.stats && o.imported && o.checked.messages; })); i++) await p.waitForTimeout(150);
  const db = new DatabaseSync(path.join(dir, 'avni.db')); db.exec('PRAGMA busy_timeout = 4000');
  const H = 36e5, iso = (h: number) => new Date(Date.now() - h * H).toISOString().replace(/\.\d+Z/, '+0000');
  const c = (id: string, username: string, text: string, sort: string, about = '', h = 5) => db.prepare('INSERT INTO ig_comments (id, media_id, data, fetched, sort, about) VALUES (?, ?, ?, ?, ?, ?)').run(id, '901', JSON.stringify({ id, text, username, timestamp: iso(h) }), Date.now(), sort, about);
  c('1', 'rhea.k', 'Please sing Kesariya', 'Song request', 'Kesariya', 4); c('2', 'neha', 'Kesariya next!', 'Song request', 'kesariya'); c('3', 'old.fan', 'Tum Hi Ho please', 'Song request', 'Tum Hi Ho'); c('4', 'old.fan', 'Tum Hi Ho again', 'Song request', 'Tum Hi Ho');
  c('5', 'grump', 'You sound horrible', 'Unkind', '', 1); c('6', 'rhea.k', 'Your voice got me through a very long week', 'Praise', '', 3); c('7', 'neha', 'What mic do you use?', 'Question', 'What mic she uses', 6);
  const m = (id: string, person: string, text: string, h: number) => db.prepare('INSERT INTO ig_messages (id, person, mine, text, at) VALUES (?, ?, 0, ?, ?)').run(id, person, text, Date.now() - h * H);
  for (const [a, b] of [['b1', 'glowskin.in'], ['b2', 'terrace.nights']]) db.prepare('INSERT INTO ig_threads (person, username) VALUES (?, ?)').run(a, b);
  m('m1', 'b1', 'Hi Avni! We’d love a paid collab for our spring launch. Write to hello@glowskin.example', 5); m('m2', 'b2', 'You were the best part of last night', 22.5);
  db.close(); const main = () => p.locator('main').innerText(), sent = () => wrote.filter((w) => !/oauth/.test(w)).length, before = sent();

  await open('instagram/comments'); await p.waitForSelector('.cover-bar'); await p.getByLabel('Show', { exact: true }).selectOption('all');
  ok('an unkind comment is covered and counted', !/horrible/.test(await main()) && /1 comment here is covered/.test(await main())); await shot('fans-covered', true);
  await p.locator('.row', { hasText: 'Covered, may be unkind' }).click(); ok('opening it still doesn’t show it', !/horrible/.test(await main())); await press('Show it'); ok('one tap shows it', /horrible/.test(await main()));
  await press('What gets covered'); await field('Your own words to cover').fill('mic'); await shot('fans-cover-words'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('her own words are covered too', !/What mic/.test(await main()));
  await p.locator('.row', { hasText: 'long week' }).click(); await press('Keep'); ok('a kind comment is kept', (await items('kept'))[0]?.text === 'Your voice got me through a very long week');
  await press('Make it a reel idea'); await p.waitForSelector('button:has-text("Open the idea")'); const idea = (await items('idea')).find((i) => i.commentId === '6'); ok('a comment becomes an idea in one tap, without the name', !!idea && !idea.note.includes('rhea.k')); await p.waitForTimeout(300); await shot('fans-comment', true);
  await p.locator('.fan-line').first().click(); await field('Your note').fill('Came to the open mic, loves old ghazals'); await field('Who are they?').selectOption('Loyal listener'); await shot('fans-note'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('a note about someone shows by their comment', /loves old ghazals/.test(await main()));
  await open('instagram/people'); await p.waitForSelector('.fan'); ok('and in Regulars', /Loyal listener/.test(await main())); await shot('fans-people', true);

  await open('music/requests'); await p.waitForSelector('.asked li'); const asked = await p.locator('.asked strong').allInnerTexts(); ok('two people beat one person asking twice', asked.join() === 'Kesariya,Tum Hi Ho'); await press('Who asked'); await press('Add to songs'); await p.waitForSelector('text=In your songs'); await shot('fans-requests', true);
  await press('Plan a reel'); await p.waitForSelector('.project .title'); ok('a request becomes a planned reel of that song', (await items('project')).some((x) => x.title === 'Singing Kesariya' && x.songId)); await settle();

  await open('instagram/messages'); await p.waitForSelector('.window-bar'); await p.waitForSelector('.dm-chips button:has-text("Brands 1")'); ok('the closest to closing is named', /terrace\.nights/.test(await p.locator('.window-bar').innerText()) && (await p.locator('.window-bar .soon').count()) === 1); await shot('fans-messages', true);
  await p.getByLabel('Remind me before it runs out').check({ force: true }); await p.waitForTimeout(200); ok('the reminder can be switched on', (await items('prefs'))[0].windowRemind === true);
  await press(/^Brands/); ok('brands can be shown on their own', (await p.locator('.dm-row').count()) === 1); await p.locator('.dm-row').click(); await p.waitForSelector('.brand-ask'); await p.locator('.keep-mini').first().click(); await p.waitForTimeout(3300); await shot('fans-brand', true);
  await press('Make it a deal'); await p.waitForSelector('.deal-from'); const deal = (await items('deal')).find((d) => d.igPerson === 'b1'); ok('an enquiry becomes a deal, with the email', deal?.email === 'hello@glowskin.example' && deal.stage === 'Inquiry' && !deal.brief); await p.waitForTimeout(500); await shot('fans-deal'); await p.keyboard.press('Escape');
  await p.waitForSelector('text=Open the deal'); await press('Not a brand'); await p.waitForSelector('.brand-ask', { state: 'detached' }); ok('and can be waved away', true);

  await open('instagram/nice'); await p.waitForSelector('.nice-one'); ok('nice things has both the comment and the message', (await p.locator('.nice > li').count()) === 2); await field('What they said').fill('Best singer in the building'); await field('Who said it').fill('Nani'); await press('Keep it here'); ok('she can add one herself', (await p.locator('.nice > li').count()) === 3); await p.waitForTimeout(3300); await shot('fans-nice', true);
  await p.locator('.nice > li button').first().click(); await p.waitForTimeout(200); ok('and take one out', (await items('kept')).length === 2);
  ok('nothing was sent to Instagram', sent() === before);
  await settle();
  for (const w of [390, 1280]) { await p.setViewportSize({ width: w, height: 860 }); for (const r of ['instagram/comments', 'instagram/messages', 'instagram/messages/b1', 'instagram/people', 'instagram/nice', 'music/requests', 'home']) { await open(r); await p.waitForTimeout(500); const bad = await p.evaluate(() => { const out = [...document.querySelectorAll<HTMLElement>('main button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 30).map((b) => b.innerText || b.ariaLabel); const wide = document.documentElement.scrollWidth - innerWidth; return [...out, ...(wide > 0 ? [`${wide}px too wide`] : [])].join('; '); }); ok(`${r} fits ${w}${bad && `: ${bad}`}`, !bad); await shot(`fans-${w}-${r.replace(/\//g, '-')}`); } }
}
