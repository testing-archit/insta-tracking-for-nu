// Posting to Instagram. Nothing goes out unless she approved exactly this version, and never twice.
import crypto from 'node:crypto';
import path from 'node:path';
import { dayIn, plain, Problem, TZ } from './config.ts';
import { all, delSetting, getItem, getSetting, newId, one, patchItem, run, setSetting } from './db.ts';
import { dirOf, getFile, original, publicLink, type FileRow } from './files.ts';
import { account, api, IgError, status } from './instagram.ts';
import { cancel, enqueue, handle, Later, once, Stop } from './jobs.ts';
import * as media from './media.ts';
import { adCheck, CAROUSEL_MAX, optionProblems, optionsOf, saysOf, type Options } from '../shared/areas/posting.ts';
import type { Item } from '../shared/schema.ts';

type Project = Item<'project'>;
interface Attempt { id: string; project_id: string; state: 'approved' | 'preparing' | 'processing' | 'publishing' | 'checking' | 'published' | 'failed' | 'cancelled'; fingerprint: string; snapshot: any; run_at: number; container_id: string; media_id: string; error: string; log: { at: number; text: string }[]; held: number; comment_state: '' | 'waiting' | 'held' | 'sending' | 'sent' | 'failed' | 'unsure'; comment_error: string; created: number; updated: number }
const read = (r: any): Attempt => ({ ...r, snapshot: JSON.parse(r.snapshot), log: JSON.parse(r.log) });
const get = (id: string) => { const r = one('SELECT * FROM publish_attempts WHERE id = ?', id); return r && read(r); };
export const attempts = () => all('SELECT * FROM publish_attempts ORDER BY created DESC LIMIT 100').map(read);
export const live = (projectId: string) => { const r = one("SELECT * FROM publish_attempts WHERE project_id = ? AND state NOT IN ('failed', 'cancelled')", projectId); return r && read(r); };
function step(id: string, p: Partial<Record<'state' | 'container_id' | 'media_id' | 'error' | 'comment_state' | 'comment_error', string>>, text: string) {
  const a = get(id)!, set = { ...p, log: JSON.stringify([...a.log, { at: Date.now(), text }]) } as Record<string, string>;
  run(`UPDATE publish_attempts SET ${Object.keys(set).map((k) => `${k} = ?`).join(', ')}, updated = ? WHERE id = ?`, ...Object.values(set), Date.now(), id);
}

