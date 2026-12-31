// Media kits: the page brands open, the form on it, separate kits, and links that count views.
import { useGet } from '../api';
import { Bars, Columns } from '../charts';
import { KitView, type View } from '../public/KitView';
import { Pairs } from '../screens/Profile';
import { Editor, useShelf } from '../shelf';
import { addDays, create, fromIso, newId, today, useAll, when, type Item, type Kit } from '../store';
import { copy, Field, Select, Switch } from '../ui';
import { Empty, Hint, Pair, SectionHead, dm } from '../parts';

type Ver = Item<'kitver'>; type KitLink = Item<'kitlink'>;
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
    <section><SectionHead title="Links for brands"><button className="btn small" onClick={() => made.make({ code: newId().replace(/-/g, ''), kitId: 'kit' })}>New link</button></SectionHead>
      {links.length ? <ul className="rows">{links.map((l) => { const [say, open] = state(l), n = sum((v) => v.link === l.id); return <li key={l.id} className="kit-link"><button className="row" onClick={() => made.show(l.id)}><span><strong>{l.name || 'Unnamed link'}</strong><small>{nameOf(l.kitId)}. {say}</small></span><em>{n}<small>{n === 1 ? 'view' : 'views'}</small></em></button><button className="btn small quiet" disabled={!open} aria-label={`Copy link: ${l.name || 'Unnamed link'}`} onClick={() => copy(linkUrl(l), 'Link copied')}>Copy</button></li>; })}</ul> : <Empty>Make a link for each brand and see whether they opened it. A private link can show rates to one brand, and closes on the day you pick.</Empty>}</section>
    <section><h2>Views, last 14 days</h2>{views.length ? <><Columns format={(n) => String(n)} items={days.map((d) => { const n = sum((v) => v.day === d); return { key: d, label: fromIso(d).toLocaleDateString('en-IN', { day: 'numeric' }), value: n, tip: `${dm(d)}: ${n}` }; })} />{rows.length > 0 && <Bars rows={rows} />}</> : <Empty>Nobody has opened it yet.</Empty>}<Hint>Only a count is kept: no names, addresses or devices. One person can be counted more than once, and your own visits aren’t counted while you’re signed in.</Hint></section>
    <section className="wide"><SectionHead title="Separate kits"><button className="btn small" onClick={() => start('')}>New kit</button></SectionHead>
      {vers.length ? <ul className="rows">{vers.map((v) => <li key={v.id} className="kit-link"><button className="row" onClick={() => kits.show(v.id)}><span><strong>{v.title || 'Untitled'}</strong><small className="clip">{v.bio || 'No line about it yet'}</small></span><em>{v.published ? 'Public' : 'Private'}<small>{sum((x) => x.kit === v.id)} views</small></em></button><button className="btn small quiet" disabled={!v.published} aria-label={`Copy link: ${v.title || 'Untitled'}`} onClick={() => copy(kitUrl(v), 'Link copied')}>Copy</button></li>)}</ul>
        : <><Empty>One kit for music brands, another for lifestyle or drama, each with its own words, work and rates.</Empty><div className="actions">{['Music', 'Lifestyle', 'Drama'].map((t) => <button key={t} className="btn small" onClick={() => start(t)}>{t}</button>)}</div></>}</section>
    {made.open && <Editor kind="kitlink" id={made.open} label="Link" onClose={made.close} foot={(l) => <button className="btn" disabled={!state(l)[1]} onClick={() => copy(linkUrl(l), 'Link copied')}>Copy link</button>}>{(l, set) => <>
      <Field label="Who is it for?" value={l.name} onChange={(name) => set({ name })} autoFocus={!l.name} hint="Only you see this name." />
      <Pair><Select label="Which kit" value={l.kitId} onChange={(kitId) => set({ kitId })} options={[['kit', 'Main kit'], ...vers.map((v): [string, string] => [v.id, v.title || 'Untitled'])]} /><Select label="Deal" value={l.dealId} onChange={(dealId) => set({ dealId })} options={[['', 'None'], ...deals.map((d): [string, string] => [d.id, d.brand || 'Unnamed brand'])]} /></Pair>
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
