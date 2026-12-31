// Reading her own results: best times, winners, remakes, workload. Counted, never guessed.
import { ENOUGH, median, type Post } from './results.ts';
import type { Event } from './plan.ts';

const DAY = 864e5, age = (p: Post, today: string) => (Date.parse(today) - Date.parse(p.date)) / DAY;
const seen = (posts: Post[]) => posts.filter((p) => !p.sample && p.date && (p.metrics.views ?? 0) > 0);
export const PARTS = [['Early', 0, 9], ['Late morning', 9, 12], ['Afternoon', 12, 17], ['Evening', 17, 20], ['Night', 20, 24]] as const;
export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export interface Slot { day: number; part: number; n: number; views: number }
/** Middle views for each day and time she has posted. Posts under three days old are left out. */
export function bestTimes(posts: Post[], today: string) {
  const list = seen(posts).filter((p) => p.time && p.format !== 'Story' && age(p, today) >= 3 && age(p, today) <= 365), by = new Map<string, number[]>(), days = new Map<number, number[]>(), parts = new Map<number, number[]>();
  const put = <K>(m: Map<K, number[]>, k: K, v: number) => m.set(k, [...(m.get(k) ?? []), v]);
  for (const p of list) { const day = (new Date(`${p.date}T12:00:00Z`).getUTCDay() + 6) % 7, h = parseInt(p.time, 10), part = PARTS.findIndex(([, a, b]) => h >= a && h < b); put(by, `${day}-${part}`, p.metrics.views!); put(days, day, p.metrics.views!); put(parts, part, p.metrics.views!); }
  const top = (m: Map<number, number[]>) => [...m].filter(([, v]) => v.length >= ENOUGH).map(([k, v]) => ({ k, n: v.length, views: median(v) })).sort((a, b) => b.views - a.views);
  return { posts: list.length, usual: median(list.map((p) => p.metrics.views!)), slots: [...by].map(([k, v]): Slot => ({ day: +k.split('-')[0], part: +k.split('-')[1], n: v.length, views: median(v) })), days: top(days), parts: top(parts) };
}
/** Her middle post, from posts that have had three days to collect views. */
export function usual(posts: Post[], today: string, format?: string) { const v = seen(posts).filter((p) => p.format !== 'Story' && (!format || p.format === format) && age(p, today) >= 3 && age(p, today) <= 180).map((p) => p.metrics.views!); return v.length >= 8 ? median(v) : null; }
/** New posts already past what her middle post reaches. */
export function winners(posts: Post[], today: string) {
  return seen(posts).filter((p) => p.format !== 'Story' && age(p, today) < 7).flatMap((p) => { const u = usual(posts.filter((x) => x.key !== p.key), today, p.format) ?? usual(posts.filter((x) => x.key !== p.key), today); const times = u ? p.metrics.views! / u : 0; return times >= 1.5 ? [{ post: p, times, usual: u! }] : []; });
}
/** Older posts that did clearly better than her middle post, by views or by how often people saved or shared them. */
export function remakes(posts: Post[], today: string) {
  const list = seen(posts).filter((p) => p.format !== 'Story' && age(p, today) >= 3), u = median(list.map((p) => p.metrics.views!)), rate = (p: Post) => ((p.metrics.saves ?? 0) + (p.metrics.shares ?? 0)) / p.metrics.views!, known = list.filter((p) => p.metrics.saves !== undefined || p.metrics.shares !== undefined), r = median(known.map(rate));
  if (list.length < 8) return [];
  return list.filter((p) => age(p, today) >= 90 && !p.brand).map((p) => ({ post: p, times: p.metrics.views! / u, kept: r && known.includes(p) ? rate(p) / r : 0 })).filter((x) => x.times >= 1.5 || (x.kept >= 2 && x.times >= 0.7)).sort((a, b) => Math.max(b.times, b.kept) - Math.max(a.times, a.kept)).slice(0, 12);
}
export const QUIET = 5;
/** Brands she was still talking to, where nothing has changed for a while. The longest wait comes first. */
export const quiet = <D extends { stage: string; updatedAt: number; sample?: boolean }>(deals: D[], now = Date.now()) => deals.filter((d) => !d.sample && ['Inquiry', 'Talking'].includes(d.stage)).map((deal) => ({ deal, days: Math.floor((now - deal.updatedAt) / DAY) })).filter((x) => x.days >= QUIET).sort((a, b) => b.days - a.days);
/** Gentle warnings about the two weeks ahead. */
export function workload(events: Event[], today: string): string[] {
  const at = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10), name = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }), out: string[] = [];
  const work = events.filter((e) => !['posted', 'money'].includes(e.type)), on = (d: string) => work.filter((e) => e.date === d), late = work.filter((e) => e.date < today).length;
  if (late >= 3) out.push(`${late} things are past their date. Moving a few is fine.`);
  for (let i = 0; i < 14; i++) { const its = on(at(i)), shoots = its.filter((e) => e.type === 'shoot').length; if (shoots > 1) out.push(`${shoots} shoots on ${name(at(i))}. Could one move, or be filmed as a batch?`); else if (its.length >= 4) out.push(`${its.length} things on ${name(at(i))}. That’s a full day.`); }
  let run = 0; for (let i = 0; i < 14; i++) { run = on(at(i)).length ? run + 1 : 0; if (run === 7) { out.push(`Something is planned seven days in a row from ${name(at(i - 6))}. Keep one of them free?`); break; } }
  return out.slice(0, 3);
}
/** A week at a glance for goals: how fast followers have moved, from the counts the app has kept. */
export function pace(growth: { day: string; followers: number }[]) {
  const last = growth.at(-1); if (!last) return null;
  const from = growth.find((g) => Date.parse(last.day) - Date.parse(g.day) <= 28 * DAY)!, days = (Date.parse(last.day) - Date.parse(from.day)) / DAY;
  return days >= 7 ? { perWeek: ((last.followers - from.followers) / days) * 7, days } : null;
}
