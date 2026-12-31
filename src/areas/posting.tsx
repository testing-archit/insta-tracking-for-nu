// Everything around a post: what travels with it, how it will look, hashtags, pausing and spares.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { adCheck, ALT_MAX, handle, INVITES_MAX, optionsOf, rescues, saysOf, setResults, tagsIn, TRIALS, type Tagged } from '../../shared/areas/posting';
import { Head, useApp } from '../App';
import { get, post, useFiles, useGet, type FileRow } from '../api';
import { n0, Panel } from './posting-bits';
import { Shelf } from '../shelf';
import { contentTabs } from '../screens/Create';
import { create, flush, fromIso, getItem, long, newId, save, sync, today, useAll, useCan, when, type Project } from '../store';
import { Choice, Field, Sheet, src, Switch, toast } from '../ui';

/** Pages anyone can open without signing in, by address. */
export const open: Record<string, () => ReactNode> = {};
const fail = (e: unknown) => toast((e as Error).message);
const at = (ms: number) => new Date(ms).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
type Set = (x: Partial<Project>) => void;
const finals = (p: Project, files?: FileRow[]) => p.finalIds.map((id) => files?.find((f) => f.id === id)).filter((f): f is FileRow => !!f);

// What goes along with the post
export function PostOptions({ p, set }: { p: Project; set: Set }) {
  const { data, reload } = useFiles(), files = finals(p, data?.files), reel = p.format === 'Reel', story = p.format === 'Story', still = p.format === 'Photo' || p.format === 'Carousel', stills = files.filter((f) => f.type === 'image');
  useEffect(() => { if (data && files.length < p.finalIds.length) void reload(); }, [p.finalIds.join()]); // a file uploaded since this opened
  return <>
    <section className="extras"><h2>Along with the post</h2>
      {reel && <><Choice label="Trial reel" value={p.trial} options={[...TRIALS]} onChange={(v) => set({ trial: v as Project['trial'] })} />
        <p className="hint">{p.trial === 'Off' ? 'A trial reel is shown to people who don’t follow you first.' : p.trial === 'Automatic' ? 'Instagram shares it with your followers by itself if it does well.' : 'When you’re happy with it, share it with everyone from the reel in the Instagram app. This app can’t do that step.'}{p.trial !== 'Off' && ' Instagram decides which accounts can use trials, and will refuse if yours can’t yet.'}</p></>}
      {!story && <Names label="Invite collaborators" hint={`Up to ${INVITES_MAX}. The post shows on their profile too if they accept.`} names={p.invites} max={INVITES_MAX} onChange={(invites) => set({ invites })} />}
      <TagPeople p={p} files={files} set={set} />
      {!story && <Place p={p} set={set} />}
      {reel && <Field label="Name for the sound" value={p.audioName} onChange={(audioName) => set({ audioName })} placeholder="Terrace version, Avni" hint="For your own sound only. Instagram lets you name it once." />}
      {still && stills.map((f) => <AltText key={f.id} p={p} f={f} n={stills.length > 1 ? stills.indexOf(f) + 1 : 0} />)}
      {!story && <Field label="First comment" value={p.firstComment} rows={2} onChange={(firstComment) => set({ firstComment })} hint={p.firstComment ? 'Goes up once, right after the post, as part of what you approve.' : 'For hashtags, credits or a question. Goes up by itself after the post.'} />}
      {!story && <Switch label="Made or changed with AI" hint="Puts Instagram’s AI label on it. For realistic pictures, video or sound made with AI." on={p.aiMade} onChange={(aiMade) => set({ aiMade })} />}
      <Switch label="Keep as a spare" hint="Finished, with no day set. It’s offered when another post isn’t ready." on={p.spare} onChange={(spare) => set({ spare })} />
    </section>
    {p.dealId && <AdLabel p={p} set={set} files={files} />}
  </>;
}
function Names({ label, hint, names, max, onChange }: { label: string; hint: string; names: string[]; max: number; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('');
  const add = () => { const n = handle(text); if (n && !names.includes(n)) onChange([...names, n]); setText(''); };
  return <div className="names">{names.length < max && <form onSubmit={(e) => { e.preventDefault(); add(); }}><Field label={label} value={text} onChange={setText} placeholder="@name" hint={hint} /><button className="btn">Invite</button></form>}
    {names.length >= max && <p className="names-full"><b>{label}</b></p>}
    {names.length > 0 && <ul className="name-list">{names.map((n) => <li key={n}><span>@{n}</span><button className="btn small quiet" aria-label={`Remove @${n}`} onClick={() => onChange(names.filter((x) => x !== n))}>Remove</button></li>)}</ul>}</div>;
}
/** On a photo the tag sits where she taps. A video only takes names. */
function TagPeople({ p, files, set }: { p: Project; files: FileRow[]; set: Set }) {
  const able = files.filter((f) => f.type === 'image' || (f.type === 'video' && p.format !== 'Carousel')), [slide, setSlide] = useState(0), f = able[Math.min(slide, able.length - 1)], [spot, setSpot] = useState<{ x: number; y: number } | null>(null), [name, setName] = useState('');
  if (!f) return null;
  const mine = p.tagged.filter((t) => t.fileId === f.id), image = f.type === 'image';
  const add = () => { const n = handle(name); if (!n) return; const t: Tagged = { id: newId(), fileId: f.id, name: n, x: spot?.x ?? 0.5, y: spot?.y ?? 0.5 }; set({ tagged: [...p.tagged.filter((x) => p.finalIds.includes(x.fileId) && !(x.fileId === f.id && x.name === n)), t] }); setName(''); setSpot(null); };
  return <div className="tagging">
    {able.length > 1 && <Choice label="Tag people on" value={`Slide ${p.finalIds.indexOf(f.id) + 1}`} options={able.map((x) => `Slide ${p.finalIds.indexOf(x.id) + 1}`)} onChange={(v) => { setSlide(able.findIndex((x) => `Slide ${p.finalIds.indexOf(x.id) + 1}` === v)); setSpot(null); }} />}
    {image && <button type="button" className="tag-photo" aria-label="Tap the photo where the person is" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setSpot(e.detail ? { x: +((e.clientX - r.left) / r.width).toFixed(3), y: +((e.clientY - r.top) / r.height).toFixed(3) } : { x: 0.5, y: 0.5 }); }}><img src={src(f)} alt="" />{mine.map((t) => <i key={t.id} style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}>{t.name}</i>)}{spot && <i className="new" style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}>{handle(name) || 'Who?'}</i>}</button>}
    <form onSubmit={(e) => { e.preventDefault(); add(); }}><Field label="Tag a person or brand" value={name} onChange={setName} placeholder="@name" hint={image ? 'Tap the photo first to choose where the tag sits.' : 'On a video the tag has no fixed spot.'} /><button className="btn">Tag</button></form>
    {mine.length > 0 && <ul className="name-list">{mine.map((t) => <li key={t.id}><span>@{t.name}</span><button className="btn small quiet" aria-label={`Remove tag @${t.name}`} onClick={() => set({ tagged: p.tagged.filter((x) => x.id !== t.id) })}>Remove</button></li>)}</ul>}
  </div>;
}
function Place({ p, set }: { p: Project; set: Set }) {
  const [q, setQ] = useState(''), [got, setGot] = useState<{ id: string; name: string; where: string }[] | null>(null), [busy, setBusy] = useState(false), [why, setWhy] = useState('');
  if (p.placeId && !why) return <div className="names"><p className="names-full"><b>Location</b></p><ul className="name-list"><li><span>{p.placeName || `Page ${p.placeId}`}</span><button className="btn small quiet" onClick={() => set({ placeId: '', placeName: '' })}>Remove location</button></li></ul></div>;
  const find = async () => { setBusy(true); setWhy(''); try { setGot(await get(`/api/posting/places?q=${encodeURIComponent(q)}`)); } catch (e) { setGot(null); setWhy((e as Error).message); } setBusy(false); };
  return <div className="names"><form onSubmit={(e) => { e.preventDefault(); void find(); }}><Field label="Location" value={q} onChange={setQ} placeholder="Café, venue or city" /><button className="btn" disabled={busy || q.trim().length < 2}>{busy ? 'Looking…' : 'Find'}</button></form>
    {why && <><p className="hint">{why}</p><Field label="Page number" inputMode="numeric" value={p.placeId} onChange={(placeId) => set({ placeId: placeId.replace(/\D/g, ''), placeName: q })} hint="On the place’s Facebook Page, under About, Page transparency." /></>}
    {got && (got.length ? <ul className="rows">{got.map((x) => <li key={x.id}><button className="row" onClick={() => { set({ placeId: x.id, placeName: x.name }); setGot(null); setQ(''); }}><span><strong>{x.name}</strong><small>{x.where}</small></span></button></li>)}</ul> : <p className="hint">No place with an address by that name.</p>)}</div>;
}
function AltText({ p, f, n }: { p: Project; f: FileRow; n: number }) {
  const [busy, setBusy] = useState(false), text = p.alts.find((a) => a.fileId === f.id)?.text ?? '';
  const put = (v: string) => { const now = getItem('project', p.id)!; save('project', p.id, { alts: [...now.alts.filter((a) => a.fileId !== f.id && now.finalIds.includes(a.fileId)), ...(v ? [{ fileId: f.id, text: v }] : [])] }); };
  const draft = async () => { setBusy(true); try { await flush(); put((await post('/api/posting/alt', { projectId: p.id, fileId: f.id })).text.slice(0, ALT_MAX)); toast('Drafted. Check it says what’s really there.', () => put(text)); } catch (e) { fail(e); } setBusy(false); };
  return <Field label={n ? `Alt text, picture ${n}` : 'Alt text'} value={text} rows={2} onChange={put} hint="Read aloud to people who can’t see the photo. Say what’s in it." aside={<button className="btn small" disabled={busy} onClick={draft}>{busy ? 'Looking…' : 'Draft it'}</button>} />;
}
function AdLabel({ p, set, files }: { p: Project; set: Set; files: FileRow[] }) {
  const f = files[0], length = f?.type === 'video' && f.info.duration ? f.info.duration : null, found = adCheck(p, length), show = length !== null || p.format === 'Story';
  return <section className="ad-check"><h2>Ad label</h2>
    <ul className="findings-list">{found.map((x) => <li key={x.text} className={x.ok ? 'ok' : 'look'}><b>{x.ok ? 'Good' : 'Look'}</b><span>{x.text}</span></li>)}</ul>
    {show && <div className="pair"><Field label="Words on screen" value={p.adOnScreen} onChange={(adOnScreen) => set({ adOnScreen })} placeholder="Ad" />{length !== null && <Field label="Seconds it stays up" inputMode="numeric" value={p.adSeconds} onChange={(adSeconds) => set({ adSeconds })} />}</div>}
    <p className="hint">A guide based on summaries of India’s ASCI rules, not legal advice. Free products count as brand work too. Instagram’s own “Paid partnership” label can only be added in the Instagram app.</p></section>;
}

