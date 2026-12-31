// Learning what works: shares, watching, comparing posts, the first day, songs, followers and creators she looks up to.
import { useState, type ReactNode } from 'react';
import { SANG } from '../../shared/areas/learning';
import { around, at, bunch, enrich, followerDays, lengthName, LENGTHS, MEASURES, rateNow, type recap, recapDue, settled, shareRate, usualPace, watchShare, type Bunch, type Measure, type Point, type Rich } from '../../shared/areas/learning-sums';
import { ENOUGH, median, type Post } from '../../shared/results';
import { Head, useApp } from '../App';
import { useGet } from '../api';
import { Bars, brief, Delta, dm, n0, Spark, Stats } from '../charts';
import { useResults } from '../screens/Insights';
import { Panel, useOverview } from '../screens/Pulse';
import { Shelf, useShelf, Editor } from '../shelf';
import { fromIso, newId, save, savePrefs, today, useAll, useItem, usePrefs, when } from '../store';
import { Choice, Field, Select, Sheet, Switch, Tabs } from '../ui';
import { NoteChart, PaceChart, type Flag } from './learning-charts';
import type { Card } from './learning-recap';

/** Pages anyone can open without signing in, by address. */
export const open: Record<string, () => ReactNode> = {};

const GROUPS: [string, [string, string][]][] = [
  ['Results', [['results', 'All posts'], ['side', 'Side by side'], ['remake', 'Worth remaking']]],
  ['What works', [['songs', 'Songs and moods'], ['length', 'Length and watching']]],
  ['Timing', [['pace', 'First 24 hours'], ['times', 'Best times']]],
  ['Followers', [['followers', 'Chart and notes'], ['collabs', 'Collabs'], ['goal', 'Goal']]],
  ['In review', [['review', 'Month and year'], ['memo', 'Weekly memo']]],
  ['Experiments', [['experiments', 'Experiments']]],
  ['Creators', [['creators', 'Creators']]],
];
export function insightTabs(at: string) {
  const mine = GROUPS.find(([, xs]) => xs.some(([k]) => k === at)) ?? GROUPS[0];
  return <><Tabs base="insights" at={mine[1][0][0]} items={GROUPS.map(([name, xs]) => [xs[0][0], name])} />{mine[1].length > 1 && <nav className="subtabs" aria-label={mine[0]}>{mine[1].map(([k, n]) => <a key={k} href={`#/insights/${k}`} aria-current={at === k ? 'page' : undefined}>{n}</a>)}</nav>}</>;
}
const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-IN'), thumb = (p: Post) => (p.igMediaId ? `/api/instagram/thumb/${p.igMediaId}` : undefined), hide = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.display = 'none'; };
const show: Record<Measure, (n: number) => string> = { views: brief, shareRate: num, saveRate: num, watchShare: (n) => `${Math.round(n)}%` };
export function useRich() {
  const r = useResults(), projects = useAll('project'), tags = useAll('posttag'), songs = useAll('song'), collabs = useAll('collab');
  return { ...r, posts: enrich(r.posts, { projects, tags, songs, collabs }) };
}
/** The length of a post, from its file, its project or what she typed. */
export function withLength() { const rich = useRich().posts, by = new Map(rich.map((p) => [p.key, p.lengthSec])); return (p: Post) => by.get(p.key) ?? p.lengthSec; }
const SampleNote = ({ on }: { on: boolean }) => (on ? <p className="lead"><b>Sample numbers.</b> These posts are made up to show how this works.</p> : null);

