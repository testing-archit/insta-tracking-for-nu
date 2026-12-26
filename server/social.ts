// Everything around the posts: account and audience numbers, mentions, messages, notifications and the regular checks.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA, dayIn, IG, plain, Problem, TZ } from './config.ts';
import { all, getSetting, one, run, setSetting } from './db.ts';
import { handle, once } from './jobs.ts';
import * as ig from './instagram.ts';
import { account, act, allowed, api, deny, IgError, isDenied, resting, SCOPES, words } from './instagram.ts';

const DAY = 864e5;
const me = () => { const a = account(); if (!a) throw new Problem(409, 'Connect Instagram first.'); return a.userId; };
const notes = (): Record<string, string> => JSON.parse(getSetting('ig_notes') ?? '{}');
const note = (k: string, text: string) => setSetting('ig_notes', JSON.stringify({ ...notes(), [k]: text }));
const times = (): Record<string, number> => JSON.parse(getSetting('ig_times') ?? '{}');
const stamp = (k: string) => setSetting('ig_times', JSON.stringify({ ...times(), [k]: Date.now() }));
const stale = (k: string, minutes: number) => Date.now() - (times()[k] ?? 0) > minutes * 60_000;
const at = (t: unknown) => (typeof t === 'number' ? (t < 1e12 ? t * 1000 : t) : Date.parse(String(t ?? '').replace(/\+0000$/, 'Z')) || Date.now());

// Account numbers
const TOTALS = ['views', 'reach', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'saves', 'shares', 'profile_views'] as const;
type Total = (typeof TOTALS)[number];
const AUDIENCE = ['age', 'gender', 'country', 'city'] as const;
type Split = { name: string; value: number }[];
export interface Stats { by?: Partial<Record<'viewsFormat' | 'viewsWho' | 'reachWho' | 'actsFormat' | 'actsWho', Split>>; moved?: { followed: number; left: number } | null; people?: { age: string; gender: string; value: number }[]; engaged?: Stats['audience']; reached?: Stats['audience']; online?: { hours: number[]; days: number } | null; at: number; from: string; to: string; now: Partial<Record<Total, number>>; before: Partial<Record<Total, number>>; reach: { day: string; value: number }[]; gained: { day: string; value: number }[]; audience: Partial<Record<(typeof AUDIENCE)[number], { name: string; value: number }[]>> }
export const stats = (): Stats | null => JSON.parse(getSetting('ig_stats') ?? 'null');
const giveUp = (e: unknown) => !(e instanceof IgError) || e.code === 190 || e.unsure || isDenied(e) || resting();
async function totals(since: number, until: number) {
  const out: Partial<Record<Total, number>> = {}, ask = async (metric: string) => { for (const d of (await api(`${me()}/insights`, { metric, period: 'day', metric_type: 'total_value', since: String(since), until: String(until) })).data ?? []) if (typeof d.total_value?.value === 'number') out[d.name as Total] = d.total_value.value; };
  try { await ask(TOTALS.join(',')); } catch (e) { if (giveUp(e)) throw e; for (const m of TOTALS) await ask(m).catch((x) => { if (giveUp(x)) throw x; }); }
  return out;
}
const series = async (metric: string, since: number, until: number) => ((await api(`${me()}/insights`, { metric, period: 'day', metric_type: 'time_series', since: String(since), until: String(until) }).catch((e) => { if (giveUp(e)) throw e; return { data: [] }; })).data?.[0]?.values ?? [])
  .filter((v: any) => typeof v.value === 'number' && v.end_time).map((v: any) => ({ day: new Date(at(v.end_time) - 432e5).toISOString().slice(0, 10), value: v.value })); // each value is stamped at the end of its day
