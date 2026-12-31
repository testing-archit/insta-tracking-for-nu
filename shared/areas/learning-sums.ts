// Sums for learning from her own posts. Counted, never guessed: a number that's missing stays missing.
import { ENOUGH, median, type Post } from '../results.ts';

export interface Rich extends Post { song: string; songId: string; moods: string[]; sang: string; collabId: string }
type Proj = { id: string; songId: string; mood: string; sang: string; lengthSec: string };
type Tag = { id: string; songId: string; mood: string; sang: string; lengthSec: string; collabId: string };
type Collab = { id: string; date: string; projectId: string; name: string; handle: string; stage: string };
const words = (s: string) => [...new Set(s.split(/[,;/]/).map((x) => x.trim().toLowerCase()).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)))];
/** Adds song, mood, singing style, length and collab to each post, from its project first and then from its own label. */
export function enrich(posts: Post[], from: { projects: Proj[]; tags: Tag[]; songs: { id: string; title: string; mood: string }[]; collabs: Collab[] }): Rich[] {
  const proj = new Map(from.projects.map((x) => [x.id, x])), tag = new Map(from.tags.map((x) => [x.id, x])), songs = new Map(from.songs.map((x) => [x.id, x]));
  return posts.map((p) => {
    const a = proj.get(p.projectId), b = p.igMediaId ? tag.get(`tag-${p.igMediaId}`) : undefined, songId = a?.songId || b?.songId || '', song = songs.get(songId), typed = Number(a?.lengthSec) || Number(b?.lengthSec) || null;
    return { ...p, lengthSec: p.lengthSec ?? typed, songId, song: song?.title ?? '', moods: words(a?.mood || b?.mood || song?.mood || ''), sang: a?.sang || b?.sang || '', collabId: (p.projectId && from.collabs.find((c) => c.projectId === p.projectId)?.id) || b?.collabId || '' };
  });
}
const age = (p: Post, today: string) => (Date.parse(today) - Date.parse(p.date)) / 864e5;
/** Posts that have had three days to collect views. Stories are left out. */
export const settled = <P extends Post>(posts: P[], today: string) => posts.filter((p) => p.date && p.format !== 'Story' && age(p, today) >= 3);

export type Measure = 'views' | 'shareRate' | 'saveRate' | 'watchShare';
export const MEASURES: Record<Measure, string> = { views: 'Views', shareRate: 'Shares per 1,000 views', saveRate: 'Saves per 1,000 views', watchShare: 'Share of the reel watched' };
const per1000 = (n: number | undefined, views: number | undefined) => (n === undefined || !views ? undefined : (n / views) * 1000);
export const shareRate = (p: Post) => per1000(p.metrics.shares, p.metrics.views);
/** Average watch time against the length. Over 100 means people watched it again. */
export const watchShare = (p: Post) => (p.format === 'Reel' && p.metrics.avgWatch !== undefined && p.lengthSec ? (p.metrics.avgWatch / p.lengthSec) * 100 : undefined);
export const measure = (p: Post, m: Measure) => ({ views: () => (p.metrics.views ? p.metrics.views : undefined), shareRate: () => shareRate(p), saveRate: () => per1000(p.metrics.saves, p.metrics.views), watchShare: () => watchShare(p) })[m]();

/** Her last twenty posts against the twenty before, by the middle one. */
export function rateNow(posts: Post[], today: string) {
  const list = settled(posts, today).filter((p) => shareRate(p) !== undefined).sort((a, b) => b.date.localeCompare(a.date)), now = list.slice(0, 20), before = list.slice(20, 40);
  return { list, n: now.length, now: now.length ? median(now.map((p) => shareRate(p)!)) : undefined, before: before.length >= ENOUGH ? median(before.map((p) => shareRate(p)!)) : undefined };
}
export interface Bunch { name: string; n: number; value: number; times: number | null; enough: boolean }
/** Middle post of each group, and how it stands against her own middle post. */
export function bunch<P extends Post>(posts: P[], names: (p: P) => string[], m: Measure): { rows: Bunch[]; usual: number; n: number; left: number } {
  const have = posts.flatMap((p) => { const v = measure(p, m); return v === undefined ? [] : [{ v, names: names(p).filter(Boolean) }]; }), usual = median(have.map((x) => x.v)), by = new Map<string, number[]>();
  for (const x of have) for (const n of x.names) by.set(n, [...(by.get(n) ?? []), x.v]);
  const rows = [...by].map(([name, v]) => ({ name, n: v.length, value: median(v), times: usual ? median(v) / usual : null, enough: v.length >= ENOUGH }));
  return { rows: rows.sort((a, b) => Number(b.enough) - Number(a.enough) || b.value - a.value), usual, n: have.length, left: have.filter((x) => !x.names.length).length };
}
export const LENGTHS = ['Under 15 sec', '15 to 30 sec', '30 to 45 sec', '45 to 60 sec', '60 to 90 sec', 'Over 90 sec'];
export const lengthName = (n: number | null) => (n === null ? '' : LENGTHS[[15, 30, 45, 60, 90].findIndex((x) => n < x)] ?? LENGTHS[5]);

