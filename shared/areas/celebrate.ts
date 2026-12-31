// When to celebrate, worked out from India time. Plain sums, so tests can pick any moment.
const HOUR = 36e5, DAY = 24 * HOUR, IST = 5.5 * HOUR;
/** Midnight in India as a new year begins. */
export const midnight = (year: number) => Date.UTC(year, 0, 1) - IST;
const inIndia = (now: number) => new Date(now + IST);

export type Season = { phase: 'countdown'; year: number; left: number } | { phase: 'new'; year: number } | null;
/** Counting down from 6 in the evening on 31 December, celebrating until the end of 7 January. */
export function season(now: number): Season {
  const year = inIndia(now).getUTCFullYear(), left = midnight(year + 1) - now;
  if (left <= 6 * HOUR) return { phase: 'countdown', year: year + 1, left };
  return now - midnight(year) < 7 * DAY ? { phase: 'new', year } : null;
}
/** Whole seconds still to go, as hours, minutes and seconds. */
export function clock(left: number): [string, string, string] { const s = Math.max(0, Math.ceil(left / 1000)), two = (n: number) => String(n).padStart(2, '0'); return [two(Math.floor(s / 3600)), two(Math.floor(s / 60) % 60), two(s % 60)]; }
export const firstName = (name = '') => name.trim().split(/\s+/)[0] ?? '';

/** The last round number passed: 100s up to a thousand, then 1,000s, 10,000s, 1 lakh and so on. */
export function roundNumber(n: number) { if (!(n >= 100)) return 0; const step = n < 1000 ? 100 : n < 10_000 ? 1000 : 10 ** Math.floor(Math.log10(n)); return Math.floor(n / step) * step; }

/** What this device has already seen, so each win is marked once. */
export interface Seen { posts: string[]; paid: string[]; goals: string[]; followers: number }
export interface Facts {
  posts: { id: string; title: string; day: string }[]; paid: { id: string; title: string; day: string }[];
  goals: { id: string; target: number; from: number }[]; followers: number | null;
}
export interface Win { kind: 'post' | 'paid' | 'goal' | 'followers'; text: string }
const n0 = (n: number) => n.toLocaleString('en-IN');
/** New wins since last time. The first look only takes note, and old records that turn up late stay quiet. */
export function wins(seen: Seen | null, f: Facts, now: number): { seen: Seen; wins: Win[] } {
  const reached = f.followers === null ? [] : f.goals.filter((g) => g.target > g.from && f.followers! >= g.target), round = f.followers === null ? seen?.followers ?? 0 : Math.max(seen?.followers ?? 0, roundNumber(f.followers)), out: Win[] = [];
  const fresh = (day: string) => !!day && Math.abs(now - Date.parse(`${day}T12:00:00+05:30`)) < 2 * DAY;
  if (seen) {
    for (const p of f.posts) if (!seen.posts.includes(p.id) && fresh(p.day)) out.push({ kind: 'post', text: `Posted: ${p.title || 'Untitled'}` });
    for (const d of f.paid) if (!seen.paid.includes(d.id) && fresh(d.day)) out.push({ kind: 'paid', text: `${d.title || 'A brand'} has paid` });
    for (const g of reached) if (!seen.goals.includes(g.id)) out.push({ kind: 'goal', text: `Goal reached: ${n0(g.target)} followers` });
    // Until a first count has come in there is nothing to compare with.
    if (seen.followers && round > seen.followers && !out.some((w) => w.kind === 'goal')) out.push({ kind: 'followers', text: `${n0(round)} followers` });
  }
  const join = (a: string[] = [], b: string[]) => [...new Set([...a, ...b])];
  return { seen: { posts: join(seen?.posts, f.posts.map((x) => x.id)), paid: join(seen?.paid, f.paid.map((x) => x.id)), goals: join(seen?.goals, reached.map((x) => x.id)), followers: round }, wins: out };
}
