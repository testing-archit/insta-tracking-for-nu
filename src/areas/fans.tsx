// Fans: song requests ranked, comments into ideas, notes on regulars, a cover over unkind words, brand enquiries, the 24-hour clock and nice things.
import { useEffect, useState, type ReactNode } from 'react';
import { CLOSING, leftWords, rankRequests, unkind } from '../../shared/areas/fans';
import { useApp } from '../App';
import { post, useGet } from '../api';
import { n0 } from '../charts';
import { Icon } from '../icons';
import { ago, create, fromIso, remove, restore, save, savePrefs, useAll, useCan, useItem, usePrefs, type Item } from '../store';
import { Field, Select, Sheet, Switch, toast, undoable } from '../ui';

/** Pages anyone can open without signing in, by address. */
export const open: Record<string, () => ReactNode> = {};

interface Said { id: string; mediaId?: string; text: string; username: string; at: string; sort: string; about: string; post: string; hidden?: boolean; replied?: boolean }
const ms = (at: string) => Date.parse(at.replace('+0000', 'Z')) || 0, date = (n: number) => new Date(n).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), oops = (e: unknown) => toast((e as Error).message);
const people = (n: number) => `${n0(n)} ${n === 1 ? 'person' : 'people'}`;

// Song requests, by how many people asked
export function RequestRanks({ comments }: { comments: Said[] }) {
  const { edit } = useApp(), songs = useAll('song'), projects = useAll('project'), list = rankRequests(comments.filter((c) => !c.hidden)), top = Math.max(1, ...list.map((r) => r.people)), [who, setWho] = useState<string | null>(null);
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const add = (title: string, asks: number) => create('song', { title, notes: `Asked for in comments ${asks} ${asks === 1 ? 'time' : 'times'}` });
  return <ol className="asked">{list.map((r, i) => {
    const song = r.title ? songs.find((s) => same(s.title, r.title)) : undefined, made = song && projects.filter((p) => p.songId === song.id).sort((a, b) => Number(b.stage === 'Published') - Number(a.stage === 'Published'))[0], day = made?.publishedOn || made?.date;
    return <li key={r.key || 'none'}><b className="place">{r.key ? i + 1 : ''}</b><div><strong>{r.title || 'No song named'}</strong><i className="thin-bar"><u style={{ width: `${(r.people / top) * 100}%` }} /></i>
      <p>{people(r.people)}{r.asks > r.people && `, ${r.asks} comments`}, last {ago(r.last)}{made && <> · <a href={`#/content/project/${made.id}`}>{made.stage === 'Published' ? `Posted${day ? ` ${fromIso(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}` : 'Reel planned'}</a></>}</p>
      {who === r.key && <div className="askers">{r.who.length > 0 && <p>{r.who.map((u) => `@${u}`).join(', ')}</p>}{r.texts.slice(0, 5).map((t, n) => <q key={n}>{t}</q>)}</div>}</div>
      <div className="actions">{r.title && (song ? <button className="btn small" onClick={() => edit('song', song.id)}>In your songs</button> : <button className="btn small" onClick={() => { add(r.title, r.asks); toast('Added to your songs'); }}>Add to songs</button>)}
        {r.title && !made && <button className="btn small" onClick={() => edit('project', create('project', { title: `Singing ${r.title}`, songId: song?.id ?? add(r.title, r.asks), pillar: 'Music', stage: 'Planning', brief: `${people(r.people)} asked for this in comments.` }))}>Plan a reel</button>}
        <button className="btn small quiet" aria-expanded={who === r.key} onClick={() => setWho(who === r.key ? null : r.key)}>Who asked</button></div></li>;
  })}</ol>;
}

// Unkind comments are covered on this screen. Nothing changes on Instagram.
const useUnkind = () => { const p = usePrefs(); return (c: { text: string; sort?: string }) => (p.coverUnkind ?? true) && unkind(c, p.coverWords ?? ''); };
export const CoveredText = ({ c }: { c: { text: string; sort?: string } }) => { const hide = useUnkind(); return <>{hide(c) ? 'Covered, may be unkind' : c.text || 'No text'}</>; };
export function useCover(list: Said[]) {
  const hide = useUnkind(), on = usePrefs().coverUnkind ?? true, [shown, setShown] = useState<string[]>([]), [set, setSet] = useState(false), all = list.filter(hide), n = all.filter((c) => !shown.includes(c.id)).length;
  const over = (c: Said) => hide(c) && !shown.includes(c.id);
  return {
    over,
    note: (c: Said) => <div className="covered"><p>This may be unkind, so it’s covered. It’s still on Instagram, and nothing about it has changed there.</p><button className="btn" onClick={() => setShown([...shown, c.id])}>Show it</button></div>,
    bar: list.length > 0 && <p className="cover-bar"><span>{!on ? 'Unkind comments aren’t being covered.' : n ? `${n} ${n === 1 ? 'comment here is' : 'comments here are'} covered. ${n === 1 ? 'It' : 'They'} may be unkind.` : all.length ? 'You’ve uncovered the unkind ones.' : 'Nothing here looks unkind.'}</span>{n > 0 && <button className="btn small quiet" onClick={() => setShown([...new Set([...shown, ...all.map((c) => c.id)])])}>{n === 1 ? 'Uncover it' : `Uncover all ${n}`}</button>}{on && all.length > n && <button className="btn small quiet" onClick={() => setShown([])}>Cover again</button>}<button className="btn small quiet" onClick={() => setSet(true)}>What gets covered</button></p>,
    sheet: set && <CoverSheet onClose={() => setSet(false)} />,
  };
}
function CoverSheet({ onClose }: { onClose: () => void }) {
  const p = usePrefs();
  return <Sheet label="What gets covered" onClose={onClose}><Switch label="Cover unkind comments" hint="Only here, on your own screens. Nobody on Instagram sees a difference." on={p.coverUnkind ?? true} onChange={(coverUnkind) => savePrefs({ coverUnkind })} />
    <Field label="Your own words to cover" rows={3} value={p.coverWords ?? ''} onChange={(coverWords) => savePrefs({ coverWords })} placeholder="One on each line, or with commas" hint="Any comment with one of these is covered." /><p className="hint">Comments sorted as unkind are covered too. Ones that haven’t been sorted yet are checked against a short list of insults. It can miss some, or cover one that’s fine, so covered comments are always counted and one tap shows them.</p></Sheet>;
}

// Notes about people
const fanId = (username: string) => `fan-${username.toLowerCase()}`.slice(0, 64);
const WHO = ['Friend', 'Family', 'Loyal listener', 'Musician', 'Creator', 'Brand or press'];
export function FanSheet({ username, onClose }: { username: string; onClose: () => void }) {
  const id = fanId(username), f = useItem('fan', id), said = (useGet<Said[]>('/api/comments').data ?? []).filter((c) => c.username === username).sort((a, b) => ms(b.at) - ms(a.at)), songs = [...new Set(said.filter((c) => c.sort === 'Song request' && c.about).map((c) => c.about))];
  const set = (p: Partial<Item<'fan'>>) => save('fan', id, { username, deleted: false, ...p }), done = () => { if (f && !f.note.trim() && !f.who) remove(id); onClose(); };
  return <Sheet label={`@${username}`} onClose={done} foot={<><a className="btn" href={`https://www.instagram.com/${encodeURIComponent(username)}/`} target="_blank" rel="noreferrer">Open on Instagram</a>{f && <button className="btn quiet" onClick={() => { remove(id); undoable(id, 'Note deleted'); onClose(); }}>Delete note</button>}</>}>
    <Field label="Your note" rows={4} value={f?.note ?? ''} onChange={(note) => set({ note })} placeholder="Came to the open mic, loves old ghazals" hint="Private. Only people who can read comments here see it, and it never goes to the AI." />
    <Select label="Who are they?" value={f?.who ?? ''} onChange={(who) => set({ who })} options={[['', 'Not set'], ...WHO.map((w): [string, string] => [w, w])]} />
    {songs.length > 0 && <section><h3>Songs they asked for</h3><p>{songs.join(', ')}</p></section>}
    {said.length > 0 && <section><h3>What they’ve said</h3><ul className="rows">{said.slice(0, 12).map((c) => <li key={c.id}><div className="row still"><span><strong><CoveredText c={c} /></strong><small>on “{c.post || 'a post'}”</small></span><em>{ago(ms(c.at))}</em></div></li>)}</ul></section>}</Sheet>;
}
/** One line about someone, wherever their name comes up. */
export function FanLine({ username }: { username: string }) {
  const f = useItem('fan', username ? fanId(username) : undefined), [open, setOpen] = useState(false);
  if (!username) return null;
  return <><button className={`fan-line${f?.note || f?.who ? '' : ' none'}`} onClick={() => setOpen(true)}>{f?.note || f?.who ? <>{f.who && <b>{f.who}</b>}<span>{f.note}</span></> : `Add a note about @${username}`}</button>{open && <FanSheet username={username} onClose={() => setOpen(false)} />}</>;
}
interface Person { username: string; comments: number; posts: number; answered: number; last: string; lastText: string }
export function Regulars() {
  const { data, error } = useGet<Person[]>('/api/instagram/people'), notes = useAll('fan'), [open, setOpen] = useState(''), [find, setFind] = useState(''), q = find.trim().toLowerCase().replace(/^@/, '');
  const noted = new Map(notes.map((f) => [f.username.toLowerCase(), f])), rest = notes.filter((f) => data && !data.some((p) => p.username.toLowerCase() === f.username.toLowerCase())), fits = (u: string) => { const f = noted.get(u.toLowerCase()); return !q || `${u} ${f?.note ?? ''} ${f?.who ?? ''}`.toLowerCase().includes(q); };
  const top = Math.max(1, ...(data ?? []).map((p) => p.comments)), row = (u: string, p?: Person) => { const f = noted.get(u.toLowerCase()); return <li key={u}><button className="fan" onClick={() => setOpen(u)}><i aria-hidden="true">{(/[a-z0-9]/i.exec(u)?.[0] ?? '?').toUpperCase()}</i><span><strong>@{u}{f?.who && <b>{f.who}</b>}</strong>{f?.note ? <span className="fan-note">{f.note}</span> : p && <small>“<CoveredText c={{ text: p.lastText, sort: 'Praise' }} />”</small>}{p && <span className="thin-bar"><u style={{ width: `${(p.comments / top) * 100}%` }} /></span>}</span><em>{p ? <>{p.comments} comments<small>on {p.posts} {p.posts === 1 ? 'post' : 'posts'}{p.answered < p.comments && `, ${p.comments - p.answered} unanswered`}</small></> : <small>From your notes</small>}</em></button></li>; };
  return <>{error && <p className="error">{error}</p>}
    {(data?.length || notes.length) ? <><div className="field fan-find"><label htmlFor="fan-find">Find someone</label><input id="fan-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="A name, or a word from your note" /></div><ul className="fans">{data?.filter((p) => fits(p.username)).map((p) => row(p.username, p))}{rest.filter((f) => fits(f.username)).map((f) => row(f.username))}</ul></> : data && <p className="empty">Nobody has commented more than once on the posts read so far. This fills in as comments come in.</p>}
    <p className="hint">People who comment often, counted from comments this app has read. Tap someone to write a note about them. It’s all kept on this server and never sent to the AI.</p>{open && <FanSheet username={open} onClose={() => setOpen('')} />}</>;
}

// Nice things: her own copy of kind words
export function KeepIt({ from, id, text, username, about, at, small }: { from: 'comment' | 'message'; id: string; text: string; username: string; about: string; at: number; small?: boolean }) {
  const have = useAll('kept').find((k) => k.sourceId === id);
  if (!text.trim()) return null;
  const flip = () => { if (have) { remove(have.id); toast('Taken out of Nice things', () => restore(have.id)); } else { create('kept', { from, sourceId: id, text: text.slice(0, 4000), username, about, at }); toast('Kept in Nice things'); } };
  return <button className={`${small ? 'keep-mini' : 'btn'}${have ? ' kept' : ''}`} aria-pressed={!!have} aria-label={small ? (have ? 'Take out of Nice things' : 'Keep in Nice things') : undefined} title={small ? 'Keep in Nice things' : undefined} onClick={flip}><Icon name="heart" />{!small && (have ? 'Kept' : 'Keep')}</button>;
}
export function NiceThings() {
  const list = useAll('kept').sort((a, b) => b.at - a.at), comments = useGet<Said[]>('/api/comments').data ?? [], hide = useUnkind(), [n, setN] = useState(() => Math.floor(Math.random() * 1000)), [mine, setMine] = useState(''), [by, setBy] = useState(''), pick = list.length ? list[n % list.length] : null;
  const praise = comments.filter((c) => c.sort === 'Praise' && !c.hidden && c.text.trim().length > 12 && !hide(c) && !list.some((k) => k.sourceId === c.id)).sort((a, b) => ms(b.at) - ms(a.at)).slice(0, 6);
  const where = (k: Item<'kept'>) => [k.username && (k.from === 'other' ? k.username : `@${k.username}`), k.from === 'comment' ? `on “${k.about || 'a post'}”` : k.from === 'message' ? 'in a message' : '', k.at ? date(k.at) : ''].filter(Boolean).join(', ');
  return <>{pick && <section className="nice-one"><blockquote>{pick.text}</blockquote><footer><span>{where(pick)}</span>{list.length > 1 && <button className="btn small" onClick={() => setN(n + 1)}>Another one</button>}</footer></section>}
    {!list.length && <p className="empty">Nothing kept yet. Press the heart on a comment or message that made you smile, and it stays here for the harder days.</p>}
    {list.length > 0 && <ul className="nice">{list.map((k) => <li key={k.id}><p>{k.text}</p><footer><small>{where(k)}</small><button className="btn small quiet" aria-label={`Remove: ${k.text.slice(0, 40)}`} onClick={() => { remove(k.id); undoable(k.id, 'Removed'); }}>Remove</button></footer></li>)}</ul>}
    <div className="cols even">{praise.length > 0 && <section><h2>Kind words you haven’t kept</h2><ul className="rows">{praise.map((c) => <li key={c.id}><div className="row still"><span><strong>{c.text}</strong><small>{c.username ? `@${c.username}` : 'Someone'}, {ago(ms(c.at))}</small></span><em><KeepIt from="comment" id={c.id} text={c.text} username={c.username} about={c.post} at={ms(c.at)} /></em></div></li>)}</ul></section>}
      <section><h2>Add one yourself</h2><Field label="What they said" rows={2} value={mine} onChange={setMine} /><Field label="Who said it" value={by} onChange={setBy} /><button className="btn" disabled={!mine.trim()} onClick={() => { create('kept', { from: 'other', text: mine.trim().slice(0, 4000), username: by.trim().slice(0, 60), at: Date.now() }); setMine(''); setBy(''); toast('Kept in Nice things'); }}>Keep it here</button></section></div>
    <p className="hint">These are your own copies, so they stay even if the comment or message is deleted on Instagram. They’re never sent to the AI.</p></>;
}

// Under a comment: keep it, or turn it into something to film
export function CommentTools({ c }: { c: Said }) {
  const { edit } = useApp(), idea = useAll('idea').find((i) => i.commentId === c.id);
  const make = () => { const song = c.sort === 'Song request' && c.about.trim(), id = create('idea', { title: song ? `Sing ${song}` : (c.about || c.text).replace(/\s+/g, ' ').slice(0, 90), note: `From a comment on “${c.post || 'a post'}”: “${c.text}”`, pillar: song ? 'Music' : '', commentId: c.id }); toast('Saved as a reel idea', () => remove(id)); };
  return <>{idea ? <button className="btn" onClick={() => edit('idea', idea.id)}>Open the idea</button> : c.text.trim() && <button className="btn" onClick={make}>Make it a reel idea</button>}<KeepIt from="comment" id={c.id} text={c.text} username={c.username} about={c.post} at={ms(c.at)} /></>;
}

// The 24 hours to answer
export function Left({ until, long }: { until: number; long?: boolean }) {
  const [now, setNow] = useState(Date.now); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, []);
  const left = until - now; if (left <= 0) return null;
  return <span className={`left${left <= CLOSING ? ' soon' : ''}`} title="Counted from their last message">{leftWords(left)}{long ? ' left to answer here' : ' left'}</span>;
}
interface Waiting { person: string; username: string; until: number; messages: { mine: boolean }[] }
export function WindowBar({ threads }: { threads: Waiting[] }) {
  const admin = useCan('admin'), on = usePrefs().windowRemind ?? false, list = threads.filter((t) => t.until > Date.now() && !t.messages.at(-1)!.mine).sort((a, b) => a.until - b.until), first = list[0];
  if (!first && !admin) return null;
  return <div className="window-bar">{first ? <p><a href={`#/instagram/messages/${first.person}`}>{first.username || 'Someone'}</a> {list.length > 1 ? `and ${list.length - 1} more are waiting. First to close: ` : 'is waiting. '}<Left until={first.until} long /></p> : <p>Nobody is waiting on the 24-hour limit.</p>}
    {admin && <Switch label="Remind me before it runs out" on={on} onChange={(windowRemind) => { savePrefs({ windowRemind }); if (windowRemind) toast('On, for devices with reminders switched on in Settings'); }} />}</div>;
}

// Brand enquiries
export interface Enquiry { person: string; username: string; at: number; text: string; words: string[]; email: string }
export const useEnquiries = () => useGet<Enquiry[]>('/api/fans/enquiries', () => 60_000);
export function EnquiryNote({ e, onChange }: { e: Enquiry; onChange: (list: Enquiry[]) => void }) {
  const money = useCan('money'), { edit } = useApp(), deal = useAll('deal').find((d) => d.igPerson === e.person);
  const make = () => edit('deal', create('deal', { brand: e.username || 'Brand from Instagram', stage: 'Inquiry', contact: e.username ? `@${e.username}` : '', email: e.email, igPerson: e.person, igSaid: e.text }));
  return <div className="brand-ask"><p><b>Looks like a brand</b><small>They wrote {e.words.map((w) => `“${w}”`).join(', ')}</small></p><div className="actions">{money && (deal ? <button className="btn small" onClick={() => edit('deal', deal.id)}>Open the deal</button> : <button className="btn small solid" onClick={make}>Make it a deal</button>)}<button className="btn small quiet" onClick={() => void post<Enquiry[]>(`/api/fans/enquiries/${e.person}/not`).then(onChange, oops)}>Not a brand</button></div></div>;
}
/** On a deal that began in a message. */
export function DealOrigin({ deal }: { deal: Item<'deal'> }) {
  const inbox = useCan('inbox'); if (!deal.igSaid) return null;
  return <div className="deal-from"><b>How it started on Instagram</b><p>{deal.igSaid}</p><small>Kept here for you. This text isn’t sent to the AI.</small>{inbox && deal.igPerson && <a href={`#/instagram/messages/${deal.igPerson}`}>Open the chat</a>}</div>;
}
