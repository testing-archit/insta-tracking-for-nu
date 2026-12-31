// Instagram API with Unified Login. Docs: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login (read 26 December 2026). See docs/INSTAGRAM.md.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { keepPace } from './areas/learning-pace.ts';
import { DATA, dayIn, IG, plain, Problem, seal, SECURE, sha, unseal } from './config.ts';
import { all, delSetting, getSetting, one, run, setSetting, tx } from './db.ts';
import { handle, once, Stop } from './jobs.ts';
import type { Metric } from '../shared/constants.ts';

export const SCOPES = { basic: 'instagram_basic', publish: 'instagram_content_publish', insights: 'instagram_manage_insights', comments: 'instagram_manage_comments', messages: 'instagram_manage_messages' };
// permissions is null when Meta hasn't told us which were granted; then we try, and `denied` collects the ones it refuses. expires is 0 when there is no known end.
interface Account { userId: string; username: string; followers: number | null; permissions: string[] | null; denied: string[]; expires: number; followersAt: number; name?: string; bio?: string; website?: string; following?: number | null; posts?: number | null }
export class IgError extends Error { code: number; unsure: boolean; constructor(m: string, code = 0, unsure = false) { super(m); this.code = code; this.unsure = unsure; } }

export const account = (): Account | null => JSON.parse(getSetting('ig_account') ?? 'null');
const token = () => { const t = getSetting('ig_token'); if (!t) throw new Stop('Instagram isn’t connected.'); try { return unseal(t); } catch { throw new Stop('Instagram needs to be connected again.'); } };
export const configured = () => !!(IG.appId && IG.secret && IG.configId);
const saveAccount = (a: Account) => setSetting('ig_account', JSON.stringify(a));

