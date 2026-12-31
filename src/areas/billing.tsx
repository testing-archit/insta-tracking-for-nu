// Invoices, late payments, tax held back and splits. The money pages are in billing-money.tsx.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ageing, daysBetween, duesOf, exact, GST_MODES, invoiceSums, nudgeText, NUDGE_TONES, percent, readNumber, splitFee, SPLITS, upiLink, upiOk, yearName, type Due, type Tone } from '../../shared/areas/billing';
import { qrPath } from '../../shared/areas/billing-qr';
import { amount } from '../../shared/constants';
import { Head } from '../App';
import { Bars, dm, Stats } from '../charts';
import { Shelf } from '../shelf';
import { addDays, fromIso, getItem, newId, rupees, save, today, useAll, when, type Deal, type Invoice } from '../store';
import { Choice, copy, Field, Sheet, toast } from '../ui';
import { clientFor, freshNumber, keepNumbers, real, saveMine, useMine, type Client } from './billing-data';

export { approveInvoice, freshNumber, gapsIn, startInvoice } from './billing-data';
/** Pages anyone can open without signing in, by address. */
export const open: Record<string, () => ReactNode> = {};

const full = (d: string) => fromIso(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
export const SubNav = ({ base, at, items }: { base: string; at: string; items: [string, string][] }) => <nav className="subnav noprint" aria-label="More on this page" ref={(n) => { const on = n?.querySelector<HTMLElement>('[aria-current]'); if (n && on) n.scrollLeft = on.offsetLeft - n.offsetLeft - 40; }}>{items.map(([k, name]) => <a key={k} href={`#/${base}${k ? `/${k}` : ''}`} aria-current={at === k ? 'page' : undefined}>{name}</a>)}</nav>;
export const InvoiceNav = ({ at = '' }: { at?: string }) => <SubNav base="brands/invoices" at={at} items={[['', 'All invoices'], ['late', 'Late payments'], ['details', 'My details'], ['clients', 'Brands’ billing details']]} />;

/** Keeps an invoice's number taken: when its page opens, and when its editor closes, even if it was just deleted. */
export function useKeepNumber(id: string) {
  const it = useAll('invoice').find((i) => i.id === id), last = useRef(it); if (it) last.current = it;
  useEffect(() => () => { if (last.current) void keepNumbers([last.current]); }, []);
}
export function useKeepNumbers(all: Invoice[]) { const first = useRef(all); useEffect(() => { void keepNumbers(first.current); }, []); }

// On the invoice
export function PayCode({ i, to }: { i: Invoice; to: number }) {
  const text = upiLink({ id: i.upi, name: i.upiName || i.from.split('\n')[0] || 'Avni', amount: to, note: `Invoice ${i.number}` });
  if (!text) return null;
  const { d, size } = qrPath(text);
  return <div className="paycode"><svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`UPI code to pay ${exact(to)} to ${i.upi}`} data-upi={text} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={d} fill="#000" /></svg><p><b>Scan to pay {exact(to)}</b><br />{i.upi}<br /><small>Any UPI app. The amount is filled in.</small></p></div>;
}
export function InvoiceTotals({ i }: { i: Invoice }) {
  const s = invoiceSums(i);
  return <tfoot>{s.taxes.length > 0 && <tr className="light"><th>Before GST</th><td>{exact(s.base)}</td></tr>}{s.taxes.map((t) => <tr className="light" key={t.name}><th>{t.name} at {t.rate}%</th><td>{exact(t.amount)}</td></tr>)}<tr><th>Total</th><th>{exact(s.total)}</th></tr>{s.held > 0 && <><tr className="light"><th>Tax you hold back, {percent(i.held)}%</th><td>−{exact(s.held)}</td></tr><tr><th>To pay</th><th>{exact(s.toPay)}</th></tr></>}</tfoot>;
}
export const TaxIds = ({ i }: { i: Invoice }) => (i.gst === 'Off' || !(i.gstin || i.clientGstin || i.sac) ? null : <p className="taxids">{[i.gstin && `My GSTIN: ${i.gstin}`, i.clientGstin && `Your GSTIN: ${i.clientGstin}`, i.sac && `Service code: ${i.sac}`].filter(Boolean).join('\n')}</p>);
const gstinOk = (x: string) => !x.trim() || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i.test(x.trim());
export function InvoiceExtras({ i, set }: { i: Invoice; set: (p: Partial<Invoice>) => void }) {
  const s = invoiceSums(i), n = readNumber(i.number), wrong = !!n && !!i.date && n.year !== yearName(i.date), brand = getItem('deal', i.dealId)?.brand || i.to.split('\n')[0] || '', known = clientFor(brand);
  const keep = () => { const c = { brand, to: i.to, gstin: i.clientGstin, gst: i.gst as Client['gst'], held: i.held }; save('client', known?.id ?? newId(), c); toast(`Kept for the next ${brand} invoice`); };
  return <>
    {wrong && <div className="notes"><p>This number is from {n!.year}, but the date is in {yearName(i.date)}.</p><button className="btn small" onClick={() => set({ number: freshNumber(i.date) })}>Use {freshNumber(i.date)}</button></div>}
    <h3>UPI code</h3><div className="pair"><Field label="UPI ID" value={i.upi} onChange={(upi) => set({ upi: upi.trim() })} placeholder="name@bank" /><Field label="Name on the UPI account" value={i.upiName} onChange={(upiName) => set({ upiName })} /></div>{i.upi && !upiOk(i.upi) && <p className="error" role="alert">That doesn’t look like a UPI ID. It should be like name@bank.</p>}
    <h3>Tax</h3><Choice label="GST on this invoice" value={i.gst} options={[...GST_MODES]} onChange={(gst) => set({ gst: gst as Invoice['gst'] })} />
    {i.gst !== 'Off' && <><div className="pair"><Field label="GST rate, %" inputMode="numeric" value={i.gstRate} onChange={(gstRate) => set({ gstRate })} /><Field label="Service code (SAC)" value={i.sac} onChange={(sac) => set({ sac })} /></div><div className="pair"><Field label="My GSTIN" value={i.gstin} onChange={(gstin) => set({ gstin: gstin.toUpperCase() })} /><Field label="Their GSTIN" value={i.clientGstin} onChange={(x) => set({ clientGstin: x.toUpperCase() })} /></div>{(!gstinOk(i.gstin) || !gstinOk(i.clientGstin)) && <p className="error" role="alert">A GSTIN has 15 letters and numbers. Check the one you typed.</p>}<p className="hint">{i.gst === 'Same state' ? 'You and the brand are in the same state, so the rate is split in two halves.' : 'The brand is in another state, so it is one line.'} Ask your accountant which rate and which kind apply.</p></>}
    <Field label="Tax they’ll hold back, %" inputMode="numeric" value={i.held} onChange={(held) => set({ held })} hint={s.held ? `They keep ${exact(s.held)}, so ${exact(s.toPay)} reaches you.` : 'Leave empty if they pay the full amount.'} />
    {brand && <div className="actions"><button className="btn small" onClick={keep}>{known ? 'Update' : 'Keep'} billing details for {brand}</button></div>}
  </>;
}

