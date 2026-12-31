// Media kits: the page brands open, the form on it, separate kits, and links that count views.
import { useEffect, useState } from 'react';
import { get, post, useGet } from '../api';
import { Bars, Columns } from '../charts';
import { KitView, Pairs, type View } from '../screens/Profile';
import { Editor, useShelf } from '../shelf';
import { addDays, create, fromIso, newId, today, useAll, when, type Item, type Kit } from '../store';
import { copy, Field, Select, Switch } from '../ui';

type Ver = Item<'kitver'>; type KitLink = Item<'kitlink'>;
interface Shown extends View { title: string; form: boolean }

// What a brand sees
export function OpenKit() {
  const [x, setX] = useState<Shown | null | undefined>(), q = new URLSearchParams(location.search), k = q.get('k') ?? '', c = q.get('c') ?? '';
  useEffect(() => {
    get<Shown>(`/api/kits/view?${new URLSearchParams({ ...(k && { k }), ...(c && { c }) })}`).then((got) => {
      setX(got); document.title = `${got.name}, media kit`;
      // Once for each visit. Nothing about the visitor is sent or kept.
      const mark = `seen ${k} ${c}`; let was = false; try { was = !!sessionStorage.getItem(mark); sessionStorage.setItem(mark, '1'); } catch { /* storage is off */ }
      if (!was) void post('/api/kits/seen', { k, c }).catch(() => {});
    }).catch(() => setX(null));
  }, []);
  return x === undefined ? null : <main className="public">{x ? <><KitView k={x} />{x.form && <Enquiry k={k} c={c} name={x.name} />}</> : <p className="lead">This page isn’t public right now.</p>}</main>;
}
const EMPTY = { brand: '', contact: '', email: '', budget: '', asks: '', when: '', website: '' };
function Enquiry({ k, c, name }: { k: string; c: string; name: string }) {
  const [v, setV] = useState(EMPTY), [state, setState] = useState<'' | 'busy' | 'sent'>(''), [error, setError] = useState(''), set = (p: Partial<typeof EMPTY>) => setV({ ...v, ...p });
  const send = async () => { setState('busy'); setError(''); try { await post('/api/kits/enquiry', { ...v, k, c }); setState('sent'); } catch (e) { setError((e as Error).message); setState(''); } };
  if (state === 'sent') return <section className="enquiry noprint" role="status"><h2>Thank you</h2><p>Your message is with {name || 'the creator'}. The answer will come to {v.email}.</p></section>;
  return <section className="enquiry noprint"><h2>Have something in mind?</h2><form onSubmit={(e) => { e.preventDefault(); void send(); }}>
    <div className="pair"><Field label="Brand" value={v.brand} onChange={(brand) => set({ brand: brand.slice(0, 120) })} /><Field label="Your name" value={v.contact} onChange={(contact) => set({ contact: contact.slice(0, 120) })} /></div>
    <Field label="Your email" type="email" inputMode="email" value={v.email} onChange={(email) => set({ email: email.slice(0, 200) })} />
    <Field label="What would you like made?" rows={4} value={v.asks} onChange={(asks) => set({ asks: asks.slice(0, 1500) })} placeholder="The product, how many reels or stories, where you’d use them" />
    <div className="pair"><Field label="Budget" value={v.budget} onChange={(budget) => set({ budget: budget.slice(0, 80) })} /><Field label="When" value={v.when} onChange={(w) => set({ when: w.slice(0, 80) })} /></div>
    <div className="trap" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => set({ website: e.target.value })} /></label></div>
    {error && <p className="error" role="alert">{error}</p>}<button className="btn solid" disabled={state === 'busy' || !v.brand.trim() || !v.email.trim() || v.asks.trim().length < 10}>{state === 'busy' ? 'Sending…' : 'Send'}</button></form></section>;
}

