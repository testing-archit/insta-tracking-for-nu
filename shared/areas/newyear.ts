// The New Year film: which slides there is something to show on, and when a sealed wish opens.
import type { recap } from './learning-sums.ts';

export interface Wish { year: number; opens: string; text: string }
export interface FilmExtras { photos: string[]; voice: boolean; lanterns?: boolean; wishes: Wish[] }
/** A wish for a year opens on its last day. */
export const opensOn = (year: number) => `${year}-12-31`;

export type Slide =
  | { kind: 'intro' } | { kind: 'posts'; posts: number; views: number | null } | { kind: 'best'; title: string; views: number; img: string }
  | { kind: 'followers'; up: number; now: number; since: string } | { kind: 'songs'; songs: string[] } | { kind: 'brands'; brands: string[] }
  | { kind: 'photo'; n: number; caption: string } | { kind: 'voice' } | { kind: 'wish' } | { kind: 'letter' } | { kind: 'end' };
/** Only slides with something real on them. */
export function slides(r: ReturnType<typeof recap>, brands: string[], x: FilmExtras | null, letter: boolean): Slide[] {
  const best = r.best[0], f = r.followers, up = f ? f.to.value - f.from.value : 0, out: Slide[] = [{ kind: 'intro' }];
  if (r.posts) out.push({ kind: 'posts', posts: r.posts, views: r.views });
  if (best) out.push({ kind: 'best', title: best.title, views: best.metrics.views!, img: best.igMediaId });
  if (f && up > 0) out.push({ kind: 'followers', up, now: f.to.value, since: f.from.day });
  if (r.songs.length) out.push({ kind: 'songs', songs: r.songs.slice(0, 5).map(([s]) => s) });
  if (brands.length) out.push({ kind: 'brands', brands: brands.slice(0, 6) });
  x?.photos.forEach((caption, n) => out.push({ kind: 'photo', n, caption }));
  if (x?.voice) out.push({ kind: 'voice' });
  if (x) out.push({ kind: 'wish' });
  out.push({ kind: letter ? 'letter' : 'end' });
  return out;
}
/** Brands that paid her in a year, each once. */
export const paidBy = (deals: { brand: string; pay: string; sample?: boolean; paidOn: string; payments: { paidOn: string }[] }[], year: number) => [...new Set(deals.filter((d) => !d.sample && d.pay === 'Money' && d.brand.trim() && [d.paidOn, ...d.payments.map((p) => p.paidOn)].some((day) => day.startsWith(String(year)))).map((d) => d.brand.trim()))];
