// Comments and messages: brand enquiries by keyword, and a nudge before the 24 hours to answer run out.
import { emailIn, enquiryWords, leftWords, nudgeNow } from '../../shared/areas/fans.ts';
import { Problem, TZ } from '../config.ts';
import { all, getItem, one, run } from '../db.ts';
import { account } from '../instagram.ts';
import { push } from '../more.ts';
import type { Route } from '../route.ts';
import { threads } from '../social.ts';

/** Conversations that look like brand work. Read here with a word list; messages never go to the AI. */
export function enquiries() {
  const no = new Map(all<{ person: string; not_brand: number }>('SELECT * FROM fan_threads').map((r) => [r.person, r.not_brand]));
  return threads().flatMap((t) => {
    const hits = t.messages.filter((m: any) => !m.mine && m.at > (no.get(t.person) ?? 0)).map((m: any) => ({ at: m.at as number, text: m.text as string, words: enquiryWords(m.text) })).filter((m) => m.words.length), last = hits.at(-1);
    return last ? [{ person: t.person as string, username: t.username as string, at: last.at, text: hits.map((m) => m.text).join('\n\n').slice(-4000), words: [...new Set(hits.flatMap((m) => m.words))].slice(0, 5), email: hits.map((m) => emailIn(m.text)).filter(Boolean).at(-1) ?? '' }] : [];
  });
}
const notBrand = (person: string) => {
  const last = one<{ at: number | null }>('SELECT MAX(at) AS at FROM ig_messages WHERE person = ? AND mine = 0', person)?.at;
  if (!last) throw new Problem(404, 'That conversation is gone.');
  run('INSERT INTO fan_threads VALUES (?, ?) ON CONFLICT(person) DO UPDATE SET not_brand = excluded.not_brand', person, last);
  return enquiries();
};
const hourIn = (now: number) => Number(new Date(now).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit' }));
/** One reminder for each wait, naming who but never what they wrote. */
export async function nudge(now = Date.now(), hour = hourIn(now)) {
  if (!account() || !getItem('prefs', 'prefs')?.windowRemind || !one('SELECT 1 FROM push_devices')) return 0;
  let sent = 0;
  for (const t of threads()) {
    if (t.messages.at(-1)!.mine || !t.until || !nudgeNow(t.until, now, hour)) continue;
    if (!run('INSERT INTO told VALUES (?, ?) ON CONFLICT(what) DO NOTHING', `window-${t.person}-${t.until}`, now).changes) continue;
    await push(`${t.username ? `@${t.username}` : 'Someone'} is waiting for an answer`, `${leftWords(t.until - now)} left to answer from here. After that, only Instagram’s own app can.`, `/#/instagram/messages/${t.person}`); sent++;
  }
  return sent;
}

export const routes: Route[] = [
  ['GET', /^\/api\/fans\/enquiries$/, () => (account() ? enquiries() : []), 'inbox'],
  ['POST', /^\/api\/fans\/enquiries\/(\w+)\/not$/, ({ p }) => notBrand(p[0]), 'inbox'],
];
/** Every five minutes. */
export const often = () => nudge();
/** Once a day, after 4am. */
export function nightly() {}
/** When everything is deleted: clear this area's own tables, settings and files. */
export function wipe() { run('DELETE FROM fan_threads'); }
/** Extra files for the "take a copy" download, by name. */
export const copies = (): Record<string, unknown> => ({});
