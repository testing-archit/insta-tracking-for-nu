// Media kits brands can open, the form on them, and counting views without keeping anything about who looked.
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import type { Item } from '../../shared/schema.ts';
import { dayIn, Problem } from '../config.ts';
import { all, allItems, getItem, newId, patchItem, run } from '../db.ts';
import { whoIs } from '../people.ts';
import type { Route } from '../route.ts';

const CLOSED = 'This page isn’t public right now.';
interface Found { kit: Item<'kit'>; ver?: Item<'kitver'>; link?: Item<'kitlink'>; open: boolean; rates: boolean }
/** Which kit an address opens, if any. Without a link it has to be public. A private link opens one kit until its date and nothing else. */
function find(k: unknown, c: unknown): Found {
  const kit = getItem('kit', 'kit'), code = typeof c === 'string' ? c : '', slug = typeof k === 'string' ? k : '';
  const link = code.length >= 16 && code.length <= 64 ? allItems('kitlink').find((x) => x.code === code) : undefined;
  if (!kit || (code && !link) || (link?.until && link.until < dayIn())) throw new Problem(404, CLOSED);
  const id = link ? link.kitId || 'kit' : '', ver = link ? (id === 'kit' ? undefined : getItem('kitver', id)) : slug ? allItems('kitver').find((x) => x.slug && x.slug === slug) : undefined;
  if ((slug && !link && !ver) || (link && id !== 'kit' && !ver)) throw new Problem(404, CLOSED);
  const open = (ver ?? kit).published, secret = !!link?.secret && !!link.until;
  if (!open && !secret) throw new Problem(404, CLOSED);
  return { kit, ver, link, open, rates: (ver ?? kit).showRates || (secret && link!.showRates) };
}
/** Only what the page shows. Nothing says whether another kit exists. */
export function view(k: unknown, c: unknown) {
  const { kit, ver, open, rates } = find(k, c), { name, handle, city, email, photo } = kit, from = ver ?? kit;
  const list = from.rates.map((r) => (rates ? r : { what: r.what }));
  return { name, handle, city, email, photo, bio: from.bio, about: from.about, work: from.work, rates: list, stats: !ver || ver.showStats ? kit.stats : [], statsDate: !ver || ver.showStats ? kit.statsDate : '', title: ver?.title ?? '', form: open };
}

// Limits live in memory only, so no address is ever written down.
const HOUR = 36e5, seen = new Map<string, number[]>();
const addr = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() || req.socket.remoteAddress || '';
function allow(key: string, max: number, ms: number) {
  const now = Date.now(), was = (seen.get(key) ?? []).filter((t) => now - t < ms);
  if (was.length >= max) { seen.set(key, was); return false; }
  seen.set(key, [...was, now]);
  while (seen.size > 5000) seen.delete(seen.keys().next().value!);
  return true;
}
/** Plain text only: no control characters, and no more than a brand would need to say. */
const line = (max: number) => z.string().max(max).default('').transform((x) => x.replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ').replace(/\s+/g, ' ').trim());
const para = (max: number) => z.string().max(max).default('').transform((x) => x.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]+|[\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ').replace(/\n{3,}/g, '\n\n').trim());
const Form = z.object({ brand: line(120), contact: line(120), email: line(200), budget: line(80), asks: para(1500), when: line(80), website: z.string().max(500).default('') });
function enquire(req: IncomingMessage, body: any) {
  const at = find(body.k, body.c);
  if (!at.open) throw new Problem(404, CLOSED);
  const got = Form.safeParse(body);
  if (!got.success) throw new Problem(400, 'Something there is too long. Shorten it and try again.');
  const x = got.data;
  if (x.website) return { ok: true }; // people can't see this box, so only a program fills it in
  if (!x.brand || x.asks.length < 10) throw new Problem(400, 'Add your brand’s name and a line or two about what you have in mind.');
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(x.email)) throw new Problem(400, 'Add an email address so you can get an answer.');
  if (!allow(`form ${addr(req)}`, 4, HOUR) || !allow('form', 40, 24 * HOUR)) throw new Problem(429, 'That’s a lot of messages at once. Try again later, or send an email.');
  const id = newId();
  patchItem('deal', id, {
    brand: x.brand, contact: x.contact, email: x.email, stage: 'Inquiry', source: 'kit', via: at.link?.id ?? '', asks: '',
    brief: [x.asks, x.budget && `Budget they mentioned: ${x.budget}`, x.when && `When: ${x.when}`].filter(Boolean).join('\n\n'),
  });
  void import('../more.ts').then((m) => m.push('A brand wrote to you', `${x.brand.slice(0, 60)} used the form on your media kit.`, '/#/brands/deals')).catch(() => {});
  return { ok: true };
}
function count(req: IncomingMessage, body: any) {
  const { ver, link } = find(body.k, body.c);
  if (whoIs(req) || !allow(`view ${addr(req)}`, 60, HOUR)) return { ok: true }; // the team looking at their own page isn't a view
  run('INSERT INTO kit_views VALUES (?, ?, ?, 1) ON CONFLICT(day, link, kit) DO UPDATE SET n = n + 1', dayIn(), link?.id ?? '', ver?.id ?? 'kit');
  return { ok: true };
}

export const routes: Route[] = [
  ['GET', /^\/api\/kits\/view$/, ({ q }) => view(q.get('k'), q.get('c')), 'open'],
  ['POST', /^\/api\/kits\/seen$/, ({ req, body }) => count(req, body), 'open'],
  ['POST', /^\/api\/kits\/enquiry$/, ({ req, body }) => enquire(req, body), 'open'],
  ['GET', /^\/api\/kits\/views$/, () => all('SELECT day, link, kit, n FROM kit_views ORDER BY day'), 'money'],
];
/** Every five minutes. */
export function often() {}
/** Once a day, after 4am. */
export function nightly() { run('DELETE FROM kit_views WHERE day < ?', dayIn(Date.now() - 730 * 864e5)); }
/** When everything is deleted: clear this area's own tables, settings and files. */
export function wipe() { run('DELETE FROM kit_views'); }
/** Extra files for the "take a copy" download, by name. */
export const copies = (): Record<string, unknown> => ({ 'media-kit-views.json': all('SELECT day, link, kit, n FROM kit_views ORDER BY day') });
