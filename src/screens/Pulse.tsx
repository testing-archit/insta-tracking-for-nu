// Panels made from Instagram's own numbers. Home and the Instagram page arrange the same ones differently.
import { useState, type ReactNode } from 'react';
import { median, type Post } from '../../shared/results';
import { bestDay, bringsMost, overTime, whoWatches } from '../../shared/say';
import { CoveredText } from '../areas/fans';
import { useApp } from '../App';
import { useGet } from '../api';
import { Bars, brief, Clock, DayGrid, Delta, dm, hourName, n0, Path, PostMap, Pyramid, Ring, Spark, Trend, Versus, type Day, type Pin } from '../charts';
import { fromIso } from '../store';
import { Count } from '../areas/celebrate-motion';
import type { Ig } from './Insights';
import { Empty, count } from '../parts';

type Row = { name: string; value: number };
type Groups = Partial<Record<'age' | 'gender' | 'country' | 'city', Row[]>>;
export interface Story { id: string; at: number; url: string; live: boolean; metrics: Record<string, number> }
export interface Overview extends Ig {
  resting: boolean; hook: boolean; checked: Record<string, number>; notes: Record<string, string>; growth: { day: string; followers: number }[];
  daily: ({ day: string } & Record<string, any>)[]; stories: Story[];
  profile: { picture: boolean; name: string; bio: string; website: string; followers: number | null; following: number | null; posts: number | null } | null;
  stats: { at: number; from: string; to: string; now: Record<string, number>; before: Record<string, number>; reach: Day[]; gained: Day[]; audience: Groups; engaged?: Groups; reached?: Groups; people?: { age: string; gender: string; value: number }[]; by?: Partial<Record<'viewsFormat' | 'viewsWho' | 'reachWho' | 'actsFormat' | 'actsWho', Row[]>>; moved?: { followed: number; left: number } | null; online?: { hours: number[]; days: number } | null } | null;
}
export const useOverview = () => useGet<Overview>('/api/instagram/overview', () => 60_000);
export const Panel = ({ title, say, aside, children, span = 4, tone = '' }: { title?: ReactNode; /** What the chart shows, in a sentence. */ say?: string; aside?: ReactNode; children: ReactNode; span?: number; tone?: string }) => <section className={`panel s${span} ${tone}`}>{(title || aside) && <header><h2>{title}</h2>{aside}</header>}{say && <p className="reads">{say}</p>}{children}</section>;
const line = (o: Overview, key: string, days: number): Day[] => o.daily.filter((d) => typeof d[key] === 'number').slice(-days).map((d) => ({ day: d.day, value: d[key] }));
const picks = (posts: Post[]): Pin[] => posts.filter((p) => p.igMediaId && p.date).map((p) => ({ id: p.igMediaId, day: p.date, title: p.title, views: p.metrics.views }));
const Off = ({ children }: { children: ReactNode }) => <p className="missing">{children}</p>;