handle('ig-account', async () => {
  if (!account()) return;
  await ig.profile();
  if (!allowed(SCOPES.insights)) return;
  const now = Math.floor(Date.now() / 1000), day = 86_400, enough = (account()!.followers ?? 0) >= 100;
  try {
    const s: Stats = { at: Date.now(), from: dayIn(Date.now() - 28 * 864e5), to: dayIn(), now: await totals(now - 28 * day, now), before: await totals(now - 56 * day, now - 28 * day), reach: await series('reach', now - 28 * day, now), gained: enough ? await series('follower_count', now - 28 * day, now - day) : [], audience: {} };
    // Instagram gives no audience breakdown under 100 followers.
    if (enough) for (const by of AUDIENCE) {
      const d = (await api(`${me()}/insights`, { metric: 'follower_demographics_percentage', period: 'lifetime', metric_type: 'total_value', breakdown: by }).catch((e) => { if (giveUp(e)) throw e; return { data: [] }; })).data?.[0];
      const rows = (d?.total_value?.breakdowns?.[0]?.results ?? []).filter((x: any) => typeof x.value === 'number').map((x: any) => ({ name: String(x.dimension_values?.[0] ?? ''), value: x.value })).filter((x: any) => x.name);
      if (rows.length) s.audience[by] = by === 'age' ? rows.sort((a: any, b: any) => a.name.localeCompare(b.name)) : rows.sort((a: any, b: any) => b.value - a.value).slice(0, 8);
    }
    Object.assign(s, await deeper(now, enough));
    setSetting('ig_stats', JSON.stringify(s)); stamp('account'); note('account', '');
  } catch (e) { if (isDenied(e)) return deny(SCOPES.insights); note('account', plain(e)); throw e; }
}, 2);
// The finer cuts. Each one is asked for alone, so one refusal never costs her the others.
const quiet = async <T>(f: () => Promise<T>, none: T): Promise<T> => { try { return await f(); } catch (e) { if (giveUp(e)) throw e; return none; } };
const results = (r: any): any[] => (r.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? []).filter((x: any) => typeof x.value === 'number');
const pairs = (r: any): Split => results(r).map((x: any) => ({ name: String(x.dimension_values?.[0] ?? ''), value: x.value })).filter((x: any) => x.name && x.value > 0).sort((a: any, b: any) => b.value - a.value);
async function deeper(now: number, enough: boolean): Promise<Partial<Stats>> {
  const span = { period: 'day', metric_type: 'total_value', since: String(now - 28 * 86_400), until: String(now) }, cut = (metric: string, breakdown: string) => quiet(async () => pairs(await api(`${me()}/insights`, { metric, breakdown, ...span })), [] as Split);
  const by: NonNullable<Stats['by']> = { viewsFormat: await cut('views', 'media_product_type'), viewsWho: await cut('views', 'follow_type'), reachWho: await cut('reach', 'follow_type'), actsFormat: await cut('total_interactions', 'media_product_type'), actsWho: await cut('total_interactions', 'follow_type') };
  if (!by.viewsWho!.length) by.viewsWho = await cut('views', 'follower_type'); // Meta's page uses both names
  if (!enough) return { by };
  const f = await cut('follows_and_unfollows', 'follow_type'), group = async (metric: string, timeframe: string) => { const out: Stats['audience'] = {}; for (const b of AUDIENCE) { const r = await quiet(async () => pairs(await api(`${me()}/insights`, { metric, period: 'lifetime', metric_type: 'total_value', timeframe, breakdown: b })), [] as Split), sum = r.reduce((n, x) => n + x.value, 0); if (sum) out[b] = (b === 'age' ? r.sort((x, y) => x.name.localeCompare(y.name)) : r.slice(0, 8)).map((x) => ({ name: x.name, value: Math.round((x.value / sum) * 1000) / 10 })); } return out; };
  const people = await quiet(async () => results(await api(`${me()}/insights`, { metric: 'follower_demographics_percentage', period: 'lifetime', metric_type: 'total_value', breakdown: 'age,gender' })).map((x: any) => ({ age: String(x.dimension_values?.[0]), gender: String(x.dimension_values?.[1]), value: x.value })), []);
  return { by, moved: f.length ? { followed: f.find((x) => x.name === 'FOLLOWER')?.value ?? 0, left: f.find((x) => x.name === 'NON_FOLLOWER')?.value ?? 0 } : null, people, engaged: await group('engaged_audience_demographics', 'last_30_days'), reached: await group('reached_audience_demographics', 'this_month'), online: await quiet(() => onlineHours(now), null) };
}
/** Average followers online for each hour in India. Instagram numbers the hours from the start of its own day, which it stamps on every value. */
async function onlineHours(now: number) {
  const vals: any[] = (await api(`${me()}/insights`, { metric: 'online_followers', period: 'lifetime', since: String(now - 28 * 86_400), until: String(now) })).data?.[0]?.values ?? [], sum = Array(24).fill(0), n = Array(24).fill(0); let days = 0;
  for (const v of vals) { const e = Object.entries(v.value ?? {}).filter(([, x]) => typeof x === 'number'); if (e.length < 12 || !v.end_time) continue; days++; const start = at(v.end_time) - DAY; for (const [h, x] of e) { const here = Number(new Date(start + Number(h) * 36e5).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit' }).slice(0, 2)); sum[here] += x as number; n[here]++; } }
  return days >= 3 ? { hours: sum.map((x, i) => (n[i] ? Math.round(x / n[i]) : 0)), days } : null;
}

// Every day on its own row, so any number can be drawn over time. Instagram's day starts at midnight in California.
const DAILY = ['views', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'saves', 'shares', 'reposts', 'replies', 'profile_views', 'profile_links_taps', 'website_clicks'], KEEP_DAYS = 90;
const metaMidnight = (day: string) => { const guess = Date.parse(`${day}T00:00:00Z`), there = Date.parse(`${new Date(guess).toLocaleString('sv-SE', { timeZone: 'America/Los_Angeles' }).replace(' ', 'T')}Z`); return (guess + (guess - there)) / 1000; };
handle('ig-days', async (_job, progress) => {
  if (!account() || !allowed(SCOPES.insights) || resting()) return;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }), back = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) - n * DAY).toISOString().slice(0, 10), have = new Map(all('SELECT day, fetched FROM ig_daily').map((r) => [r.day, r.fetched]));
  const put = (day: string, m: Record<string, number>) => { const old = one<{ metrics: string }>('SELECT metrics FROM ig_daily WHERE day = ?', day); run('INSERT INTO ig_daily VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET metrics = excluded.metrics, fetched = excluded.fetched', day, JSON.stringify({ ...JSON.parse(old?.metrics ?? '{}'), ...m }), Date.now()); };
  let want = [...DAILY];
  // Numbers settle after two days, so the last three are looked up again.
  const days = Array.from({ length: KEEP_DAYS }, (_, i) => back(i + 1)).filter((d, i) => i < 3 || !have.has(d));
  for (const [i, day] of days.entries()) {
    const since = metaMidnight(day), read = async (list: string[]) => Object.fromEntries(((await api(`${me()}/insights`, { metric: list.join(','), period: 'day', metric_type: 'total_value', since: String(since), until: String(since + 86_399) })).data ?? []).filter((d: any) => typeof d.total_value?.value === 'number').map((d: any) => [d.name, d.total_value.value]));
    try { put(day, await read(want)); } catch (e) {
      if (giveUp(e)) throw e;
      const good: string[] = [], got = {}; for (const m of want) await read([m]).then((r) => { good.push(m); Object.assign(got, r); }).catch((x) => { if (giveUp(x)) throw x; });
      if (!good.length) break; want = good; put(day, got);
    }
    progress((i + 1) / (days.length + 1));
  }
  const now = Math.floor(Date.now() / 1000), known = new Set(all('SELECT day FROM ig_daily').map((r) => r.day));
  for (const [metric, name] of [['reach', 'reach'], ['viewers', 'viewers'], ['active_follower_count', 'followers'], ['follower_count', 'gained']] as const) for (let k = 0; k < (metric === 'follower_count' ? 1 : 3); k++) {
    const until = now - k * 30 * 86_400 - (metric === 'follower_count' ? 86_400 : 0);
    for (const v of await series(metric, until - (metric === 'follower_count' ? 28 : 30) * 86_400, until)) if (known.has(v.day)) put(v.day, { [name]: v.value });
  }
  run('DELETE FROM ig_daily WHERE day < ?', back(400)); stamp('days');
}, 2);
export const dailyRows = () => all('SELECT day, metrics FROM ig_daily ORDER BY day DESC LIMIT 90').reverse().map((r) => ({ day: r.day as string, ...(JSON.parse(r.metrics) as Record<string, number>) }));

