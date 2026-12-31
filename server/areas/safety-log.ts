// Who did what, and records that were deleted. Never the words of a message, comment or post.
import type { Me } from '../../shared/access.ts';
import { titleOf } from '../../shared/areas/safety.ts';
import { blank } from '../../shared/constants.ts';
import { isKind, type AnyItem } from '../../shared/schema.ts';
import { all, getItem, one, run } from '../db.ts';

const HOUR = 36e5;
export const KEEP_DAYS = 30, LOG_DAYS = 180;
/** The same person doing the same thing to the same record within an hour is one line. */
export function log(me: Pick<Me, 'id' | 'name'> | null, what: string, about = '', ref = '') {
  const last = ref && one<{ id: number }>('SELECT id FROM activity WHERE user_id = ? AND what = ? AND ref = ? AND at > ? ORDER BY id DESC LIMIT 1', me?.id ?? '', what, ref, Date.now() - HOUR);
  if (last) return void run('UPDATE activity SET at = ?, about = ? WHERE id = ?', Date.now(), about.slice(0, 200), last.id);
  run('INSERT INTO activity (at, user_id, who, what, about, ref) VALUES (?, ?, ?, ?, ?, ?)', Date.now(), me?.id ?? '', me?.name ?? '', what, about.slice(0, 200), ref);
}

const QUIET = ['prefs', 'riyaz', 'suggestion', 'chat', 'report', 'memo', 'metric', 'posttag', 'voice', 'concept'];
const NOUN: Record<string, string> = { todo: 'a list item', riyaz: 'practice', shootday: 'a filming day', storyplan: 'a story plan', setlist: 'a setlist', original: 'a song of her own', take: 'recording notes', money: 'a money entry', kit: 'the media kit', snippet: 'a saved reply or opening', idea: 'an idea', invoice: 'an invoice', experiment: 'an experiment' };
export const noun = (kind: string) => NOUN[kind] ?? `a ${kind.replace(/([A-Z])/g, ' $1').toLowerCase()}`;
/** Called for every change a device sends, after it has been accepted. */
export const changed = (me: Me) => (it: AnyItem, old: any) => {
  const was = old && !old.deleted ? old : null;
  if (it.deleted) {
    if (!was || was.sample || QUIET.includes(it.kind)) return;
    const title = titleOf(was, (blank as any)[it.kind]);
    if (!title) return; // opened and closed without typing anything
    run('INSERT OR REPLACE INTO deleted_items VALUES (?, ?, ?, ?, ?, ?)', it.id, it.kind, title, JSON.stringify(was), Date.now(), me.name);
    return log(me, `Deleted ${noun(it.kind)}`, title, it.id);
  }
  if (old?.deleted) run('DELETE FROM deleted_items WHERE id = ?', it.id);
  if (it.sample || QUIET.includes(it.kind)) return;
  log(me, `${old?.deleted ? 'Brought back' : was ? 'Changed' : 'Added'} ${noun(it.kind)}`, titleOf(it, (blank as any)[it.kind]), it.id);
};