// Hashtags
export function TagSets({ p, set }: { p: Project; set: Set }) {
  const sets = useAll('tagset').filter((t) => tagsIn(t.tags).length), [open, setOpen] = useState(false), here = tagsIn(p.caption);
  const add = (tags: string, where: 'caption' | 'firstComment') => { const old = p[where], has = tagsIn(old), more = tagsIn(tags).filter((t) => !has.includes(t)); if (!more.length) return toast('Those hashtags are already there'); set({ [where]: `${old.trimEnd()}${old.trim() ? '\n\n' : ''}${more.join(' ')}` }); toast('Hashtags added', () => set({ [where]: old })); setOpen(false); };
  const keep = () => { create('tagset', { title: p.pillar || p.title || 'Hashtags', tags: here.join(' ') }); toast('Saved as a hashtag set'); };
  return <div className="actions"><button className="btn small" onClick={() => setOpen(true)}>Hashtag sets</button>{here.length > 1 && !sets.some((s) => tagsIn(s.tags).join() === here.join()) && <button className="btn small quiet" onClick={keep}>Save these hashtags</button>}
    {open && <Sheet label="Hashtag sets" onClose={() => setOpen(false)}>{sets.length ? <ul className="set-pick">{sets.map((s) => <li key={s.id}><strong>{s.title || 'Untitled'}</strong><p>{tagsIn(s.tags).join(' ')}</p><div className="actions"><button className="btn small solid" onClick={() => add(s.tags, 'caption')}>Add to caption</button>{p.format !== 'Story' && <button className="btn small" onClick={() => add(s.tags, 'firstComment')}>Add to first comment</button>}</div></li>)}</ul> : <p className="empty">No sets yet. Save the ones you use together under Content, Hashtags.</p>}</Sheet>}</div>;
}
interface Lib { id: string; type: string; caption: string; at: number; metrics: { views?: number } }
export function Hashtags() {
  const lib = useGet<Lib[]>('/api/instagram/posts').data ?? [], sets = useAll('tagset'), by = useMemo(() => new Map(sets.map((s) => [s.id, setResults(s.tags, lib)])), [sets, lib]);
  const best = Math.max(1, ...[...by.values()].map((r) => r.views ?? 0), [...by.values()][0]?.usual ?? 0), usual = [...by.values()][0]?.usual ?? null, rows = sets.filter((s) => by.get(s.id)?.views != null).sort((a, b) => by.get(b.id)!.views! - by.get(a.id)!.views!);
  return <Shelf kind="tagset" label="Hashtag set" add="New set" sub="Hashtags you use together, and how posts with them did." tabs={contentTabs('hashtags')} empty="No sets yet. Save the hashtags you type again and again, then add them to a caption in one press."
    above={rows.length > 0 && <Panel title="Middle views by set"><ul className="set-bars">{rows.map((s) => { const r = by.get(s.id)!; return <li key={s.id}><span>{s.title || 'Untitled'}<small>{r.counted} {r.counted === 1 ? 'post' : 'posts'}{r.counted < 3 ? ', too few to trust' : ''}</small></span><i><b style={{ width: `${(r.views! / best) * 100}%` }} className={r.counted < 3 ? 'weak' : ''} />{usual !== null && <u style={{ left: `${(usual / best) * 100}%` }} />}</i><em>{n0(r.views!)}</em></li>; })}</ul><p className="under-chart">{usual !== null && `The line is your middle post, ${n0(usual)} views. `}A set doing well doesn’t prove the hashtags did it.</p></Panel>}
    line={(s) => { const r = by.get(s.id); return { title: s.title || 'Untitled', note: tagsIn(s.tags).join(' ') || 'No hashtags yet', end: <>{tagsIn(s.tags).length}<small>{r?.used ? `used ${r.used} ${r.used === 1 ? 'time' : 'times'}` : 'not used yet'}</small></> }; }}>
    {(s, set) => { const n = tagsIn(s.tags).length; return <><Field label="Name" value={s.title} onChange={(title) => set({ title })} autoFocus={!s.title} placeholder="Covers in Hindi" /><Field label="Hashtags" value={s.tags} rows={4} onChange={(tags) => set({ tags })} placeholder="#hindicover #terracesessions" hint={n > 30 ? `${n} hashtags. Instagram allows 30 on a post.` : `${n} ${n === 1 ? 'hashtag' : 'hashtags'}. A post counts for this set when its caption has all of them.`} /></>; }}
  </Shelf>;
}