// On a deal
export function HeldBack({ d, payId, total }: { d: Deal; payId: string; total: string }) {
  const m = useMine(), v = d.held.find((h) => h.payId === payId)?.amount ?? '', set = (x: string) => save('deal', d.id, { held: [...d.held.filter((h) => h.payId !== payId), ...(x ? [{ payId, amount: x }] : [])] }), rate = percent(m.heldRate), n = amount(total);
  return <Field label="Tax held back" inputMode="numeric" value={v} onChange={set} aside={rate > 0 && n > 0 && !v ? <button type="button" className="btn small quiet" onClick={() => set(String(Math.round((n * rate) / 100)))}>Use {rate}%</button> : undefined} hint={amount(v) > n ? 'That’s more than the payment.' : amount(v) ? `${rupees(n - amount(v))} reaches your bank` : undefined} />;
}
export function Splits({ d }: { d: Deal }) {
  if (d.payments.some((p) => p.paidOn) || !amount(d.fee)) return null;
  const use = (parts: readonly number[]) => { const was = d.payments; save('deal', d.id, { payments: splitFee(d.fee, parts, { first: today(), last: d.payBy || d.due }).map((p) => ({ ...p, id: newId() })) }); toast('Payments set. Check the dates.', () => save('deal', d.id, { payments: was })); };
  return <div className="actions splits" role="group" aria-label="Ready-made splits">{SPLITS.map(([name, parts]) => <button key={name} className="btn small quiet" onClick={() => use(parts)}>{name}</button>)}</div>;
}