const LINES: [string, string][] = [['views', 'Views'], ['reach', 'Accounts reached'], ['total_interactions', 'Interactions'], ['profile_views', 'Profile visits'], ['followers', 'Followers']];
/** The big picture: pick a number, see it over time with the posts that moved it. */
export function Hero({ o, posts, more }: { o: Overview; posts: Post[]; more?: ReactNode }) {
  const [key, setKey] = useState('views'), [days, setDays] = useState(28), { go } = useApp(), s = o.stats, rows = line(o, key, days), name = LINES.find(([k]) => k === key)![1], has = (k: string) => (k === 'followers' ? o.profile?.followers != null : s?.now[k] !== undefined), f = line(o, 'followers', 29);
  const since = rows.at(-28)?.day ?? '', best = key === 'views' ? posts.filter((p) => p.igMediaId && p.date >= since && p.metrics.views).sort((a, b) => b.metrics.views! - a.metrics.views!)[0]?.title : undefined, reads = key === 'followers' ? overTime(name, f.at(-1)?.value, f[0]?.value) : overTime(name, s?.now[key], s?.before[key], best);
  return <section className="panel hero s8">
    {reads && <p className="reads">{reads}</p>}
    <div className="hero-tabs" role="tablist" aria-label="Number to show">{LINES.map(([k, n]) => !has(k) ? <button key={k} role="tab" aria-selected={false} disabled><span>{n}</span><em>Not available</em></button> : <button key={k} role="tab" aria-selected={k === key} onClick={() => setKey(k)}><span>{n}</span><b><Count>{k === 'followers' ? n0(o.profile!.followers!) : brief(s!.now[k])}</Count></b>{k === 'followers' ? <Delta now={f.at(-1)?.value} before={f[0]?.value} /> : <Delta now={s!.now[k]} before={s!.before[k]} />}</button>)}</div>
    {rows.length > 1 ? <Trend key={`${key}${days}`} rows={rows} name={name} pins={key === 'followers' ? [] : picks(posts)} height={264} onPin={(p) => go(`instagram/posts/${p.id}`)} /> : <Off>{key === 'followers' ? 'Instagram hasn’t sent daily follower counts yet.' : 'The daily numbers are still coming in. This takes a few minutes the first time.'}</Off>}
    <footer><span>{key === 'followers' ? <>Total followers each day. <a href="#/insights/followers">See it with your notes</a></> : `${name} each day. The pictures are your posts, on the day they went up.`}</span><div className="seg" role="group" aria-label="How far back">{[28, 90].map((d) => <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</button>)}</div>{more}</footer></section>;
}
const WHO: Record<string, [string, number]> = { NON_FOLLOWER: ['New people', 2], FOLLOWER: ['Followers', 1], UNKNOWN: ['Not known', 5] }, FORMAT: Record<string, [string, number]> = { REEL: ['Reels', 1], REELS: ['Reels', 1], POST: ['Photos', 2], FEED: ['Photos', 2], CAROUSEL_CONTAINER: ['Carousels', 4], STORY: ['Stories', 3], AD: ['Ads', 5], IGTV: ['Videos', 5], LIVE: ['Live', 5] };
const parts = (rows: Row[] | undefined, names: Record<string, [string, number]>) => (rows ?? []).map((r) => ({ name: names[r.name]?.[0] ?? r.name, value: r.value, tone: names[r.name]?.[1] ?? 5 }));
const share = (rows: Row[] | undefined, name: string) => { const t = (rows ?? []).reduce((n, r) => n + r.value, 0); return t ? Math.round(((rows!.find((r) => r.name === name)?.value ?? 0) / t) * 100) : 0; };
export function Watchers({ o, span = 4 }: { o: Overview; span?: number }) { const v = o.stats?.by?.viewsWho; return <Panel title="Who’s watching" say={whoWatches(v ?? [])} span={span}>{v?.length ? <Ring parts={parts(v, WHO)} big={`${share(v, 'NON_FOLLOWER')}%`} small="new people" /> : <Off>Instagram hasn’t split views by followers yet.</Off>}</Panel>; }
export function Formats({ o, span = 4 }: { o: Overview; span?: number }) { const v = o.stats?.by?.viewsFormat, lead = parts(v, FORMAT)[0]; return <Panel title="Where views come from" say={bringsMost(v ?? [], (x) => FORMAT[x]?.[0] ?? x)} span={span}>{v?.length ? <Ring parts={parts(v, FORMAT)} big={`${share(v, v[0].name)}%`} small={lead.name.toLowerCase()} /> : <Off>Instagram hasn’t split views by format yet.</Off>}</Panel>; }
export function Moved({ o, span = 4 }: { o: Overview; span?: number }) {
  const m = o.stats?.moved, net = m ? m.followed - m.left : 0, top = m ? Math.max(m.followed, m.left, 1) : 1;
  return <Panel title="Followers in and out" span={span}>{m ? <><p className="net"><b>{net > 0 ? '+' : net < 0 ? '−' : ''}{n0(Math.abs(net))}</b><span>{net === 0 ? 'no change' : net > 0 ? 'more than you started with' : 'fewer than you started with'}, last 28 days</span></p><ul className="inout"><li><span>Followed you</span><i><u style={{ width: `${(m.followed / top) * 100}%`, background: 'var(--c1)' }} /></i><b>{n0(m.followed)}</b></li><li><span>Left</span><i><u style={{ width: `${(m.left / top) * 100}%`, background: 'var(--c3)' }} /></i><b>{n0(m.left)}</b></li></ul></> : <Off>Instagram shares this once an account has 100 followers.</Off>}</Panel>;
}
export function Online({ o, span = 4 }: { o: Overview; span?: number }) { const on = o.stats?.online; if (!on) return <Panel title="When followers are online" span={span}><Off>Instagram hasn’t sent this yet.</Off></Panel>; const best = [...on.hours.keys()].sort((a, b) => on.hours[b] - on.hours[a]).slice(0, 3).sort((a, b) => a - b); return <Panel title="When followers are online" span={span}><Clock hours={on.hours} /><p className="under-chart">Most are around at {best.map(hourName).join(', ').replace(/, ([^,]*)$/, ' and $1')}. India time, averaged over {on.days} days.</p></Panel>; }
export function Funnel({ o, span = 8 }: { o: Overview; span?: number }) {
  const n = o.stats?.now, followed = o.stats?.moved?.followed; if (!n?.views || !n.reach) return null;
  const per = (a: number, b: number) => { const x = (a / b) * 100; return x >= 1 ? `${Math.round(x)} in 100` : `${Math.max(1, Math.round(x * 10))} in 1,000`; };
  const steps = [{ name: 'Views', value: n.views, note: `${(n.views / n.reach).toFixed(1)} views for each person` }, { name: 'Accounts reached', value: n.reach, note: 'saw at least one post' }, ...(n.profile_views !== undefined ? [{ name: 'Profile visits', value: n.profile_views, note: `${per(n.profile_views, n.reach)} reached` }] : []), ...(n.accounts_engaged !== undefined ? [{ name: 'Reacted', value: n.accounts_engaged, note: `${per(n.accounts_engaged, n.reach)} liked, commented, saved or shared` }] : []), ...(followed !== undefined ? [{ name: 'Followed', value: followed, note: `${per(followed, n.reach)} reached` }] : [])];
  return <Panel title="From seeing you to following you" span={span}><Path steps={steps} /></Panel>;
}
const country = (c: string) => { try { return new Intl.DisplayNames('en', { type: 'region' }).of(c) ?? c; } catch { return c; } };
export function Ages({ o, span = 4 }: { o: Overview; span?: number }) {
  const p = o.stats?.people ?? [], ages = [...new Set(p.map((x) => x.age))].sort(), of = (a: string, g: string) => p.find((x) => x.age === a && x.gender === g)?.value ?? 0, rows = ages.map((age) => ({ age, women: of(age, 'F'), men: of(age, 'M') }));
  return <Panel title="Followers by age and gender" span={span}>{rows.length ? <Pyramid rows={rows} /> : <Off>Instagram hasn’t sent this yet.</Off>}</Panel>;
}
export function Places({ o, by, title, span = 4 }: { o: Overview; by: 'city' | 'country' | 'age' | 'gender'; title: string; span?: number }) {
  const s = o.stats, other = s?.engaged?.[by]?.length ? s.engaged[by] : s?.reached?.[by], label = s?.engaged?.[by]?.length ? 'People who react' : 'People you reach', name = (x: string) => (by === 'country' ? country(x) : by === 'gender' ? ({ F: 'Women', M: 'Men', U: 'Not given' })[x] ?? x : x.split(',')[0]), mine = s?.audience[by] ?? [];
  return <Panel title={title} span={span}>{!mine.length ? <Off>Instagram hasn’t sent this yet.</Off> : other?.length ? <Versus a="Your followers" b={label} rows={mine.slice(0, 6).map((r) => ({ name: name(r.name), a: r.value, b: other.find((x) => x.name === r.name)?.value ?? 0 }))} /> : <Bars rows={mine.slice(0, 6).map((r) => ({ name: name(r.name), value: r.value }))} format={(n) => `${Math.round(n)}%`} />}</Panel>;
}
export function Season({ o, posts, span = 8 }: { o: Overview; posts: Post[]; span?: number }) { const rows = line(o, 'views', 90); return rows.length > 20 ? <Panel title="Every day, last three months" aside={<ul className="key"><li><i className="shade" />More views</li><li><i className="posted-dot" />You posted</li></ul>} span={span}><DayGrid rows={rows} pins={picks(posts)} /></Panel> : null; }
export function Small({ o }: { o: Overview }) {
  const s = o.stats; if (!s) return null;
  const items = ([['likes', 'Likes'], ['comments', 'Comments'], ['saves', 'Saves'], ['shares', 'Shares'], ['accounts_engaged', 'People who reacted'], ['reposts', 'Reposts']] as const).flatMap(([k, name]) => { const rows = line(o, k, 28), v = s.now[k] ?? (rows.length ? rows.reduce((n, r) => n + r.value, 0) : undefined); return [{ k, name, v, rows, before: s.before[k] }]; });
  return <ul className="kpis">{items.map((x) => <li key={x.k}><span>{x.name}</span>{x.v === undefined ? <em>Not available</em> : <b>{n0(x.v)}</b>}<Delta now={x.v} before={x.before} />{x.rows.length > 5 && <Spark rows={x.rows.map((r) => r.value)} />}</li>)}</ul>;
}
export function Latest({ posts, span = 12, n = 8 }: { posts: Post[]; span?: number; n?: number }) {
  const { go } = useApp(), list = posts.filter((p) => p.igMediaId && p.date).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)), usual = median(list.slice(0, 40).flatMap((p) => p.metrics.views ?? [])), top = Math.max(1, ...list.slice(0, n).map((p) => p.metrics.views ?? 0));
  return <Panel title="Latest posts" aside={<a className="more-link" href="#/instagram/posts">All posts</a>} span={span}><ul className="shelf">{list.slice(0, n).map((p) => { const v = p.metrics.views, t = v && usual ? v / usual : 0; return <li key={p.key}><button type="button" onClick={() => go(`instagram/posts/${p.igMediaId}`)}><span className="pic"><img src={`/api/instagram/thumb/${p.igMediaId}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />{t > 0 && <em className={t >= 1.3 ? 'up' : t < 0.7 ? 'down' : ''}>{t >= 9.95 ? Math.round(t) : t.toFixed(1)}×</em>}</span><b>{v === undefined ? 'No views yet' : brief(v)}</b><i><u style={{ width: `${((v ?? 0) / top) * 100}%` }} /></i><small>{p.title}</small></button></li>; })}</ul>{usual > 0 && <p className="under-chart">× compares each post with your middle post, {n0(usual)} views.</p>}</Panel>;
}
export function Library({ posts, span = 8 }: { posts: Post[]; span?: number }) {
  const { go } = useApp(), dots = posts.filter((p) => p.igMediaId && (p.metrics.reach ?? 0) > 0).map((p) => ({ id: p.igMediaId, title: p.title, x: p.metrics.reach!, y: (((p.metrics.likes ?? 0) + (p.metrics.comments ?? 0) + (p.metrics.saves ?? 0) + (p.metrics.shares ?? 0)) / p.metrics.reach!) * 100, views: p.metrics.views ?? 0 })); if (dots.length < 8) return null;
  const midX = median(dots.map((d) => d.x)), midY = median(dots.map((d) => d.y)), gems = dots.filter((d) => d.x < midX && d.y >= midY).length;
  return <Panel title="All your posts, by reach and reaction" say={gems ? `${count(gems, 'post')} did well with a small crowd. Good ones to remake.` : undefined} span={span}><PostMap dots={dots} midX={midX} midY={midY} onOpen={(id) => go(`instagram/posts/${id}`)} /><p className="under-chart">Left to right: how many people saw it, each step about three times the last. Up: how many of them reacted. Those are at the top left.</p></Panel>;
}
export function Hold({ posts, span = 4 }: { posts: Post[]; span?: number }) {
  const { go } = useApp(), list = posts.filter((p) => p.igMediaId && typeof p.skipRate === 'number').sort((a, b) => b.date.localeCompare(a.date)), all = median(list.map((p) => 100 - p.skipRate!));
  return list.length < 3 ? null : <Panel title="Stayed past three seconds" say={`About ${Math.round(all / 10)} in 10 people stay past the start.`} aside={<span className="aside">Usually {Math.round(all)}%</span>} span={span}><Bars max={100} tone={4} format={(n) => `${Math.round(n)}%`} rows={list.slice(0, 7).map((p) => ({ key: p.key, name: p.title, note: `${dm(p.date)}${p.metrics.avgWatch ? `, watched ${p.metrics.avgWatch.toFixed(1)} s on average` : ''}`, value: 100 - p.skipRate!, img: `/api/instagram/thumb/${p.igMediaId}`, onOpen: () => go(`instagram/posts/${p.igMediaId}`) }))} /></Panel>;
}
export function Stories({ o, span = 12 }: { o: Overview; span?: number }) {
  if (!o.stories.length) return null;
  return <Panel title="Stories" aside={<span className="aside">Kept here after they expire</span>} span={span}><ul className="shelf">{o.stories.slice(0, 10).map((s) => <li key={s.id}><a href={s.live && s.url ? s.url : undefined} target="_blank" rel="noreferrer"><span className="pic tall"><img src={`/api/instagram/thumb/${s.id}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />{s.live && <em className="up">Live</em>}</span><b>{s.metrics.views === undefined ? 'Under 5 views' : `${brief(s.metrics.views)} views`}</b><small>{[s.metrics.replies && `${s.metrics.replies} replies`, s.metrics.tap_exit && `${s.metrics.tap_exit} left`, fromIso(new Date(s.at).toLocaleDateString('en-CA')).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })].filter(Boolean).join(', ')}</small></a></li>)}</ul></Panel>;
}

