'use client';
// The only parts of the public kit that need code in the visitor's browser: the form, the view count, and private links.
import { useEffect, useState } from 'react';
import { get, post } from '../http';
import { Field } from '../fields';
import { Closed, KitView, type ShownKit } from './KitView';

const EMPTY = { brand: '', contact: '', email: '', budget: '', asks: '', when: '', website: '' };
export function Enquiry({ k, c, name }: { k: string; c: string; name: string }) {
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
/** Counts one view for each visit. Nothing about the visitor is sent or kept. */
export function Seen({ k = '', c = '' }: { k?: string; c?: string }) {
  useEffect(() => { const mark = `seen ${k} ${c}`; let was = false; try { was = !!sessionStorage.getItem(mark); sessionStorage.setItem(mark, '1'); } catch { /* storage is off */ } if (!was) void post('/api/kits/seen', { k, c }).catch(() => {}); }, [k, c]);
  return null;
}
/** Private links and separate kits are asked for each time and never stored anywhere, because they can end or close at any moment. */
export function PrivateKit() {
  const [x, setX] = useState<ShownKit | null | undefined>(), [at, setAt] = useState({ k: '', c: '' });
  useEffect(() => {
    const q = new URLSearchParams(location.search), k = q.get('k') ?? '', c = q.get('c') ?? ''; setAt({ k, c });
    get<ShownKit>(`/api/kits/view?${new URLSearchParams({ ...(k && { k }), ...(c && { c }) })}`).then((got) => { setX(got); document.title = `${got.name}, media kit`; }).catch(() => setX(null));
  }, []);
  return x === undefined ? null : x ? <main className="public"><KitView k={x} />{x.form && <Enquiry {...at} name={x.name} />}<Seen {...at} /></main> : <Closed />;
}