// Late payments
type Late = Due & { invoiceId?: string };
function useOwed() {
  const deals = real(useAll('deal')), invoices = real(useAll('invoice')).filter((i) => i.status === 'Sent' && !i.dealId);
  return [...deals.flatMap(duesOf), ...invoices.map((i): Late => { const s = invoiceSums(i); return { dealId: '', payId: i.id, invoiceId: i.id, brand: i.to.split('\n')[0] || 'No name', label: `Invoice ${i.number}`, amount: s.total, held: s.held, due: i.due, paidOn: '' }; })].filter((x) => !x.paidOn) as Late[];
}
const nudgesOf = (x: Late) => (x.invoiceId ? getItem('invoice', x.invoiceId)?.nudges ?? [] : (getItem('deal', x.dealId)?.nudges ?? []).filter((n) => n.payId === x.payId));
function Nudge({ x, onClose }: { x: Late; onClose: () => void }) {
  const m = useMine(), kit = getItem('kit', 'kit'), days = daysBetween(x.due, today()), d = getItem('deal', x.dealId), before = nudgesOf(x);
  const write = (t: Tone) => nudgeText(t, { brand: x.brand, contact: d?.contact ?? '', amount: exact(x.amount - x.held), due: full(x.due), days, what: x.invoiceId ? x.label.toLowerCase() : d?.deliverables.map((y) => y.text).filter(Boolean).join(', ') || x.label.toLowerCase(), me: kit?.name || m.upiName, payTo: [m.payTo, m.upi && !m.payTo.includes(m.upi) && `UPI: ${m.upi}`].filter(Boolean).join('\n') });
  const [tone, setTone] = useState<Tone>(before.some((b) => b.tone !== 'Friendly') || days > 30 ? 'Final' : before.length || days > 7 ? 'Firm' : 'Friendly'), [text, setText] = useState(() => write(tone));
  const sent = () => { const n = { id: newId(), payId: x.payId, date: today(), tone }; if (x.invoiceId) save('invoice', x.invoiceId, { nudges: [...(getItem('invoice', x.invoiceId)?.nudges ?? []), n] }); else save('deal', x.dealId, { nudges: [...(d?.nudges ?? []), n] }); toast('Noted'); onClose(); };
  return <Sheet cancel label="Payment reminder" onClose={onClose} foot={<button className="btn solid" onClick={sent}>I’ve sent it</button>}>
    <p className="lead">{x.brand} owes {exact(x.amount - x.held)}, {days} {days === 1 ? 'day' : 'days'} late.</p>{before.length > 0 && <p className="hint">Reminded {before.map((b) => `${when(b.date)} (${b.tone.toLowerCase()})`).join(', ')}.</p>}
    <Choice label="Tone" value={tone} options={[...NUDGE_TONES]} onChange={(t) => { setTone(t as Tone); setText(write(t as Tone)); }} /><Field label="Message" rows={10} value={text} onChange={setText} />
    <div className="actions"><button className="btn" onClick={() => copy(text, 'Message copied')}>Copy it</button><a className="btn" href={`mailto:${encodeURIComponent(d?.email ?? '').replace(/%40/g, '@')}?subject=${encodeURIComponent(`Payment for ${x.brand}`)}&body=${encodeURIComponent(text)}`}>Open in email</a></div><p className="hint">Nothing is sent from here.</p></Sheet>;
}
function LatePayments({ tabs }: { tabs: ReactNode }) {
  const owed = useOwed(), now = today(), late = owed.filter((x) => x.due && x.due < now), soon = owed.filter((x) => x.due >= now && x.due <= addDays(now, 14)).sort((a, b) => a.due.localeCompare(b.due)), none = owed.filter((x) => !x.due), sum = (l: Late[]) => l.reduce((s, x) => s + x.amount - x.held, 0), groups = ageing(late, now), [on, setOn] = useState<Late | null>(null), oldest = Math.max(0, ...late.map((x) => daysBetween(x.due, now)));
  const row = (x: Late, isLate: boolean) => { const was = nudgesOf(x).at(-1), body = <><span><strong>{x.brand}</strong><small>{x.label}{x.due && `, due ${dm(x.due)}`}{was && `. Reminded ${when(was.date)}`}</small></span><em className={isLate ? 'late' : ''}>{exact(x.amount - x.held)}<small>{!x.due ? 'no date' : isLate ? `${daysBetween(x.due, now)} days late` : when(x.due)}</small></em></>; return <li key={`${x.dealId}${x.payId}`}>{isLate ? <button className="row" onClick={() => setOn(x)}>{body}</button> : <a className="row" href={x.invoiceId ? `#/brands/invoice/${x.invoiceId}` : '#/brands/deals'}>{body}</a>}</li>; };
  return <><Head>Who is late, by how long, and a message to send them.</Head>{tabs}<InvoiceNav at="late" />
    <Stats items={[{ name: 'Late', value: rupees(sum(late)), note: late.length === 1 ? '1 payment' : `${late.length} payments` }, { name: 'Longest wait', value: late.length ? `${oldest} days` : 'None' }, { name: 'Due in two weeks', value: rupees(sum(soon)) }]} />
    <div className="cols"><div>{late.length ? groups.filter((g) => g.items.length).map((g) => <section key={g.name}><h2>{g.name} late</h2><ul className="rows">{g.items.map((x) => row(x, true))}</ul></section>) : <section><h2>Nothing is late</h2><p className="empty">Payments past their date show up here, with a reminder ready to copy.</p></section>}</div>
      <div>{late.length > 0 && <section><h2>How long you’ve been waiting</h2><Bars tone={3} format={rupees} rows={groups.map((g) => ({ name: g.name, value: sum(g.items), note: g.items.length ? `${g.items.length} ${g.items.length === 1 ? 'payment' : 'payments'}` : '' }))} /></section>}
        {soon.length > 0 && <section><h2>Coming up</h2><ul className="rows">{soon.map((x) => row(x, false))}</ul></section>}{none.length > 0 && <section><h2>No date agreed</h2><ul className="rows">{none.map((x) => row(x, false))}</ul><p className="hint">Add a date on the deal, so you know when one is late.</p></section>}</div></div>
    {on && <Nudge x={on} onClose={() => setOn(null)} />}</>;
}
function MyDetails({ tabs }: { tabs: ReactNode }) {
  const m = useMine(), code = upiOk(m.upi) ? qrPath(upiLink({ id: m.upi, name: m.upiName || 'Avni', amount: 0 })) : null;
  return <><Head>Typed once, then filled in on every new invoice.</Head>{tabs}<InvoiceNav at="details" /><div className="cols even"><section><h2>You</h2><Field label="Your name and address" rows={3} value={m.from} onChange={(from) => saveMine({ from })} placeholder="Add your PAN here if brands ask for it" /><Field label="Bank details" rows={3} value={m.payTo} onChange={(payTo) => saveMine({ payTo })} placeholder="Account name, number and IFSC" />
      <h3>Tax rates you use</h3><div className="pair"><Field label="Tax brands hold back, %" inputMode="numeric" value={m.heldRate} onChange={(heldRate) => saveMine({ heldRate })} /><Field label="GST rate, %" inputMode="numeric" value={m.gstRate} onChange={(gstRate) => saveMine({ gstRate })} /></div><Field label="My GSTIN" value={m.gstin} onChange={(x) => saveMine({ gstin: x.toUpperCase() })} hint="Only if you’re registered. GST stays off until you turn it on for an invoice." /></section>
    <section><h2>UPI</h2><Field label="UPI ID" value={m.upi} onChange={(upi) => saveMine({ upi: upi.trim() })} placeholder="name@bank" /><Field label="Name on the UPI account" value={m.upiName} onChange={(upiName) => saveMine({ upiName })} />{m.upi && !code && <p className="error" role="alert">That doesn’t look like a UPI ID. It should be like name@bank.</p>}{code ? <div className="paycode"><svg viewBox={`0 0 ${code.size} ${code.size}`} role="img" aria-label="Your UPI code"><rect width={code.size} height={code.size} fill="#fff" /><path d={code.d} fill="#000" /></svg><p><b>Try it now</b><br />Scan this with a UPI app and check your name comes up.</p></div> : <p className="empty">Add your UPI ID to get a code on every invoice.</p>}</section></div></>;
}
function Clients({ tabs }: { tabs: ReactNode }) {
  const deals = real(useAll('deal')), brands = [...new Set(deals.map((d) => d.brand).filter(Boolean))];
  return <Shelf kind="client" label="Billing details" add="Add a brand" sub="Who to bill, filled in by itself on that brand’s next invoice." tabs={<>{tabs}<InvoiceNav at="clients" /></>} empty="None yet. Add one here, or press “Keep billing details” while editing an invoice." sort={(a, b) => a.brand.localeCompare(b.brand)} line={(c) => ({ title: c.brand || 'No name yet', note: c.to.replace(/\n/g, ', '), end: c.gst === 'Off' ? 'No GST' : c.gst })}>
    {(c, set) => <><Field label="Brand" value={c.brand} onChange={(brand) => set({ brand })} list={brands} hint="Spelled the way it is on the deal" /><Field label="Billing name and address" rows={4} value={c.to} onChange={(to) => set({ to })} /><Field label="Accounts email" type="email" value={c.email} onChange={(email) => set({ email })} /><Choice label="GST on their invoices" value={c.gst} options={[...GST_MODES]} onChange={(gst) => set({ gst: gst as Client['gst'] })} /><div className="pair"><Field label="Their GSTIN" value={c.gstin} onChange={(x) => set({ gstin: x.toUpperCase() })} /><Field label="Tax they hold back, %" inputMode="numeric" value={c.held} onChange={(held) => set({ held })} /></div><Field label="Notes" rows={2} value={c.notes} onChange={(notes) => set({ notes })} placeholder="Needs a purchase order, pays on the 7th" /></>}
  </Shelf>;
}
export function InvoiceArea({ at, tabs }: { at: string; tabs: ReactNode }) { const Page = at === 'late' ? LatePayments : at === 'details' ? MyDetails : Clients; return <Page tabs={tabs} />; }