interface Waiting { id: string; mediaId?: string; text: string; username: string; at: string; replied: boolean; hidden: boolean }
export function Answer() {
  const list = (useGet<Waiting[]>('/api/comments', () => 120_000).data ?? []).filter((c) => !c.replied && !c.hidden);
  return <div className="answer"><header><h2>Comments to answer</h2>{list.length > 0 && <a className="more-link" href="#/instagram/comments">All {list.length}</a>}</header>{list.length ? <ul>{list.slice(0, 5).map((c) => <li key={c.id}><a href="#/instagram/comments"><img src={`/api/instagram/thumb/${c.mediaId}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /><span><b><CoveredText c={c} /></b><small>{c.username ? `@${c.username}` : 'Someone'}</small></span></a></li>)}</ul> : <Empty>You’re all caught up.</Empty>}</div>;
}
/** The figures a brand asks for first. */
export function offerRows(o: Overview, posts: Post[]): [string, string][] {
  const s = o.stats; if (!s) return [];
  const reels = posts.filter((p) => p.igMediaId && p.format === 'Reel' && p.metrics.views !== undefined).slice(0, 20), views = median(reels.map((p) => p.metrics.views!)), reacts = posts.filter((p) => p.igMediaId && (p.metrics.reach ?? 0) > 0).slice(0, 20).map((p) => (((p.metrics.likes ?? 0) + (p.metrics.comments ?? 0) + (p.metrics.saves ?? 0) + (p.metrics.shares ?? 0)) / p.metrics.reach!) * 100), best = Math.max(0, ...posts.map((p) => p.metrics.views ?? 0)), age = [...(s.audience.age ?? [])].sort((a, b) => b.value - a.value)[0], city = s.audience.city?.[0], india = s.audience.country?.find((c) => c.name === 'IN');
  const rows: [string, string][] = [...(o.profile?.followers != null ? [['Followers', n0(o.profile.followers)] as [string, string]] : []), ...(s.now.reach ? [['Accounts reached in 28 days', n0(s.now.reach)] as [string, string]] : []), ...(views ? [[`Middle of your last ${reels.length} reels`, `${n0(views)} views`] as [string, string]] : []), ...(best ? [['Best post', `${n0(best)} views`] as [string, string]] : []), ...(reacts.length ? [['People reached who react', `${median(reacts).toFixed(1)}%`] as [string, string]] : []), ...(age ? [['Biggest age group', `${age.name}, ${Math.round(age.value)}%`] as [string, string]] : []), ...(city ? [['Top city', city.name.split(',')[0]] as [string, string]] : []), ...(india ? [['Followers in India', `${Math.round(india.value)}%`] as [string, string]] : [])];
  return rows;
}
export function Offer({ o, posts, onCopy }: { o: Overview; posts: Post[]; onCopy: (text: string) => void }) {
  const rows = offerRows(o, posts); if (!rows.length) return null;
  return <Panel title="Your numbers, for a brand" aside={<button className="btn small" onClick={() => onCopy(rows.map(([a, b]) => `${a}: ${b}`).join('\n'))}>Copy them</button>} span={12}><dl className="offer">{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></Panel>;
}

export function Weekdays({ posts, span = 4 }: { posts: Post[]; span?: number }) {
  const { names, rows } = { names: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], rows: posts.filter((p) => p.igMediaId && p.date && p.metrics.views !== undefined) }, by = names.map((name, i) => { const v = rows.filter((p) => (fromIso(p.date).getDay() + 6) % 7 === i).map((p) => p.metrics.views!); return { name, value: median(v), note: `${count(v.length, 'post')}`, n: v.length }; });
  return rows.length < 7 ? null : <Panel title="Views by weekday" say={bestDay(by)} aside={<span className="aside">Middle post</span>} span={span}><Bars rows={by} tone={5} /></Panel>;
}