/** Song, mood, singing and collab for one post. Kept on its project when it has one. */
export function MarkFields({ p }: { p: Post }) {
  const project = useItem('project', p.projectId || undefined), tagId = `tag-${p.igMediaId}`, tag = useItem('posttag', tagId), songs = useAll('song'), collabs = useAll('collab'), now = project ?? tag, set = (x: object) => (project ? save('project', project.id, x) : save('posttag', tagId, x)), collab = project ? collabs.find((c) => c.projectId === project.id)?.id ?? '' : tag?.collabId ?? '';
  if (!project && !p.igMediaId) return null;
  const pick = (id: string) => { if (!project) return set({ collabId: id }); if (collab) save('collab', collab, { projectId: '' }); if (id) save('collab', id, { projectId: project.id }); };
  return <><div className="pair"><Select label="Song in it" value={now?.songId ?? ''} onChange={(songId) => set({ songId })} options={[['', 'None'], ...songs.map((s): [string, string] => [s.id, s.title || 'Untitled'])]} /><Field label="Mood" value={now?.mood ?? ''} onChange={(mood) => set({ mood })} placeholder="Rainy, funny" /></div>
    <Choice label="How you sang" value={now?.sang ?? ''} options={[...SANG]} onChange={(sang) => set({ sang })} />
    <div className="pair">{p.format === 'Reel' && <Field label="Length in seconds" inputMode="numeric" value={now?.lengthSec ?? ''} onChange={(v) => set({ lengthSec: v.replace(/[^\d.]/g, '').slice(0, 6) })} />}<Select label="Collab" value={collab} onChange={pick} options={[['', 'None'], ...collabs.map((c): [string, string] => [c.id, c.name || c.handle || 'Unnamed'])]} /></div></>;
}
const Mark = ({ p, onClose }: { p: Post; onClose: () => void }) => <Sheet label="Label this post" onClose={onClose}><p className="lead">{p.title}</p><MarkFields p={p} /></Sheet>;
function ToLabel({ posts, title, note }: { posts: Rich[]; title: string; note: string }) {
  const [on, setOn] = useState<Rich | null>(null);
  return <>{posts.length > 0 && <Panel title={title} aside={<span className="aside">{posts.length} left</span>} span={12}><ul className="to-label">{posts.slice(0, 8).map((p) => <li key={p.key}><button type="button" onClick={() => setOn(p)}>{thumb(p) && <img src={thumb(p)} alt="" loading="lazy" onError={hide} />}<span><b>{p.title}</b><small>{dm(p.date)}, {p.metrics.views === undefined ? 'no views yet' : `${brief(p.metrics.views)} views`}</small></span></button></li>)}</ul><p className="under-chart">{note}</p></Panel>}{on && <Mark p={on} onClose={() => setOn(null)} />}</>;
}

/** Shares for every thousand views, the number that says people passed it on. */
export function SharePanel({ posts }: { posts: Post[] }) {
  const { go } = useApp(), r = rateNow(posts, today()); if (r.now === undefined) return null;
  const best = [...r.list].sort((a, b) => shareRate(b)! - shareRate(a)!).slice(0, 6);
  return <Panel title="Shares per 1,000 views" aside={<span className="aside">Best six</span>} span={4}><p className="net"><b>{num(r.now)}</b><span>middle of your last {r.n} posts{r.before !== undefined ? `, against ${num(r.before)} for the ${Math.min(20, r.list.length - 20)} before` : ''}</span></p><Bars tone={1} format={num} rows={best.map((p) => ({ key: p.key, name: p.title, note: `${n0(p.metrics.shares!)} shares`, value: shareRate(p)!, img: thumb(p), onOpen: p.igMediaId ? () => go(`instagram/posts/${p.igMediaId}`) : undefined }))} /><p className="under-chart">Instagram’s head has named shares, watch time and likes as the signals that matter most. Posts under three days old wait their turn.</p></Panel>;
}
export function RecapNotice({ posts }: { posts: Post[] }) {
  const due = recapDue(today()); if (!due || !posts.some((p) => p.date.startsWith(due.key))) return null;
  return <section className="notice recap-notice"><p>{due.name} is ready to look back on.<small>Your numbers and best posts, as pictures to save.</small></p><a className="btn solid" href={`#/insights/review/${due.key}`}>See it</a></section>;
}