async function request(url: string, init: RequestInit = {}): Promise<any> {
  let res: Response;
  try { res = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000) }); } catch { throw new IgError('Instagram did not answer.', 0, true); }
  const j: any = await res.json().catch(() => null);
  if (!res.ok || j?.error || j?.error_type) {
    const code = j?.error?.code ?? res.status, text = j?.error?.error_user_msg || j?.error?.message || j?.error_message || `Instagram returned an error (${res.status}).`;
    if ([4, 17, 32, 613, 80002].includes(code)) setSetting('ig_rest', String(Date.now() + 60 * 60_000)); // Meta's limit on calls: background checks wait an hour
    if (/API access blocked/i.test(text)) setSetting('ig_problem', 'Meta has blocked this app’s access to Instagram, so nothing new is coming in. Check the app at developers.facebook.com.');
    if (code === 190) setSetting('ig_problem', 'Instagram signed this app out. Connect again to carry on.');
    throw new IgError(plain(text), code, res.status >= 500);
  }
  return j;
}
/** The token travels in a header so it never lands in a URL or a log. */
export const api = (route: string, params: Record<string, string> = {}, method = 'GET') => {
  const q = new URLSearchParams(params), send = method === 'POST';
  return request(`${IG.graph}/${IG.version}/${route}${!send && q.size ? `?${q}` : ''}`, { method, headers: { Authorization: `Bearer ${token()}`, ...(send ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, ...(send ? { body: q.toString() } : {}) });
};

export const resting = () => Number(getSetting('ig_rest') ?? 0) > Date.now();
export const allowed = (scope: string) => { const a = account(); return !!a && !a.denied?.includes(scope) && (!a.permissions || a.permissions.includes(scope)); };
/** Meta uses code 10 for other things too, such as too few viewers, so the message has to say it. */
export const isDenied = (e: unknown) => e instanceof IgError && (e.code === 10 || (e.code >= 200 && e.code < 300)) && /permission/i.test(e.message);
export const deny = (scope: string) => { const a = account(); if (a && !a.denied.includes(scope)) saveAccount({ ...a, denied: [...a.denied, scope] }); };

// Connecting
export function connectUrl() {
  if (!configured()) throw new Problem(409, 'Add your Meta app’s ID, secret and configuration ID on the server first.');
  const state = crypto.randomBytes(24).toString('base64url');
  setSetting('ig_state', JSON.stringify({ hash: sha(state), until: Date.now() + 10 * 60_000 }));
  // The configuration carries the permissions, so there is no scope. prompt=login always offers Instagram as well as Facebook.
  return `${IG.authorize}?${new URLSearchParams({ client_id: IG.appId, config_id: IG.configId, redirect_uri: IG.redirect, response_type: 'code', prompt: 'login', state })}`;
}
export async function callback(q: URLSearchParams): Promise<string> {
  const want = JSON.parse(getSetting('ig_state') ?? 'null');
  delSetting('ig_state');
  if (!want || want.until < Date.now() || sha(q.get('state') ?? '') !== want.hash) return 'expired';
  if (q.get('error')) return 'declined';
  const code = q.get('code') ?? '';
  if (!code) return 'failed';
  try {
    const got = await request(`${IG.graph}/${IG.version}/oauth/access_token?${new URLSearchParams({ client_id: IG.appId, client_secret: IG.secret, redirect_uri: IG.redirect, code })}`);
    if (!got?.access_token) throw new IgError('Meta sent no access token.');
    await adopt(got.access_token, got.expires_in > 0 ? Date.now() + got.expires_in * 1000 : 0);
    return 'connected';
  } catch (e) { console.error('Instagram connect:', plain(e)); return e instanceof Choice ? e.why : 'failed'; }
}
class Choice extends IgError { why: 'none' | 'several'; constructor(why: 'none' | 'several') { super(why === 'none' ? 'No Instagram account was shared. It has to be a creator or business account.' : 'More than one Instagram account was shared. Connect again and choose just one.'); this.why = why; } }
/** Starts using a token. If anything goes wrong, the connection that was there before stays. */
async function adopt(fresh: string, expires: number) {
  const before = ['ig_token', 'ig_account', 'ig_problem'].map((k) => [k, getSetting(k)] as const);
  try {
    setSetting('ig_token', seal(fresh));
    // With this kind of token /me is Meta's own system user, so ask which Instagram accounts were shared.
    const shared: { id: string; username?: string }[] = (await api('me/assigned_instagram_accounts', { fields: 'id,username' })).data ?? [], owner = getSetting('ig_owner');
    const one = shared.find((x) => String(x.id) === owner) ?? (shared.length === 1 ? shared[0] : null);
    if (!one) throw new Choice(shared.length ? 'several' : 'none');
    saveAccount({ userId: String(one.id), username: one.username ?? '', followers: null, permissions: null, denied: [], expires, followersAt: 0 });
    await profile();
    delSetting('ig_problem');
  } catch (e) { for (const [k, v] of before) v == null ? delSetting(k) : setSetting(k, v); throw e; }
  once('ig-import', 'instagram');
  once('ig-account', 'instagram');
  if (IG.hook && SECURE) once('ig-subscribe', 'instagram');
}
/** Which permissions were granted and when the token ends. Only the app itself may ask, so this needs its ID and secret. */
async function inspect() {
  if (!IG.appId || !IG.secret) return;
  const d = await request(`${IG.graph}/${IG.version}/debug_token?${new URLSearchParams({ input_token: token() })}`, { headers: { Authorization: `Bearer ${IG.appId}|${IG.secret}` } }).then((x) => x.data, (e) => { console.error('Instagram permissions:', plain(e)); return null; });
  if (!d) return;
  if (d.is_valid === false) setSetting('ig_problem', 'Instagram signed this app out. Connect again to carry on.');
  if (d.is_valid === false) throw new IgError('Meta says this connection is no longer valid. Connect again.', 190);
  const a = account()!;
  saveAccount({ ...a, permissions: Array.isArray(d.scopes) ? d.scopes : a.permissions, denied: Array.isArray(d.scopes) ? [] : a.denied, expires: typeof d.expires_at === 'number' ? d.expires_at * 1000 : a.expires });
}
const TABLES = ['ig_daily', 'ig_stories', 'ig_media', 'ig_history', 'ig_comments', 'ig_days', 'ig_mentions', 'ig_threads', 'ig_messages', 'ig_pace'];
export function forget() { tx(() => { for (const t of TABLES) run(`DELETE FROM ${t}`); }); for (const k of ['ig_stats', 'ig_notes', 'ig_times', 'ig_imported', 'ig_rest']) delSetting(k); fs.rmSync(path.join(DATA, 'ig'), { recursive: true, force: true }); }
export async function picture(url: string | undefined, file: string, always = false) {
  if (!url || (!always && fs.existsSync(file))) return;
  try { const r = await fetch(url, { signal: AbortSignal.timeout(15_000) }); if (r.ok) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); } } catch { /* pictures are a nicety */ }
}
export async function profile() {
  const id = account()!.userId, owner = getSetting('ig_owner'), m = await api(id, { fields: 'username,name,biography,website,followers_count,follows_count,media_count,profile_picture_url' }).catch((e) => { if (e instanceof IgError && e.code === 100) return api(id, { fields: 'username,followers_count' }); throw e; });
  await inspect();
  // Posts and messages from a test account must not mix with hers.
  if (owner && owner !== id) forget();
  setSetting('ig_owner', id);
  const count = (v: unknown) => (typeof v === 'number' ? v : null);
  saveAccount({ ...account()!, username: m.username ?? account()!.username, name: m.name ?? '', bio: m.biography ?? '', website: m.website ?? '', followers: count(m.followers_count), following: count(m.follows_count), posts: count(m.media_count), followersAt: Date.now() });
  if (count(m.followers_count) !== null) run('INSERT INTO ig_days VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET followers = excluded.followers', dayIn(), m.followers_count);
  await picture(m.profile_picture_url, path.join(DATA, 'ig', 'profile.jpg'), true);
}
/** For trying the app on localhost: a token from “Generate token” in the Meta dashboard, read from .env. Each token is used once, so Disconnect sticks. */
export async function useTestToken() {
  if (!IG.testToken || getSetting('ig_test') === sha(IG.testToken)) return false;
  try { await adopt(IG.testToken, 0); } catch (e) {
    console.error('Instagram test token:', plain(e));
    if (!account()) setSetting('ig_problem', `The test token didn’t connect. ${plain(e)}`);
    return false;
  }
  setSetting('ig_test', sha(IG.testToken));
  console.log(`Instagram connected as @${account()!.username} with the test token`);
  return true;
}
export function disconnect() { for (const k of ['ig_token', 'ig_account', 'ig_problem', 'ig_state', 'ig_imported', 'ig_notes']) delSetting(k); run('DELETE FROM ig_threads'); run('DELETE FROM ig_messages'); }
export function status() {
  const a = account(), left = a?.expires ? a.expires - Date.now() : Infinity;
  const problem = getSetting('ig_problem') ?? (left < 0 ? 'The connection has expired. Connect again.' : left < 7 * 864e5 ? 'The connection ends within a week. Connect again to keep it going.' : '');
  return { configured: configured(), https: SECURE, redirect: IG.redirect, connected: !!a, account: a && { username: a.username, followers: a.followers, followersAt: a.followersAt, expires: a.expires, checked: !!a.permissions }, problem, imported: Number(getSetting('ig_imported') ?? 0),
    can: { read: allowed(SCOPES.basic), publish: allowed(SCOPES.publish) && SECURE, insights: allowed(SCOPES.insights), comments: allowed(SCOPES.comments), messages: allowed(SCOPES.messages) } };
}