const postOf = (mediaId: unknown) => { const r = one<{ data: string }>('SELECT data FROM ig_media WHERE id = ?', String(mediaId ?? '')); return r ? (JSON.parse(r.data).caption ?? '').split('\n')[0].slice(0, 80) : ''; };
const onPost = (commentId: string) => postOf(one<{ media_id: string }>('SELECT media_id FROM ig_comments WHERE id = ?', commentId)?.media_id);
const person = (id: string) => one<{ name: string }>('SELECT name FROM users WHERE id = ?', id)?.name ?? '';
const RULES: [string, RegExp, (id: string, body: any) => [string, string?]][] = [
  ['POST', /^\/api\/publish\/([\w-]+)$/, (id, b) => [b.when === 'now' ? 'Approved a post to go out now' : 'Approved and scheduled a post', getItem('project', id)?.title]],
  ['DELETE', /^\/api\/publish\/([\w-]+)$/, (id) => ['Cancelled a scheduled post', getItem('project', id)?.title]],
  ['POST', /^\/api\/comments\/(\w+)\/reply$/, (id) => ['Replied to a comment', onPost(id)]],
  ['POST', /^\/api\/comments\/(\w+)\/private$/, (id) => ['Answered a comment privately', onPost(id)]],
  ['POST', /^\/api\/comments\/(\w+)\/hide$/, (id, b) => [b.hidden === true ? 'Hid a comment' : 'Showed a hidden comment', onPost(id)]],
  ['POST', /^\/api\/instagram\/posts\/(\d+)\/write$/, (id) => ['Commented on a post', postOf(id)]],
  ['POST', /^\/api\/instagram\/posts\/(\d+)\/comments$/, (id, b) => [b.on === true ? 'Turned comments on for a post' : 'Turned comments off for a post', postOf(id)]],
  ['POST', /^\/api\/instagram\/mentions\/([\w-]+)\/reply$/, () => ['Replied to a mention']],
  ['POST', /^\/api\/instagram\/messages\/(\w+)$/, (id) => { const u = one<{ username: string }>('SELECT username FROM ig_threads WHERE person = ?', id)?.username; return ['Sent a message', u ? `to @${u}` : '']; }],
  ['POST', /^\/api\/team$/, (_, b) => ['Invited someone', String(b.name ?? '')]],
  ['POST', /^\/api\/team\/([\w-]+)$/, (id, b) => ['Changed what someone can do', `${person(id)}${b.role ? `, now ${b.role === 'admin' ? 'an admin' : 'a team member'}` : ''}`]],
  ['POST', /^\/api\/team\/([\w-]+)\/link$/, (id) => ['Made a password link', person(id)]],
  ['POST', /^\/api\/team\/([\w-]+)\/signout$/, (id) => ['Signed someone out everywhere', person(id)]],
  ['POST', /^\/api\/instagram\/connect$/, () => ['Started connecting Instagram']],
  ['POST', /^\/api\/instagram\/disconnect$/, () => ['Disconnected Instagram']],
  ['POST', /^\/api\/limits$/, () => ['Changed the spending limits']],
  ['POST', /^\/api\/calendar$/, () => ['Replaced the calendar link']],
  ['POST', /^\/api\/erase$/, () => ['Deleted everything in the studio']],
  ['GET', /^\/api\/export$/, () => ['Downloaded a copy of everything']],
];
/** What has to be looked up before the thing is gone. The returned function writes the line once it worked. */
export function watch(me: Me | null, method: string, route: string, body: any): () => void {
  if (!me) return () => {};
  const gone: [RegExp, (id: string) => [string, string]][] = [[/^\/api\/comments\/(\w+)$/, (id) => ['Deleted a comment', onPost(id)]], [/^\/api\/files\/([\w-]+)$/, (id) => ['Deleted a file', one<{ name: string }>('SELECT name FROM files WHERE id = ?', id)?.name ?? '']], [/^\/api\/team\/([\w-]+)$/, (id) => ['Removed someone from the team', person(id)]]];
  if (method === 'DELETE') for (const [re, f] of gone) { const m = re.exec(route); if (m) { const [what, about] = f(m[1]); return () => log(me, what, about); } }
  for (const [verb, re, f] of RULES) { const m = verb === method && re.exec(route); if (m) { const [what, about] = f(m[1] ?? '', body ?? {}); return () => log(me, what, about ?? ''); } }
  return () => {};
}
export const activity = (before: number, who: string) => all('SELECT id, at, who, what, about FROM activity WHERE id < ? AND (? = \'\' OR user_id = ?) ORDER BY at DESC, id DESC LIMIT 60', before || Number.MAX_SAFE_INTEGER, who, who);
export const bin = (hidden: string[]) => all<{ id: string; kind: string; title: string; at: number; who: string }>('SELECT id, kind, title, at, who FROM deleted_items WHERE at > ? ORDER BY at DESC LIMIT 500', Date.now() - KEEP_DAYS * 24 * HOUR).filter((x) => !hidden.includes(x.kind)).map((x) => ({ ...x, noun: isKind(x.kind) ? noun(x.kind) : x.kind, until: x.at + KEEP_DAYS * 24 * HOUR }));
export function tidy() {
  run('DELETE FROM deleted_items WHERE at < ?', Date.now() - KEEP_DAYS * 24 * HOUR); run('DELETE FROM activity WHERE at < ?', Date.now() - LOG_DAYS * 24 * HOUR);
  run('DELETE FROM file_copies WHERE id NOT IN (SELECT id FROM files)');
}