// Stories vanish after a day, so their numbers are kept here.
const STORY = ['views', 'reach', 'replies', 'shares', 'total_interactions', 'profile_visits', 'follows', 'link_clicks'];
async function stories() {
  for (const s of (await api(`${me()}/stories`, { fields: 'id,media_type,permalink,timestamp,thumbnail_url,media_url' })).data ?? []) {
    const { media_url, thumbnail_url, ...keep } = s, m: Record<string, number> = {};
    run("INSERT INTO ig_stories VALUES (?, ?, '{}', ?) ON CONFLICT(id) DO NOTHING", s.id, JSON.stringify(keep), at(s.timestamp)); await ig.picture(thumbnail_url || (s.media_type !== 'VIDEO' ? media_url : ''), path.join(DATA, 'ig', `${String(s.id).replace(/\D/g, '')}.jpg`));
    if (!allowed(SCOPES.insights)) continue;
    // Under five viewers Instagram refuses with the same code it uses for a missing permission, so a refusal here only means "not yet".
    const take = (r: any) => { for (const d of r.data ?? []) { const v = d.values?.[0]?.value ?? d.total_value?.value; if (typeof v === 'number') m[d.name] = v; } }, soft = async (f: () => Promise<any>) => { try { take(await f()); return true; } catch (e) { if (e instanceof IgError && (e.code === 190 || e.unsure)) throw e; return false; } };
    if (!(await soft(() => api(`${s.id}/insights`, { metric: STORY.join(',') })))) for (const k of ['views', 'reach', 'replies']) if (!(await soft(() => api(`${s.id}/insights`, { metric: k })))) break;
    if (m.views) await soft(async () => { for (const x of results(await api(`${s.id}/insights`, { metric: 'navigation', breakdown: 'story_navigation_action_type' }))) m[String(x.dimension_values?.[0]).toLowerCase()] = x.value; return {}; });
    if (Object.keys(m).length) run('UPDATE ig_stories SET metrics = ? WHERE id = ?', JSON.stringify(m), s.id);
  }
}
export const storyRows = () => all('SELECT * FROM ig_stories ORDER BY at DESC LIMIT 60').map((r) => ({ id: r.id as string, at: r.at as number, url: JSON.parse(r.data).permalink ?? '', live: Date.now() - r.at < DAY, metrics: JSON.parse(r.metrics) as Record<string, number> }));

