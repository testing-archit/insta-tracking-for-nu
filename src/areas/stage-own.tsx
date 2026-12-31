// The public link page, and what is only for the owner: letters and firsts.
import { useEffect, useState } from 'react';
import { webUrl, type First, type LetterIn, type PublicLinks } from '../../shared/areas/stage';

import { del, get, post, useGet } from '../api';
import { dm, n0 } from '../charts';
import { fromIso, newId, save, today, useAll, useItem, useMe, type Item } from '../store';
import { copy, Field, Sheet, Switch, toast } from '../ui';

type Page = Item<'linkpage'>;
const longDay = (d: string) => fromIso(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const handle = (h: string) => h.replace(/^@/, '').trim();

function LinksView({ k, art }: { k: PublicLinks; art: (id: string) => string }) {
  return <article className="linkpage">{k.photo && <img className="face-big" src="/api/photo" alt={k.name} onError={(e) => { e.currentTarget.hidden = true; }} />}<h1>{k.name}</h1>{k.line && <p>{k.line}</p>}
    {k.links.length > 0 && <ul className="big-links">{k.links.map((l) => <li key={l.url + l.name}><a href={l.url} target="_blank" rel="noreferrer noopener">{l.name}</a></li>)}</ul>}
    {k.releases.length > 0 && <section><h2>Songs</h2><ul className="tunes">{k.releases.map((r) => <li key={r.id}>{r.art && <img src={art(r.id)} alt="" />}<div><b>{r.title || 'Untitled'}</b><small>{r.date > today() ? `Out ${dm(r.date)}` : r.date && longDay(r.date)}</small>{r.links.length > 0 && <p>{r.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer noopener">{l.name}</a>)}</p>}</div></li>)}</ul></section>}
    {k.gigs.length > 0 && <section><h2>Coming up</h2><ul className="dates">{k.gigs.map((g) => <li key={g.id}><time dateTime={g.date}><b>{fromIso(g.date).getDate()}</b>{fromIso(g.date).toLocaleDateString('en-IN', { month: 'short' })}</time><span><b>{g.title || g.place || 'Live'}</b><small>{[g.title && g.place, g.city, g.start].filter(Boolean).join(', ')}</small></span>{g.tickets && <a className="btn small" href={g.tickets} target="_blank" rel="noreferrer noopener">Tickets</a>}</li>)}</ul></section>}
    {(k.instagram || k.email) && <p className="say">{k.instagram && <a href={`https://www.instagram.com/${encodeURIComponent(k.instagram)}/`} target="_blank" rel="noreferrer noopener">@{k.instagram}</a>}{k.email && <a href={`mailto:${k.email}`}>{k.email}</a>}</p>}</article>;
}
export function PublicLinkPage() {
  const [k, setK] = useState<PublicLinks | null | undefined>();
  useEffect(() => { get<PublicLinks>('/api/links').then((x) => { setK(x); document.title = x.name; }).catch(() => setK(null)); }, []);
  return k === undefined ? null : <main className="public">{k ? <LinksView k={k} art={(id) => `/api/links/art/${id}`} /> : <p className="lead">This page isn’t public right now.</p>}</main>;
}
export function LinkPageScreen() {
  const saved = useItem('linkpage', 'linkpage'), kit = useItem('kit', 'kit'), releases = useAll('release'), gigs = useAll('gig'), now = today(), url = `${location.origin}/links`;
  const start = { published: false, name: kit?.name ?? '', line: kit?.bio ?? '', photo: false, instagram: kit?.handle ?? '', showInstagram: false, email: kit?.email ?? '', showEmail: false, links: [], releaseIds: [], gigIds: [] } as unknown as Page, p = saved ?? start, set = (x: Partial<Page>) => save('linkpage', 'linkpage', { ...(saved ? {} : start), ...x });
  const put = (id: string, x: object) => set({ links: p.links.map((l) => (l.id === id ? { ...l, ...x } : l)) }), tick = (key: 'releaseIds' | 'gigIds', id: string, on: boolean) => set({ [key]: on ? [...p[key], id] : p[key].filter((y) => y !== id) }), ahead = gigs.filter((g) => g.date >= now && g.stage !== 'Cancelled').sort((a, b) => a.date.localeCompare(b.date));
  const tidy = (xs: { name: string; url: string }[]) => xs.flatMap((l) => (webUrl(l.url) ? [{ name: l.name || new URL(webUrl(l.url)).hostname.replace(/^www\./, ''), url: webUrl(l.url) }] : []));
  const view: PublicLinks = { name: p.name, line: p.line, photo: p.photo, instagram: p.showInstagram ? p.instagram : '', email: p.showEmail ? p.email : '', links: tidy(p.links.filter((l) => l.show)), releases: p.releaseIds.flatMap((id) => { const r = releases.find((x) => x.id === id); return r ? [{ id, title: r.title, date: r.date, art: !!r.coverId, links: tidy(r.links) }] : []; }), gigs: ahead.filter((g) => p.gigIds.includes(g.id) && g.stage === 'Confirmed').map((g) => ({ ...g, tickets: webUrl(g.tickets) })) };
  return <div className="cols"><div className="link-preview"><LinksView k={view} art={(id) => `/api/files/${releases.find((r) => r.id === id)?.coverId}/thumb`} /></div><div>
    <section><h2>Share it</h2><Switch label="Make my link page public" hint={p.published ? `Anyone can see it: ${url}` : 'Only your team can see it now.'} on={p.published} onChange={(published) => set({ published })} />{p.published && <div className="actions"><button className="btn" onClick={() => copy(url, 'Link copied')}>Copy the link</button></div>}</section>
    <section><h2>You</h2><Field label="Name" value={p.name} onChange={(name) => set({ name })} /><Field label="One line about you" value={p.line} onChange={(line) => set({ line })} /><Switch label="Show my Instagram photo" on={p.photo} onChange={(photo) => set({ photo })} /><Switch label="Show my Instagram name" on={p.showInstagram} onChange={(showInstagram) => set({ showInstagram })} />{p.showInstagram && <Field label="Instagram name" value={p.instagram} onChange={(x) => set({ instagram: handle(x) })} />}<Switch label="Show an email" on={p.showEmail} onChange={(showEmail) => set({ showEmail })} />{p.showEmail && <Field label="Email" type="email" value={p.email} onChange={(email) => set({ email })} />}</section>
    <section><h2>Links</h2>{p.links.map((l) => <div className="one-link" key={l.id}><div className="pair"><Field label="Name" value={l.name} onChange={(name) => put(l.id, { name })} /><Field label="Link" type="url" value={l.url} onChange={(x) => put(l.id, { url: x })} hint={l.url && !webUrl(l.url) ? 'That isn’t a web address, so it won’t show' : undefined} /></div><div className="actions"><label className="agree"><input type="checkbox" checked={l.show} onChange={(e) => put(l.id, { show: e.target.checked })} /><span>Show it</span></label><button className="btn small quiet" aria-label={`Remove ${l.name || 'link'}`} onClick={() => set({ links: p.links.filter((y) => y.id !== l.id) })}>Remove</button></div></div>)}<button className="btn small" onClick={() => set({ links: [...p.links, { id: newId(), name: '', url: '', show: false }] })}>Add a link</button></section>
    <section><h2>Songs</h2>{releases.length ? releases.map((r) => <label className="agree" key={r.id}><input type="checkbox" checked={p.releaseIds.includes(r.id)} onChange={(e) => tick('releaseIds', r.id, e.target.checked)} /><span>{r.title || 'Untitled'}</span></label>) : <p className="empty">Your <a href="#/music/releases">releases</a> can go here.</p>}</section>
    <section><h2>Gigs</h2>{ahead.length ? ahead.map((g) => <label className="agree" key={g.id}><input type="checkbox" checked={p.gigIds.includes(g.id)} onChange={(e) => tick('gigIds', g.id, e.target.checked)} /><span>{g.title || g.place || 'Untitled'}, {dm(g.date)}{g.stage !== 'Confirmed' && ' (shows once confirmed)'}</span></label>) : <p className="empty">Upcoming <a href="#/music/gigs">gigs</a> can go here. They leave by themselves afterwards.</p>}<p className="hint">Fees, contacts and travel never show.</p></section></div></div>;
}

const letterName = (l: LetterIn) => (l.followers ? `For ${n0(l.followers)} followers` : `For ${longDay(l.day)}`);
function Reading({ l, onClose }: { l: LetterIn; onClose: () => void }) { return <section className="letter"><p>{l.text}</p><button className="btn" onClick={onClose}>Close</button></section>; }
/** On Home, after the first letter: one whose day has come. */
export function LetterWaiting() {
  const me = useMe(), { data, setData } = useGet<LetterIn[]>(me?.owner ? '/api/letters' : null), [open, setOpen] = useState<LetterIn | null>(null), next = data?.find((l) => !l.opened);
  if (open) return <Reading l={open} onClose={() => setOpen(null)} />;
  return next ? <section className="notice"><p>There’s a letter for you. {letterName(next)}.</p><button className="btn solid" onClick={async () => { setOpen(next); try { setData(await post<LetterIn[]>(`/api/letters/${next.id}`)); } catch (e) { toast((e as Error).message); } }}>Open it</button></section> : null;
}
/** Under Your account: the ones she has already opened. */
export function OldLetters() {
  const me = useMe(), { data } = useGet<LetterIn[]>(me?.owner ? '/api/letters' : null), [open, setOpen] = useState(''), old = data?.filter((l) => l.opened) ?? [], l = old.find((x) => x.id === open);
  if (!old.length) return null;
  return l ? <Reading l={l} onClose={() => setOpen('')} /> : <ul className="old-letters">{old.map((x) => <li key={x.id}><button className="btn small" onClick={() => setOpen(x.id)}>{letterName(x)}</button></li>)}</ul>;
}

export function FirstsPage() {
  const { data, error, setData } = useGet<First[]>('/api/firsts'), [edit, setEdit] = useState<Partial<First> | null>(null), [hidden, setHidden] = useState(false);
  const run = async (f: () => Promise<First[]>, say?: string) => { try { setData(await f()); setEdit(null); if (say) toast(say); } catch (e) { toast((e as Error).message); } }, put = (key: string, b: object, say?: string) => run(() => post<First[]>(`/api/firsts/${key}`, b), say);
  if (!data) return <p className="empty">{error || 'Looking back…'}</p>;
  const kept = data.filter((f) => f.state === 'kept'), found = data.filter((f) => f.state === 'suggested'), away = data.filter((f) => f.state === 'hidden');
  return <><div className="actions"><button className="btn solid" onClick={() => setEdit({ key: 'new', title: '', day: today(), note: '' })}>Add a first</button></div>
    <div className="cols"><section>{kept.length ? <ol className="firsts">{kept.map((f) => <li key={f.key}>{f.img ? <img src={f.img} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <i />}<button className="row" onClick={() => setEdit(f)}><span><small>{f.day ? longDay(f.day) : 'No date'}</small><strong>{f.title}</strong>{f.note && <small className="said">{f.note}</small>}</span></button></li>)}</ol> : <p className="empty">Your timeline starts with the first one you keep.</p>}</section>
      <div><section><h2>Found in your records</h2>{found.length ? <ul className="found">{found.map((f) => <li key={f.key}><b>{f.title}</b><small>{longDay(f.day)}{f.note && `, ${f.note}`}</small><small>{f.basis}.</small><div className="actions"><button className="btn small solid" aria-label={`Keep ${f.title}`} onClick={() => put(f.key, { state: 'kept' }, 'Added to your timeline')}>Keep it</button><button className="btn small" aria-label={`Change ${f.title}`} onClick={() => setEdit(f)}>Change it</button><button className="btn small quiet" aria-label={`Hide ${f.title}`} onClick={() => put(f.key, { state: 'hidden' })}>Hide</button></div></li>)}</ul> : <p className="empty">Nothing new. More turn up as you post, sing and get paid.</p>}
        {away.length > 0 && <button className="btn small quiet" onClick={() => setHidden(!hidden)}>{hidden ? 'Close' : `${away.length} hidden`}</button>}{hidden && <ul className="found">{away.map((f) => <li key={f.key}><b>{f.title}</b><div className="actions"><button className="btn small" aria-label={`Bring back ${f.title}`} onClick={() => run(() => del<First[]>(`/api/firsts/${f.key}`))}>Bring back</button></div></li>)}</ul>}</section>
        <p className="hint">Only you can see this page. It’s left out of the copy other admins can download.</p></div></div>
    {edit && <Sheet label="A first" onClose={() => setEdit(null)} cancel foot={<><button className="btn solid" disabled={!edit.title?.trim()} onClick={() => put(edit.key!, { title: edit.title, day: edit.day, note: edit.note, state: 'kept' }, 'Kept')}>Keep it</button>{edit.state === 'kept' && <button className="btn quiet" onClick={() => run(() => del<First[]>(`/api/firsts/${edit.key}`), 'Taken off your timeline')}>Take it off</button>}</>}><Field label="What was it?" value={edit.title ?? ''} onChange={(title) => setEdit({ ...edit, title })} autoFocus={!edit.title} placeholder="First time on a real stage" /><Field label="When" type="date" value={edit.day ?? ''} onChange={(day) => setEdit({ ...edit, day })} /><Field label="What you remember" rows={4} value={edit.note ?? ''} onChange={(note) => setEdit({ ...edit, note })} /></Sheet>}</>;
}
