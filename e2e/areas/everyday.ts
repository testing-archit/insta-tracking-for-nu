import fs from 'node:fs';
import path from 'node:path';
import type { Tools } from '../tools.ts';

/** Phone or desktop size for the checks below. */
export const size: 'phone' | 'desktop' = 'phone';
/** Give this part the stand-in Instagram and an https address. */
export const online = true;
/** Pages for the layout tour. */
export const pages: string[] = ['calendar/week', 'calendar/tasks'];

/** Words that are hard to read against what is behind them, on whatever page is open. */
const faint = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true })!;
  const rgba = (c: string) => { g.clearRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = (c: number[]) => { const [r, gr, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * gr + 0.0722 * b; };
  const over = (a: number[], b: number[]) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])), out = new Set<string>();
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    if (el.closest('svg, canvas, [disabled], .sr, video') || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const layers: number[][] = []; let picture = false;
    for (let x: HTMLElement | null = el; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') picture = true; const c = rgba(s.backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] === 1) break; if (s.position === 'absolute' && x.closest('.pic, .media')) picture = true; }
    if (picture) continue;
    const back = layers.reverse().reduce((b, c) => over(c, b), [255, 255, 255]), s = getComputedStyle(el), front = over(rgba(s.color), back), [a, b] = [lum(front), lum(back)].sort((x, y) => y - x), ratio = (a + 0.05) / (b + 0.05), big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700);
    if (ratio < (big ? 3 : 4.5)) out.add(`${ratio.toFixed(1)} ${el.tagName.toLowerCase()}.${el.className} “${el.textContent!.trim().slice(0, 24)}”`);
  }
  return [...out];
};