/** Exactly what will be posted. Any change to it cancels the approval. */
const content = (p: Project): { format: string; caption: string; files: string[]; cover: string; options?: Options } => { const options = optionsOf(p); return { format: p.format, caption: p.format === 'Story' ? '' : p.caption, files: p.finalIds, cover: p.format === 'Reel' ? p.coverId : '', ...(Object.keys(options).length ? { options } : {}) }; };
export const fingerprint = (p: Project) => crypto.createHash('sha256').update(JSON.stringify(content(p))).digest('hex');
/** Everything that stands between this project and being posted, in words she can act on. */
export function problems(p: Project): string[] {
  const out: string[] = [], files = p.finalIds.map(getFile);
  if (p.sample) out.push('This is a sample, so it can’t be posted.');
  if (!files.length) out.push('Choose the finished video or photo to post.');
  if (files.some((f) => !f)) out.push('One of the chosen files was deleted. Choose it again.');
  const ok = files.filter((f): f is FileRow => !!f);
  if (ok.some((f) => f.status !== 'ready')) out.push('A file is still being prepared, or could not be read.');
  if (p.format === 'Carousel' ? ok.length < 2 || ok.length > CAROUSEL_MAX : ok.length > 1) out.push(p.format === 'Carousel' ? `A carousel needs 2 to ${CAROUSEL_MAX} files.` : `A ${p.format.toLowerCase()} takes one file.`);
  for (const f of ok.filter((x) => x.status === 'ready')) {
    if (f.type !== 'image' && f.type !== 'video') out.push(`${f.name} isn’t a photo or video.`);
    else if (p.format === 'Reel' && f.type !== 'video') out.push('A reel needs a video.');
    else if (p.format === 'Photo' && f.type !== 'image') out.push('A photo post needs a photo. Change the format to Reel for video.');
    else if (f.type === 'video') out.push(...media.reelProblems(f.info, f.size, p.format === 'Story').map((x) => `${f.name}: ${x}`));
  }
  if (p.caption.length > 2200) out.push(`The caption is ${p.caption.length} characters. Instagram allows 2,200.`);
  if ((p.caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 30) out.push('Instagram allows 30 hashtags.');
  if ((p.caption.match(/@[\w.]+/g) ?? []).length > 20) out.push('Instagram allows 20 mentions.');
  const o = optionsOf(p);
  out.push(...optionProblems(o));
  if (o.comment && account() && !status().can.comments) out.push('The first comment needs permission to write comments, which Instagram hasn’t given this app. Clear it, or connect again.');
  return out;
}
/** What the ad label check found, good and bad. The length comes from the finished video. */
export const adFindings = (p: Project) => { const f = p.finalIds[0] ? getFile(p.finalIds[0]) : undefined; return adCheck(p, f?.type === 'video' && f.info.duration ? f.info.duration : null); };
/** Things she should look at, but may decide are fine. */
export function reminders(p: Project): string[] {
  const out: string[] = [], song = p.songId ? getItem('song', p.songId) : undefined, deal = p.dealId ? getItem('deal', p.dealId) : undefined;
  if (song && song.rights !== 'Allowed') out.push(`Permission for “${song.title}” is marked “${song.rights}”. Only you can judge this; the app can’t check rights.`);
  if (song && song.artist && !p.caption.toLowerCase().includes(song.artist.toLowerCase()) && !p.credits) out.push(`${song.artist} isn’t credited in the caption.`);
  if (deal) out.push(...adFindings(p).filter((x) => !x.ok).map((x) => x.text));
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
  if (when === 'now' && paused()) throw new Problem(409, 'Posting is paused. Start it again first, or schedule this one.');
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

// Pausing everything. An approval stays good; anything that comes due waits, and never goes out by itself afterwards.
export const paused = (): { at: number; by: string } | null => JSON.parse(getSetting('posting_paused') ?? 'null');
const hold = (id: string, text: string) => { step(id, { state: 'approved', container_id: '' }, text); run('UPDATE publish_attempts SET held = 1 WHERE id = ?', id); };
export function pauseState() {
  const open = all("SELECT * FROM publish_attempts WHERE state = 'approved' ORDER BY run_at").map(read), row = (a: Attempt) => ({ projectId: a.project_id, title: getItem('project', a.project_id)?.title || a.snapshot.title || 'Untitled', runAt: a.run_at });
  return { paused: paused(), held: open.filter((a) => a.held).map(row), waiting: open.filter((a) => !a.held).map(row) };
}
export function setPaused(on: boolean, by = '') {
  if (on) { if (!paused()) setSetting('posting_paused', JSON.stringify({ at: Date.now(), by })); }
  else {
    // Something can have come due without its job having run yet. It waits for her too.
    if (paused()) for (const a of all("SELECT * FROM publish_attempts WHERE state = 'approved' AND held = 0 AND run_at <= ?", Date.now()).map(read)) { cancel('publish', a.id); hold(a.id, 'Its time passed while posting was paused'); }
    delSetting('posting_paused');
  }
  return pauseState();
}
/** She decides what happens to a post whose time passed during a pause. */
export function release(projectId: string, when: 'now' | 'scheduled', by = '') {
  const a = live(projectId), p = getItem('project', projectId);
  if (!a || !p || a.state !== 'approved' || !a.held) throw new Problem(409, 'This post isn’t being held any more.');
  if (paused()) throw new Problem(409, 'Posting is still paused. Start it again first.');
  if (fingerprint(p) !== a.fingerprint) throw new Problem(409, 'The post changed after you approved it. Cancel it, look again and approve the new version.');
  const at = when === 'now' ? Date.now() : moment(p.date, p.time);
  if (when === 'scheduled' && (!p.date || at < Date.now() + 60_000)) throw new Problem(400, 'Choose a date and time in the future.');
  if (!run('UPDATE publish_attempts SET held = 0, run_at = ? WHERE id = ? AND held = 1', at, a.id).changes) throw new Problem(409, 'This post isn’t being held any more.');
  step(a.id, {}, `${when === 'now' ? 'Sent on after the pause' : 'Given a new time after the pause'}${by ? ` by ${by}` : ''}`);
  enqueue('publish', a.id, {}, at);
  return get(a.id);
}

const ig = () => account()!.userId;
/** Photos outside Instagram's shapes get white edges, so a tag has to move with the picture. */
const tagsFor = (o: Options | undefined, fid: string, story = false): Record<string, string> => {
  const f = getFile(fid), mine = (o?.tags ?? []).filter((t) => t.fileId === fid); if (!mine.length || !f) return {};
  const r = f.info.width / f.info.height, w = !story && r < 0.8 ? r / 0.8 : 1, h = !story && r > 1.91 ? 1.91 / r : 1, round = (n: number) => Math.round(n * 1000) / 1000;
  return { user_tags: JSON.stringify(mine.map((t) => (f.type === 'video' ? { username: t.name } : { username: t.name, x: round(0.5 + (t.x - 0.5) * w), y: round(0.5 + (t.y - 0.5) * h) }))) };
};
const altFor = (o: Options | undefined, fid: string): Record<string, string> => { const a = o?.alts?.find((x) => x.fileId === fid); return a && getFile(fid)?.type === 'image' ? { alt_text: a.text } : {}; };
/** Extras that go on the post itself, not on the slides of a carousel. */
const wholePost = (o: Options = {}): Record<string, string> => ({ ...(o.invites ? { collaborators: JSON.stringify(o.invites) } : {}), ...(o.place ? { location_id: o.place.id } : {}), ...(o.ai ? { is_ai_generated: 'true' } : {}) });
const refused = (e: unknown, o?: Options) => { const extras = o ? saysOf({ ...o, comment: undefined }).map(([name]) => name.toLowerCase()) : []; return extras.length ? `Instagram wouldn’t take this post, so nothing went out. It had these extras: ${extras.join(', ')}. If the reason is about one of them, change it and approve again. Instagram said: ${plain(e)}` : `Instagram said: ${plain(e)}`; };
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
    for (const fid of p.files) { const l = await link(fid, false); children.push(await make({ is_carousel_item: 'true', ...(l.video ? { media_type: 'VIDEO', video_url: l.url } : { image_url: l.url, ...tagsFor(p.options, fid), ...altFor(p.options, fid) }) })); }
    for (const c of children) for (let i = 0; ; i++) {
      const s = (await api(c, { fields: 'status_code' })).status_code;
      if (s === 'FINISHED') break;
      if (s === 'ERROR' || s === 'EXPIRED' || i > 40) throw new Stop('Instagram could not process one of the carousel files.');
      await new Promise((r) => setTimeout(r, Number(process.env.RETRY_MS) || 8000));
    }
    return make({ media_type: 'CAROUSEL', children: children.join(','), caption: p.caption, ...wholePost(p.options) });
  }
  const l = await link(p.files[0], p.format === 'Story');
  if (p.format === 'Story') return make({ media_type: 'STORIES', ...(l.video ? { video_url: l.url } : { image_url: l.url }), ...tagsFor(p.options, p.files[0], true) });
  if (p.format === 'Photo') return make({ image_url: l.url, caption: p.caption, ...wholePost(p.options), ...tagsFor(p.options, p.files[0]), ...altFor(p.options, p.files[0]) });
  const cover = p.cover ? await link(p.cover, true) : null;
  step(a.id, {}, 'Sent to Instagram');
  return make({ media_type: 'REELS', video_url: l.url, caption: p.caption, share_to_feed: 'true', ...(cover && !cover.video ? { cover_url: cover.url } : p.options?.frame !== undefined ? { thumb_offset: String(p.options.frame) } : {}), ...wholePost(p.options), ...tagsFor(p.options, p.files[0]),
    ...(p.options?.audio ? { audio_name: p.options.audio } : {}), ...(p.options?.trial ? { trial_params: JSON.stringify({ graduation_strategy: p.options.trial === 'Automatic' ? 'SS_PERFORMANCE' : 'MANUAL' }) } : {}) });
}
handle('publish', async (job) => {
  const id = job.subject, a = get(id);
  if (!a || a.held || ['published', 'failed', 'cancelled'].includes(a.state)) return;
  if (['approved', 'preparing', 'processing'].includes(a.state) && paused()) return hold(id, 'Held, because posting is paused');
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
      return fail(e instanceof IgError ? refused(e, a.snapshot.options) : plain(e));
    }
    throw new Later(Number(process.env.RETRY_MS) || 10_000);
  }
  const s = await api(a.container_id, { fields: 'status_code,status' }).catch((e) => { if (e instanceof IgError && e.unsure) throw new Later(30_000); return fail(`Instagram said: ${plain(e)}`); }) as any;
  const finish = (mediaId: string, text: string) => {
    step(id, { state: 'published', media_id: mediaId }, text);
    if (p) patchItem('project', a.project_id, { stage: 'Published', igMediaId: mediaId, publishedOn: dayIn() });
    if (a.snapshot.options?.comment) { step(id, { comment_state: 'waiting' }, 'First comment is next'); enqueue('publish-comment', id, {}, Date.now() + (Number(process.env.RETRY_MS) || 4000)); }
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
  if (paused()) return hold(id, 'Held, because posting is paused');
  step(id, { state: 'publishing' }, 'Posting');
  try { const r = await api(`${ig()}/media_publish`, { creation_id: a.container_id }, 'POST'); finish(String(r.id), 'Posted'); }
  catch (e) { if (e instanceof IgError && !e.unsure) return fail(refused(e, a.snapshot.options)); throw new Later(Number(process.env.RETRY_MS) || 15_000); }
}, 4);
handle('publish-link', async (job) => {
  const a = get(job.subject);
  if (!a?.media_id || !getItem('project', a.project_id)) return;
  const m = await api(a.media_id, { fields: 'permalink' });
  if (m.permalink) patchItem('project', a.project_id, { url: m.permalink });
  once('ig-import', 'instagram');
});
// The comment she approved with the post. Sent once, after the post is live. If Instagram's answer is lost, it is never sent again by itself.
handle('publish-comment', async (job) => {
  const id = job.subject, a = get(id), text = a?.snapshot.options?.comment;
  if (!a || !text || a.state !== 'published') return;
  if (a.comment_state === 'sending') return step(id, { comment_state: 'unsure', comment_error: 'The app stopped while sending it. Check the post before adding it yourself.' }, 'Not sure the first comment went up');
  if (a.comment_state !== 'waiting') return;
  if (paused()) return step(id, { comment_state: 'held', comment_error: 'Posting was paused before the comment went up.' }, 'First comment held, because posting is paused');
  if (!a.media_id) return step(id, { comment_state: 'unsure', comment_error: 'Instagram didn’t say which post is yours, so add the comment by hand.' }, 'First comment not sent');
  step(id, { comment_state: 'sending' }, 'Adding the first comment');
  try { await api(`${a.media_id}/comments`, { message: text }, 'POST'); step(id, { comment_state: 'sent', comment_error: '' }, 'First comment added'); }
  catch (e) {
    if (e instanceof IgError && !e.unsure) step(id, { comment_state: 'failed', comment_error: `Instagram said: ${plain(e)}` }, `First comment refused. Instagram said: ${plain(e)}`);
    else step(id, { comment_state: 'unsure', comment_error: 'Instagram didn’t answer. Look at the post before adding it yourself.' }, 'Not sure the first comment went up');
  }
}, 1);
/** Only when it certainly never went up. */
export function commentAgain(projectId: string) {
  const a = live(projectId);
  if (!a || !['failed', 'held'].includes(a.comment_state)) throw new Problem(409, 'There’s no comment waiting to be sent again.');
  if (paused()) throw new Problem(409, 'Posting is paused. Start it again first.');
  step(a.id, { comment_state: 'waiting', comment_error: '' }, 'First comment sent again by you');
  enqueue('publish-comment', a.id);
  return get(a.id);
}
