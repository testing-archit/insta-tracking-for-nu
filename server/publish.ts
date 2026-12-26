// Posting to Instagram. Nothing goes out unless she approved exactly this version, and never twice.
import crypto from 'node:crypto';
import path from 'node:path';
import { dayIn, plain, Problem, TZ } from './config.ts';
import { all, getItem, newId, one, patchItem, run } from './db.ts';
import { dirOf, getFile, original, publicLink, type FileRow } from './files.ts';
import { account, api, IgError, status } from './instagram.ts';
import { cancel, enqueue, handle, Later, once, Stop } from './jobs.ts';
import * as media from './media.ts';
import type { Item } from '../shared/schema.ts';

type Project = Item<'project'>;
interface Attempt { id: string; project_id: string; state: 'approved' | 'preparing' | 'processing' | 'publishing' | 'checking' | 'published' | 'failed' | 'cancelled'; fingerprint: string; snapshot: any; run_at: number; container_id: string; media_id: string; error: string; log: { at: number; text: string }[]; created: number; updated: number }
const read = (r: any): Attempt => ({ ...r, snapshot: JSON.parse(r.snapshot), log: JSON.parse(r.log) });
const get = (id: string) => { const r = one('SELECT * FROM publish_attempts WHERE id = ?', id); return r && read(r); };
export const attempts = () => all('SELECT * FROM publish_attempts ORDER BY created DESC LIMIT 100').map(read);
export const live = (projectId: string) => { const r = one("SELECT * FROM publish_attempts WHERE project_id = ? AND state NOT IN ('failed', 'cancelled')", projectId); return r && read(r); };
function step(id: string, p: Partial<Record<'state' | 'container_id' | 'media_id' | 'error', string>>, text: string) {
  const a = get(id)!, set = { ...p, log: JSON.stringify([...a.log, { at: Date.now(), text }]) } as Record<string, string>;
  run(`UPDATE publish_attempts SET ${Object.keys(set).map((k) => `${k} = ?`).join(', ')}, updated = ? WHERE id = ?`, ...Object.values(set), Date.now(), id);
}