// Reading posts and numbers
const LEAN = 'id,media_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count', FIELDS = `${LEAN},caption,media_product_type,is_comment_enabled`;
const NAMES: Record<string, Metric | 'skipRate' | 'reposts' | 'viewers' | 'watched' | 'visits' | 'taps'> = { views: 'views', reach: 'reach', likes: 'likes', comments: 'comments', shares: 'shares', saved: 'saves', follows: 'follows', ig_reels_avg_watch_time: 'avgWatch', reels_skip_rate: 'skipRate', reposts: 'reposts', viewers: 'viewers', ig_reels_video_view_total_time: 'watched', profile_visits: 'visits', profile_activity: 'taps' };
const metricsFor = (product: string) => (product === 'REELS' ? ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'reposts', 'viewers', 'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time', 'reels_skip_rate'] : product === 'STORY' ? ['views', 'reach', 'shares'] : ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'reposts', 'viewers', 'follows', 'profile_visits', 'profile_activity']);
type Refused = Map<string, Set<string>>;
async function insights(id: string, product: string, refused: Refused) {
  const out: Record<string, number> = {}, no = refused.get(product) ?? new Set<string>(), want = metricsFor(product).filter((m) => !no.has(m));
  refused.set(product, no);
  const take = (r: any) => { for (const d of r.data ?? []) { const v = d.values?.[0]?.value ?? d.total_value?.value, k = NAMES[d.name]; if (k && typeof v === 'number') out[k] = k === 'avgWatch' || k === 'watched' ? v / 1000 : v; } };
  const fatal = (e: unknown) => e instanceof IgError && (e.code === 190 || e.unsure || isDenied(e) || resting());
  try { take(await api(`${id}/insights`, { metric: want.join(',') })); } catch (e) {
    if (fatal(e)) throw e;
    // One unsupported number fails the whole request. Find out which, and leave it out for the rest of this run.
    const bad: string[] = [];
    for (const m of want) try { take(await api(`${id}/insights`, { metric: m })); } catch (x) { if (fatal(x)) throw x; bad.push(m); }
    if (bad.length < want.length) bad.forEach((m) => no.add(m));
  }
  return out;
}
type Media = { id: string; media_type: string; media_product_type?: string; media_url?: string; thumbnail_url?: string; like_count?: number; comments_count?: number; timestamp: string; [k: string]: unknown };
const page = (params: Record<string, string>) => { const go = (fields: string) => api(`${account()!.userId}/media`, { fields, ...params }); return go(FIELDS).catch((e) => { if (e instanceof IgError && e.code === 100) return go(LEAN); throw e; }); };
/** Saves a post. Numbers Instagram didn't send are left as they were, never filled in. */
async function keepPost(m: Media, seen: number, refused: Refused | null) {
  const old = one<{ metrics: string; data: string }>('SELECT metrics, data FROM ig_media WHERE id = ?', m.id);
  let more: Record<string, number> = {}, asked = false;
  if (refused && allowed(SCOPES.insights)) try { more = await insights(m.id, m.media_product_type ?? (m.media_type === 'VIDEO' ? 'REELS' : 'FEED'), refused); asked = true; } catch (e) { if (!isDenied(e)) throw e; deny(SCOPES.insights); }
  const metrics = { ...JSON.parse(old?.metrics ?? '{}'), ...(m.like_count !== undefined ? { likes: m.like_count } : {}), ...(m.comments_count !== undefined ? { comments: m.comments_count } : {}), ...more }, { media_url, thumbnail_url, ...keep } = m;
  tx(() => {
    run('INSERT INTO ig_media (id, data, metrics, fetched, seen) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, metrics = excluded.metrics, fetched = MAX(fetched, excluded.fetched)', m.id, JSON.stringify(keep), JSON.stringify(metrics), asked || !allowed(SCOPES.insights) ? Date.now() : 0, seen);
    run('INSERT INTO ig_history VALUES (?, ?, ?) ON CONFLICT(media_id, day) DO UPDATE SET metrics = excluded.metrics', m.id, dayIn(), JSON.stringify(metrics));
  });
  if (asked) keepPace(m.id, m.media_product_type ?? '', when(m), metrics);
  await picture(thumbnail_url || (m.media_type !== 'VIDEO' ? media_url : ''), path.join(DATA, 'ig', `${String(m.id).replace(/\D/g, '')}.jpg`));
}
const when = (m: Media) => Date.parse(String(m.timestamp).replace(/\+0000$/, 'Z'));
handle('ig-import', async (_job, progress) => {
  await profile();
  const media: Media[] = [], refused: Refused = new Map(), first = !getSetting('ig_imported');
  let after = '';
  for (let n = 0; n < 6; n++) { const r = await page({ limit: '50', ...(after ? { after } : {}) }); media.push(...(r.data ?? [])); after = r.paging?.next ? r.paging?.cursors?.after ?? '' : ''; if (!after) break; }
  for (const [i, m] of media.entries()) {
    const old = one<{ fetched: number }>('SELECT fetched FROM ig_media WHERE id = ?', m.id);
    // Older posts barely move, so their numbers are looked up once a week.
    await keepPost(m, first || old ? 0 : Date.now(), !old || Date.now() - when(m) < 60 * 864e5 || Date.now() - old.fetched > 7 * 864e5 ? refused : null);
    progress((i + 1) / media.length);
  }
  setSetting('ig_imported', String(Date.now()));
  delSetting('ig_problem');
  return { posts: media.length };
}, 2);
/** Looks at the newest posts: one call, every few minutes. Meta has no notification for a new post, so this is how reels posted in the Instagram app get here. */
export async function newest(): Promise<{ fresh: string[]; talked: string[] }> {
  const media: Media[] = (await page({ limit: '25' })).data ?? [], fresh: string[] = [], talked: string[] = [], refused: Refused = new Map();
  const young = (m: Media, last = 0) => Date.now() - when(m) < 4 * 864e5 && Date.now() - last > 55 * 60_000; // new posts move fast
  for (const m of media) {
    const old = one<{ metrics: string; fetched: number }>('SELECT metrics, fetched FROM ig_media WHERE id = ?', m.id);
    if (!old) fresh.push(m.id);
    if (m.comments_count && (!old || JSON.parse(old.metrics).comments !== m.comments_count)) talked.push(m.id);
    await keepPost(m, old ? 0 : Date.now(), !old || young(m, old.fetched) ? refused : null);
  }
  return { fresh, talked };
}
export const library = () => all('SELECT * FROM ig_media').map((r) => { const m = JSON.parse(r.data), type = m.media_product_type === 'STORY' ? 'Story' : m.media_type === 'CAROUSEL_ALBUM' ? 'Carousel' : m.media_type === 'VIDEO' ? 'Reel' : 'Photo'; return { id: r.id, type, caption: m.caption ?? '', url: m.permalink ?? '', at: when(m), metrics: JSON.parse(r.metrics), fetched: r.fetched, isNew: r.seen > Date.now() - 2 * 864e5, commentsOn: m.is_comment_enabled ?? null }; }).sort((a, b) => b.at - a.at);