// The last look
/** The parts of the screen Instagram covers with its own buttons. Drawn by eye, not from a published figure. */
export function Covered() { return <div className="covered" aria-hidden="true"><i className="top"><b>Reels</b></i><i className="side">{['Like', 'Comment', 'Send', 'Save', 'More'].map((x) => <b key={x}>{x}</b>)}</i><i className="low"><b>Your name</b><b>Caption and sound</b></i></div>; }
export function CapPreview({ p, name }: { p: Project; name: string }) {
  const [all, setAll] = useState(false), [cut, setCut] = useState(false), box = useRef<HTMLParagraphElement>(null);
  useEffect(() => { const f = () => { const b = box.current; if (b && !all) setCut(b.scrollHeight > b.clientHeight + 2); }; f(); void document.fonts.ready.then(f); }, [p.caption, p.format, all]);
  if (p.format === 'Story' || !p.caption) return <p className="cap">{p.format === 'Story' ? 'Stories don’t carry a caption.' : 'No caption yet.'}</p>;
  return <div className="cap-fold"><p ref={box} className={`cap ${all ? '' : `fold ${p.format === 'Reel' ? 'one' : ''}`}`}><b>{name}</b> {p.caption}</p>{(cut || all) && <><button className="btn small quiet" onClick={() => setAll(!all)}>{all ? 'less' : 'more'}</button>{!all && <p className="hint">About this much shows before “more”. Put what matters first.</p>}</>}</div>;
}
export function Going({ p }: { p: Project }) { const says = saysOf(optionsOf(p)); return says.length ? <section><h2>Going along with it</h2><dl className="going">{says.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section> : null; }

// Pausing
interface Row { projectId: string; title: string; runAt: number }
interface Pause { paused: { at: number; by: string } | null; held: Row[]; waiting: Row[] }
export function PauseBar({ quiet }: { quiet?: boolean }) {
  const { data, reload, setData } = useGet<Pause>('/api/posting/pause', () => 30_000), may = useCan('post'), [busy, setBusy] = useState(false);
  if (!data || (!data.paused && !data.held.length && (quiet || !data.waiting.length))) return null;
  const run = async (f: () => Promise<unknown>, said: string) => { setBusy(true); try { await flush(); await f(); await sync(); toast(said); } catch (e) { fail(e); } await reload(); setBusy(false); };
  const flip = (on: boolean) => run(async () => setData(await post('/api/posting/pause', { on })), on ? 'Posting is paused' : 'Posting is on again');
  return <section className={`pausebar ${data.paused ? 'on' : ''}`} aria-label="Scheduled posting">
    <div><p><b>{data.paused ? 'Posting is paused' : data.held.length ? 'These missed their time during the pause' : `${data.waiting.length} ${data.waiting.length === 1 ? 'post' : 'posts'} scheduled`}</b><small>{data.paused ? `${data.paused.by ? `By ${data.paused.by}, ` : ''}${at(data.paused.at)}. Approvals are kept and nothing goes out.` : data.held.length ? 'Nothing goes out until you choose.' : `Next: ${data.waiting[0].title}, ${at(data.waiting[0].runAt)}`}</small></p>
      {may && (data.paused ? <button className="btn solid" disabled={busy} onClick={() => flip(false)}>Start posting again</button> : data.waiting.length > 0 && <button className="btn" disabled={busy} onClick={() => flip(true)}>Pause all posts</button>)}</div>
    {data.held.length > 0 && <ul>{data.held.map((x) => <li key={x.projectId}><span><strong>{x.title}</strong><small>Was due {at(x.runAt)}</small></span>{data.paused ? <a className="btn small" href={`#/content/review/${x.projectId}`}>Look at it</a> : may && <Held id={x.projectId} busy={busy} run={run} />}</li>)}</ul>}
  </section>;
}
export function Held({ id, busy, run }: { id: string; busy: boolean; run: (f: () => Promise<unknown>, said: string) => Promise<void> }) {
  const [pick, setPick] = useState(false), p = getItem('project', id), [date, setDate] = useState(today()), [time, setTime] = useState(p?.time || '18:00');
  return pick ? <form className="held-pick" onSubmit={(e) => { e.preventDefault(); save('project', id, { date, time }); void run(() => post(`/api/posting/held/${id}`, { when: 'scheduled' }), 'New time set'); }}><Field label="New day" type="date" value={date} onChange={setDate} /><Field label="New time" type="time" value={time} onChange={setTime} /><button className="btn small solid" disabled={busy || !date}>Set</button></form>
    : <div className="actions"><button className="btn small solid" disabled={busy} onClick={() => void run(() => post(`/api/posting/held/${id}`, { when: 'now' }), 'On its way')}>Post it now</button><button className="btn small" disabled={busy} onClick={() => setPick(true)}>Pick a new time</button></div>;
}
const SAYS: Record<string, string> = { waiting: 'First comment goes up in a moment.', sending: 'Adding the first comment.', sent: 'First comment added.', held: 'First comment held.', failed: 'First comment didn’t go up.', unsure: 'Not sure the first comment went up.' };
export function CommentState({ a, projectId, reload }: { a: { comment_state?: string; comment_error?: string }; projectId: string; reload: () => unknown }) {
  const may = useCan('post'), [busy, setBusy] = useState(false); if (!a.comment_state) return null;
  return <div className="comment-state"><p>{SAYS[a.comment_state]}{a.comment_error && ` ${a.comment_error}`}</p>{may && ['failed', 'held'].includes(a.comment_state) && <button className="btn small" disabled={busy} onClick={async () => { setBusy(true); try { await post(`/api/posting/comment/${projectId}`); toast('Sending the comment'); } catch (e) { fail(e); } await reload(); setBusy(false); }}>Send the comment</button>}</div>;
}

// Spares
export function Rescue() {
  const { edit } = useApp(), { risky, spares } = rescues(useAll('project'), today()); if (!risky.length) return null;
  const swap = (a: Project, b: Project) => { save('project', b.id, { date: a.date, time: a.time }); save('project', a.id, { date: '' }); toast(`${b.title || 'The spare'} takes ${when(a.date)}. It still needs your approval.`, () => { save('project', a.id, { date: a.date }); save('project', b.id, { date: b.date, time: b.time }); }); edit('project', b.id); };
  return <section className="rescue"><h2>Not ready yet</h2><ul>{risky.map((a) => <li key={a.id}><p><strong>{a.title || 'Untitled'}</strong><small>Due {when(a.date)}, with no finished file.</small></p>{spares.length ? <div className="spares">{spares.slice(0, 3).map((b) => <button key={b.id} className="spare" onClick={() => swap(a, b)}><img src={`/api/files/${b.coverId || b.finalIds[0]}/thumb`} alt="" /><span><b>Use “{b.title || 'Untitled'}”</b><small>{b.format}, finished</small></span></button>)}</div> : <p className="hint">No spare to offer. Finish something without a day and turn on “Keep as a spare”.</p>}</li>)}</ul></section>;
}

// The profile grid
export function GridPage({ tabs }: { tabs: ReactNode }) {
  const { edit } = useApp(), lib = useGet<Lib[]>('/api/instagram/posts').data ?? [], all = useAll('project'), now = today(), [pick, setPick] = useState('');
  const planned = all.filter((p) => p.date >= now && p.stage !== 'Published' && p.format !== 'Story').sort((a, b) => (b.date + (b.time || '18:00')).localeCompare(a.date + (a.time || '18:00'))), trials = planned.filter((p) => p.format === 'Reel' && p.trial !== 'Off').length, shown = planned.filter((p) => p.format !== 'Reel' || p.trial === 'Off');
  const up = lib.filter((x) => x.type !== 'Story').slice(0, Math.max(9, 24 - shown.length)), p = shown.find((x) => x.id === pick), at = shown.findIndex((x) => x.id === pick);
  const swap = (a: Project, b: Project) => { const put = (x: Project, y: Project) => save('project', x.id, { date: y.date, time: y.time }); put(a, b); put(b, a); toast('Swapped', () => { put(a, a); put(b, b); }); };
  const free = (x?: Project) => (x && x.stage !== 'Scheduled' && p?.stage !== 'Scheduled' ? x : undefined), earlier = free(shown[at + 1]), later = free(shown[at - 1]);
  return <><Head>Your profile with what’s coming, newest first.</Head>{tabs}
    <div className="grid-page"><section><div className="ig-grid">{shown.map((x) => { const f = x.coverId || x.finalIds[0]; return <button key={x.id} aria-pressed={pick === x.id} aria-label={`${x.title || 'Untitled'}, ${long(x.date)}`} onClick={() => setPick(pick === x.id ? '' : x.id)}>{f ? <img src={`/api/files/${f}/thumb`} alt="" loading="lazy" /> : <span>{x.title || 'Untitled'}</span>}<em>{fromIso(x.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</em></button>; })}
      {up.map((x) => <a key={x.id} href={`#/instagram/posts/${x.id}`} aria-label={x.caption.split('\n')[0].slice(0, 60) || x.type}><img src={`/api/instagram/thumb/${x.id}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.hidden = true; }} /><span>{x.caption.split('\n')[0].slice(0, 40) || x.type}</span></a>)}</div>
      {!shown.length && !up.length && <p className="empty">Nothing planned with a day yet, and no posts from Instagram.</p>}</section>
      <section><h2>{p ? p.title || 'Untitled' : 'Coming up'}</h2>{p ? <><p className="lead">{p.stage === 'Scheduled' ? 'Approved for' : 'Planned for'} {long(p.date)}{p.time && `, ${p.time}`}.</p><div className="actions"><button className="btn solid" onClick={() => edit('project', p.id)}>Open project</button>{earlier && <button className="btn" onClick={() => swap(p, earlier)}>Move earlier</button>}{later && <button className="btn" onClick={() => swap(p, later)}>Move later</button>}</div>{p.stage === 'Scheduled' && <p className="hint">Cancel its schedule first to move it.</p>}</> : <p className="lead">{shown.length ? `${shown.length} planned. Tap one to see it or swap its place.` : 'Give a project a day and it shows here.'}</p>}
        {trials > 0 && <p className="hint">{trials} trial {trials === 1 ? 'reel is' : 'reels are'} left out, because {trials === 1 ? 'it goes' : 'they go'} to people who don’t follow you first.</p>}<p className="hint">Crops are close to Instagram’s, not exact.</p></section></div></>;
}

// Covers
/** Ten frames from across the video. Tapping one jumps to it. */
export function FrameStrip({ f, at, onPick }: { f: FileRow; at: number; onPick: (s: number) => void }) {
  const [pics, setPics] = useState<{ s: number; url: string }[]>([]), d = f.info.duration || 1;
  useEffect(() => {
    let on = true; setPics([]); const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src(f);
    void (async () => {
      await new Promise((r, no) => { v.onloadeddata = r; v.onerror = no; }); const c = document.createElement('canvas'); c.height = 128; c.width = Math.round((128 * v.videoWidth) / v.videoHeight) || 72;
      for (let i = 0; i < 10 && on; i++) { const s = +(((i + 0.5) / 10) * d).toFixed(2); await new Promise((r) => { v.onseeked = r; v.currentTime = s; }); c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height); const url = c.toDataURL('image/jpeg', 0.7); if (on) setPics((x) => [...x, { s, url }]); }
    })().catch(() => {});
    return () => { on = false; v.removeAttribute('src'); v.load(); };
  }, [f.id]);
  const near = pics.reduce((a, b) => (Math.abs(b.s - at) < Math.abs(a - at) ? b.s : a), pics[0]?.s ?? 0), step = (n: number) => onPick(Math.min(d, Math.max(0, +(at + n).toFixed(2))));
  return <div className="frame-strip"><div>{pics.map((x) => <button key={x.s} type="button" aria-label={`Frame at ${x.s.toFixed(1)} seconds`} aria-pressed={x.s === near} onClick={() => onPick(x.s)}><img src={x.url} alt="" /></button>)}</div><p><button type="button" className="btn small" onClick={() => step(-0.1)}>Back a little</button><span>{at.toFixed(1)} s</span><button type="button" className="btn small" onClick={() => step(0.1)}>On a little</button></p></div>;
}
/** Uses the frame itself, with nothing drawn on it. */
export function PlainFrame({ p, f, at, onDone }: { p: Project; f?: FileRow; at: number; onDone: () => void }) { return p.format === 'Reel' && f?.type === 'video' && f.id === p.finalIds[0] ? <button className="btn" onClick={() => { save('project', p.id, { coverAt: at, coverId: '' }); toast(`Cover is the frame at ${at.toFixed(1)} seconds`); onDone(); }}>Use the frame as it is</button> : null; }