export async function checks({ p, ctx, ok, open, press, field, settle, shot, day, dir, item, items, watch, url, local: localBase }: Tools) {
  const sheet = p.locator('dialog[open]'), main = () => p.locator('main').innerText();
  await press('Connect Instagram'); await p.waitForSelector('text=Connected as', { timeout: 10_000 });
  for (let i = 0; i < 40 && !(await p.evaluate(async () => { const o = await (await fetch('/api/instagram/overview')).json(); return o.stats && o.imported; })); i++) await p.waitForTimeout(150);
  await open('content/ideas'); await open('home'); await p.waitForTimeout(500);

  // Adding from anywhere
  await press('Add something'); await p.waitForTimeout(350); await shot('ev-add-phone'); await sheet.getByRole('button', { name: 'On my list' }).click(); await field('What is it?').fill('Buy tanpura strings'); await sheet.getByRole('button', { name: 'Add it' }).click();
  await open('music/songs'); await press('Add something'); await sheet.getByRole('button', { name: 'Expense' }).click(); await field('What was it?').fill('Cab to the café'); await field('Rupees').fill('450'); await sheet.getByRole('button', { name: 'Save it' }).click(); await settle();
  ok('a to-do and an expense are added from other pages', (await items('todo')).some((t) => t.title === 'Buy tanpura strings') && (await items('money')).some((m) => m.what === 'Cab to the café' && m.amount === '450'));
  await press('Add something'); await sheet.getByRole('button', { name: 'Post', exact: true }).click(); await p.waitForTimeout(300); const pid = (await p.evaluate(() => location.hash)).split('/')[3]; ok('Post opens a new project', !!pid);
  await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(300);
  // Give it a name and dates through the app's own store file, then read it back on the page.
  const seed = async (list: object[]) => { await settle(); await p.evaluate(async (changes) => { const now = Date.now(); await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ since: 0, changes: changes.map((c, i) => ({ updatedAt: now + i, ...c })) }) }); }, list); await p.reload(); await p.waitForSelector('.tabbar'); await p.waitForTimeout(1200); };
  await seed([{ id: 'ev-late', kind: 'project', title: 'Monsoon medley', caption: 'Rain on the terrace', date: day(-3), stage: 'Planning' }, { id: 'ev-ok', kind: 'project', title: 'Approved duet', date: day(4), time: '19:00', stage: 'Scheduled' }, { id: 'ev-soon', kind: 'project', title: 'Lullaby', date: day(3), shootDate: day(2), stage: 'Planning' }, { id: 'ev-deal', kind: 'deal', brand: 'Quiet Tea Co', stage: 'Agreed', due: day(3) }, { id: 'ev-idea', kind: 'idea', title: 'Harmony with my mother', status: 'New' }]);

  // One search over everything
  await p.keyboard.press('Escape'); await open('home'); await press('Search everything'); const q = p.getByRole('searchbox', { name: 'Search everything' }); await q.fill('monsoon'); await p.waitForTimeout(400); ok('search finds a project by its name', /Monsoon medley/.test(await sheet.innerText())); await shot('ev-search-phone');
  await q.fill('terrace rain'); ok('and by words in its caption, in any order', /Monsoon medley/.test(await sheet.innerText())); await q.fill('quiet tea'); ok('and a brand', /Brand deals/.test(await sheet.innerText())); await q.fill('zzzz'); ok('and says when there is nothing', /Nothing here matches/.test(await sheet.innerText()));
  await ctx.setOffline(true); await q.fill('harmony'); await p.waitForTimeout(400); ok('it works without a connection', /Harmony with my mother/.test(await sheet.innerText())); await ctx.setOffline(false);
  await q.fill('monsoon'); await q.press('Enter'); await p.waitForTimeout(300); ok('Enter opens the first one', (await p.evaluate(() => location.hash)).includes('ev-late'));
  await p.keyboard.press('Control+k'); ok('the keyboard shortcut opens it', await q.isVisible()); await p.keyboard.press('Control+k'); await p.waitForTimeout(200); ok('and closes it', !(await q.isVisible()));

  // The week, planned
  await open('calendar/week'); await p.waitForTimeout(400); ok('what slipped is shown', /Monsoon medley/.test(await main())); await shot('ev-week-1-phone', true);
  await press('Keep Monsoon medley'); await p.getByRole('button', { name: 'Next: choose' }).click(); await p.getByRole('checkbox', { name: /Harmony with my mother/ }).check(); await shot('ev-week-2-phone', true);
  await press('Set a target'); await p.waitForTimeout(300); await sheet.getByRole('switch', { name: /Show targets/ }).click(); await field(/^Posts/).fill('4'); await p.waitForTimeout(200); await shot('ev-aims-phone'); await sheet.getByRole('button', { name: 'Make this week lighter' }).click(); await settle(); ok('one lighter week leaves the usual target alone', (await items('aimweek'))[0]?.posts === 2 && (await item('prefs')).aims.posts === 4); await press('Done');
  await p.getByRole('button', { name: /^Next: give/ }).click(); const slot = p.getByRole('group', { name: 'Post day for Harmony with my mother' }); await slot.getByRole('button').last().click(); await p.waitForTimeout(250); await shot('ev-week-3-phone', true); await settle();
  const made = (await items('project')).find((x) => x.title === 'Harmony with my mother'); ok('an idea given a day becomes a project', !!made?.date && made.stage === 'Planning' && (await item('ev-idea')).status === 'Project'); await press('Finish the plan'); await settle(); ok('the plan is kept', (await items('weekplan'))[0]?.done === true && (await items('weekplan'))[0].picked.includes(made.id));

  // Time off
  await open('calendar/calendar'); await press('Take time off'); await field('From').fill(day(1)); await field('Last day off').fill(day(5)); await p.waitForTimeout(350); const says = await sheet.innerText(); ok('approved posts are listed as still going out', /Approved duet/.test(says) && /still go out/.test(says)); ok('brand promises are listed, not moved', /Quiet Tea Co/.test(says)); await shot('ev-away-phone');
  await sheet.getByRole('button', { name: 'Take the time off' }).click(); await settle(); const moved = await item('ev-soon'); ok('plans move past the break', moved.date === day(8) && moved.shootDate === day(7)); ok('the approved post stays', (await item('ev-ok')).date === day(4) && (await item('ev-ok')).stage === 'Scheduled'); await shot('ev-away-on-phone', true);
  await p.locator('.toast button').last().click(); await settle(); ok('undo puts it all back', (await item('ev-soon')).date === day(3) && (await item('prefs')).away.on === false);

  // Tasks, seen by the right people
  const link = await p.evaluate(async () => (await (await fetch('/api/team', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ email: 'editor@example.com', name: 'Editor One', role: 'member', access: [] }) })).json()).link);
  const other = await ctx.browser()!.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' }); await other.route('https://studio.test/**', async (r) => { const u = new URL(r.request().url()); await r.fulfill({ response: await r.fetch({ url: localBase + u.pathname + u.search, maxRedirects: 0 }) }); });
  const m = await other.newPage(); watch(m); await m.goto(link.replace(/^https?:\/\/[^/]+/, url)); await m.waitForSelector('#new-password'); await m.fill('#new-password', 'editor-pass'); await m.click('text=Save and open the studio'); await m.waitForSelector('.sidebar');
  await open('calendar/tasks'); await press('New task'); await p.waitForTimeout(300); await field('What needs doing?').fill('Cut the medley to 30 seconds'); await field('Who is it for?').selectOption({ label: 'Editor One' }); await field('Due').fill(day(0)); await shot('ev-task-phone'); await sheet.getByRole('button', { name: 'Add task' }).click(); await p.waitForTimeout(400); await press('I gave 1'); ok('she sees what she gave', /Cut the medley/.test(await main())); await shot('ev-tasks-phone', true);
  await m.evaluate(() => { location.hash = '#/calendar/tasks'; }); await m.waitForSelector('text=Cut the medley to 30 seconds'); ok('the editor sees it, and nothing about brands', !/Quiet Tea/.test(await m.locator('body').innerText())); await m.getByRole('button', { name: /Cut the medley/ }).click(); await m.getByLabel('Write a comment').fill('Which take?'); await m.getByRole('button', { name: 'Send' }).click(); await m.waitForSelector('.ev-comments li'); ok('they can comment but not change it', !(await m.getByLabel('What needs doing?').count())); await m.close(); await other.close();
  await open('home'); await p.waitForTimeout(500); ok('the comment shows on Home as new', /Cut the medley/.test(await p.locator('.ev-home-tasks').innerText()));

  // Home, arranged
  await press('Arrange Home'); await p.waitForTimeout(300); await shot('ev-arrange-phone'); await sheet.getByRole('checkbox', { name: 'My list' }).uncheck(); await sheet.getByRole('checkbox', { name: 'This week' }).check(); await sheet.getByRole('checkbox', { name: 'Totals' }).check(); await press('Move up: This week'); await press('Done'); await settle();
  const home = await main(); ok('a part she hides is gone, and the order is hers', !/Buy tanpura strings/.test(home) && home.indexOf('This week') < home.indexOf('Posted this week')); await p.reload(); await p.waitForSelector('.tabbar'); await p.waitForTimeout(600); ok('and it stays that way', !/Buy tanpura strings/.test(await main()));
  await press('Arrange Home'); await press('Back to the usual'); await press('Done'); await p.waitForTimeout(200); ok('Back to the usual is the short Home again', !/Posted this week/.test(await main()) && /Buy tanpura strings/.test(await main()));
  // Five places, and everything else one tap away
  ok('the bar holds five places', (await p.locator('.tabbar a').count()) === 5); await open('music/songs'); await p.locator('.tabs').getByRole('button', { name: 'More' }).click(); await p.waitForTimeout(350); await shot('ev-more-phone'); await sheet.getByRole('link', { name: /^Setlists/ }).click(); await p.waitForTimeout(300); ok('More opens a page, closes itself and keeps the page in the tabs', (await p.evaluate(() => location.hash)) === '#/music/setlists' && !(await sheet.count()) && /Setlists/.test(await p.locator('.tabs [aria-current]').innerText()));
  await open('home');

  // Sharing a file, the icon's number and the lock screen
  await p.evaluate(() => { const w = window as any; w.shared = []; w.badge = -1; Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => { w.shared.push(d.files![0].name); } }); });
  await open('insights/review'); await p.waitForTimeout(500); if (await p.getByRole('button', { name: 'Share', exact: true }).count()) { await press('Share'); await p.waitForFunction(() => (window as any).shared.length, undefined, { timeout: 8000 }).catch(() => {}); ok('the picture is handed to the phone as a file', /\.png$/.test((await p.evaluate(() => (window as any).shared[0])) ?? '')); } else ok('the share button is there', false);
  await open('music/practice'); await p.getByRole('button', { name: /tanpura|Start|Play/i }).first().click(); await p.waitForTimeout(500); ok('the tanpura has lock screen controls', (await p.evaluate(() => [navigator.mediaSession.metadata?.title, navigator.mediaSession.playbackState].join())) === 'Tanpura,playing'); await shot('ev-practice-phone', true); await p.getByRole('button', { name: /Stop/i }).first().click(); await p.waitForTimeout(200); ok('and they show it stopped', (await p.evaluate(() => navigator.mediaSession.playbackState)) === 'paused');

  // Quiet hours, once a device has reminders
  await p.evaluate(() => fetch('/api/reminders', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-avni': '1' }, body: JSON.stringify({ endpoint: 'https://push.invalid/x', keys: { p256dh: 'x', auth: 'x' }, name: 'Test phone' }) }));
  await open('profile/settings'); await p.getByRole('switch', { name: /^Quiet hours/ }).click(); await field('Until').selectOption('9'); await settle(); const q2 = (await item('prefs')).quiet; ok('quiet hours are set and kept', q2.on && q2.from === 22 && q2.to === 9); await p.locator('section', { hasText: 'Quiet hours' }).last().screenshot({ path: `${process.env.SHOTS || dir}/ev-quiet-phone.png` });

  // Dark, and readable
  await open('profile/account'); await p.getByRole('radio', { name: 'Dark' }).check(); await p.waitForTimeout(300); ok('dark is on, for this device', (await p.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  ok('the reading check notices faint words', await p.evaluate(() => { const e = document.createElement('p'); e.id = 'ev-faint'; e.style.color = '#333'; e.textContent = 'Faint words'; document.querySelector('main')!.append(e); return true; }) && (await p.waitForTimeout(300), await p.evaluate(faint)).some((x) => /Faint words/.test(x))); await p.evaluate(() => document.getElementById('ev-faint')!.remove());
  // The photo of the day covers the initials at the top of Home; with no photos the initials stay.
  await open('home'); await p.waitForFunction(() => !document.querySelector('.my-door img')); ok('with no photos picked, Home shows initials', /^[A-Z]{1,2}$/.test((await p.locator('.my-door').textContent())!.trim()));
  fs.mkdirSync(path.join(dir, 'ig'), { recursive: true }); fs.copyFileSync(process.env.FACE || path.join(import.meta.dirname, '../../public/icon-512.png'), path.join(dir, 'ig', 'face-1.jpg')); await p.reload(); await p.waitForFunction(() => (document.querySelector('.my-door img') as HTMLImageElement | null)?.naturalWidth);
  ok('the browser tab uses the photo of the day', (await p.locator('link[rel=icon]').getAttribute('href')) === '/api/icon/today.png');
  const seen = await p.locator('.my-door img').boundingBox(); ok('the photo of the day fills its circle on Home', Math.round(seen?.width ?? 0) === 40 && Math.round(seen?.height ?? 0) === 40);
  // The one menu on a computer: every place's pages on a tall screen with her photo below, only the open place on a short one, never cut off, and no second row of tabs.
  { const was = p.viewportSize()!; for (const n of [2, 3]) fs.copyFileSync(path.join(dir, 'ig', 'face-1.jpg'), path.join(dir, 'ig', `face-${n}.jpg`)); await p.setViewportSize({ width: 1440, height: 860 }); await open('home'); await p.reload(); await p.waitForSelector('.sidebar'); await p.waitForTimeout(900);
    ok('a computer shows every photo of her on Home, and today’s in the corner', (await p.locator('.her-photos img').count()) === 3 && await p.locator('.her-photos img').first().isVisible() && await p.locator('.signed img').isVisible()); await shot('home-photos'); await p.setViewportSize(was); }
  const size = p.viewportSize()!, side = p.locator('.sidebar'), shown = () => side.locator('.pages a:visible').count(), fits = () => p.evaluate(() => { const n = document.querySelector('.sidebar nav')!, b = document.querySelector('.sidebar')!; return n.scrollHeight <= n.clientHeight + 1 && b.scrollHeight <= b.clientHeight + 1; });
  for (const [w, h, all, photo] of [[1440, 1050, true, true], [1440, 860, true, false], [1440, 785, true, false], [1280, 660, false, true]] as const) {
    await p.setViewportSize({ width: w, height: h }); await open('content/ideas'); await p.waitForTimeout(300); const n = await shown();
    ok(`the sidebar uses its space at ${h} high (${n} pages)`, (all ? n === 13 : n === 3) && await fits() && await p.locator('.day-photo img').isVisible() === photo && (await side.locator('.pages [aria-current]').textContent()) === 'Ideas'); await shot(`side-${h}`);
  }
  ok('a computer has one menu and says which page this is', !await p.locator('nav.in-section').isVisible() && (await p.locator('h1').innerText()) === 'Ideas');
  await side.getByRole('link', { name: 'Instagram' }).click(); await side.getByRole('button', { name: 'More pages in Instagram' }).click(); await shot('side-more-short'); await side.getByRole('link', { name: 'Best times' }).click(); await p.waitForTimeout(400);
  ok('More opens the rest of a place in the menu itself', (await p.locator('h1').innerText()) === 'Best times' && (await side.locator('.pages [aria-current]').textContent()) === 'Best times' && await side.locator('.foot').isVisible());
  await p.setViewportSize({ width: 1440, height: 1050 }); await shot('side-more'); await side.getByRole('button', { name: 'Fewer pages in Instagram' }).click(); ok('Less folds it, and the page she is on stays listed', (await shown()) === 14);
  await side.locator('.signed').click(); await p.waitForTimeout(300); ok('her own pages join the menu when she opens them', await side.getByRole('link', { name: 'Safety' }).count() === 0 && await side.getByRole('link', { name: 'Agents', exact: true }).isVisible()); await shot('side-you');
  await p.setViewportSize(size);
  const look = async (list: string[], name: string) => { for (const r of list) { await open(r); await p.waitForTimeout(500); const f = await p.evaluate(faint); ok(`${name} ${r} is readable${f.length ? `: ${f.slice(0, 6).join('; ')}` : ''}`, !f.length); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) ok(`${name} ${r} is ${wide}px too wide`, false); await shot(`ev-${name}-${r.replace(/\//g, '-')}`, true); } };
  const screens = ['home', 'content/projects', 'content/ideas', 'content/project/ev-late', 'content/review/ev-ok', 'calendar/calendar', 'calendar/week', 'calendar/pipeline', 'calendar/tasks', 'music/songs', 'music/practice', 'instagram', 'instagram/posts', 'instagram/comments', 'insights/results', 'insights/times', 'insights/goal', 'agents/team', 'agents/reports/dos', 'brands/deals', 'brands/money', 'team', 'profile/kit', 'profile/account', 'profile/settings'];
  await look(screens, 'dark-phone');
  for (const [r, b] of [['brands/deals', '.rows button.row'], ['calendar/tasks', '.ev-task button.row'], ['instagram/posts', '.media button']]) { await open(r); await p.waitForTimeout(400); if (r === 'calendar/tasks') await p.getByRole('button', { name: /^I gave/ }).click(); await p.locator(b).first().click(); await p.waitForTimeout(450); const f = await p.evaluate(faint); ok(`dark ${r} dialog is readable${f.length ? `: ${f.slice(0, 6).join('; ')}` : ''}`, !f.length); await shot(`ev-dark-sheet-${r.replace('/', '-')}`); await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
  const night = await ctx.browser()!.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }), door = await night.newPage(); await door.goto(localBase); await door.waitForSelector('#password'); const df = await door.evaluate(faint); ok(`signing in is readable on a dark phone${df.length ? `: ${df.join('; ')}` : ''}`, !df.length); await door.screenshot({ path: `${process.env.SHOTS || dir}/ev-dark-signin.png` }); await night.close();
  await p.setViewportSize({ width: 1280, height: 860 }); await look(['home', 'calendar/calendar', 'calendar/week', 'instagram', 'insights/times', 'brands/deals'], 'dark-desktop');
  await p.emulateMedia({ media: 'print' }); ok('print is always light', (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--card').trim())) === '#fff'); await p.emulateMedia({ media: 'screen' });
  await open('profile/account'); await p.getByRole('radio', { name: 'Light' }).check(); await look(['home', 'calendar/calendar', 'calendar/week', 'profile/account'], 'light-desktop');
  await p.setViewportSize({ width: 390, height: 844 }); await look(['home', 'calendar/calendar', 'calendar/tasks', 'profile/settings'], 'light-phone');
}