// The first day
export interface Point { h: number; v: number }
/** Views at a given hour, read between two checks. Nothing is said when the checks around it are more than six hours apart. */
export function at(points: Point[], h: number): number | undefined {
  const line = [{ h: 0, v: 0 }, ...points.filter((p) => p.h > 0)], i = line.findIndex((p) => p.h >= h);
  if (i < 1) return h === 0 ? 0 : undefined;
  const a = line[i - 1], b = line[i];
  return b.h - a.h > 6 ? undefined : a.v + ((h - a.h) / (b.h - a.h)) * (b.v - a.v);
}
/** Her middle post at every hour. Hours that fewer than three posts can speak for are left out. */
export function usualPace(others: Point[][], hours = 24): Point[] {
  return Array.from({ length: hours + 1 }, (_, h) => ({ h, v: others.flatMap((o) => at(o, h) ?? []) })).flatMap(({ h, v }) => (v.length >= ENOUGH ? [{ h, v: median(v) }] : []));
}

// Followers around a day
export interface Count { day: string; value: number }
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** From the evening before to three days after, with the usual change over as many days when nothing in `busy` was going on. */
export function around(days: Count[], date: string, busy: string[] = [date], after = 3) {
  const by = new Map(days.map((d) => [d.day, d.value])), gain = (d: string) => { const a = by.get(shift(d, -1)), b = by.get(shift(d, after)); return a === undefined || b === undefined ? undefined : b - a; };
  const near = (d: string) => busy.some((b) => Math.abs(Date.parse(b) - Date.parse(d)) <= (after + 1) * 864e5), quiet = days.filter((d) => !near(d.day)).flatMap((d) => gain(d.day) ?? []);
  return { gain: gain(date), from: shift(date, -1), to: shift(date, after), usual: quiet.length >= 7 ? median(quiet) : undefined };
}
/** Daily counts, with the ones this app counted itself winning over the ones Instagram sent. */
export const followerDays = (daily: { day: string; followers?: number }[], growth: { day: string; followers: number }[]): Count[] => [...new Map([...daily.flatMap((d) => (typeof d.followers === 'number' ? [[d.day, d.followers] as const] : [])), ...growth.map((g) => [g.day, g.followers] as const)])].map(([day, value]) => ({ day, value })).sort((a, b) => a.day.localeCompare(b.day));

// Looking back
export function recapDue(today: string): { key: string; name: string } | null {
  const [y, m, d] = today.split('-').map(Number);
  if (m === 12 && d >= 15) return { key: String(y), name: String(y) };
  if (d > 5) return null;
  const last = shift(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  return { key: last, name: new Date(`${last}-01T12:00:00Z`).toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' }) };
}
export function recap(posts: Rich[], key: string, days: Count[]) {
  const ps = posts.filter((p) => p.date.startsWith(key)), sum = (list: Rich[], k: 'views' | 'likes' | 'saves' | 'shares' | 'comments') => { const v = list.flatMap((p) => p.metrics[k] ?? []); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const year = key.length === 4, prev = !key ? 'none' : year ? String(Number(key) - 1) : shift(`${key}-01`, -1).slice(0, 7), before = posts.filter((p) => p.date.startsWith(prev)), g = days.filter((d) => d.day.startsWith(key));
  const slots = year ? Array.from({ length: 12 }, (_, i) => `${key}-${String(i + 1).padStart(2, '0')}`) : [];
  const count = (names: string[]) => [...names.filter(Boolean).reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  return {
    posts: ps.length, views: sum(ps, 'views'), likes: sum(ps, 'likes'), saves: sum(ps, 'saves'), shares: sum(ps, 'shares'), comments: sum(ps, 'comments'),
    before: { posts: before.length, views: sum(before, 'views') }, best: ps.filter((p) => p.metrics.views).sort((a, b) => b.metrics.views! - a.metrics.views!).slice(0, 5),
    months: slots.map((k) => { const x = ps.filter((p) => p.date.startsWith(k)); return { key: k, posts: x.length, views: sum(x, 'views') ?? 0 }; }),
    followers: g.length > 1 ? { from: g[0], to: g.at(-1)!, days: g } : null, songs: count(ps.map((p) => p.song)), formats: count(ps.map((p) => p.format)),
  };
}