// Side by side
const TONE = [1, 2, 4];
function Side({ tabs, at: asked = '' }: { tabs: ReactNode; at?: string }) {
  const r = useRich(), { go } = useApp(), able = r.posts.filter((p) => p.format !== 'Story' && Object.keys(p.metrics).length > 0), want = asked.split(',').filter(Boolean), chosen = want.flatMap((k) => able.find((p) => p.key === k) ?? []).slice(0, 3), picks = chosen.length ? chosen : able.slice(0, 3);
  const set = (i: number, key: string) => { const next = picks.map((p) => p.key); if (key) next[i] = key; else next.splice(i, 1); go(`insights/side/${[...new Set(next)].join(',')}`); };
  const rows: [string, (p: Rich) => number | undefined, (n: number) => string][] = [['Views', (p) => p.metrics.views, n0], ['Reach', (p) => p.metrics.reach, n0], ['Shares per 1,000 views', shareRate, num], ['Shares', (p) => p.metrics.shares, n0], ['Saves', (p) => p.metrics.saves, n0], ['Likes', (p) => p.metrics.likes, n0], ['Comments', (p) => p.metrics.comments, n0], ['Seconds watched on average', (p) => p.metrics.avgWatch, (n) => `${num(n)} s`], ['Share of the reel watched', watchShare, (n) => `${Math.round(n)}%`], ['Stayed past three seconds', (p) => (p.skipRate === undefined ? undefined : 100 - p.skipRate), (n) => `${Math.round(n)}%`], ['Follows', (p) => p.metrics.follows, n0]];
  const shown = rows.filter(([, f]) => picks.some((p) => f(p) !== undefined)), opts = (i: number): [string, string][] => able.filter((p) => p.key === picks[i]?.key || !picks.some((x) => x.key === p.key)).map((p) => [p.key, `${p.title.slice(0, 46)}, ${dm(p.date)}`]), days = (p: Post) => Math.max(0, Math.round((fromIso(today()).getTime() - fromIso(p.date).getTime()) / 864e5));
  return <><Head>Two or three posts, number by number.</Head>{tabs}<SampleNote on={r.sample} />{able.length < 2 ? <p className="empty">This needs two posts with numbers.</p> : <>
    <div className={`versus-cards n${Math.max(2, picks.length)}`}>{picks.map((p, i) => <section key={p.key} style={{ '--tone': `var(--c${TONE[i]})` } as React.CSSProperties}><Select label={`Post ${'ABC'[i]}`} value={p.key} onChange={(k) => set(i, k)} options={[...opts(i), ...(picks.length > 2 ? [['', 'Remove this one'] as [string, string]] : [])]} /><div>{thumb(p) && <img src={thumb(p)} alt="" onError={hide} />}<ul>{[p.format, p.lengthSec ? `${Math.round(p.lengthSec)} seconds` : '', p.song, p.moods.join(', '), p.sang, p.hookType && `Opens: ${p.hookType.toLowerCase()}`, `${dm(p.date)}${p.time ? `, ${p.time}` : ''}`].filter(Boolean).map((x) => <li key={x}>{x}</li>)}</ul></div></section>)}{picks.length < 3 && <section className="add-third"><Select label="Post C" value="" onChange={(k) => k && set(picks.length, k)} options={[['', 'Add a third post'], ...able.filter((p) => !picks.includes(p)).map((p): [string, string] => [p.key, `${p.title.slice(0, 46)}, ${dm(p.date)}`])]} /></section>}</div>
    <section className="panel"><ul className="side-rows">{shown.map(([name, f, say]) => { const v = picks.map(f), top = Math.max(1e-9, ...v.map((x) => x ?? 0)); return <li key={name}><h3>{name}</h3><ul>{v.map((x, i) => <li key={picks[i].key} className={x === undefined ? 'none' : x === top && v.filter((y) => y === top).length === 1 ? 'best' : ''}><span>{'ABC'[i]}</span><i>{x !== undefined && <u style={{ width: `${Math.max(1, (x / top) * 100)}%`, background: `var(--c${TONE[i]})` }} />}</i><b>{x === undefined ? 'Not available' : say(x)}</b></li>)}</ul></li>; })}</ul>
      {new Set(picks.map((p) => days(p) >= 7)).size > 1 && <p className="under-chart">The newer one is still collecting views, so its totals will grow. Rates such as shares per 1,000 views are fairer to compare.</p>}</section></>}</>;
}

