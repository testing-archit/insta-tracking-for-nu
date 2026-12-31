// Dates and numbers the way the studio writes them. No browser or server code, so both sides and the public pages can use it.
/** Dates are plain local YYYY-MM-DD strings. */
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
/** Thursday 31 December */
export const long = (s: string) => fromIso(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
/** 31 Dec */
export const dm = (s: string) => fromIso(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
/** 31 December 2026 */
export const full = (s: string) => fromIso(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
/** today, tomorrow, Friday, 12 Jan */
export function when(s: string): string {
  const diff = Math.round((fromIso(s).getTime() - fromIso(today()).getTime()) / 864e5);
  if (diff === 0) return 'today'; if (diff === 1) return 'tomorrow'; if (diff === -1) return 'yesterday';
  if (diff > 1 && diff < 7) return fromIso(s).toLocaleDateString('en-IN', { weekday: 'long' });
  return fromIso(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(Math.abs(diff) > 300 ? { year: 'numeric' } : {}) });
}
/** 12,34,567 */
export const n0 = (n: number) => Math.round(n).toLocaleString('en-IN');
/** 4.2, for averages and rates */
export const n1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-IN');
/** "1 post", "2 posts": count(n, 'post'), or count(n, 'story', 'stories') */
export const count = (n: number, one: string, many = `${one}s`) => `${n0(n)} ${n === 1 ? one : many}`;
