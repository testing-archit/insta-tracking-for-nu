import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Metric } from '../../shared/constants';
import { COMMENT_SORTS } from '../../shared/constants';
import { median, METRIC_NAMES } from '../../shared/results';
import { Head } from '../App';
import { askAi, del, post, useGet } from '../api';
import { Icon } from '../icons';
import { Setup, useConnect } from '../instagram';
import { CommentTools, FanLine, NiceThings, Regulars, useCover } from '../areas/fans';
import { ago, create, remove, save, useAll, useCan, useItem } from '../store';
import { copy, Field, Proposals, Select, Sheet, Switch, Tabs, toast, undoable, useWide } from '../ui';
import { useReport } from './Agents';
import { finish } from './Create';
import { TagSheet, useResults } from './Insights';
import { Messages } from './Messages';
import { Ages, Formats, Funnel, Hero, Hold, Latest, Library, Moved, Online, Places, Season, Small, Stories, useOverview, Watchers, Weekdays, type Overview } from './Pulse';
import { Empty, Hint, SectionHead, dm, fail, n1, useBusy, count } from '../parts';

const NONE = 'Not available';


export function Instagram({ route }: { route: string[] }) {
  const inbox = useCan('inbox'), at = (inbox ? ['posts', 'comments', 'messages', 'mentions', 'questions', 'people', 'nice'] : ['posts']).includes(route[1]) ? route[1] : 'overview', o = useOverview(), s = o.data, [busy, setBusy] = useState(false);
  const check = async () => { setBusy(true); try { await post('/api/instagram/refresh'); toast('Checking Instagram. New things appear here in a moment.'); setTimeout(() => { void o.reload(); setBusy(false); }, 5000); } catch (e) { fail(e); setBusy(false); } };
  return (
    <>
      <Head action={s?.connected && <button className="btn" disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Check now'}</button>}>{s?.connected ? (s.checked.posts || s.imported ? `New posts come in by themselves. Last checked ${ago(s.checked.posts || s.imported)}.` : 'Your posts are being brought in.') : 'Your profile, posts, comments and messages in one place.'}</Head>
      <Tabs base="instagram" at={at} items={[['overview', 'Overview'], ['posts', 'Posts'], ...(inbox ? [['comments', 'Comments'], ['messages', 'Messages'], ['mentions', 'Mentions'], ['questions', 'Questions'], ['people', 'Regulars'], ['nice', 'Nice things']] as [string, string][] : [])]} />
      {o.error && <p className="error" role="alert">{o.error}</p>}
      {s?.problem && <p className="error" role="alert">{s.problem} <a href="#/profile/settings">Open settings</a></p>}
      {s?.resting && <p className="lead">Instagram has asked the app to slow down, so checks are paused for up to an hour.</p>}
      {s && !s.connected && !['comments', 'questions', 'nice'].includes(at) && <NotConnected />}
      {s?.connected && (at === 'overview' ? <Home o={s} /> : at === 'posts' ? <Posts o={s} first={route[2]} /> : at === 'mentions' ? <Mentions o={s} /> : at === 'messages' ? <Messages o={s} open={route[2]} /> : at === 'people' ? <Regulars /> : null)}
      {s && at === 'nice' && <NiceThings />}
      {s && at === 'questions' && <Questions />}
      {s && at === 'comments' && <Comments o={s} />}
    </>
  );
}
function NotConnected() {
  const admin = useCan('admin');
  const { s, connect, sheet } = useConnect();
  return <section><h2>Connect Instagram to fill this in</h2><p className="lead">Everything here comes straight from Instagram, so there’s nothing to show until it’s connected. No made-up numbers.</p>{admin && s && !(s.configured && s.https) && <Setup s={s} />}{admin ? <button className="btn solid" onClick={connect}>Connect Instagram</button> : <Hint>An admin can connect it in Settings.</Hint>}{sheet}</section>;
}
/** Says what is missing and why, in place of a number. */
const Missing = ({ children }: { children: ReactNode }) => <p className="missing">{children}</p>;
const noInsights = <>Views and reach aren’t switched on. Add <code>instagram_manage_insights</code> to the Meta configuration, then <a href="#/profile/settings">connect again</a>.</>;

function Home({ o }: { o: Overview }) {
  const r = useResults(), posts = r.posts.filter((p) => p.igMediaId), p = o.profile!, s = o.stats;
  if (!o.can.insights) return <Missing>{noInsights}</Missing>;
  if (!s) return <Missing>{o.notes.account ? `Instagram said: ${o.notes.account}` : 'Account numbers are on their way. This can take a minute after connecting.'}</Missing>;
  return <div className="bento">
    <Hero o={o} posts={posts} />
    <section className="panel me s4">{p.picture && <img src="/api/instagram/picture" alt="" />}<h2>{p.name || `@${o.account!.username}`}</h2><p>@{o.account!.username}</p>{p.bio && <p className="bio">{p.bio}</p>}{p.website && /^https?:/.test(p.website) && <a href={p.website} target="_blank" rel="noreferrer">{p.website.replace(/^https?:\/\//, '')}</a>}<dl>{([['Followers', p.followers], ['Following', p.following], ['Posts', p.posts]] as const).map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v === null ? NONE : n1(v)}</dd></div>)}</dl>{(s.now.website_clicks !== undefined || s.now.profile_links_taps !== undefined) && <p className="taps">{[s.now.profile_links_taps !== undefined && `${n1(s.now.profile_links_taps)} taps on your email and contact buttons`, s.now.website_clicks !== undefined && `${n1(s.now.website_clicks)} on your link`].filter(Boolean).join(', ')} in 28 days.</p>}</section>
    <Small o={o} />
    <Watchers o={o} /><Formats o={o} /><Moved o={o} />
    <Funnel o={o} /><Online o={o} />
    <Latest posts={posts} n={10} />
    <Library posts={posts} /><Hold posts={posts} />
    <Ages o={o} /><Places o={o} by="city" title="Cities" /><Places o={o} by="country" title="Countries" />
    <Season o={o} posts={posts} /><Weekdays posts={posts} />
    <Stories o={o} />
    <div className="s12"><Working /></div>
    <p className="foot s12">{dm(s.from)} to {dm(s.to)}, straight from Instagram, compared with the 28 days before. It can run two days behind. Anything it doesn’t share says so.</p>
  </div>;
}
/** The newest report from the agent, so the numbers come with a reading of them. */
function Working() {
  const r = useReport('working').find((x) => !x.sample);
  return <section><SectionHead title="What’s working and what isn’t"><a className="btn small" href="#/agents/reports/working">{r ? 'Open report' : 'Go to the agent'}</a></SectionHead>
    {r ? <><p className="lead">{r.note}</p><div className="findings plain-findings">{r.sections.filter((x) => x.tone !== 'plain').map((x) => <div key={x.title} className={x.tone}><h3><span className="mark"><Icon name={x.tone === 'good' ? 'yes' : 'no'} /></span>{x.title}</h3>{x.items.length ? <ul className="points">{x.items.slice(0, 3).map((i, n) => <li key={n}>{i.text}</li>)}</ul> : <Empty>Nothing stood out.</Empty>}</div>)}</div><Hint>{dm(r.day)}. {r.basis}</Hint></> : <Empty>The “What’s working” agent compares your posts with your own usual. It needs at least five posts with views, each three or more days old.</Empty>}</section>;
}

interface Media { id: string; type: string; caption: string; url: string; at: number; metrics: Record<string, number>; fetched: number; isNew: boolean; commentsOn: boolean | null }
const SHOWN: [string, string][] = [...(['views', 'reach', 'likes', 'comments', 'saves', 'shares'] as Metric[]).map((m): [string, string] => [m, METRIC_NAMES[m]]), ['reposts', 'Reposts'], ['follows', 'Follows'], ['viewers', 'People who watched'], ['avgWatch', 'Average seconds watched'], ['watched', 'Total time watched'], ['skipRate', 'Skipped in the first 3 seconds'], ['visits', 'Profile visits from it'], ['taps', 'Taps on your profile']];
const say = (k: string, v: number) => (k === 'skipRate' ? `${n1(v)}%` : k === 'watched' ? (v >= 5400 ? `${n1(v / 3600)} hours` : `${n1(v / 60)} minutes`) : n1(v));
const applies = (type: string, k: string) => (['avgWatch', 'skipRate', 'watched'].includes(k) ? type === 'Reel' : ['follows', 'visits', 'taps'].includes(k) ? type !== 'Reel' : type === 'Story' ? ['views', 'reach', 'shares'].includes(k) : true);
function Posts({ o, first = '' }: { o: Overview; first?: string }) {
  const { data, error, reload } = useGet<Media[]>('/api/instagram/posts', () => 60_000), [type, setType] = useState('All'), [sort, setSort] = useState('at'), [show, setShow] = useState(30), [open, setOpen] = useState(first);
  const val = (m: Media) => (sort === 'at' ? m.at : m.metrics[sort] ?? -1), list = (data ?? []).filter((m) => type === 'All' || m.type === type).sort((a, b) => val(b) - val(a)), picked = data?.find((m) => m.id === open), by = sort === 'at' ? 'views' : sort;
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => { if (!data) return; const fresh = seen.current ? data.filter((m) => !seen.current!.has(m.id)) : []; seen.current = new Set(data.map((m) => m.id)); if (fresh.length) toast(fresh.length === 1 ? `Your new ${fresh[0].type.toLowerCase()} just came in` : `${fresh.length} new posts just came in`); }, [data]);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <Empty>Loading…</Empty>;
  if (!data.length) return <Missing>{o.imported ? 'There are no posts on this account yet.' : 'Your posts are being brought in. This can take a few minutes the first time.'}</Missing>;
  return (
    <>
      {!o.can.insights && <Missing>{noInsights}</Missing>}
      <div className="pair filters"><Select label="Show" value={type} onChange={setType} options={['All', ...['Reel', 'Photo', 'Carousel', 'Story'].filter((t) => data.some((m) => m.type === t))].map((t) => [t, t === 'All' ? 'All posts' : t === 'Story' ? 'Stories' : `${t}s`])} /><Select label="Sort by" value={sort} onChange={setSort} options={[['at', 'Newest'], ...(['views', 'reach', 'likes', 'comments', 'saves', 'shares'] as Metric[]).map((m): [string, string] => [m, `Most ${METRIC_NAMES[m].toLowerCase()}`])]} /></div>
      <ul className="grid big media">{list.slice(0, show).map((m) => <li key={m.id}><button onClick={() => setOpen(m.id)} aria-label={`${m.type}: ${m.caption.split('\n')[0] || 'no caption'}`}><span className="pic"><img src={`/api/instagram/thumb/${m.id}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />{m.isNew && <em>New</em>}<b className="kind">{m.type}</b></span><strong>{m.caption.split('\n')[0] || `${m.type} without a caption`}</strong><small>{m.metrics[by] === undefined ? `${METRIC_NAMES[by as Metric]}: not available` : `${n1(m.metrics[by])} ${METRIC_NAMES[by as Metric].toLowerCase()}`}</small></button></li>)}</ul>
      {list.length > show && <button className="btn" onClick={() => setShow(show + 30)}>Show more</button>}
      <Hint>{count(data.length, 'post')}{data.length >= 300 && ', the newest 300 when you connected plus everything since'}. New ones are looked for every few minutes while the app is running.</Hint>
      {picked && <PostSheet m={picked} usual={(k) => { const v = data.filter((x) => x.type === picked.type && x.id !== picked.id && x.metrics[k] !== undefined).slice(0, 40).map((x) => x.metrics[k]); return v.length > 4 ? median(v) : 0; }} can={o.can} onClose={() => setOpen('')} reload={reload} />}
    </>
  );
}
function PostSheet({ m, usual, can, onClose, reload }: { m: Media; usual: (k: string) => number; can: Overview['can']; onClose: () => void; reload: () => Promise<void> }) {
  const inbox = useCan('inbox'), as = useOverview().data?.account?.username, r = useResults(), p = r.posts.find((x) => x.igMediaId === m.id), [tag, setTag] = useState(false), [mine, setMine] = useState(''), [busy, busily] = useBusy(), t = useItem('posttag', `tag-${m.id}`);
  const comments = async (on: boolean) => { try { await post(`/api/instagram/posts/${m.id}/comments`, { on }); await reload(); toast(on ? 'Comments are on for this post' : 'Comments are off for this post'); } catch (e) { fail(e); } };
  if (tag && p) return <TagSheet p={p} onClose={() => { setTag(false); void r.reload(); }} />;
  return <Sheet label={m.type} onClose={onClose}><div className="post-top"><img src={`/api/instagram/thumb/${m.id}`} alt="" onError={(e) => { e.currentTarget.hidden = true; }} /><div><p className="caption">{m.caption || 'No caption.'}</p><Hint>Posted {new Date(m.at).toLocaleString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</Hint></div></div>
    <ul className="figures against">{SHOWN.filter(([k]) => applies(m.type, k)).map(([k, name]) => { const v = m.metrics[k], u = usual(k); return <li key={k}><span>{name}{v !== undefined && u > 0 && <small>Usually {say(k, u)}</small>}</span><b className={v === undefined ? 'none' : ''}>{v === undefined ? NONE : say(k, v)}</b>{v !== undefined && u > 0 && <i><u style={{ width: `${Math.min(100, (v / u) * 50)}%` }} /><s /></i>}</li>; })}</ul>
    <Hint>{m.fetched ? `Numbers from Instagram, updated ${ago(m.fetched)}.` : 'Only likes and comments so far.'} The mark in the middle of each bar is your usual for this kind of post.</Hint>
    {inbox && can.comments && m.commentsOn !== null && <Switch label="Let people comment" hint="Changes the post on Instagram" on={m.commentsOn} onChange={comments} />}
    {inbox && can.comments && m.commentsOn !== false && <div className="write"><Field label={`Add a comment as @${as}`} rows={1} value={mine} onChange={setMine} /><button className="btn" disabled={!mine.trim() || busy} onClick={() => busily(async () => { await post(`/api/instagram/posts/${m.id}/write`, { message: mine }); setMine(''); toast('Comment posted'); })}>Post comment on Instagram</button></div>}
    <div className="actions">{m.url && <a className="btn" href={m.url} target="_blank" rel="noreferrer">Open on Instagram</a>}{p && <button className="btn" onClick={() => setTag(true)}>{t?.pillar ? 'Change tags' : 'Tag it'}</button>}</div></Sheet>;
}

interface C { id: string; mediaId?: string; text: string; username: string; at: string; likes?: number; hidden: boolean; replied: boolean; sort: string; about: string; privately: boolean; replies: { id: string; text: string; username: string }[]; post: string; url: string }
function Comments({ o }: { o: Overview }) {
  const list = useGet<C[]>(o.connected ? '/api/comments' : null, () => 60_000), [busy, busily, setBusy] = useBusy(), [open, setOpen] = useState(''), [text, setText] = useState(''), [paste, setPaste] = useState(''), [only, setOnly] = useState('todo'), [sure, setSure] = useState(''), can = o.can.comments, [kind, setKind] = useState(''), unsorted = (list.data ?? []).filter((c) => !c.sort && c.text).length, sorted = (list.data ?? []).some((c) => c.sort);
  const sortAll = () => run(async () => finish(((await post('/api/comments/sort')) as any).job), 'Comments sorted');
  const run = async (f: () => Promise<unknown>, done: string) => { setBusy(true); try { await f(); toast(done); await list.reload(); } catch (e) { fail(e); } setBusy(false); };
  const refresh = () => busily(async () => { list.setData(await post<C[]>('/api/comments/refresh')); });
  const shown = (list.data ?? []).filter((c) => (!kind || c.sort === kind) && (only === 'todo' ? !c.replied && !c.hidden : only === 'hidden' ? c.hidden : true)), toDo = (list.data ?? []).filter((c) => !c.replied && !c.hidden).length;
  const wide = useWide(), at = open || (wide ? shown[0]?.id ?? '' : ''), picked = shown.find((c) => c.id === at) ?? shown[0], posts = useResults().posts, on = (c: C) => posts.find((p) => p.igMediaId === c.mediaId);
  const cover = useCover(shown);
  const detail = (c: C) => cover.over(c) ? cover.note(c) : <><FanLine key={c.id} username={c.username} />{c.replies.map((r) => <p key={r.id} className="under"><b>{r.username ? `@${r.username}` : 'Someone'}</b> {r.text}</p>)}
          {!c.replied && !c.hidden && <><Field label="Your reply" rows={2} value={text} onChange={setText} /><Proposals small task="comment" text={c.text} button="Suggest replies" use={setText} /><Saved use={setText} text={text} /></>}
          <div className="actions">{!c.replied && !c.hidden && <button className="btn solid" disabled={!text.trim() || busy} onClick={() => run(async () => { await post(`/api/comments/${c.id}/reply`, { message: text }); setText(''); }, 'Reply posted')}>Post reply on Instagram</button>}
            {o.can.messages && !c.privately && Date.now() - Date.parse(c.at.replace('+0000', 'Z')) < 7 * 864e5 && <button className="btn" disabled={!text.trim() || busy || c.replied} title="Sends your text as a private message. Instagram allows one for each comment." onClick={() => run(async () => { await post(`/api/comments/${c.id}/private`, { message: text }); setText(''); }, 'Private message sent')}>Send it as a private message</button>}
            <CommentTools c={c} />
            <button className="btn" disabled={busy} onClick={() => run(() => post(`/api/comments/${c.id}/hide`, { hidden: !c.hidden }), c.hidden ? 'Everyone can see it again' : 'Hidden on Instagram')}>{c.hidden ? 'Show again' : 'Hide'}</button>
            {sure === c.id ? <><button className="btn danger" disabled={busy} onClick={() => run(() => del(`/api/comments/${c.id}`), 'Comment deleted')}>Delete it for good</button><button className="btn quiet" onClick={() => setSure('')}>Keep it</button></> : <button className="btn quiet" onClick={() => setSure(c.id)}>Delete</button>}
            {c.url && <a className="btn quiet" href={c.url} target="_blank" rel="noreferrer">Open post</a>}</div></>;
  return <>
    {can ? <><div className="bar"><Select label="Show" value={only} onChange={setOnly} options={[['todo', `Waiting for a reply${toDo ? ` (${toDo})` : ''}`], ['all', 'All comments'], ['hidden', 'Hidden']]} /><button className="btn" disabled={busy} onClick={refresh}>{busy ? 'Working…' : 'Get new comments'}</button>{unsorted > 0 && <button className="btn" disabled={busy} onClick={sortAll}>Sort comments</button>}</div>
      {sorted ? <div className="filters" role="group" aria-label="Kind of comment">{['', ...COMMENT_SORTS].filter((k) => !k || list.data?.some((c) => c.sort === k)).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{k || 'All kinds'}</button>)}</div> : unsorted > 0 && <Hint>Sorting groups comments into questions, song requests, praise, brands and spam. The words go to Google’s Gemini, without anyone’s name. After the first time, new ones are sorted by themselves.</Hint>}
      {cover.bar}{cover.sheet}
      {shown.length ? <div className="inbox"><ul className="rows">{shown.map((c) => <li key={c.id}><button className="row" aria-expanded={at === c.id} onClick={() => { setOpen(!wide && open === c.id ? '' : c.id); setText(''); setSure(''); }}>{c.mediaId && <img src={`/api/instagram/thumb/${c.mediaId}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}<span><strong>{cover.over(c) ? 'Covered, may be unkind' : c.text || 'No text'}</strong><small>{c.username ? `@${c.username}` : 'Someone'} on “{c.post || 'a post'}”{c.sort && c.sort !== 'Other' && `, ${c.sort.toLowerCase()}`}</small></span><em>{c.hidden ? 'Hidden' : c.replied ? 'Replied' : ago(Date.parse(c.at.replace('+0000', 'Z')))}</em></button>{!wide && open === c.id && <div className="version">{detail(c)}</div>}</li>)}</ul>
        {wide && picked && <section className="beside">{picked.mediaId && <a className="about-post" href={`#/instagram/posts/${picked.mediaId}`}><img src={`/api/instagram/thumb/${picked.mediaId}`} alt="" /><span><b>{picked.post || 'A post'}</b><small>{(['views', 'likes', 'comments'] as const).filter((m) => on(picked)?.metrics[m] !== undefined).map((m) => `${n1(on(picked)!.metrics[m]!)} ${m}`).join(', ')}</small></span></a>}<blockquote>{cover.over(picked) ? 'Covered' : picked.text || 'No text'}<small>{picked.username ? `@${picked.username}` : 'Someone'}, {ago(Date.parse(picked.at.replace('+0000', 'Z')))}{picked.likes ? `, ${count(picked.likes, 'like')}` : ''}</small></blockquote>{detail(picked)}</section>}</div> : <Empty>{list.data?.length ? 'Nothing here. You’re all caught up.' : 'No comments here yet. Get new comments to check your recent posts.'}</Empty>}</>
      : <Missing>{o.connected ? <>Comments aren’t switched on. Add <code>instagram_manage_comments</code> to the Meta configuration, then <a href="#/profile/settings">connect again</a>.</> : <>Comments show up here once Instagram is connected. <a href="#/profile/settings">See connections</a>. Until then, paste one below.</>}</Missing>}
    <section><h2>Stuck on a reply?</h2><Field label="Paste a comment or message" rows={2} value={paste} onChange={setPaste} hint="Suggestions come from Google’s Gemini. Nothing is posted." />{paste.trim() && <Proposals task="comment" text={paste} button="Suggest replies" useLabel="Copy it" use={(v) => copy(v)} />}</section></>;
}

interface Mention { id: string; kind: 'tag' | 'caption' | 'comment'; username: string; text: string; url: string; at: number; replied: boolean }
const KIND = { tag: 'tagged you in a post', caption: 'mentioned you in a caption', comment: 'mentioned you in a comment' };
function Mentions({ o }: { o: Overview }) {
  const { data, reload } = useGet<Mention[]>('/api/instagram/mentions', () => 60_000), [open, setOpen] = useState(''), [text, setText] = useState(''), [busy, busily] = useBusy();
  const send = (m: Mention) => busily(async () => { await post(`/api/instagram/mentions/${m.id}/reply`, { message: text }); toast('Reply posted'); setOpen(''); await reload(); });
  if (!o.can.comments) return <Missing>Mentions need <code>instagram_manage_comments</code> in the Meta configuration. Add it, then <a href="#/profile/settings">connect again</a>.</Missing>;
  return <>
    {o.notes.mentions && <Missing>Instagram wouldn’t share the posts you’re tagged in. It said: {o.notes.mentions}</Missing>}
    {data?.length ? <ul className="rows">{data.map((m) => <li key={m.id}><button className="row" aria-expanded={open === m.id} onClick={() => { setOpen(open === m.id ? '' : m.id); setText(''); }}><span><strong>{m.username ? `@${m.username}` : 'Someone'} {KIND[m.kind]}</strong><small className="clip">{m.text || 'No caption'}</small></span><em>{m.replied ? 'Replied' : ago(m.at)}</em></button>
      {open === m.id && <div className="version">{m.kind === 'tag' ? <Hint>Instagram doesn’t let apps comment on posts you’re only tagged in.</Hint> : !m.replied && <><Field label="Your reply" rows={2} value={text} onChange={setText} /></>}<div className="actions">{m.kind !== 'tag' && !m.replied && <button className="btn solid" disabled={!text.trim() || busy} onClick={() => send(m)}>Post reply on Instagram</button>}{m.url && <a className="btn" href={m.url} target="_blank" rel="noreferrer">Open on Instagram</a>}</div></div>}</li>)}</ul> : data && !o.notes.mentions && <Empty>Nobody has tagged you yet, or Instagram hasn’t shared it.</Empty>}
    <Hint>{o.hook ? 'Tags are looked up every hour. @mentions arrive when Instagram sends a notification.' : 'This shows posts you’re tagged in. @mentions in captions and comments only reach the app through Instagram’s notifications, which aren’t set up yet.'} Mentions in stories aren’t shared with apps.</Hint></>;
}

/** Her own ready answers, one press from any reply box. */
export function Saved({ use, text }: { use: (v: string) => void; text: string }) {
  const all = useAll('snippet').filter((x) => x.type !== 'hook' && x.text), [open, setOpen] = useState(false);
  return <div className="saved"><button className="btn small quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Saved replies</button>{text.trim() && !all.some((x) => x.text === text.trim()) && <button className="btn small quiet" onClick={() => { create('snippet', { type: 'reply', text: text.trim() }); toast('Saved for next time'); }}>Save this one</button>}
    {open && (all.length ? <ul>{all.map((x) => <li key={x.id}><button className="btn small" onClick={() => { use(x.text); setOpen(false); }}>{x.title || x.text}</button></li>)}</ul> : <Hint>None yet. Write a reply and press “Save this one”, or add answers under Questions.</Hint>)}</div>;
}
function Questions() {
  const { data } = useGet<C[]>('/api/comments'), all = useAll('snippet').filter((x) => x.type !== 'hook').sort((a, b) => b.updatedAt - a.updatedAt), asked = (data ?? []).filter((c) => c.sort === 'Question'), [got, setGot] = useState<{ question: string; times: number; answer: string }[] | null>(null), [busy, busily] = useBusy();
  const group = () => busily(async () => { setGot((await askAi('faq', { text: asked.map((c) => c.about || c.text).slice(0, 200).join('\n') })).questions); });
  return <><section><SectionHead title="What people ask most"><button className="btn" disabled={busy || asked.length < 2} onClick={group}>{busy ? 'Reading…' : got ? 'Group again' : 'Group the questions'}</button></SectionHead>{got ? <ul className="rows">{got.sort((a, b) => b.times - a.times).map((q) => <li key={q.question} className="hook"><strong>{q.question}</strong><small>Asked {count(q.times, 'time')}</small><p>{q.answer}</p><div className="actions"><button className="btn small" onClick={() => { create('snippet', { type: 'faq', title: q.question, text: q.answer }); setGot(got.filter((x) => x !== q)); toast('Saved below. Fill in the square brackets.'); }}>Save the answer</button></div></li>)}</ul> : <Empty>{asked.length > 1 ? `${asked.length} questions found in your comments.` : <>Sort your comments first, under <a href="#/instagram/comments">Comments</a>. Questions show up here.</>}</Empty>}</section>
    <section><SectionHead title="Saved replies"><button className="btn" onClick={() => create('snippet', { type: 'reply' })}>Add a reply</button></SectionHead>{all.length ? <ul className="stack">{all.map((x) => <li key={x.id}><Field label="Question or name" value={x.title} onChange={(title) => save('snippet', x.id, { title })} /><Field label="Your answer" value={x.text} rows={2} onChange={(text) => save('snippet', x.id, { text })} /><div className="actions"><button className="btn small" onClick={() => copy(x.text)}>Copy</button><button className="btn small quiet" onClick={() => { remove(x.id); undoable(x.id, 'Reply deleted'); }}>Delete</button></div></li>)}</ul> : <Empty>Answers you save here are one press away in comments and messages.</Empty>}</section></>;
}