/** Plain sentences for the agents. Totals only, nothing about any one person. */
export function accountFacts(): string[] {
  const s = stats(), out: string[] = [], n = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-IN');
  if (!s) return out;
  const say: [Total, string][] = [['views', 'views across the account'], ['reach', 'accounts reached'], ['total_interactions', 'likes, comments, saves and shares together'], ['profile_views', 'profile visits']];
  for (const [k, name] of say) if (s.now[k] !== undefined) out.push(`Last 28 days: ${n(s.now[k])} ${name}${s.before[k] !== undefined ? `, against ${n(s.before[k])} in the 28 days before` : ''}.`);
  if (s.gained.length) out.push(`New followers over the last ${s.gained.length} days with data: ${n(s.gained.reduce((a, x) => a + x.value, 0))}.`);
  for (const [k, name] of [['age', 'age group'], ['city', 'city'], ['country', 'country']] as const) { const top = [...(s.audience[k] ?? [])].sort((a, b) => b.value - a.value)[0]; if (top) out.push(`Largest ${name} among followers: ${top.name}, ${n(top.value)} percent.`); }
  return out;
}

// Mentions: photo tags can be looked up. @mentions in captions and comments only arrive as notifications.
const saveMention = (id: string, kind: 'tag' | 'caption' | 'comment', mediaId: string, commentId: string, m: any) => run('INSERT INTO ig_mentions (id, kind, media_id, comment_id, data, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', id, kind, mediaId, commentId, JSON.stringify(m), at(m.timestamp));
async function tags() {
  for (const m of (await api(`${me()}/tags`, { fields: 'id,caption,media_type,permalink,timestamp,username', limit: '25' })).data ?? []) saveMention(`tag-${m.id}`, 'tag', m.id, '', m);
  note('mentions', '');
}
handle('ig-mention', async (job) => {
  const { mediaId, commentId } = job.payload;
  if (!account()) return;
  if (commentId) { const c = (await api(me(), { fields: `mentioned_comment.comment_id(${commentId}){id,text,timestamp,username,media{id,permalink}}` })).mentioned_comment; if (c) saveMention(`comment-${commentId}`, 'comment', mediaId, commentId, { ...c, caption: c.text, permalink: c.media?.permalink }); }
  else { const m = (await api(me(), { fields: `mentioned_media.media_id(${mediaId}){id,caption,permalink,timestamp,username}` })).mentioned_media; if (m) saveMention(`caption-${mediaId}`, 'caption', mediaId, '', m); }
});
export async function replyToMention(id: string, raw: unknown) {
  const m = one<{ kind: string; media_id: string; comment_id: string; replied: number }>('SELECT * FROM ig_mentions WHERE id = ?', id), message = words(raw, 2200);
  if (!m) throw new Problem(404, 'That mention is gone.');
  if (m.kind === 'tag') throw new Problem(409, 'Instagram doesn’t let apps comment on posts you’re only tagged in. Open it on Instagram.');
  if (m.replied) throw new Problem(409, 'You’ve already replied to this one.');
  await act(`mention ${id}`, 'reply', async () => { await api(`${me()}/mentions`, { media_id: m.media_id, ...(m.comment_id ? { comment_id: m.comment_id } : {}), message }, 'POST'); run('UPDATE ig_mentions SET replied = 1 WHERE id = ?', id); });
}

