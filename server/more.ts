// Comment sorting, regulars, first words of reels, phone reminders, winners and the calendar link.
import { awayOn, morningEnd, quietAt } from '../shared/areas/everyday.ts';
import { badgeFor } from './areas/everyday.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';
import { z } from 'zod';
import { COMMENT_SORTS } from '../shared/constants.ts';
import { KEY_DATES } from '../shared/dates.ts';
import { winners } from '../shared/grow.ts';
import { eventsOf, type Event } from '../shared/plan.ts';
import { ask, canHear, canWrite, hear, limits } from './ai/provider.ts';
import { RULES } from './ai/tasks.ts';
import { DATA, dayIn, plain, Problem, PUBLIC_URL, seal, TZ, unseal } from './config.ts';
import { all, allItems, getItem, getSetting, one, patchItem, run, setSetting } from './db.ts';
import * as ig from './instagram.ts';
import { account, act, allowed, api, resting, SCOPES, words } from './instagram.ts';
import { handle, once, Stop } from './jobs.ts';
import * as media from './media.ts';
import { posts } from './work.ts';

// Sorting comments. Only the words go to the AI, never who wrote them.
const unsorted = () => ig.listComments().filter((c) => !c.sort && c.text.trim());
handle('sort-comments', async (_job, progress) => {
  const todo = unsorted().slice(0, 240), S = z.object({ comments: z.array(z.object({ n: z.number().int(), sort: z.enum(COMMENT_SORTS), song: z.string(), needs: z.string() })) });
  for (let i = 0; i < todo.length; i += 60) {
    const part = todo.slice(i, i + 60);
    const got = await ask('sort', S, { system: RULES, maxOutput: 9000, prompt: `Sort these ${part.length} Instagram comments, in any language. n: the number. sort: one of the choices. Brand means a business asking to work with her. Song request means asking her to sing something. Unkind means rude or hurtful. song: for a song request, the song title as they wrote it, otherwise an empty string. needs: for a question, the question in under 12 plain English words, otherwise an empty string.\n\n<material>\n${part.map((c, n) => `${n + 1}: ${c.text.replace(/\s+/g, ' ').replace(/@[\w.]+/g, '@someone').slice(0, 400)}`).join('\n').replace(/<\/?material>/gi, '')}\n</material>` }).catch((e) => { throw e instanceof Problem ? new Stop(e.message) : e; });
    for (const x of got.comments) { const c = part[x.n - 1]; if (c) run('UPDATE ig_comments SET sort = ?, about = ? WHERE id = ?', x.sort, (x.sort === 'Song request' ? x.song : x.sort === 'Question' ? x.needs : '').slice(0, 200), c.id); }
    progress((i + part.length) / todo.length);
  }
  setSetting('sort_auto', '1');
  return { sorted: todo.length };
}, 2);
export function sortComments() { if (!unsorted().length) throw new Problem(400, 'Every comment here is already sorted.'); return { job: once('sort-comments', 'comments') }; }
/** Once she has sorted comments, new ones are sorted as they arrive. */
export const sortNew = () => { if (getSetting('sort_auto') && canWrite() && !limits().off.includes('sort') && unsorted().length) once('sort-comments', 'comments'); };