// Her side
const slugOf = (title: string) => `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'kit'}-${newId().replace(/-/g, '').slice(0, 6)}`;
const kitUrl = (v: Ver) => `${location.origin}/kit?k=${v.slug}`, linkUrl = (l: KitLink) => `${location.origin}/kit?c=${l.code}`;
const verView = (v: Ver, k: Kit): View => ({ ...k, bio: v.bio, about: v.about, work: v.work, stats: v.showStats ? k.stats : [], statsDate: v.showStats ? k.statsDate : '', rates: v.rates.map((r) => (v.showRates ? r : { what: r.what })) });
export function KitSharing({ k }: { k: Kit }) {
  const vers = [...useAll('kitver')].sort((a, b) => a.title.localeCompare(b.title)), links = [...useAll('kitlink')].sort((a, b) => b.updatedAt - a.updatedAt), deals = useAll('deal').filter((d) => !d.sample), kits = useShelf('kitver'), made = useShelf('kitlink'), now = today();
  const views = useGet<{ day: string; link: string; kit: string; n: number }[]>('/api/kits/views', () => 60_000).data ?? [], sum = (f: (v: (typeof views)[number]) => boolean) => views.filter(f).reduce((n, v) => n + v.n, 0);
  const nameOf = (id: string) => (id === 'kit' ? 'Main kit' : vers.find((v) => v.id === id)?.title || 'A deleted kit'), isPublic = (id: string) => (id === 'kit' ? k.published : !!vers.find((v) => v.id === id)?.published);
  const state = (l: KitLink): [string, boolean] => (l.until && l.until < now ? [`Closed since ${when(l.until)}`, false] : l.secret ? (l.until ? [`Private, open until ${when(l.until)}`, true] : ['Private links need an end date', false]) : isPublic(l.kitId) ? ['Open', true] : ['Closed, the kit isn’t public', false]);
  const start = (title: string) => { const from = { title, slug: slugOf(title), bio: k.bio, about: k.about, work: k.work, rates: k.rates.map((r) => ({ what: r.what, price: r.price ?? '' })) }; if (title) kits.show(create('kitver', from)); else kits.make(from); };
  const days = Array.from({ length: 14 }, (_, i) => addDays(now, i - 13)), rows = [...links.map((l) => ({ key: l.id, name: l.name || 'Unnamed link', value: sum((v) => v.link === l.id), note: nameOf(l.kitId) })), { key: 'open', name: 'Without a brand’s link', value: sum((v) => !v.link), note: '' }].filter((r) => r.value).sort((a, b) => b.value - a.value);
  return <div className="cols even noprint kit-sharing">
    <section><header className="section-head"><h2>Links for brands</h2><button className="btn small" onClick={() => made.make({ code: newId().replace(/-/g, ''), kitId: 'kit' })}>New link</button></header>
      {links.length ? <ul className="rows">{links.map((l) => { const [say, open] = state(l), n = sum((v) => v.link === l.id); return <li key={l.id} className="kit-link"><button className="row" onClick={() => made.show(l.id)}><span><strong>{l.name || 'Unnamed link'}</strong><small>{nameOf(l.kitId)}. {say}</small></span><em>{n}<small>{n === 1 ? 'view' : 'views'}</small></em></button><button className="btn small quiet" disabled={!open} aria-label={`Copy link: ${l.name || 'Unnamed link'}`} onClick={() => copy(linkUrl(l), 'Link copied')}>Copy</button></li>; })}</ul> : <p className="empty">Make a link for each brand and see whether they opened it. A private link can show rates to one brand, and closes on the day you pick.</p>}</section>
    <section><h2>Views, last 14 days</h2>{views.length ? <><Columns format={(n) => String(n)} items={days.map((d) => { const n = sum((v) => v.day === d); return { key: d, label: fromIso(d).toLocaleDateString('en-IN', { day: 'numeric' }), value: n, tip: `${fromIso(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${n}` }; })} />{rows.length > 0 && <Bars rows={rows} />}</> : <p className="empty">Nobody has opened it yet.</p>}<p className="hint">Only a count is kept: no names, addresses or devices. One person can be counted more than once, and your own visits aren’t counted while you’re signed in.</p></section>
    <section className="wide"><header className="section-head"><h2>Separate kits</h2><button className="btn small" onClick={() => start('')}>New kit</button></header>
      {vers.length ? <ul className="rows">{vers.map((v) => <li key={v.id} className="kit-link"><button className="row" onClick={() => kits.show(v.id)}><span><strong>{v.title || 'Untitled'}</strong><small className="clip">{v.bio || 'No line about it yet'}</small></span><em>{v.published ? 'Public' : 'Private'}<small>{sum((x) => x.kit === v.id)} views</small></em></button><button className="btn small quiet" disabled={!v.published} aria-label={`Copy link: ${v.title || 'Untitled'}`} onClick={() => copy(kitUrl(v), 'Link copied')}>Copy</button></li>)}</ul>
        : <><p className="empty">One kit for music brands, another for lifestyle or drama, each with its own words, work and rates.</p><div className="actions">{['Music', 'Lifestyle', 'Drama'].map((t) => <button key={t} className="btn small" onClick={() => start(t)}>{t}</button>)}</div></>}</section>
    {made.open && <Editor kind="kitlink" id={made.open} label="Link" onClose={made.close} foot={(l) => <button className="btn" disabled={!state(l)[1]} onClick={() => copy(linkUrl(l), 'Link copied')}>Copy link</button>}>{(l, set) => <>
      <Field label="Who is it for?" value={l.name} onChange={(name) => set({ name })} autoFocus={!l.name} hint="Only you see this name." />
      <div className="pair"><Select label="Which kit" value={l.kitId} onChange={(kitId) => set({ kitId })} options={[['kit', 'Main kit'], ...vers.map((v): [string, string] => [v.id, v.title || 'Untitled'])]} /><Select label="Deal" value={l.dealId} onChange={(dealId) => set({ dealId })} options={[['', 'None'], ...deals.map((d): [string, string] => [d.id, d.brand || 'Unnamed brand'])]} /></div>
      <Switch label="Private link" hint="Works even while the kit isn’t public, for anyone who has the link" on={l.secret} onChange={(secret) => set({ secret, until: secret && !l.until ? addDays(now, 14) : l.until, ...(secret ? {} : { showRates: false }) })} />
      {l.secret && <Switch label="Show rates on this link" hint="Your kit’s own rates setting stays as it is" on={l.showRates} onChange={(showRates) => set({ showRates })} />}
      <Field label={l.secret ? 'Open until' : 'Open until, if you want an end'} type="date" value={l.until} onChange={(until) => set({ until })} /><p className="hint" role="status">{state(l)[0]}. Deleting a link closes it at once.</p></>}</Editor>}
    {kits.open && <Editor kind="kitver" id={kits.open} label="Separate kit" onClose={kits.close}>{(v, set) => <>
      <Field label="Name of this kit" value={v.title} onChange={(title) => set({ title, ...(v.published ? {} : { slug: slugOf(title) }) })} autoFocus={!v.title} hint="Only you see this. Your name, photo, city and email come from the main kit." />
      <Field label="What you post" value={v.bio} onChange={(bio) => set({ bio })} /><Field label="About you" value={v.about} rows={3} onChange={(about) => set({ about })} />
      <Switch label="Make this kit public" hint={v.published ? `Anyone with the link can see it: ${kitUrl(v)}` : 'It can be public while the main one isn’t.'} on={v.published} onChange={(published) => set({ published })} />
      <Switch label="Show my numbers" on={v.showStats} onChange={(showStats) => set({ showStats })} /><Switch label="Show my rates on this kit" on={v.showRates} onChange={(showRates) => set({ showRates })} />
      <Pairs title="What you make" rows={v.rates} a={['what', 'What']} b={['price', 'Rate']} add="Add something" onChange={(rates) => set({ rates })} /><Pairs title="Who you’ve worked with" rows={v.work} a={['brand', 'Brand']} b={['what', 'What you did']} add="Add a brand" onChange={(work) => set({ work })} />
      <details><summary>See how it looks</summary><KitView k={verView(v, k)} /></details></>}</Editor>}
  </div>;
}