// Messages. They stay on this server and are never sent to the AI.
const saveMessage = (id: string, person: string, mine: boolean, text: string, when: number, kind = '', reaction = '') => run('INSERT INTO ig_messages (id, person, mine, text, at, kind, reaction) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET text = excluded.text, kind = excluded.kind, reaction = excluded.reaction', id, person, mine ? 1 : 0, text, when, kind, reaction);
/** Instagram names only some of what isn't text. Shared posts and reels usually arrive as "unsupported", with nothing else said. */
function kindOf(m: any): string {
  if (m.story?.mention) return 'mention';
  if (m.story?.reply_to) return 'story';
  const a = m.attachments?.data?.[0];
  if (a) return a.image_data ? 'photo' : a.video_data ? 'video' : 'file';
  if (m.shares?.data?.length) return 'share';
  return m.message ? '' : 'hidden';
}
const HOOK_KINDS: Record<string, string> = { image: 'photo', video: 'video', audio: 'audio', file: 'file', share: 'share', reel: 'share', ig_reel: 'share', story_mention: 'mention' };
async function messages() {
  for (const c of (await api(`${me()}/conversations`, { platform: 'instagram', fields: 'id,updated_time', limit: '20' })).data ?? []) {
    if (one('SELECT 1 FROM ig_threads WHERE conversation = ? AND updated = ?', c.id, String(c.updated_time))) continue;
    const list: any[] = (await api(c.id, { fields: 'messages.limit(20){id,created_time,from,to,message,attachments,shares,story,reactions,is_unsupported}' })).messages?.data ?? [], mine = (m: any) => m.from?.id === me() || m.from?.username === account()!.username;
    const other = list.map((m) => (mine(m) ? m.to?.data?.[0] : m.from)).find((x) => x?.id);
    if (!other) continue;
    for (const m of list) saveMessage(m.id, other.id, mine(m), m.message ?? '', at(m.created_time), kindOf(m), (m.reactions?.data ?? []).map((r: any) => r.reaction ?? '').join(''));
    run('INSERT INTO ig_threads VALUES (?, ?, ?, ?) ON CONFLICT(person) DO UPDATE SET username = excluded.username, conversation = excluded.conversation, updated = excluded.updated', other.id, other.username ?? '', c.id, String(c.updated_time));
  }
  note('messages', '');
}
const lastIn = (person: string) => one<{ at: number }>('SELECT MAX(at) AS at FROM ig_messages WHERE person = ? AND mine = 0', person)?.at ?? 0;
export async function sendMessage(person: string, raw: unknown) {
  const text = words(raw, 1000);
  if (!allowed(SCOPES.messages)) throw new Problem(409, 'Instagram hasn’t allowed this app to send messages.');
  if (Buffer.byteLength(text) > 1000) throw new Problem(400, 'That’s too long for Instagram. Try a shorter message.');
  if (Date.now() - lastIn(person) > DAY) throw new Problem(409, 'Instagram only lets apps answer within 24 hours of their last message. Reply in the Instagram app instead.');
  await act(`message ${person}`, 'message', async () => { const r = await api(`${me()}/messages`, { recipient: JSON.stringify({ id: person }), message: JSON.stringify({ text }) }, 'POST'); saveMessage(String(r.message_id ?? crypto.randomUUID()), person, true, text, Date.now()); });
}