export function people() {
  const by = new Map<string, { username: string; comments: number; posts: Set<string>; last: string; lastText: string; answered: number }>();
  for (const c of ig.listComments()) {
    if (!c.username || c.hidden || c.sort === 'Spam' || c.sort === 'Unkind') continue;
    const p = by.get(c.username) ?? { username: c.username, comments: 0, posts: new Set(), last: '', lastText: '', answered: 0 };
    p.comments++; p.posts.add(c.mediaId); if (c.replied) p.answered++;
    if (c.at > p.last) { p.last = c.at; p.lastText = c.text; }
    by.set(c.username, p);
  }
  return [...by.values()].map((p) => ({ ...p, posts: p.posts.size })).filter((p) => p.comments > 1).sort((a, b) => b.posts - a.posts || b.comments - a.comments).slice(0, 60);
}
/** One private message in answer to a comment. Instagram allows it once, within seven days. */
export async function answerPrivately(id: string, raw: unknown) {
  const c = ig.listComments().find((x) => x.id === id), text = words(raw, 1000);
  if (!c) throw new Problem(404, 'That comment is gone.');
  if (!allowed(SCOPES.messages)) throw new Problem(409, 'Instagram hasn’t allowed this app to send messages.');
  if (c.privately) throw new Problem(409, 'You’ve already messaged this person about this comment. Instagram allows it once.');
  if (Date.now() - Date.parse(c.at.replace('+0000', 'Z')) > 7 * 864e5) throw new Problem(409, 'Instagram only allows this within seven days of the comment.');
  await act(`private ${id}`, 'message', async () => { await api(`${account()!.userId}/messages`, { recipient: JSON.stringify({ comment_id: id }), message: JSON.stringify({ text }) }, 'POST'); run('UPDATE ig_comments SET private = 1 WHERE id = ?', id); });
}
export async function commentOn(mediaId: string, raw: unknown) {
  const message = words(raw, 2200);
  if (!one('SELECT 1 FROM ig_media WHERE id = ?', mediaId)) throw new Problem(404, 'That post isn’t here any more.');
  await act(`write ${mediaId}`, 'comment', () => api(`${mediaId}/comments`, { message }, 'POST'));
}

// The first words of a reel, for the opening library. Reads her own video through the official API, on request.
handle('openings', async (job, progress) => {
  const ids: string[] = job.payload.ids, out = { read: 0, quiet: 0, closed: 0 }, dir = path.join(DATA, 'tmp');
  fs.mkdirSync(dir, { recursive: true });
  for (const [i, id] of ids.entries()) {
    const video = path.join(dir, `${id}.mp4`), sound = path.join(dir, `${id}.mp3`);
    try {
      const url = (await api(id, { fields: 'media_url' })).media_url;
      if (!url) { out.closed++; continue; } // Instagram holds back videos that use licensed music
      const r = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!r.ok) throw new Error(`The video could not be fetched (${r.status}).`);
      fs.writeFileSync(video, Buffer.from(await r.arrayBuffer()));
      if (!(await media.probe(video)).acodec) { out.quiet++; continue; }
      await media.speech(video, sound, 7);
      const text = (await hear(fs.readFileSync(sound), 'audio/mpeg', 7, ['Avni'])).words.filter((w) => !w.filler).map((w) => w.text).join(' ').trim();
      if (text) { patchItem('posttag', `tag-${id}`, { opening: text.slice(0, 400) }); out.read++; } else out.quiet++;
    } catch (e) { if (e instanceof Problem) throw new Stop(e.message); throw e; } finally { fs.rmSync(video, { force: true }); fs.rmSync(sound, { force: true }); progress((i + 1) / ids.length); }
  }
  return out;
}, 1);
export function readOpenings() {
  if (!account()) throw new Problem(409, 'Connect Instagram first.');
  if (!canHear()) throw new Problem(503, 'This needs a transcription key on the server.');
  const ids = posts().filter((p) => p.igMediaId && p.format === 'Reel' && p.metrics.views && !getItem('posttag', `tag-${p.igMediaId}`)?.opening).sort((a, b) => b.metrics.views! - a.metrics.views!).slice(0, 10).map((p) => p.igMediaId);
  if (!ids.length) throw new Problem(400, 'There are no reels left to read.');
  return { job: once('openings', 'openings', { ids }) };
}