// Comments
const NEEDS = 'Instagram hasn’t allowed this app to read comments. Add instagram_manage_comments to the Meta configuration, then connect again.';
export async function commentsOn(mediaId: string) {
  const r = await api(`${mediaId}/comments`, { fields: 'id,text,timestamp,username,like_count,hidden,replies{id,text,username,timestamp}', limit: '50' }).catch((e) => { if (isDenied(e)) { deny(SCOPES.comments); throw new Problem(409, NEEDS); } throw e; });
  const list: any[] = r.data ?? [], me = account()?.username;
  tx(() => {
    // Everything came back in one page, so anything missing was deleted on Instagram.
    if (!r.paging?.next) for (const x of all<{ id: string }>('SELECT id FROM ig_comments WHERE media_id = ?', mediaId)) if (!list.some((c) => c.id === x.id)) run('DELETE FROM ig_comments WHERE id = ?', x.id);
    for (const c of list) keepComment(c, mediaId, (c.replies?.data ?? []).some((x: any) => x.username === me));
  });
}
export const keepComment = (c: any, mediaId: string, replied = false) => run('INSERT INTO ig_comments (id, media_id, data, replied, fetched) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, replied = MAX(replied, excluded.replied), fetched = excluded.fetched', c.id, mediaId, JSON.stringify(c), replied ? 1 : 0, Date.now());
export async function comments() {
  if (!status().can.comments) throw new Problem(409, account() ? NEEDS : 'Connect Instagram first.');
  const recent = library().filter((m) => m.metrics.comments).slice(0, 12);
  for (const m of recent) await commentsOn(m.id).catch((e) => { throw e instanceof Problem ? e : new Problem(502, plain(e)); });
  return listComments();
}
export const listComments = () => all('SELECT c.*, m.data AS post FROM ig_comments c LEFT JOIN ig_media m ON m.id = c.media_id').map((r) => { const c = JSON.parse(r.data), p = JSON.parse(r.post ?? '{}'); return { id: r.id as string, mediaId: r.media_id as string, text: (c.text ?? '') as string, username: (c.username ?? '') as string, at: c.timestamp as string, likes: c.like_count as number | undefined, hidden: !!c.hidden, replied: !!r.replied, sort: r.sort as string, about: r.about as string, privately: !!r.private, replies: (c.replies?.data ?? []).map((x: any) => ({ id: x.id, text: x.text ?? '', username: x.username ?? '' })), post: (p.caption ?? '').split('\n')[0].slice(0, 80) as string, url: (p.permalink ?? '') as string }; })
  .filter((c) => c.username !== account()?.username).sort((a, b) => Number(a.replied) - Number(b.replied) || String(b.at).localeCompare(String(a.at)));