// Notifications from Meta. Only ones signed with the app secret count.
export const verifyHook = (q: URLSearchParams) => { const want = Buffer.from(IG.hook), got = Buffer.from(q.get('hub.verify_token') ?? ''); return !!IG.hook && q.get('hub.mode') === 'subscribe' && want.length === got.length && crypto.timingSafeEqual(want, got) ? q.get('hub.challenge') ?? '' : null; };
export function hook(raw: Buffer, signature: string): boolean {
  const want = Buffer.from(`sha256=${crypto.createHmac('sha256', IG.secret).update(raw).digest('hex')}`), got = Buffer.from(signature);
  if (!IG.secret || want.length !== got.length || !crypto.timingSafeEqual(want, got)) return false;
  let body: any; try { body = JSON.parse(raw.toString('utf8')); } catch { return false; }
  for (const b of Array.isArray(body) ? body : [body]) for (const e of b?.object === 'instagram' ? b.entry ?? [] : []) {
    if (!account() || String(e.id) !== me()) continue;
    for (const c of e.changes ?? []) {
      const v = c.value ?? {}, media = v.media?.id ?? v.media_id;
      if (c.field === 'comments' && media && allowed(SCOPES.comments)) { if (one('SELECT 1 FROM ig_media WHERE id = ?', String(media))) once('ig-comments', String(media)); }
      if (c.field === 'mentions' && media && /^\d+$/.test(`${media}${v.comment_id ?? ''}`)) once('ig-mention', String(v.comment_id ?? media), { mediaId: String(media), commentId: v.comment_id ? String(v.comment_id) : '' });
    }
    for (const m of e.messaging ?? []) {
      const x = m.message, mine = !!x?.is_echo || m.sender?.id === me(), person = String((mine ? m.recipient?.id : m.sender?.id) ?? '');
      if (!x?.mid || !person) continue;
      if (x.is_deleted) { run('DELETE FROM ig_messages WHERE id = ?', x.mid); continue; }
      saveMessage(x.mid, person, mine, x.text ?? '', at(m.timestamp), x.reply_to?.story ? 'story' : x.attachments?.length ? HOOK_KINDS[x.attachments[0].type] ?? 'hidden' : x.text ? '' : 'hidden');
      run('INSERT INTO ig_threads (person) VALUES (?) ON CONFLICT(person) DO NOTHING', person);
    }
  }
  return true;
}
handle('ig-comments', async (job) => { if (account()) await ig.commentsOn(job.subject); });
handle('ig-subscribe', async () => {
  const fields = [...(allowed(SCOPES.comments) ? ['comments', 'mentions'] : []), ...(allowed(SCOPES.messages) ? ['messages'] : [])];
  if (!account() || !fields.length) return;
  try { await api(`${me()}/subscribed_apps`, { subscribed_fields: fields.join(',') }, 'POST'); stamp('hook'); note('hook', ''); } catch (e) { note('hook', plain(e)); throw e; }
}, 2);