// Phone and computer reminders
const once1 = (what: string) => run('INSERT INTO told VALUES (?, ?) ON CONFLICT(what) DO NOTHING', what, Date.now()).changes > 0;
function vapid() {
  const kept = getSetting('vapid'); if (kept) { const k = JSON.parse(kept); return { publicKey: k.publicKey as string, privateKey: unseal(k.privateKey) }; }
  const k = webpush.generateVAPIDKeys(); setSetting('vapid', JSON.stringify({ publicKey: k.publicKey, privateKey: seal(k.privateKey) })); return k;
}
export const devices = () => ({ key: vapid().publicKey, devices: all('SELECT endpoint, name, added FROM push_devices ORDER BY added DESC').map((d) => ({ id: hash(d.endpoint), name: d.name, added: d.added })) });
const hash = (x: string) => crypto.createHash('sha256').update(x).digest('hex').slice(0, 16);
export function addDevice(b: any, userId: string) {
  const got = z.object({ endpoint: z.string().url().startsWith('https://').max(2000), keys: z.object({ p256dh: z.string().max(400), auth: z.string().max(200) }), name: z.string().max(80) }).safeParse(b);
  if (!got.success) throw new Problem(400, 'This browser didn’t give a usable address for notifications.');
  run('INSERT INTO push_devices VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET keys = excluded.keys, user_id = excluded.user_id', got.data.endpoint, JSON.stringify(got.data.keys), got.data.name, Date.now(), userId);
  return devices();
}
export function dropDevice(id: string) { for (const d of all('SELECT endpoint FROM push_devices')) if (hash(d.endpoint) === id) run('DELETE FROM push_devices WHERE endpoint = ?', d.endpoint); return devices(); }
/** Reminders can name brand payments, so only admins’ devices get them, or just one admin’s. */
export const reachable = () => all("SELECT d.* FROM push_devices d JOIN users u ON u.id = d.user_id WHERE u.role = 'admin'");
export async function push(title: string, body: string, url = '/#/home', userId = '') {
  const { publicKey, privateKey } = vapid(); let sent = 0, why = '';
  for (const d of reachable().filter((x) => !userId || x.user_id === userId)) try {
    await webpush.sendNotification({ endpoint: d.endpoint, keys: JSON.parse(d.keys) }, JSON.stringify({ title, body, url, badge: badgeFor(d.user_id) }), { TTL: 6 * 3600, timeout: 15_000, vapidDetails: { subject: PUBLIC_URL.startsWith('https://') ? PUBLIC_URL : 'mailto:studio@example.com', publicKey, privateKey } });
    sent++;
  } catch (e: any) { if ([404, 410].includes(e.statusCode)) run('DELETE FROM push_devices WHERE endpoint = ?', d.endpoint); else why = plain(e); }
  return { sent, why };
}
export async function testPush() { const r = await push('It works', 'Reminders from your studio will look like this.'); if (!r.sent) throw new Problem(502, r.why ? `The notification service said no: ${r.why}` : 'No device is set up yet.'); return r; }