const working = new Set<string>();
/** One thing she asked for, done once. If Instagram never answered we say so instead of trying again, because it may have gone through. */
export async function act<T>(key: string, what: string, run: () => Promise<T>): Promise<T> {
  if (working.has(key)) throw new Problem(409, 'That’s already on its way.');
  working.add(key);
  try { return await run(); } catch (e) {
    if (e instanceof Problem) throw e;
    if (e instanceof IgError && e.unsure) throw new Problem(504, 'Instagram didn’t confirm it. Look on Instagram before you try again.');
    throw new Problem(502, `Instagram didn’t accept the ${what}: ${plain(e)}`);
  } finally { working.delete(key); }
}
const oneComment = (id: string) => { const c = one<{ replied: number; data: string; media_id: string }>('SELECT * FROM ig_comments WHERE id = ?', id); if (!c) throw new Problem(404, 'That comment is gone.'); return c; };
export const words = (v: unknown, max: number) => { const t = String(v ?? '').trim(); if (!t || t.length > max) throw new Problem(400, t ? 'That’s too long for Instagram.' : 'Write something first.'); return t; };
export async function reply(id: string, raw: string) {
  const c = oneComment(id), message = words(raw, 2200), data = JSON.parse(c.data);
  if (c.replied) throw new Problem(409, 'You’ve already replied to this one.');
  if (data.hidden) throw new Problem(409, 'Instagram doesn’t allow replies to a hidden comment. Show it again first.');
  await act(`comment ${id}`, 'reply', async () => {
    const r = await api(`${id}/replies`, { message }, 'POST');
    run('UPDATE ig_comments SET replied = 1, data = ? WHERE id = ?', JSON.stringify({ ...data, replies: { data: [...(data.replies?.data ?? []), { id: String(r.id), text: message, username: account()!.username }] } }), id);
  });
}
export async function hide(id: string, hidden: boolean) {
  const c = oneComment(id);
  await act(`comment ${id}`, 'change', async () => { await api(id, { hide: String(hidden) }, 'POST'); run('UPDATE ig_comments SET data = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(c.data), hidden }), id); });
}
export async function removeComment(id: string) {
  oneComment(id);
  await act(`comment ${id}`, 'deletion', async () => { await api(id, {}, 'DELETE'); run('DELETE FROM ig_comments WHERE id = ?', id); });
}
export async function allowComments(mediaId: string, on: boolean) {
  const m = one<{ data: string }>('SELECT data FROM ig_media WHERE id = ?', mediaId);
  if (!m) throw new Problem(404, 'That post isn’t here any more.');
  await act(`media ${mediaId}`, 'change', async () => { await api(mediaId, { comment_enabled: String(on) }, 'POST'); run('UPDATE ig_media SET data = ? WHERE id = ?', JSON.stringify({ ...JSON.parse(m.data), is_comment_enabled: on }), mediaId); });
}
