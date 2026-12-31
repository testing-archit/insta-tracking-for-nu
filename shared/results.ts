// Comparing posts. Numbers only, no opinions: the memo's facts come from here, never from AI.
import type { Metric } from './constants.ts';

export interface Post {
  key: string; title: string; date: string; time: string; pillar: string; series: string; format: string; hookType: string; lengthSec: number | null; brand: boolean;
  metrics: Partial<Record<Metric, number>>; skipRate?: number; source: 'Instagram' | 'Entered by you'; updatedAt: string; sample: boolean; projectId: string; igMediaId: string; url: string;
}
export const METRIC_NAMES: Record<Metric, string> = { views: 'Views', reach: 'Reach', likes: 'Likes', comments: 'Comments', shares: 'Shares', saves: 'Saves', follows: 'Follows', avgWatch: 'Average seconds watched' };
export const ENOUGH = 3;
export const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
const lengthOf = (n: number | null) => (n === null ? '' : n < 15 ? 'Under 15 sec' : n < 30 ? '15 to 30 sec' : n < 60 ? '30 to 60 sec' : 'Over a minute');
const partOf = (t: string) => { const h = parseInt(t, 10); return Number.isNaN(h) ? '' : h < 5 ? 'Late night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night'; };
export const DIMENSIONS = {
  Pillar: (p: Post) => p.pillar, Series: (p: Post) => p.series, Format: (p: Post) => p.format, Length: (p: Post) => lengthOf(p.lengthSec), 'Opening type': (p: Post) => p.hookType,
  'Time posted': (p: Post) => partOf(p.time), 'Brand or own': (p: Post) => (p.brand ? 'Brand work' : 'Her own'),
};
export type Dimension = keyof typeof DIMENSIONS;
export interface Group { name: string; posts: { title: string; value: number }[]; median: number; enough: boolean }
export function compare(posts: Post[], dim: Dimension, metric: Metric): { groups: Group[]; untagged: number } {
  const by = new Map<string, Group['posts']>();
  let untagged = 0;
  for (const p of posts) {
    const value = p.metrics[metric];
    if (value === undefined) continue;
    const name = DIMENSIONS[dim](p);
    if (!name) { untagged++; continue; }
    by.set(name, [...(by.get(name) ?? []), { title: p.title, value }]);
  }
  const groups = [...by].map(([name, ps]) => ({ name, posts: ps, median: median(ps.map((x) => x.value)), enough: ps.length >= ENOUGH }));
  return { groups: groups.sort((a, b) => b.median - a.median), untagged };
}
/** A number as Instagram writes it (12.3K, 1,204, 1.2 lakh, 0:07) as plain digits, or empty when it isn't one. */
export function readFigure(raw: string, time = false): string {
  const t = raw.trim().toLowerCase().replace(/,/g, '');
  if (time) { const c = /^(?:(\d+):)?(\d+):(\d\d)$/.exec(t); if (c) return String(Number(c[1] ?? 0) * 3600 + Number(c[2]) * 60 + Number(c[3])); const w = /^(?:(\d+)\s*m(?:in)?\s*)?(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)?$/.exec(t); return w ? String(Number(w[1] ?? 0) * 60 + Number(w[2])) : ''; }
  const m = /^(\d+(?:\.\d+)?)\s*(k|m|b|l|lakhs?|cr|crores?)?$/.exec(t);
  return m ? String(Math.round(Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9, l: 1e5, c: 1e7 }[m[2]?.[0] ?? ''] ?? 1))) : '';
}
const n = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-IN');
const day = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export function facts(posts: Post[], from: string, to: string): string[] {
  const real = posts.filter((p) => !p.sample);
  const week = real.filter((p) => p.date >= from && p.date <= to), before = real.filter((p) => p.date < from);
  const out: string[] = [];
  if (!real.length) return out;
  out.push(week.length ? `${week.length} ${week.length === 1 ? 'post' : 'posts'} went out between ${day(from)} and ${day(to)}.` : `Nothing was posted between ${day(from)} and ${day(to)}.`);
  for (const m of ['views', 'saves', 'shares', 'comments'] as Metric[]) {
    const w = week.filter((p) => p.metrics[m] !== undefined), b = before.filter((p) => p.metrics[m] !== undefined);
    if (w.length) {
      const top = w.reduce((a, x) => (x.metrics[m]! > a.metrics[m]! ? x : a));
      out.push(`Most ${METRIC_NAMES[m].toLowerCase()} this week: “${top.title}” with ${n(top.metrics[m]!)}.`);
      if (b.length >= ENOUGH) out.push(`The middle post this week had ${n(median(w.map((x) => x.metrics[m]!)))} ${METRIC_NAMES[m].toLowerCase()}. Across ${b.length} earlier posts it was ${n(median(b.map((x) => x.metrics[m]!)))}.`);
    }
  }
  for (const d of Object.keys(DIMENSIONS) as Dimension[]) {
    for (const m of ['views', 'saves'] as Metric[]) {
      const g = compare(real, d, m).groups.filter((x) => x.enough);
      if (g.length > 1) out.push(`By ${d.toLowerCase()}, middle ${METRIC_NAMES[m].toLowerCase()}: ${g.map((x) => `${x.name} ${n(x.median)} (${x.posts.length} posts)`).join(', ')}.`);
    }
  }
  return out.slice(0, 30);
}

export interface PostFact { text: string; lean: 'above' | 'below' | 'near' }
/** One line per post against her own middle post. Posts from the last three days are still collecting views, so they wait. */
export function postFacts(posts: Post[], today: string): PostFact[] {
  const ago = (d: string) => (Date.parse(today) - Date.parse(d)) / 864e5;
  const list = posts.filter((p) => !p.sample && p.date && ago(p.date) >= 3 && ago(p.date) <= 180 && (p.metrics.views ?? 0) > 0).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  if (list.length < 5) return [];
  const early = list.flatMap((p) => p.skipRate ?? []), usual = median(list.map((p) => p.metrics.views!)), rate = (p: Post, m: Metric) => (p.metrics[m]! / p.metrics.views!) * 100;
  return list.map((p) => {
    const times = p.metrics.views! / usual, about = [p.format, p.pillar, p.hookType && `opens with: ${p.hookType.toLowerCase()}`, lengthOf(p.lengthSec).toLowerCase(), p.brand && 'brand work', day(p.date)].filter(Boolean).join(', ');
    const rates = (['saves', 'shares', 'comments'] as Metric[]).flatMap((m) => { const known = list.filter((x) => x.metrics[m] !== undefined); return p.metrics[m] === undefined || known.length < 5 ? [] : [`${n(rate(p, m))} ${m} per 100 views, usually ${n(median(known.map((x) => rate(x, m))))}`]; });
    return { text: `“${p.title}” (${about}): ${n(p.metrics.views!)} views, ${n(times)} times the usual ${n(usual)}.${rates.length ? ` ${rates.join('; ')}.` : ''}${early.length >= 5 && p.skipRate !== undefined ? ` ${n(p.skipRate)} percent skipped it in the first 3 seconds, usually ${n(median(early))}.` : ''}`, lean: times >= 1.3 ? 'above' : times <= 0.7 ? 'below' : 'near' };
  });
}