export const events = (): Event[] => eventsOf(allItems('project').filter((x) => !x.sample), allItems('deal').filter((x) => !x.sample), { shootdays: allItems('shootday'), stories: allItems('storyplan'), collabs: allItems('collab'), setlists: allItems('setlist'), gigs: allItems('gig').filter((x) => !x.sample), releases: allItems('release').filter((x) => !x.sample) });
export const doingWell = () => winners(posts(), dayIn()).map((w) => ({ key: w.post.key, title: w.post.title, views: w.post.metrics.views!, times: w.times, usual: w.usual, url: w.post.url }));
export const WANTS = { morning: true, posts: true, winners: true, inbox: false, hour: 9 };
/** Runs every five minutes. Each thing is said once. */
export async function remind(now = Date.now()) {
  if (!one('SELECT 1 FROM push_devices')) return;
  const want = getItem('prefs', 'prefs')?.remind ?? WANTS, day = dayIn(now), [h, m] = new Date(now).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).split(':').map(Number), mins = h * 60 + m, today = events().filter((e) => e.date === day && e.type !== 'posted');
  const rest = getItem('prefs', 'prefs'); if (quietAt(rest?.quiet, h) || awayOn(rest?.away, day)) return; // approved posts still go out
  if (want.morning && h >= want.hour && h < morningEnd(rest?.quiet, want.hour)) {
    const todo = allItems('todo').filter((t) => !t.done && t.date === day).length, special = KEY_DATES.find((k) => k.date === day);
    if (today.length || todo || special) if (once1(`morning-${day}`)) await push(today.length ? `${today.length} ${today.length === 1 ? 'thing' : 'things'} today` : special ? `Today is ${special.name}` : 'On your list today', [...today.slice(0, 4).map((e) => `${e.title}: ${e.note.toLowerCase()}`), todo ? `${todo} on your list` : ''].filter(Boolean).join('\n') || 'Open the studio to plan something for it.', '/#/home');
  }
  if (want.posts) for (const e of today) { if (!e.time || e.type === 'posted' || e.note === 'Scheduled') continue; const [eh, em] = e.time.split(':').map(Number), left = eh * 60 + em - mins; if (left >= 0 && left <= 60 && once1(`at-${e.key}-${day}-${e.time}`)) await push(`${e.title} at ${e.time}`, e.note, e.open[0] === 'project' ? `/#/content/project/${e.open[1]}` : '/#/calendar/calendar'); }
  if (want.winners) for (const w of doingWell()) if (once1(`win-${w.key}`)) await push(`“${w.title.slice(0, 60)}” is ahead of your usual`, `${w.views.toLocaleString('en-IN')} views so far. Your middle post gets ${Math.round(w.usual).toLocaleString('en-IN')}.`, '/#/instagram/posts');
  if (want.inbox && h >= 18 && h < 21 && account()) { const n = ig.listComments().filter((c) => !c.replied && !c.hidden && ['Question', 'Brand', 'Song request'].includes(c.sort)).length; if (n && once1(`inbox-${day}`)) await push(`${n} ${n === 1 ? 'comment' : 'comments'} waiting`, 'Questions, song requests and brand messages without a reply.', '/#/instagram/comments'); }
}

// The calendar link: read-only, and anyone holding it can read it, so it is long and can be replaced.
export const calendarToken = (fresh = false) => { let t = getSetting('calendar'); if (!t || fresh) { t = crypto.randomBytes(24).toString('base64url'); setSetting('calendar', t); } return t; };
const utc = (day: string, time: string) => { const guess = Date.parse(`${day}T${time}:00Z`), local = Date.parse(`${new Date(guess).toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T')}Z`); return guess - (local - guess); };
const stampOf = (n: number) => new Date(n).toISOString().replace(/[-:]|\.\d+/g, '');
const fold = (l: string) => { const out: string[] = []; let cur = ''; for (const ch of l) { if (Buffer.byteLength(cur + ch) > 73) { out.push(cur); cur = ` ${ch}`; } else cur += ch; } return [...out, cur].join('\r\n'); };
export function calendar(list = events()) {
  const esc = (x: string) => x.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n'), next = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10).replace(/-/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Avnis Studio//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Avni’s Studio', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const e of list) lines.push('BEGIN:VEVENT', `UID:${e.key}@avnis-studio`, `DTSTAMP:${stampOf(Date.now())}`, ...(e.time ? [`DTSTART:${stampOf(utc(e.date, e.time))}`, `DTEND:${stampOf(utc(e.date, e.time) + 30 * 60_000)}`] : [`DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${next(e.date)}`]), `SUMMARY:${esc(`${e.title} (${e.type === 'post' ? 'post' : e.note.toLowerCase()})`)}`, `DESCRIPTION:${esc(e.note)}`, 'END:VEVENT');
  return `${[...lines, 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}
export const checkCalendarToken = (t: string) => { const want = Buffer.from(getSetting('calendar') ?? ''), got = Buffer.from(t); return want.length > 20 && want.length === got.length && crypto.timingSafeEqual(want, got); };
