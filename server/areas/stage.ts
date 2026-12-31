// Server side of releases, gigs and the link page, and two things only the owner may see: letters and firsts.
import fs from 'node:fs';
import path from 'node:path';
import { amount } from '../../shared/constants.ts';
import type { Me } from '../../shared/access.ts';
import { letterFor, webUrl, type First, type LetterIn, type PublicLinks } from '../../shared/areas/stage.ts';
import { DATA, dayIn, Problem } from '../config.ts';
import { all, allItems, db, getItem, newId, one, run } from '../db.ts';
import { getFile, serveFile } from '../files.ts';
import type { Route } from '../route.ts';
import { posts } from '../work.ts';

/** To anyone else these addresses don't exist, so nothing hints that something is there. */
const own = (me: Me) => { if (!me.owner) throw new Problem(404, 'Not found'); };

// Letters: text files the user writes, opened by a date or a number of followers
const LETTERS = path.join(DATA, 'letters');
const names = () => (fs.existsSync(LETTERS) ? fs.readdirSync(LETTERS).filter((f) => !f.startsWith('.')).sort() : []);
const most = () => one<{ n: number | null }>('SELECT MAX(followers) AS n FROM ig_days')?.n ?? 0;
const due = (file: string) => { const w = letterFor(file); return !!w && ('day' in w ? w.day <= dayIn() : w.followers <= most()); };
/** Letters whose time has come. One she has opened stays hers, even if the count drops again. */
function letters(): LetterIn[] {
  const opened = new Map(all<{ name: string; at: number }>('SELECT * FROM letters_opened').map((r) => [r.name, r.at]));
  return names().filter((f) => letterFor(f) && (opened.has(f) || due(f))).flatMap((f) => {
    const w = letterFor(f)!, text = fs.readFileSync(path.join(LETTERS, f), 'utf8').trim();
    return text ? [{ id: f.replace(/\.txt$/, ''), day: 'day' in w ? w.day : '', followers: 'followers' in w ? w.followers : 0, text, opened: opened.get(f) ?? 0 }] : [];
  });
}
/** For the person who writes them, from the server itself: names only, never the words. */
export const letterNames = () => { const opened = new Set(all<{ name: string }>('SELECT name FROM letters_opened').map((r) => r.name)); return names().map((f) => `${f}  ${!letterFor(f) ? 'name not understood: use 2027-05-14.txt or followers-10000.txt' : !fs.readFileSync(path.join(LETTERS, f), 'utf8').trim() ? 'empty, so it won’t show' : opened.has(f) ? 'opened' : due(f) ? 'waiting to be opened' : 'not yet'}`); };

// Firsts: worked out from her records, kept only when she says so
const TOLD: Record<string, string> = { post: 'The earliest post the app has read', brandpost: 'The earliest post linked to a brand deal', paid: 'The earliest payment marked as paid', gig: 'The earliest gig marked as done', setlist: 'The earliest setlist with a past date', release: 'The earliest release date that has passed', take: 'The first recording added here', collab: 'The earliest collab marked as posted' };
function found(): First[] {
  const out: First[] = [], day = dayIn(), add = (key: string, title: string, on: string, note = '', img = '', basis = TOLD[key]) => { if (on && on <= day) out.push({ key, title, day: on, note, img, state: 'suggested', basis }); };
  const early = <T>(xs: T[], at: (x: T) => string) => xs.filter((x) => at(x) && at(x) <= day).sort((a, b) => at(a).localeCompare(at(b)))[0] as T | undefined;
  const mine = posts().filter((p) => !p.sample && p.date && p.format !== 'Story'), pic = (p: { igMediaId: string }) => (p.igMediaId ? `/api/instagram/thumb/${p.igMediaId}` : '');
  const p1 = early(mine, (p) => p.date); if (p1) add('post', 'First post', p1.date, p1.title, pic(p1));
  const b1 = early(mine.filter((p) => p.brand), (p) => p.date); if (b1) add('brandpost', 'First post with a brand', b1.date, b1.title, pic(b1));
  const paid = early(allItems('deal').filter((d) => !d.sample && d.pay === 'Money').flatMap((d) => [...d.payments.map((x) => ({ d, on: x.paidOn })), ...(d.payments.length ? [] : [{ d, on: d.paidOn }])]), (x) => x.on); if (paid) add('paid', 'First paid deal', paid.on, paid.d.brand);
  const gigs = allItems('gig').filter((g) => !g.sample), g1 = early(gigs.filter((g) => g.stage === 'Done'), (g) => g.date); if (g1) add('gig', 'First gig', g1.date, [g1.title, g1.place].filter(Boolean).join(', '));
  const l1 = gigs.some((g) => g.stage === 'Done') ? undefined : early(allItems('setlist').filter((x) => !x.sample && x.items.length), (x) => x.date); if (l1) add('setlist', 'First time singing a set', l1.date, [l1.title, l1.place].filter(Boolean).join(', '));
  const r1 = early(allItems('release').filter((r) => !r.sample), (r) => r.date); if (r1) add('release', 'First release', r1.date, r1.title);
  const c1 = early(allItems('collab').filter((c) => !c.sample && c.stage === 'Posted'), (c) => c.date); if (c1) add('collab', 'First collab', c1.date, c1.name && `With ${c1.name}`);
  const t1 = early(allItems('take').filter((t) => !t.sample).flatMap((t) => { const f = t.fileId ? one<{ created: number }>('SELECT created FROM files WHERE id = ?', t.fileId) : undefined; return f ? [{ t, on: dayIn(f.created) }] : []; }), (x) => x.on); if (t1) add('take', 'First recording here', t1.on, t1.t.title);
  // Only a mark the app saw her cross: a day below it, then a day at or above it.
  const days = all<{ day: string; followers: number }>('SELECT day, followers FROM ig_days ORDER BY day');
  for (const n of [1000, 2000, 5000, 10_000, 25_000, 50_000, 100_000, 500_000, 1_000_000]) { const i = days.findIndex((d) => d.followers >= n); if (i > 0) add(`followers-${n}`, `First ${n.toLocaleString('en-IN')} followers`, days[i].day, '', '', 'The first day Instagram’s count was this high'); }
  for (const n of [10_000, 100_000, 1_000_000]) { const v = early(mine.filter((p) => amount(p.metrics.views ?? 0) >= n), (p) => p.date); if (v) add(`views-${n}`, `First post past ${n.toLocaleString('en-IN')} views`, v.date, v.title, pic(v), 'The earliest post with that many views now. The date is when it went up'); }
  return out;
}
function firsts(): First[] {
  const kept = all<Omit<First, 'basis'>>('SELECT key, title, day, note, img, state FROM firsts'), have = new Set(kept.map((k) => k.key));
  return [...kept.map((k) => ({ ...k, basis: '' })), ...found().filter((f) => !have.has(f.key))].sort((a, b) => (a.day || '9').localeCompare(b.day || '9'));
}
const line = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
function keep(key: string, b: any) {
  const from = found().find((f) => f.key === key), was = one<First>('SELECT * FROM firsts WHERE key = ?', key);
  if (key !== 'new' && !from && !was) throw new Problem(404, 'That one is gone. Reload the page.');
  const text = (k: 'title' | 'day' | 'note', max: number) => (b[k] === undefined ? was?.[k] ?? from?.[k] ?? '' : line(b[k], max)), title = text('title', 200), day = text('day', 10), state = b.state === 'hidden' ? 'hidden' : 'kept';
  if (!title) throw new Problem(400, 'Give it a name.');
  if (day && (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(Date.parse(day)))) throw new Problem(400, 'Choose a real date.');
  run('INSERT INTO firsts VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET title = excluded.title, day = excluded.day, note = excluded.note, state = excluded.state, updated = excluded.updated', key === 'new' ? `own-${newId()}` : key, title, day, text('note', 2000), was?.img ?? from?.img ?? '', state, Date.now());
  return firsts();
}

