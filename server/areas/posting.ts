// Server side of posting: pausing, held posts, places and picture descriptions. Sending itself is in publish.ts.
import fs from 'node:fs';
import { z } from 'zod';
import { allowed } from '../people.ts';
import { ask } from '../ai/provider.ts';
import { RULES } from '../ai/tasks.ts';
import { plain, Problem } from '../config.ts';
import { allItems, delSetting, getItem } from '../db.ts';
import { getFile, original } from '../files.ts';
import { account, api, IgError } from '../instagram.ts';
import * as pub from '../publish.ts';
import type { Route } from '../route.ts';

/** Places are Facebook Pages with an address. Meta may refuse the search for this kind of connection, and then says so. */
async function places(q: string) {
  if (!account()) throw new Problem(409, 'Connect Instagram first.');
  if (q.trim().length < 2) return [];
  try {
    const r = await api('pages/search', { q: q.trim().slice(0, 100), fields: 'id,name,location' });
    return ((r.data ?? []) as any[]).filter((x) => x.location).slice(0, 12).map((x) => ({ id: String(x.id), name: String(x.name ?? ''), where: [x.location.street, x.location.city, x.location.country].filter(Boolean).join(', ') }));
  } catch (e) { if (e instanceof IgError) throw new Problem(409, `Meta wouldn’t search for places. You can type a Page number instead. It said: ${plain(e)}`); throw e; }
}
async function alt(projectId: string, fileId: string) {
  const p = getItem('project', projectId), f = getFile(fileId);
  if (!p?.finalIds.includes(fileId) || f?.type !== 'image') throw new Problem(400, 'Choose a finished photo first.');
  if (f.size > 14e6) throw new Problem(400, 'That picture is too big to read. Write the description yourself.');
  return ask('caption', z.object({ text: z.string() }), { system: RULES, maxOutput: 1500, file: { data: fs.readFileSync(original(f)), mime: f.mime || 'image/jpeg' },
    prompt: 'Write alt text for this picture, for someone who can’t see it. One or two plain sentences, under 200 characters. Say only what is visible. Don’t name or guess who anyone is, their age, background or feelings. Copy any large words in the picture. Don’t begin with “image of”.' });
}
export const routes: Route[] = [
  ['GET', /^\/api\/posting\/pause$/, () => pub.pauseState()],
  ['POST', /^\/api\/posting\/pause$/, ({ me, body }) => pub.setPaused(body.on === true, me.name), 'post'],
  ['POST', /^\/api\/posting\/held\/([\w-]+)$/, ({ me, p, body }) => pub.release(p[0], body.when === 'now' ? 'now' : 'scheduled', me.name), 'post'],
  ['POST', /^\/api\/posting\/comment\/([\w-]+)$/, ({ p }) => pub.commentAgain(p[0]), 'post'],
  ['GET', /^\/api\/posting\/places$/, ({ q }) => places(q.get('q') ?? '')],
  ['POST', /^\/api\/posting\/alt$/, ({ me, body }) => { if (!allowed(me, 'money') && allItems('contract').some((c) => c.fileIds.includes(String(body.fileId)))) throw new Problem(403, 'You don’t have access to this.'); return alt(String(body.projectId), String(body.fileId)); }],
];
/** Every five minutes. */
export function often() {}
/** Once a day, after 4am. */
export function nightly() {}
/** The attempts themselves are cleared with everything else. */
export function wipe() { delSetting('posting_paused'); }
export const copies = (): Record<string, unknown> => ({});