// Songs, moods, singing and length
function BunchPanel({ title, b, m, empty, span = 4 }: { title: string; b: { rows: Bunch[]; usual: number; left: number }; m: Measure; empty: string; span?: number }) {
  const top = Math.max(1e-9, ...b.rows.map((r) => r.value));
  return <Panel title={title} aside={b.rows.length > 0 && <span className="aside">Middle post {show[m](b.usual)}</span>} span={span}>{b.rows.length ? <ul className="bunches">{b.rows.slice(0, 9).map((r) => <li key={r.name} className={r.enough ? '' : 'few'}><span>{r.name}<small>{r.n} {r.n === 1 ? 'post' : 'posts'}{r.enough ? r.times !== null && `, ${num(r.times)}× your middle post` : ', too few to judge'}</small></span><b>{show[m](r.value)}</b><i><u style={{ width: `${Math.max(1, (r.value / top) * 100)}%` }} />{b.usual > 0 && <s style={{ left: `${Math.min(100, (b.usual / top) * 100)}%` }} />}</i></li>)}</ul> : <p className="missing">{empty}</p>}{b.rows.length > 0 && b.left > 0 && <p className="under-chart">{b.left} {b.left === 1 ? 'post isn’t' : 'posts aren’t'} labelled.</p>}</Panel>;
}
const Pick = ({ value, onChange, options }: { value: Measure; onChange: (m: Measure) => void; options: Measure[] }) => <div className="filters" role="group" aria-label="Number to compare">{options.map((k) => <button key={k} aria-pressed={k === value} onClick={() => onChange(k)}>{MEASURES[k]}</button>)}</div>;
const finding = (rows: Bunch[], m: Measure, what: string) => { const ok = rows.filter((r) => r.enough); return ok.length > 1 && ok[0].value === ok[1].value ? `${ok[0].name} and ${ok[1].name.toLowerCase()} are level so far, both at ${show[m](ok[0].value)}.` : ok.length > 1 ? `${ok[0].name} has the highest middle value so far: ${show[m](ok[0].value)}, against ${show[m](ok[1].value)} for ${ok[1].name.toLowerCase()}. A clue, not proof.` : `Not enough to compare ${what} yet. A group needs at least ${ENOUGH} posts.`; };
function Songs({ tabs }: { tabs: ReactNode }) {
  const r = useRich(), [m, setM] = useState<Measure>('views'), ps = settled(r.posts, today()), song = bunch(ps, (p) => [p.song], m), mood = bunch(ps, (p) => p.moods, m), sang = bunch(ps, (p) => [p.sang], m), left = ps.filter((p) => !p.song && !p.sang), [fix, setFix] = useState('');
  return <><Head>What you sang, how, and what it brought.</Head>{tabs}<SampleNote on={r.sample} />{!ps.length ? <p className="empty">This fills in once posts are three days old and have numbers.</p> : <><Pick value={m} onChange={setM} options={['views', 'shareRate', 'saveRate']} /><p className="finding">{finding(mood.rows.length ? mood.rows : sang.rows, m, 'moods')}</p>
    <div className="bento"><BunchPanel title="By song" b={song} m={m} empty="Pick the song in a post and it shows up here." /><BunchPanel title="By mood" b={mood} m={m} empty="Give a post or its song a mood first." /><BunchPanel title="By how you sang" b={sang} m={m} empty="Label a few posts below to see this." /><ToLabel posts={left} title="Posts to label" note="A song, a mood and how you sang. Moods come from the song unless you write one here." /></div>{!r.sample && <div className="filters-one"><Select label="Change a post’s labels" value="" onChange={setFix} options={[['', 'Pick a post'], ...r.posts.filter((p) => p.format !== 'Story').map((p): [string, string] => [p.key, `${p.title.slice(0, 60)}, ${dm(p.date)}`])]} /></div>}{r.posts.filter((p) => p.key === fix).map((p) => <Mark key={p.key} p={p} onClose={() => setFix('')} />)}<p className="foot">The line on each bar is your middle post. Posts under three days old are left out.</p></>}</>;
}
function Lengths({ tabs }: { tabs: ReactNode }) {
  const r = useRich(), { go } = useApp(), [m, setM] = useState<Measure>('views'), reels = settled(r.posts, today()).filter((p) => p.format === 'Reel'), by = bunch(reels, (p) => [lengthName(p.lengthSec)], m), order = { ...by, rows: [...by.rows].sort((a, b) => LENGTHS.indexOf(a.name) - LENGTHS.indexOf(b.name)) }, seen = reels.flatMap((p) => { const v = watchShare(p); return v === undefined ? [] : [{ p, v }]; }), usual = median(seen.map((x) => x.v)), need = reels.filter((p) => !p.lengthSec);
  return <><Head>How long your reels run, and how much gets watched.</Head>{tabs}<SampleNote on={r.sample} />{!reels.length ? <p className="empty">This fills in once reels are three days old and have numbers.</p> : <><Pick value={m} onChange={setM} options={['views', 'watchShare', 'shareRate', 'saveRate']} /><p className="finding">{finding(by.rows, m, 'lengths')}</p>
    <div className="bento"><BunchPanel title={`${MEASURES[m]} by length`} b={order} m={m} span={6} empty={m === 'watchShare' ? 'Needs reels with a length and an average watch time.' : 'Needs reels with a length.'} />
      <Panel title="Share of the reel watched" aside={seen.length > 0 && <span className="aside">Usually {Math.round(usual)}%</span>} span={6}>{seen.length ? <><Bars tone={4} max={Math.max(100, ...seen.map((x) => x.v))} format={(n) => `${Math.round(n)}%`} rows={[...seen].sort((a, b) => b.v - a.v).slice(0, 8).map(({ p, v }) => ({ key: p.key, name: p.title, note: `${num(p.metrics.avgWatch!)} of ${Math.round(p.lengthSec!)} s`, value: v, img: thumb(p), onOpen: p.igMediaId ? () => go(`instagram/posts/${p.igMediaId}`) : undefined }))} /><p className="under-chart">Average watch time against the length. Over 100% means people watched again. Short reels find this easier.</p></> : <p className="missing">Needs a length and an average watch time for the same reel. Instagram doesn’t send the length, so add it below.</p>}</Panel>
      <ToLabel posts={need} title="Reels without a length" note="Instagram doesn’t share how long a reel is. Reels made here know theirs already." /></div></>}</>;
}