// The link page: only what she ticked leaves the server
const page = () => { const p = getItem('linkpage', 'linkpage'); if (!p?.published) throw new Problem(404, 'Not published'); return p; };
const urls = (xs: { name: string; url: string }[]) => xs.flatMap((l) => { const url = webUrl(l.url); return url ? [{ name: l.name || new URL(url).hostname.replace(/^www\./, ''), url }] : []; });
const art = (r: { coverId: string }) => { const f = r.coverId ? getFile(r.coverId) : undefined; return f?.type === 'image' && f.status === 'ready' && !!f.info.thumb; };
export function publicLinks(): PublicLinks {
  const p = page(), day = dayIn();
  return {
    name: p.name, line: p.line, photo: p.photo, instagram: p.showInstagram ? p.instagram : '', email: p.showEmail ? p.email : '', links: urls(p.links.filter((l) => l.show)),
    releases: p.releaseIds.flatMap((id) => { const r = getItem('release', id); return r ? [{ id, title: r.title, date: r.date, art: art(r), links: urls(r.links) }] : []; }),
    gigs: p.gigIds.flatMap((id) => { const g = getItem('gig', id); return g && g.stage === 'Confirmed' && g.date >= day ? [{ id, title: g.title, date: g.date, start: g.start, place: g.place, city: g.city, tickets: webUrl(g.tickets) }] : []; }).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export const routes: Route[] = [
  ['GET', /^\/api\/letters$/, ({ me }) => { own(me); return letters(); }],
  ['POST', /^\/api\/letters\/([\w-]+)$/, ({ me, p }) => { own(me); if (!letters().some((l) => l.id === p[0])) throw new Problem(404, 'Not found'); run('INSERT INTO letters_opened VALUES (?, ?) ON CONFLICT(name) DO NOTHING', `${p[0]}.txt`, Date.now()); return letters(); }],
  ['GET', /^\/api\/firsts$/, ({ me }) => { own(me); return firsts(); }],
  ['POST', /^\/api\/firsts\/([\w-]+)$/, ({ me, p, body }) => { own(me); return keep(p[0], body); }],
  // Forgetting her own entry removes it. One found in her records goes back to being a suggestion.
  ['DELETE', /^\/api\/firsts\/([\w-]+)$/, ({ me, p }) => { own(me); run('DELETE FROM firsts WHERE key = ?', p[0]); return firsts(); }],
  ['GET', /^\/api\/links$/, () => publicLinks(), 'open'],
  ['GET', /^\/api\/links\/art\/([\w-]+)$/, ({ req, res, p }) => { const r = page().releaseIds.includes(p[0]) ? getItem('release', p[0]) : undefined; if (!r || !art(r)) throw new Problem(404, 'Not found'); return serveFile(req, res, r.coverId, 'thumb', false); }, 'open'],
];
/** Every five minutes. */
export function often() {}
/** Once a day, after 4am. */
export function nightly() {}
/** When everything is deleted: clear this area's own tables, settings and files. */
export function wipe() { db.exec('DELETE FROM letters_opened; DELETE FROM firsts'); fs.rmSync(LETTERS, { recursive: true, force: true }); }
/** Letters and firsts are left out on purpose: any admin can take this copy, and those are only hers. */
export const copies = (): Record<string, unknown> => ({});
