import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { Tools } from '../tools.ts';

export const size: 'phone' | 'desktop' = 'phone';
export const online = false;
export const pages: string[] = ['warmup', 'rhythm', 'raag', 'ear', 'match', 'track', 'diary'].map((x) => `music/practice/${x}`);
export async function checks({ p, dir, ok, open, field, press, shot, settle, item, items, day }: Tools) {
  const main = () => p.locator('main').innerText(), ff = (...a: string[]) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
  // A tune with clear steps, and a plain backing note.
  const tune = [262, 294, 330, 349, 392, 349, 330, 294], wavs = tune.flatMap((hz) => ['-f', 'lavfi', '-i', `sine=f=${hz}:d=0.6`]);
  ff(...wavs, '-filter_complex', `${tune.map((_, i) => `[${i}:a]afade=t=out:st=0.54:d=0.06[a${i}]`).join(';')};${tune.map((_, i) => `[a${i}]`).join('')}concat=n=8:v=0:a=1,volume=3[o]`, '-map', '[o]', path.join(dir, 'tune.wav'));
  ff('-f', 'lavfi', '-i', 'sine=f=220:d=4', '-af', 'volume=3', path.join(dir, 'backing.wav'));
  await open('music/recordings'); await p.locator('input[type=file]').first().setInputFiles([path.join(dir, 'tune.wav'), path.join(dir, 'backing.wav')]);
  await p.waitForFunction(() => document.querySelectorAll('.grid.big li').length === 2 && !/Preparing|not finished/.test(document.querySelector('.grid.big')!.textContent!), undefined, { timeout: 20_000 });
  const takes = await items('take'), tuneId = takes.find((t) => t.title === 'tune').fileId, song = (await items('song'))[0] ?? null;

  // Loop, slow, keep
  await open(`music/take/${tuneId}`); await p.waitForSelector('.loops'); await p.waitForFunction(() => (document.querySelector('.player video') as HTMLVideoElement).readyState >= 1);
  await p.locator('.wave input').fill('1'); await press('Loop starts here'); await p.locator('.wave input').fill('1.8'); await press('60%'); await press('Loop ends here'); await p.waitForFunction(() => /Round [2-9]/.test(document.querySelector('.loops')?.textContent ?? ''), null, { timeout: 15_000 });
  const v = await p.evaluate(() => { const m = document.querySelector('.player video') as HTMLVideoElement; return { t: m.currentTime, rate: m.playbackRate, keep: m.preservesPitch, paused: m.paused }; });
  ok(`a line loops, slower at the same pitch: ${JSON.stringify(v)} ${(await p.locator('.loops [role=status]').innerText())}`, v.t >= 0.9 && v.t <= 1.9 && v.rate === 0.6 && v.keep && !v.paused && /Round [2-9]/.test(await p.locator('.loops').innerText())); await press('Keep this loop'); await field(/Name for the loop/).fill('Hard line'); await shot('singing-loop', true);
  await press('Check this take'); await p.waitForSelector('.check', { timeout: 15_000 }); await settle(); const heard = (await item(`take-${tuneId}`)); ok('the loop and the pitch check are kept with the take', heard.loops.length === 1 && heard.loops[0].label === 'Hard line' && heard.heard?.inTune > 0);

  // Lyrics, sung days, progress
  await open('music/songs'); await press('New song'); await p.locator('.sheet input').first().fill('Terrace light'); await field('Lyrics, for your eyes').fill('Look up at the light\nStay a little'); await press('Mark breaths and emphasis');
  await p.getByRole('button', { name: 'up', exact: true }).click(); await press('Lean on it'); await p.getByRole('button', { name: 'light', exact: true }).click(); await press('Note on the line Stay a little'); await field('Note for this line').fill('almost whispered'); await shot('singing-lyrics');
  await press('Open prompter with marks'); const pr = await p.locator('.prompter-text').innerText(); ok('the prompter shows breaths, emphasis and notes', /Look up ∨ at the LIGHT/.test(pr) && /\[almost whispered\]/.test(pr)); await p.locator('.prompter').getByRole('button', { name: 'Close' }).click(); await p.locator('.sheet').last().getByRole('button', { name: 'Done' }).last().click();
  await press('I sang it today'); await settle(); const mine = (await items('song')).find((s) => s.title === 'Terrace light'); ok('the day is noted and the marks are saved', mine.sung[0] === day(0) && mine.marks.length === 2 && mine.lineNotes.length === 1); void song;
  await p.locator('.sheet').getByRole('button', { name: 'Done' }).click(); await open(`music/take/${tuneId}`); await p.getByRole('tab', { name: 'Take notes' }).click(); await field('Song').selectOption(mine.id); await open(`music/progress/${mine.id}`); await p.waitForSelector('.takes'); ok('progress shows the checked take', /\d+%/.test(await p.locator('.takes').innerText())); await shot('singing-progress', true);

  // Today, warm-up
  await open('music/practice'); ok('a song is suggested, with a reason', /Not sung for|No practice noted|Sung today/.test(await p.locator('.pick').innerText())); await press('Listen to me'); await p.waitForSelector('.trail'); await p.waitForTimeout(700); await shot('singing-today', true); await press('Stop listening');
  await open('music/practice/warmup'); await p.getByRole('radio', { name: '5 minutes', exact: true }).check(); await press('Start'); await p.waitForTimeout(500); await press('Next step'); await p.waitForTimeout(900); ok('the warm-up moves on, counting down', /Hum/.test(await p.locator('.now-step').innerText()) && /1:1\d/.test(await p.locator('.now-step b').innerText())); await shot('singing-warmup', true);
  await press('Pause'); const held = await p.locator('.now-step b').innerText(); await p.waitForTimeout(1300); ok('pause holds the clock', (await p.locator('.now-step b').innerText()) === held); await press('Stop'); await open('music/practice/cooldown'); ok('a cool-down is there too', /Sighing slides/.test(await main()));

  // Rhythm carries on between tools
  await open('music/practice/rhythm'); await p.getByRole('radio', { name: 'Rupak', exact: true }).check(); await field('Beats a minute').fill('200'); await press('Play tabla'); await p.waitForTimeout(400); const seen = new Set<string>(); for (let i = 0; i < 30; i++) { seen.add(await p.locator('.taal .on').first().innerText({ timeout: 300 }).catch(() => '')); await p.waitForTimeout(80); }
  ok('the taal is followed beat by beat', seen.size >= 6 && (await p.locator('.taal b').count()) === 7); await shot('singing-rhythm', true); await open('music/practice/raag'); ok('it keeps playing in other tools, and can be stopped there', /Rupak at 200/.test(await p.locator('.sounding').innerText())); await press('Stop tabla'); ok('and it stops', !(await p.locator('.sounding').count()));
  await p.getByRole('radio', { name: 'Malkauns', exact: true }).check(); await press('Play aroh, going up'); await p.waitForTimeout(1500); ok('a raag phrase plays with its notes lit', (await p.locator('.swaras .on').count()) === 1 && (await p.locator('.scale .in').count()) === 5); await shot('singing-raag', true); await press('Stop aroh, going up');

  // Ear training
  await open('music/practice/ear'); await press('Start ten rounds'); for (let i = 0; i < 10; i++) { await p.locator('.answers .btn').first().click(); if (i === 1) await shot('singing-ear', true); await press(i === 9 ? 'See my score' : 'Next'); } await settle(); const sc = await items('earscore'); ok('ten rounds make a score', sc.length === 1 && sc[0].of === 10);

  // Match and record over a track
  await open('music/practice/match'); await field('Sing along with').selectOption(tuneId); await press('Find its tune'); await p.waitForSelector('canvas.trail', { timeout: 15_000 }); await press('Sing with it'); await p.waitForTimeout(1500); await shot('singing-match', true); await press('Stop and see how it went'); ok('matching answers honestly', await p.locator('.match, .lead').first().isVisible());
  await open('music/practice/track'); const backing = takes.find((t) => t.title === 'backing').fileId; await field('Track').selectOption(backing); await press('Raise the key by a semitone'); await press('Raise the key by a semitone'); await press('Record over the track'); await p.waitForSelector('.level', { timeout: 20_000 }); await p.waitForTimeout(3400); await shot('singing-recording', true); await p.getByRole('button', { name: /^Stop, / }).click(); await p.waitForSelector('.mix'); await shot('singing-track', true); await field('Song').selectOption(mine.id); await press('Save my voice');
  await p.waitForFunction(() => /music\/take\//.test(location.hash), undefined, { timeout: 20_000 }); await settle(); const saved = (await items('take')).find((t) => t.backingId); ok('the voice is saved alone, tied to its track and key', saved?.backingId === backing && saved.backingKey === 2 && saved.songId === mine.id);
  await p.getByRole('heading', { name: 'With its track' }).waitFor({ timeout: 20_000 }); await press('Play both together'); await p.waitForTimeout(500); ok('both play together', await p.locator('.mix').getByRole('button', { name: 'Stop' }).isVisible()); await p.locator('.mix').getByRole('button', { name: 'Stop' }).click();

  // The key really changes, checked by ear with the app's own pitch reader in the saved file
  await open('music/practice/track'); await field('Track').selectOption(backing); for (let i = 0; i < 3; i++) await press('Raise the key by a semitone'); await press('Save it in this key'); await p.waitForFunction(() => /3 semitones higher/.test((document.querySelector('.cols select') as HTMLSelectElement)?.selectedOptions[0]?.textContent ?? ''), undefined, { timeout: 20_000 });
  const up = (await items('take')).find((t) => /3 semitones/.test(t.title)).fileId, hz = await p.evaluate(async (id) => { const b = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await (await fetch(`/api/files/${id}/original`)).arrayBuffer()), x = b.getChannelData(0).subarray(44100, 88200); let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n; }, up); ok(`three semitones up from 220 is 262, heard ${hz}`, Math.abs(hz - 261.6) <= 2);

  // Diary
  await open('music/practice/diary'); await p.getByRole('radio', { name: 'Hoarse', exact: true }).check(); await field('Hours slept').selectOption('6.5'); await field('Glasses of water').selectOption('8'); await settle(); const log = await item(`voice-${day(0)}`); ok('the diary saves', log.feel === 'Hoarse' && log.slept === 6.5 && log.water === 8); ok('a hoarse day suggests rest', /hoarse today/.test(await p.locator('.rest-nudge').innerText()));
  await p.evaluate((ds) => fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ since: 0, changes: ds.map((d) => ({ id: `voice-${d}`, kind: 'voicelog', updatedAt: Date.now(), date: d, feel: 'Hoarse' })) }) }).then(() => {}), Array.from({ length: 16 }, (_, i) => day(-i - 1))); await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForFunction(() => /doctor look/.test(document.querySelector('.rest-nudge')?.textContent ?? '')); ok('past two weeks it says to see a doctor', true); await p.waitForTimeout(300); await shot('singing-diary', true);
  await open('home'); ok('Home passes the nudge on', await p.locator('.rest-nudge').isVisible());
  await p.setViewportSize({ width: 1280, height: 860 }); for (const x of ['', '/warmup', '/rhythm', '/raag', '/track', '/diary']) { await open(`music/practice${x}`); await p.waitForTimeout(200); await shot(`singing-wide${x.replace('/', '-')}`, true); }
  await p.setViewportSize({ width: 390, height: 844 }); for (const x of pages) { await open(x); const w = await p.evaluate(() => { const small = [...document.querySelectorAll<HTMLElement>('main button, main a, main select')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 30 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent); return { wide: document.documentElement.scrollWidth - innerWidth, small }; }); ok(`${x} fits a phone${w.small.length ? `: ${w.small.slice(0, 3)}` : ''}`, w.wide <= 0 && !w.small.length); }
}
