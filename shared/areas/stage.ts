// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

export const RELEASE_TYPES = ['Single', 'Cover', 'Live', 'EP or album'] as const;
export const PERMISSION_FOR = ['The song', 'Backing track', 'Original recording', 'Translation or new words', 'Video or pictures'] as const;
export const PERMISSION_STATUS = ['Not asked yet', 'Asked', 'Said yes', 'Said no', 'No reply'] as const;
export const GIG_STAGES = ['Asked', 'Confirmed', 'Done', 'Cancelled'] as const;

export interface Step { id: string; text: string; done: boolean; due: string }
export interface Link { id: string; name: string; url: string }
export interface Share { id: string; name: string; role: string; song: string; recording: string; agreed: boolean }
export interface Player { id: string; who: string; does: string }
export interface Input { id: string; what: string; gear: string; note: string }
/** What a new record of each new kind starts with. */
export const blank = {
  release: { title: '', type: 'Single', songId: '', originalId: '', date: '', notes: '', distributor: '', distributorUrl: '', isrc: '', upc: '', coverId: '', steps: [] as Step[], links: [] as Link[], projectIds: [] as string[] },
  splits: { title: '', songId: '', originalId: '', date: '', notes: '', people: [] as Share[] },
  permission: { songId: '', title: '', what: 'The song', askedOf: '', askedOn: '', how: '', status: 'Not asked yet', answeredOn: '', until: '', terms: '', fileIds: [] as string[] },
  gig: { title: '', stage: 'Asked', date: '', start: '', soundCheck: '', place: '', city: '', address: '', tickets: '', setlistId: '', travel: '', notes: '', checklist: [] as { id: string; text: string; done: boolean }[] },
  gigfee: { gigId: '', fee: '', advance: '', due: '', paidOn: '', contact: '', phone: '', email: '', notes: '' },
  rider: { act: '', contact: '', lineup: [] as Player[], inputs: [] as Input[], monitors: '', power: '', stage: '', care: '', notes: '' },
  linkpage: { published: false, name: '', line: '', photo: false, instagram: '', showInstagram: false, email: '', showEmail: false, links: [] as (Link & { show: boolean })[], releaseIds: [] as string[], gigIds: [] as string[] },
};
/** Starting values for the fields added to kinds that already existed. The same names as in stage.schema.ts. */
export const extra = {
  idea: {},
  project: {},
  song: {},
  take: {},
  deal: {},
  invoice: {},
  metric: {},
  posttag: {},
  experiment: {},
  todo: {},
  setlist: {},
  original: {},
  goal: {},
  money: {},
  contract: {},
  collab: {},
  shootday: {},
  riyaz: {},
  kit: {},
  prefs: {},
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = { money: ['gigfee', 'permission', 'linkpage'] };

const DAY = 864e5, move = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** What a release needs, and how many days before or after it comes out. Starting points she can change, not rules. */
export const STEPS: [string, number][] = [['Record the final take', -42], ['Mix and master', -30], ['Agree credits and splits', -30], ['Note any permission you need', -30], ['Finish the artwork', -28], ['Send it to the distributor', -24], ['Get the ISRC and save it here', -20], ['First teaser post', -7], ['Launch post', 0], ['Follow-up post', 3]];
/** With a release that is close, or already out, a step never starts out overdue: it falls on `now` at the earliest. */
export const planFrom = (date: string, id: () => string, now = ''): Step[] => STEPS.map(([text, n]) => ({ id: id(), text, done: false, due: date ? [move(date, n), now].sort()[1] : '' }));
/** Moves the steps still to do by as many days as the release moved. */
export function shift(steps: Step[], from: string, to: string): Step[] {
  if (!to) return steps;
  if (!from) return steps.map((x) => { const at = STEPS.find((y) => y[0] === x.text); return x.due || !at ? x : { ...x, due: move(to, at[1]) }; });
  const by = Math.round((Date.parse(to) - Date.parse(from)) / DAY);
  return steps.map((x) => (x.done || !x.due ? x : { ...x, due: move(x.due, by) }));
}
export const percent = (s: string) => { const t = s.replace('%', '').trim(); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : t ? NaN : 0; };
/** Whether one column of a split adds up. Empty means nobody has filled it in yet. */
export function addsUp(people: Share[], key: 'song' | 'recording'): { empty: boolean; ok: boolean; total: number; say: string } {
  const typed = people.map((p) => p[key] ?? '').filter((x) => x.trim()), each = typed.map(percent), total = Math.round(each.reduce((n, x) => n + x, 0) * 100) / 100;
  if (!typed.length) return { empty: true, ok: false, total: 0, say: 'Not filled in yet' };
  if (each.some(Number.isNaN)) return { empty: false, ok: false, total: 0, say: 'One share isn’t a number' };
  if (Math.abs(total - 100) <= 0.011) return { empty: false, ok: true, total: 100, say: 'Adds up to 100%' }; // three people at 33.33 is fine
  const gap = Math.round(Math.abs(100 - total) * 100) / 100;
  return { empty: false, ok: false, total, say: `Adds up to ${total}%, ${total < 100 ? `${gap}% still to share` : `${gap}% too much`}` };
}
/** Two letters, three letters or digits, two digits for the year, five digits. */
export const cleanIsrc = (s: string) => s.toUpperCase().replace(/^ISRC[\s:]*/, '').replace(/[\s-]/g, '');
export const isIsrc = (s: string) => /^[A-Z]{2}[A-Z\d]{3}\d{7}$/.test(cleanIsrc(s));
export const showIsrc = (s: string) => { const c = cleanIsrc(s); return isIsrc(c) ? `${c.slice(0, 2)}-${c.slice(2, 5)}-${c.slice(5, 7)}-${c.slice(7)}` : s; };
/** Only web addresses, so nothing odd can sit behind a public link. */
export const webUrl = (s: string) => { const t = s.trim(); if (!t) return ''; try { const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) ? t : `https://${t}`); return ['https:', 'http:'].includes(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; } };
/** When a letter opens, from its file name: a date, or a number of followers. */
export function letterFor(file: string): { day: string } | { followers: number } | null {
  const d = /^(\d{4}-\d\d-\d\d)\.txt$/.exec(file); if (d) return Number.isNaN(Date.parse(d[1])) || new Date(d[1]).toISOString().slice(0, 10) !== d[1] ? null : { day: d[1] };
  const f = /^followers-([1-9]\d{0,8})\.txt$/.exec(file); return f ? { followers: Number(f[1]) } : null;
}
export interface LetterIn { id: string; day: string; followers: number; text: string; opened: number }
export interface First { key: string; title: string; day: string; note: string; img: string; state: 'suggested' | 'kept' | 'hidden'; basis: string }
export interface PublicLinks { name: string; line: string; photo: boolean; instagram: string; email: string; links: { name: string; url: string }[]; releases: { id: string; title: string; date: string; art: boolean; links: { name: string; url: string }[] }[]; gigs: { id: string; title: string; date: string; start: string; place: string; city: string; tickets: string }[] }