/** Exactly what will be posted. Any change to it cancels the approval. */
const content = (p: Project) => ({ format: p.format, caption: p.format === 'Story' ? '' : p.caption, files: p.finalIds, cover: p.format === 'Reel' ? p.coverId : '' });
export const fingerprint = (p: Project) => crypto.createHash('sha256').update(JSON.stringify(content(p))).digest('hex');
/** Everything that stands between this project and being posted, in words she can act on. */
export function problems(p: Project): string[] {
  const out: string[] = [], files = p.finalIds.map(getFile);
  if (p.sample) out.push('This is a sample, so it can’t be posted.');
  if (!files.length) out.push('Choose the finished video or photo to post.');
  if (files.some((f) => !f)) out.push('One of the chosen files was deleted. Choose it again.');
  const ok = files.filter((f): f is FileRow => !!f);
  if (ok.some((f) => f.status !== 'ready')) out.push('A file is still being prepared, or could not be read.');
  if (p.format === 'Carousel' ? ok.length < 2 || ok.length > 10 : ok.length > 1) out.push(p.format === 'Carousel' ? 'A carousel needs 2 to 10 files.' : `A ${p.format.toLowerCase()} takes one file.`);
  for (const f of ok.filter((x) => x.status === 'ready')) {
    if (f.type !== 'image' && f.type !== 'video') out.push(`${f.name} isn’t a photo or video.`);
    else if (p.format === 'Reel' && f.type !== 'video') out.push('A reel needs a video.');
    else if (p.format === 'Photo' && f.type !== 'image') out.push('A photo post needs a photo. Change the format to Reel for video.');
    else if (f.type === 'video') out.push(...media.reelProblems(f.info, f.size, p.format === 'Story').map((x) => `${f.name}: ${x}`));
  }
  if (p.caption.length > 2200) out.push(`The caption is ${p.caption.length} characters. Instagram allows 2,200.`);
  if ((p.caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 30) out.push('Instagram allows 30 hashtags.');
  if ((p.caption.match(/@[\w.]+/g) ?? []).length > 20) out.push('Instagram allows 20 mentions.');
  return out;
}
/** Things she should look at, but may decide are fine. */
export function reminders(p: Project): string[] {
  const out: string[] = [], song = p.songId ? getItem('song', p.songId) : undefined, deal = p.dealId ? getItem('deal', p.dealId) : undefined;
  if (song && song.rights !== 'Allowed') out.push(`Permission for “${song.title}” is marked “${song.rights}”. Only you can judge this; the app can’t check rights.`);
  if (song && song.artist && !p.caption.toLowerCase().includes(song.artist.toLowerCase()) && !p.credits) out.push(`${song.artist} isn’t credited in the caption.`);
  if (deal && !/#ad\b|#sponsored|#collab|paid partnership|ad:|advert/i.test(p.caption)) out.push('This is brand work and the caption doesn’t say so.');
  if (p.checklist.some((c) => !c.done)) { const n = p.checklist.filter((c) => !c.done).length; out.push(n === 1 ? '1 checklist item is still open.' : `${n} checklist items are still open.`); }
  return out;
}
export const moment = (date: string, time: string) => {
  const guess = Date.parse(`${date}T${time || '18:00'}:00Z`), local = Date.parse(new Date(guess).toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T') + 'Z');
  return guess - (local - guess);
};
export function approve(projectId: string, seen: unknown, when: 'now' | 'scheduled', by = '') {
  const p = getItem('project', projectId);
  if (!p) throw new Problem(404, 'That project no longer exists.');
  if (!status().can.publish) throw new Problem(409, 'Posting from here needs Instagram connected. You can still post by hand.');
  if (seen !== fingerprint(p)) throw new Problem(409, 'Something changed since you opened this preview. Look at it again, then approve.');
  const bad = problems(p);
  if (bad.length) throw new Problem(400, bad[0]);
  const at = when === 'now' ? Date.now() : moment(p.date, p.time);
  if (when === 'scheduled' && (!p.date || at < Date.now() + 60_000)) throw new Problem(400, 'Choose a date and time in the future.');
  const id = newId(), now = Date.now();
  try {
    run('INSERT INTO publish_attempts (id, project_id, state, fingerprint, snapshot, run_at, log, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, projectId, 'approved', fingerprint(p), JSON.stringify({ title: p.title, ...content(p) }), at, JSON.stringify([{ at: now, text: `${when === 'now' ? 'Approved to post now' : 'Approved and scheduled'}${by ? ` by ${by}` : ''}` }]), now, now);
  } catch (e) { if (/UNIQUE/.test(String(e))) throw new Problem(409, 'This has already been approved or posted. Check the publishing log.'); throw e; }
  patchItem('project', projectId, { stage: 'Scheduled' });
  enqueue('publish', id, {}, at);
  return get(id);
}
export function withdraw(projectId: string) {
  const a = live(projectId);
  if (!a) return;
  if (a.state !== 'approved') throw new Problem(409, a.state === 'published' ? 'This is already posted.' : 'This is being posted right now, so it can’t be stopped.');
  cancel('publish', a.id);
  step(a.id, { state: 'cancelled' }, 'Cancelled by you');
  patchItem('project', projectId, { stage: 'Ready for review' });
}

const ig = () => account()!.userId;
async function container(p: ReturnType<typeof content>, a: Attempt): Promise<string> {
  const link = async (fid: string, story: boolean) => {
    const f = getFile(fid);
    if (!f) throw new Stop('A chosen file was deleted.');
    const name = f.type === 'video' ? 'post.mp4' : story ? 'story.jpg' : 'post.jpg', out = path.join(dirOf(fid), name);
    await (f.type === 'video' ? media.forReel(original(f), f.info, out) : media.forPhoto(original(f), f.info, out, story));
    return { video: f.type === 'video', url: publicLink(fid, name) };
  };
  const make = async (params: Record<string, string>) => String((await api(`${ig()}/media`, params, 'POST')).id);
  if (p.format === 'Carousel') {
    const children: string[] = [];
    for (const fid of p.files) { const l = await link(fid, false); children.push(await make({ is_carousel_item: 'true', ...(l.video ? { media_type: 'VIDEO', video_url: l.url } : { image_url: l.url }) })); }
    for (const c of children) for (let i = 0; ; i++) {
      const s = (await api(c, { fields: 'status_code' })).status_code;
      if (s === 'FINISHED') break;
      if (s === 'ERROR' || s === 'EXPIRED' || i > 40) throw new Stop('Instagram could not process one of the carousel files.');
      await new Promise((r) => setTimeout(r, Number(process.env.RETRY_MS) || 8000));
    }
    return make({ media_type: 'CAROUSEL', children: children.join(','), caption: p.caption });
  }
  const l = await link(p.files[0], p.format === 'Story');
  if (p.format === 'Story') return make({ media_type: 'STORIES', ...(l.video ? { video_url: l.url } : { image_url: l.url }) });
  if (p.format === 'Photo') return make({ image_url: l.url, caption: p.caption });
  const cover = p.cover ? await link(p.cover, true) : null;
  step(a.id, {}, 'Sent to Instagram');
  return make({ media_type: 'REELS', video_url: l.url, caption: p.caption, share_to_feed: 'true', ...(cover && !cover.video ? { cover_url: cover.url } : {}) });
}
handle('publish', async (job) => {
  const id = job.subject, a = get(id);
  if (!a || ['published', 'failed', 'cancelled'].includes(a.state)) return;
  const fail = (text: string): never => { step(id, { state: 'failed', error: text }, text); if (getItem('project', a.project_id)) patchItem('project', a.project_id, { stage: 'Ready for review' }); throw new Stop(text); };
  const p = getItem('project', a.project_id);
  if (a.state === 'approved' || a.state === 'preparing') {
    if (!p) return fail('The project was deleted, so nothing was posted.');
    if (fingerprint(p) !== a.fingerprint) return fail('The post changed after you approved it, so it wasn’t posted. Review it again.');
    if (!status().can.publish) return fail('Instagram isn’t connected any more. Nothing was posted.');
    step(id, { state: 'preparing' }, 'Preparing the files');
    try { const c = await container(content(p), a); step(id, { state: 'processing', container_id: c }, 'Instagram is processing it'); }
    catch (e) {
      // No post exists until media_publish, so trying this part again is safe.
      if (e instanceof IgError && e.unsure && job.attempts < 3) throw e;
      return fail(e instanceof IgError ? `Instagram said: ${plain(e)}` : plain(e));
    }
    throw new Later(Number(process.env.RETRY_MS) || 10_000);
  }
  const s = await api(a.container_id, { fields: 'status_code,status' }).catch((e) => { if (e instanceof IgError && e.unsure) throw new Later(30_000); return fail(`Instagram said: ${plain(e)}`); }) as any;
  const finish = (mediaId: string, text: string) => {
    step(id, { state: 'published', media_id: mediaId }, text);
    if (p) patchItem('project', a.project_id, { stage: 'Published', igMediaId: mediaId, publishedOn: dayIn() });
    if (mediaId) enqueue('publish-link', id, {}, Date.now() + 2000);
  };
  if (s.status_code === 'PUBLISHED') return finish(a.media_id, 'Posted');
  // We asked Instagram to post and never heard back. Only its own status can say what happened, so never ask twice.
  if (a.state === 'publishing' || a.state === 'checking') {
    if (Date.now() - a.updated > 30 * 60_000 && a.state === 'checking') return fail('Instagram never confirmed this post. Check your profile before trying again.');
    if (a.state === 'publishing') step(id, { state: 'checking' }, 'Waiting for Instagram to confirm');
    throw new Later(60_000);
  }
  if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') return fail(`Instagram could not process it${s.status ? `: ${plain(s.status)}` : '.'}`);
  if (s.status_code !== 'FINISHED') { if (Date.now() - a.updated > 40 * 60_000) return fail('Instagram took too long to process it.'); throw new Later(Number(process.env.RETRY_MS) || 20_000); }
  if (p && fingerprint(p) !== a.fingerprint) return fail('The post changed after you approved it, so it wasn’t posted. Review it again.');
  step(id, { state: 'publishing' }, 'Posting');
  try { const r = await api(`${ig()}/media_publish`, { creation_id: a.container_id }, 'POST'); finish(String(r.id), 'Posted'); }
  catch (e) { if (e instanceof IgError && !e.unsure) return fail(`Instagram said: ${plain(e)}`); throw new Later(Number(process.env.RETRY_MS) || 15_000); }
}, 4);
handle('publish-link', async (job) => {
  const a = get(job.subject);
  if (!a?.media_id || !getItem('project', a.project_id)) return;
  const m = await api(a.media_id, { fields: 'permalink' });
  if (m.permalink) patchItem('project', a.project_id, { url: m.permalink });
  once('ig-import', 'instagram');
});