// The first day
interface Got { id: string; points: { h: number; metrics: Record<string, number> }[] }
function Pace({ tabs }: { tabs: ReactNode }) {
  const r = useRich(), got = useGet<Got[]>('/api/learning/pace', () => 300_000).data, [pick, setPick] = useState(''), list = (got ?? []).flatMap((g) => { const p = r.posts.find((x) => x.igMediaId === g.id), points = g.points.map((x): Point => ({ h: x.h, v: x.metrics.views })); return p && points.length ? [{ p, points }] : []; }), on = list.find((x) => x.p.key === pick) ?? list[0];
  if (!got) return <><Head>A new post against your usual pace.</Head>{tabs}</>;
  if (!on) return <><Head>A new post against your usual pace.</Head>{tabs}<p className="empty">Nothing tracked yet. When you post, the app notes its views each time it looks, for the first four days. Instagram has no history of this, so it starts from now.</p></>;
  const others = list.filter((x) => x !== on && x.points.at(-1)!.h >= 6), usual = usualPace(others.map((x) => x.points)), inDay = on.points.filter((x) => x.h <= 24), last = inDay.at(-1), mid = last && usual.find((u) => u.h === Math.round(last.h)), times = mid?.v ? last!.v / mid.v : null, day = at(on.points, 24);
  return <><Head>A new post against your usual pace.</Head>{tabs}<div className="filters-one"><Select label="Post" value={on.p.key} onChange={setPick} options={list.map((x) => [x.p.key, `${x.p.title.slice(0, 60)}, ${dm(x.p.date)}`])} /></div>
    <Stats items={[{ name: 'Views so far in the first day', value: last ? n0(last.v) : 'Not available', note: last ? `after ${last.h < 1 ? 'under an hour' : `${last.h.toFixed(0)} hours`}` : 'the first check came after a day' }, { name: 'Your middle post by then', value: mid ? n0(mid.v) : 'Not enough yet', note: mid ? `from ${others.length} earlier posts` : `${others.length} of ${ENOUGH} posts tracked` }, { name: 'Against your usual', value: times ? `${num(times)}×` : 'Not enough yet', note: times ? (times >= 1.3 ? 'faster than usual' : times <= 0.7 ? 'slower than usual' : 'about the same') : 'fills in as you post' }]} />
    <section className="panel">{last ? <PaceChart key={on.p.key} post={on.points} usual={usual} name={on.p.title} /> : <p className="missing">The app first saw this post more than a day after it went up.</p>}<p className="under-chart">Each dot is a check, about once an hour while a post is new. {usual.length > 1 ? 'The dashed line is the middle of your other tracked posts.' : `Your usual line appears once ${ENOUGH} other posts have been tracked.`} A slow start isn’t the end: some posts pick up days later.</p></section>
    {list.length > 1 && <section><h2>Views after 24 hours</h2><Bars rows={list.slice(0, 12).flatMap((x) => { const v = at(x.points, 24); return v === undefined ? [] : [{ key: x.p.key, name: x.p.title, note: dm(x.p.date), value: v, img: thumb(x.p), onOpen: () => { setPick(x.p.key); scrollTo(0, 0); } }]; })} />{day === undefined && <p className="hint">Posts still in their first day, or with gaps between checks, aren’t listed.</p>}</section>}</>;
}