// Regular checks
/** Tries one thing, and keeps Instagram's own reason if it says no. */
async function attempt(what: 'mentions' | 'messages', scope: string, f: () => Promise<void>) {
  if (!allowed(scope)) return;
  try { await f(); } catch (e) { if (e instanceof IgError && (e.code === 190 || e.unsure)) throw e; if (isDenied(e) && what === 'messages') deny(scope); note(what, plain(e)); }
  stamp(what);
}
handle('ig-watch', async () => {
  if (!account() || resting() || !getSetting('ig_imported')) return;
  const { fresh, talked } = await ig.newest();
  stamp('posts');
  if (allowed(SCOPES.comments) && stale('comments', 24 * 60)) { await ig.comments().catch((e) => { if (!(e instanceof Problem)) throw e; }); stamp('comments'); }
  else if (allowed(SCOPES.comments)) for (const id of talked) await ig.commentsOn(id).catch((e) => { if (!(e instanceof Problem)) throw e; });
  if (stale('mentions', 60)) await attempt('mentions', SCOPES.comments, tags);
  if (stale('messages', 5)) await attempt('messages', SCOPES.messages, messages);
  if (stale('stories', 60)) { await stories().catch((e) => { if (e instanceof IgError && (e.code === 190 || e.unsure)) throw e; }); stamp('stories'); }
  return { fresh: fresh.length };
}, 1);
/** Called every five minutes. */
export function check() {
  if (!account() || resting()) return;
  const done = Number(getSetting('ig_imported') ?? 0);
  // A signed-out token or a failing first import is tried again once an hour, not every five minutes.
  if (getSetting('ig_problem') || !done) { if (stale('tried', 60)) { stamp('tried'); once('ig-import', 'instagram'); } return; }
  if (Date.now() - done > 6 * 36e5) once('ig-import', 'instagram');
  if ((stale('account', 20 * 60) || !stats()?.by) && stale('asked', 60)) { stamp('asked'); once('ig-account', 'instagram'); }
  if (stale('days', 12 * 60) && stale('askedDays', 60)) { stamp('askedDays'); once('ig-days', 'instagram'); }
  once('ig-watch', 'instagram');
}
export function refresh() {
  if (!account()) throw new Problem(409, 'Connect Instagram first.');
  if (resting()) throw new Problem(429, 'Instagram has asked for a pause. Checks start again within an hour.');
  const t = times(); setSetting('ig_times', JSON.stringify({ ...t, mentions: 0, messages: 0 }));
  once('ig-account', 'instagram');
  return { job: once(getSetting('ig_imported') && !getSetting('ig_problem') ? 'ig-watch' : 'ig-import', 'instagram') };
}

export function overview() {
  const s = ig.status(), a = account();
  return { ...s, resting: resting(), hook: !!IG.hook && s.https, checked: times(), notes: notes(), stats: a ? stats() : null, daily: a ? dailyRows() : [], stories: a ? storyRows() : [], growth: a ? all<{ day: string; followers: number }>('SELECT * FROM ig_days ORDER BY day DESC LIMIT 90').reverse() : [],
    profile: a && { picture: fs.existsSync(path.join(DATA, 'ig', 'profile.jpg')), name: a.name ?? '', bio: a.bio ?? '', website: a.website ?? '', followers: a.followers, following: a.following ?? null, posts: a.posts ?? null } };
}
export const mentions = () => all('SELECT * FROM ig_mentions ORDER BY at DESC LIMIT 200').map((r) => { const m = JSON.parse(r.data); return { id: r.id, kind: r.kind, username: m.username ?? '', text: m.caption ?? '', url: m.permalink ?? '', at: r.at, replied: !!r.replied }; });
export const threads = () => all('SELECT * FROM ig_threads').map((t) => { const list = all('SELECT id, mine, text, at, kind, reaction FROM ig_messages WHERE person = ? ORDER BY at DESC LIMIT 60', t.person).reverse().map((m) => ({ ...m, mine: !!m.mine })), until = lastIn(t.person) + DAY; return { person: t.person, username: t.username, messages: list, until: until > Date.now() ? until : 0 }; }).filter((t) => t.messages.length).sort((a, b) => Number(b.messages.at(-1)!.at) - Number(a.messages.at(-1)!.at));
