// Server side of learning: how new posts grow, and a nudge when a month or year is ready to look back on.
import { dayIn, TZ } from '../config.ts';
import { all, getItem, run } from '../db.ts';
import type { Route } from '../route.ts';
import { pace } from './learning-pace.ts';
import { recapDue } from '../../shared/areas/learning-sums.ts';

export const routes: Route[] = [
  ['GET', /^\/api\/learning\/pace$/, () => pace()],
];
/** Every five minutes. Early each month, and once in December, says a recap is ready. */
export async function often(now = Date.now()) {
  const hour = Number(new Date(now).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit' })), due = recapDue(dayIn(now));
  if (!due || hour < 10 || hour > 20 || getItem('prefs', 'prefs')?.recap === false || !all('SELECT 1 FROM push_devices LIMIT 1').length) return;
  const { posts } = await import('../work.ts');
  if (!posts().some((p) => !p.sample && p.date.startsWith(due.key))) return;
  if (!run('INSERT INTO told VALUES (?, ?) ON CONFLICT(what) DO NOTHING', `recap-${due.key}`, now).changes) return;
  await (await import('../more.ts')).push(`${due.name} in review`, 'Your numbers and best posts, ready to save as pictures.', `/#/insights/review/${due.key}`);
}
export function nightly() {}
export function wipe() { run('DELETE FROM ig_pace'); }
export const copies = (): Record<string, unknown> => ({ 'first-days.json': pace() });