// Followers, notes and collabs
interface Mark1 { id: string; day: string; text: string; mine: boolean; to?: string }
function useMarks(): Mark1[] {
  const notes = useAll('chartnote'), gigs = useAll('setlist'), collabs = useAll('collab'), projects = useAll('project');
  return [...notes.filter((x) => x.date).map((x) => ({ id: x.id, day: x.date, text: x.text || 'Note', mine: true })), ...gigs.filter((x) => x.date && !x.sample && x.date <= today()).map((x) => ({ id: x.id, day: x.date, text: `Gig: ${x.title || x.place || 'untitled'}`, mine: false, to: `music/setlist/${x.id}` })), ...collabs.filter((x) => x.stage === 'Posted' && !x.sample).flatMap((x) => { const day = projects.find((p) => p.id === x.projectId)?.publishedOn || x.date; return day ? [{ id: x.id, day, text: `Collab: ${x.name || x.handle}`, mine: false, to: 'insights/collabs' }] : []; })].sort((a, b) => a.day.localeCompare(b.day));
}
function Followers({ tabs }: { tabs: ReactNode }) {
  const o = useOverview().data, { go } = useApp(), days = followerDays((o?.daily ?? []) as any, o?.growth ?? []), marks = useMarks(), s = useShelf('chartnote'), seen = marks.filter((m) => days.some((d) => d.day === m.day)), flags: Flag[] = seen.map((m, i) => ({ id: m.id, day: m.day, n: i + 1, text: m.text })), openMark = (id: string) => { const m = marks.find((x) => x.id === id)!; if (m.mine) s.show(id); else go(m.to!); }, rest = marks.filter((m) => m.mine && !seen.includes(m)), first = days[0], last = days.at(-1);
  const row = (m: Mark1, n?: number) => { const a = around(days, m.day, marks.map((x) => x.day)); return <li key={m.id}><button className="row" onClick={() => openMark(m.id)}>{n && <i className="flag still">{n}</i>}<span><strong>{m.text}</strong><small>{fromIso(m.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}{!m.mine && ', from your calendar'}</small></span><em>{a.gain === undefined ? 'No count' : `${a.gain > 0 ? '+' : a.gain < 0 ? '−' : ''}${n0(Math.abs(a.gain))}`}<small>that day and 3 after</small></em></button></li>; };
  return <><Head action={<button className="btn solid" onClick={() => s.make({ date: today() })}>Add a note</button>}>What was going on when the line moved.</Head>{tabs}
    {!o ? null : days.length < 2 ? <p className="empty">Follower counts start once Instagram is connected. Notes you add now will show on the chart then.</p> : <section className="panel"><header><h2>Followers</h2><span className="aside">{n0(last!.value)} now <Delta now={last!.value} before={first.value} /></span></header><NoteChart rows={days} flags={flags} onFlag={openMark} /><p className="under-chart">{dm(first.day)} to {dm(last!.day)}. The scale starts near your lowest count so small moves show.</p></section>}
    {seen.length > 0 && <section><h2>On the chart</h2><ul className="rows">{[...seen].reverse().map((m) => row(m, seen.indexOf(m) + 1))}</ul><p className="hint">Other things happen on the same days, so a rise next to a note isn’t proof the note caused it.</p></section>}{rest.length > 0 && <section><h2>Outside the chart</h2><ul className="rows">{rest.map((m) => row(m))}</ul></section>}
    {!marks.length && <p className="empty">No notes yet. Add one for a gig, a feature or a week off. Gigs and posted collabs with a date show up by themselves.</p>}
    {s.open && <Editor kind="chartnote" id={s.open} label="Note" onClose={s.close}>{(x, set) => <><Field label="What happened?" value={x.text} onChange={(text) => set({ text })} autoFocus={!x.text} placeholder="Sang at an open mic" /><Field label="Date" type="date" value={x.date} onChange={(date) => set({ date })} /><Field label="More" value={x.note} rows={3} onChange={(note) => set({ note })} /></>}</Editor>}</>;
}
function Collabs({ tabs }: { tabs: ReactNode }) {
  const r = useRich(), o = useOverview().data, collabs = useAll('collab').filter((c) => !c.sample), projects = useAll('project'), days = followerDays((o?.daily ?? []) as any, o?.growth ?? []), ps = settled(r.posts, today()), usual = median(ps.flatMap((p) => p.metrics.views ?? []));
  const list = collabs.map((c) => { const posts = r.posts.filter((p) => p.collabId === c.id), day = posts.map((p) => p.date).filter(Boolean).sort()[0] || projects.find((p) => p.id === c.projectId)?.publishedOn || (c.stage === 'Posted' ? c.date : ''); return { c, posts, day }; }).filter((x) => x.day).sort((a, b) => b.day.localeCompare(a.day)), busy = list.map((x) => x.day), top = Math.max(1, usual, ...list.flatMap((x) => x.posts.map((p) => p.metrics.views ?? 0)));
  const withOne = bunch(ps, (p) => [p.collabId ? 'With someone' : 'No collab marked'], 'views');
  return <><Head>Collab posts, and how followers moved around them.</Head>{tabs}{!list.length ? <p className="empty">No collabs posted yet. Move one to Posted with a date in <a href="#/content/collabs">Collabs</a>, or pick the collab when you label a post.</p> : <>
    <div className="bento"><BunchPanel title="Views with and without someone" b={withOne} m="views" span={4} empty="Label the collab posts first." /><Panel title="Each collab" aside={usual > 0 && <span className="aside">Middle post {n0(usual)} views</span>} span={8}><ul className="collabs">{list.map(({ c, posts, day }) => { const a = around(days, day, busy), v = posts.flatMap((p) => p.metrics.views ?? []), best = v.length ? Math.max(...v) : undefined; return <li key={c.id}><div><strong>{c.name || c.handle || 'Unnamed'}</strong><small>{fromIso(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</small></div>
      <p><span>Views</span><b>{best === undefined ? 'Not available' : n0(best)}{best !== undefined && usual > 0 && <small>{num(best / usual)}× your middle post</small>}</b><i>{best !== undefined && <u style={{ width: `${(best / top) * 100}%` }} />}</i></p>
      <p><span>Followers</span><b>{a.gain === undefined ? 'No count for those days' : `${a.gain >= 0 ? 'Up' : 'Down'} ${n0(Math.abs(a.gain))}`}{a.gain !== undefined && <small>{dm(a.from)} to {dm(a.to)}{a.usual === undefined ? '' : `, usually ${a.usual >= 0 ? '+' : '−'}${n0(Math.abs(a.usual))} in as many days`}</small>}</b></p></li>; })}</ul></Panel></div>
    <p className="foot">Followers moved in those days for many reasons. This shows what happened around a collab, not what it caused.</p></>}</>;
}

// Creators she looks up to
function Creators({ tabs }: { tabs: ReactNode }) {
  const n = (x: string) => Number(x.replace(/[^\d]/g, '')), dated = (xs: { date: string; followers: string }[]) => xs.filter((x) => x.date && n(x.followers)).sort((a, b) => a.date.localeCompare(b.date));
  return <Shelf kind="creator" label="Creator" add="Add a creator" sub="A few people you learn from. You type what you see; nothing is fetched." tabs={tabs} empty="Nobody yet. Add two or three creators, and write down what you notice each time you look." sort={(a, b) => a.name.localeCompare(b.name)}
    line={(x) => { const s = dated(x.seen), last = s.at(-1), up = s.length > 1 ? n(last!.followers) - n(s[0].followers) : null; return { title: x.name || x.handle || 'No name yet', note: x.learned.at(-1)?.text || x.why || 'Nothing written yet', end: last ? <>{brief(n(last.followers))}{s.length > 2 && <Spark rows={s.map((y) => n(y.followers))} />}<small>{up !== null ? `${up >= 0 ? '+' : '−'}${brief(Math.abs(up))} since ${dm(s[0].date)}` : `on ${dm(last.date)}`}</small></> : undefined }; }}>
    {(x, set) => { const seen = dated(x.seen); return <><div className="pair"><Field label="Name" value={x.name} onChange={(name) => set({ name })} autoFocus={!x.name} /><Field label="Instagram handle" value={x.handle} onChange={(handle) => set({ handle: handle.replace(/^@/, '') })} /></div><Field label="Link" value={x.link} onChange={(link) => set({ link })} />{/^https:\/\//.test(x.link) && <a className="btn small" href={x.link} target="_blank" rel="noreferrer">Open their page</a>}<Field label="Why you follow them" value={x.why} rows={2} onChange={(why) => set({ why })} />
      <section><h2>What you noticed</h2><ul className="lines">{x.learned.map((l) => { const put = (p: object) => set({ learned: x.learned.map((y) => (y.id === l.id ? { ...y, ...p } : y)) }); return <li key={l.id}><Field label={`Noticed ${l.date ? when(l.date) : ''}`.trim()} value={l.text} rows={2} onChange={(text) => put({ text })} placeholder="Starts on the chorus, no hello" /><Field label="Post it was in" value={l.link} onChange={(link) => put({ link })} /><div className="actions">{l.text.trim() && <button className="btn small" onClick={() => { const id = newId(); save('idea', id, { title: l.text.slice(0, 380), note: `Noticed from ${x.name || x.handle}. Make it your own.`, link: l.link }); location.hash = '#/content/ideas'; }}>Make it an idea</button>}<button className="btn small quiet" onClick={() => set({ learned: x.learned.filter((y) => y.id !== l.id) })}>Remove</button></div></li>; })}</ul><button className="btn small" onClick={() => set({ learned: [...x.learned, { id: newId(), date: today(), text: '', link: '' }] })}>Add something</button></section>
      <section><h2>Followers you saw</h2>{seen.length > 1 && <Bars format={brief} rows={seen.slice(-6).map((y) => ({ key: y.date, name: dm(y.date), value: n(y.followers) }))} />}<ul className="lines">{x.seen.map((l) => { const put = (p: object) => set({ seen: x.seen.map((y) => (y.id === l.id ? { ...y, ...p } : y)) }); return <li key={l.id}><div className="pair"><Field label="Date" type="date" value={l.date} onChange={(date) => put({ date })} /><Field label="Followers" inputMode="numeric" value={l.followers} onChange={(followers) => put({ followers: followers.slice(0, 20) })} /></div><button className="btn small quiet" onClick={() => set({ seen: x.seen.filter((y) => y.id !== l.id) })}>Remove</button></li>; })}</ul><button className="btn small" onClick={() => set({ seen: [...x.seen, { id: newId(), date: today(), followers: '' }] })}>Add a count</button></section></>; }}
  </Shelf>;
}
export const LEARNING = { side: Side, songs: Songs, length: Lengths, pace: Pace, followers: Followers, collabs: Collabs, creators: Creators };

// In review
export const RecapPick = ({ cards, at, onPick }: { cards: readonly Card[]; at: Card; onPick: (c: Card) => void }) => (cards.length > 1 ? <div className="filters recap-pick" role="group" aria-label="Picture">{cards.map((c) => <button key={c} aria-pressed={c === at} onClick={() => onPick(c)}>{c}</button>)}</div> : null);
export function RecapBefore({ r, year }: { r: ReturnType<typeof recap>; year: boolean }) {
  const b = r.before; if (!b.posts) return null;
  return <p className="under-chart">The {year ? 'year' : 'month'} before: {n0(b.posts)} {b.posts === 1 ? 'post' : 'posts'}{b.views === null ? '' : ` and ${n0(b.views)} views`}, against {n0(r.posts)}{b.views === null || r.views === null ? '' : ` and ${n0(r.views)}`} this time.</p>;
}
export function RecapSwitch() { const p = usePrefs(); return <Switch label="Tell me when one is ready" hint="Early each month, and in mid December for the year. Needs reminders on." on={p.recap !== false} onChange={(recap) => savePrefs({ recap })} />; }
