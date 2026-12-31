// What a chart shows, in one plain sentence. Says nothing when there isn't enough to go on.
import { compare, median, type Dimension, type Post } from './results.ts';

type Row = { name: string; value: number };
export function overTime(name: string, now?: number, before?: number, best?: string): string {
  const by = now !== undefined && before ? Math.round(((now - before) / before) * 100) : undefined;
  const first = by === undefined ? '' : Math.abs(by) < 5 ? `${name} are about the same as the four weeks before.` : `${name} are ${by > 0 ? 'up' : 'down'} ${Math.abs(by)}% on the four weeks before.`;
  return [first, best && `“${best.length > 48 ? `${best.slice(0, 46).trimEnd()}…` : best}” brought the most.`].filter(Boolean).join(' ');
}
const total = (rows: Row[]) => rows.reduce((n, r) => n + r.value, 0);
export function whoWatches(rows: Row[]): string {
  const t = total(rows), n = rows.find((r) => r.name === 'NON_FOLLOWER')?.value ?? 0; if (!t) return '';
  return n / t >= 0.55 ? 'Most views come from people who don’t follow you yet.' : n / t <= 0.45 ? 'Most views come from people who already follow you.' : 'New people and followers watch about equally.';
}
export function bringsMost(rows: Row[], name: (x: string) => string): string {
  const t = total(rows), top = [...rows].sort((a, b) => b.value - a.value)[0]; if (!t || rows.length < 2) return '';
  return top.value / t >= 0.5 ? `${name(top.name)} bring most of your views.` : `${name(top.name)} bring the most views, but not by far.`;
}
export function bestDay(days: { name: string; value: number; n: number }[]): string {
  const [a, b] = days.filter((d) => d.n >= 3).sort((x, y) => y.value - x.value); if (!b) return 'Not enough posts on each day to pick one yet.';
  return a.value >= b.value * 1.2 ? `${({ Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' } as Record<string, string>)[a.name] ?? a.name} posts have done best so far.` : 'No day clearly wins yet.';
}

export interface Learnt { text: string; note: string; start: { pillar?: string; hookType?: string; format?: string } }
const NEED = 5, FIELD: [Dimension, 'pillar' | 'hookType' | 'format'][] = [['Pillar', 'pillar'], ['Opening type', 'hookType'], ['Format', 'format']];
/** The clearest pattern in her own posts: one kind against all the rest, five posts on each side, and well ahead. */
export function learnt(posts: Post[]): Learnt | null {
  const real = posts.filter((p) => !p.sample), found: (Learnt & { times: number })[] = [];
  for (const [dim, key] of FIELD) for (const metric of ['shares', 'views'] as const) {
    const { groups } = compare(real, dim, metric);
    for (const g of groups) {
      const rest = groups.filter((x) => x !== g).flatMap((x) => x.posts.map((p) => p.value)), usual = median(rest), times = usual ? g.median / usual : 0;
      if (g.posts.length < NEED || rest.length < NEED || times < 1.4) continue;
      const kind = dim === 'Opening type' ? `Posts that open with “${g.name.toLowerCase()}”` : dim === 'Format' ? ({ Reel: 'Reels', Photo: 'Photos', Carousel: 'Carousels', Story: 'Stories' } as Record<string, string>)[g.name] ?? `${g.name} posts` : `${g.name} posts`;
      found.push({ times, text: `${kind} ${metric === 'shares' ? 'get shared' : 'get seen'} about ${times >= 9.5 ? Math.round(times) : times.toFixed(1).replace(/\.0$/, '')} times as much as your others.`, note: `From ${g.posts.length} posts against ${rest.length}. A clue, not a promise.`, start: { [key]: g.name } });
    }
  }
  const top = found.sort((a, b) => b.times - a.times)[0]; if (!top) return null;
  const { times: _, ...x } = top; return x;
}
