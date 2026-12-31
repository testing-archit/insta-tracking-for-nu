import { useState } from 'react';
import { amount, DEAL_STAGES } from '../../shared/constants';
import { Offer, useOverview } from './Pulse';
import { useResults } from './Insights';
import { Head, useApp } from '../App';
import { askAi } from '../api';
import { create, fromIso, iso, newId, remove, rupees, save, today, useAll, useItem, when, type Deal, type Invoice } from '../store';
import { Columns, Stats } from '../charts';
import { Contracts, MoneyBook, Rates, ReportPage, Reports } from './Money';
import { Choice, copy, Field, Files, Proposals, Sample, Select, Sheet, Tabs, toast, undoable } from '../ui';
import { quiet } from '../../shared/grow';
import { DealOrigin } from '../areas/fans';
import { BrandList, BrandPage, DealAlerts, DealMore, DealWatch, FromKit, QuotePage } from '../areas/deals';

const tabs = (at: string) => <Tabs base="brands" at={at} items={[['deals', 'Deals'], ['invoices', 'Invoices'], ['money', 'Money'], ['rates', 'Rates'], ['contracts', 'Contracts'], ['reports', 'Reports']]} />;
const yearStart = () => { const d = new Date(); return `${d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1}-04-01`; };
/** Payments if she split them, otherwise the whole fee. */
const money = (d: Deal) => (d.pay === 'Barter' ? [] : d.payments.length ? d.payments.map((p) => ({ n: amount(p.amount), due: p.due, paidOn: p.paidOn })) : [{ n: amount(d.fee), due: d.payBy, paidOn: d.stage === 'Paid' ? d.paidOn || today() : '' }]);

export function Brands({ route }: { route: string[] }) { const Page = { money: MoneyBook, rates: Rates, contracts: Contracts, reports: Reports }[route[1]]; if (Page) return <Page tabs={tabs(route[1])} />; if (route[1] === 'brand') return <BrandPage id={route[2]} />; if (route[1] === 'quote') return <QuotePage id={route[2]} />; if (route[1] === 'report') return <ReportPage id={route[2]} />; return route[1] === 'invoice' ? <InvoicePage id={route[2]} /> : route[1] === 'invoices' ? <Invoices /> : <Deals />; }
function Deals() {
  const { edit, make } = useApp(), deals = useAll('deal'), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [got, setGot] = useState<{ reply: string; watch: string[]; brand: string } | null>(null), now = today(), ig = useOverview().data, results = useResults();
  const real = deals.some((d) => !d.sample) ? deals.filter((d) => !d.sample) : deals, live = real.filter((d) => ['Agreed', 'Delivered', 'Paid'].includes(d.stage)).flatMap(money);
  const owed = live.filter((m) => !m.paidOn).reduce((n, m) => n + m.n, 0), late = live.filter((m) => !m.paidOn && m.due && m.due < now).reduce((n, m) => n + m.n, 0), earned = live.filter((m) => m.paidOn >= yearStart()).reduce((n, m) => n + m.n, 0);
  const first = fromIso(`${now.slice(0, 7)}-01`), months = Array.from({ length: 6 }, (_, i) => iso(new Date(first.getFullYear(), first.getMonth() - 3 + i, 1)).slice(0, 7)).map((k) => { const paid = live.filter((m) => m.paidOn.startsWith(k)).reduce((n, m) => n + m.n, 0), due = live.filter((m) => !m.paidOn && m.due.startsWith(k)).reduce((n, m) => n + m.n, 0), name = fromIso(`${k}-01`).toLocaleDateString('en-IN', { month: 'short' }); return { key: k, label: name, value: paid + due, soft: !paid && due > 0, tip: `${name}: ${rupees(paid)} paid, ${rupees(due)} due` }; });
  const read = async () => {
    setBusy(true); setGot(null);
    try { const { reply, watch, ...x } = await askAi('inquiry', { text: msg }); create('deal', { ...x, due: /^\d{4}-\d\d-\d\d$/.test(x.due) ? x.due : '', stage: 'Inquiry', brief: msg, notes: watch.length ? `Watch for:\n${watch.map((w: string) => `- ${w}`).join('\n')}` : '', deliverables: x.asks.split('\n').filter(Boolean).map((text: string) => ({ id: newId(), text, done: false, due: '', projectId: '' })) }); setGot({ reply, watch, brand: x.brand }); setMsg(''); toast(`${x.brand || 'Deal'} added under Inquiry`); } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  return (
    <>
      <Head action={<button className="btn solid" onClick={() => make('deal')}>New deal</button>}>Deals, deliverables and payments.</Head>{tabs('deals')}
      <Stats items={[{ name: 'Owed to you', value: rupees(owed) }, { name: 'Late', value: rupees(late) }, { name: 'Paid since April', value: rupees(earned) }]} />
      {ig?.connected && <div className="bento"><Offer o={ig} posts={results.posts} onCopy={(t) => copy(t, 'Copied')} /></div>}
      <DealWatch />
      <ol className="stages" aria-label="Deals by stage">{DEAL_STAGES.map((x) => { const ds = real.filter((d) => d.stage === x), worth = ds.reduce((n, d) => n + (d.pay === 'Money' ? amount(d.fee) : 0), 0); return <li key={x} className={ds.length ? 'has' : ''}><span>{x}</span><b>{ds.length}</b><small>{worth ? rupees(worth) : ''}</small></li>; })}</ol>
      <div className="cols"><div>
      {DEAL_STAGES.map((stage) => { const ds = deals.filter((d) => d.stage === stage).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')); return ds.length > 0 && <section key={stage}><h2>{stage}</h2><ul className="rows">{ds.map((d) => { const next = [...d.deliverables.filter((x) => !x.done && x.due).map((x) => x.due), ...(d.deliverables.length || ['Delivered', 'Paid'].includes(stage) ? [] : [d.due]), ...money(d).filter((m) => !m.paidOn && ['Agreed', 'Delivered'].includes(stage)).map((m) => m.due)].filter(Boolean).sort()[0]; return <li key={d.id}><button className="row" onClick={() => edit('deal', d.id)}><span><strong>{d.brand || 'Unnamed brand'}{d.sample && <Sample />}<FromKit d={d} /></strong><small>{d.deliverables.length ? `${d.deliverables.filter((x) => x.done).length} of ${d.deliverables.length} done` : d.asks.split('\n').filter(Boolean).join(', ') || 'No details yet'}</small></span><em className={next && next < now ? 'late' : ''}>{d.pay === 'Barter' ? 'Barter' : d.fee ? rupees(amount(d.fee)) : 'No fee yet'}{next && <small>next {when(next)}</small>}</em></button></li>; })}</ul></section>; })}
      <BrandList />
      {!deals.length && <section><h2>No deals yet</h2><p className="empty">Add one, or paste a brand’s message and it fills in the deal for you.</p><button className="btn" onClick={() => make('deal')}>Add a deal</button></section>}
      </div><div>
      {months.some((m) => m.value > 0) && <section><h2>Payments by month</h2><Columns items={months} format={rupees} /><p className="hint">Grey months are still to be paid.</p></section>}
      <section><h2>Got a message from a brand?</h2><Field label="Paste it here" value={msg} onChange={setMsg} rows={4} hint="It fills in the deal, points out anything odd and drafts a reply. The text goes to Google’s Gemini, so leave out bank details." /><button className="btn" disabled={busy || msg.trim().length < 15} onClick={read}>{busy ? 'Reading…' : 'Turn it into a deal'}</button>
        {got && <div className="reply">{got.watch.length > 0 && <><h3>Watch for</h3><ul className="points">{got.watch.map((w) => <li key={w}>{w}</li>)}</ul></>}<Field label="A reply you could send" value={got.reply} rows={4} onChange={(reply) => setGot({ ...got, reply })} /><button className="btn small solid" onClick={() => copy(got.reply, 'Reply copied')}>Copy reply</button></div>}</section>
      </div></div>
    </>
  );
}
export function DealSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { edit, go } = useApp(), d = useItem('deal', id), projects = useAll('project'), invoices = useAll('invoice').filter((i) => i.dealId === id), all = useAll('invoice'), kit = useItem('kit', 'kit');
  if (!d) return null;
  const set = (p: Partial<Deal>) => save('deal', id, p), silent = quiet([d])[0];
  const putD = (x: string, p: object) => set({ deliverables: d.deliverables.map((y) => (y.id === x ? { ...y, ...p } : y)) }), putP = (x: string, p: object) => set({ payments: d.payments.map((y) => (y.id === x ? { ...y, ...p } : y)) });
  const invoice = () => { const last = all.map((i) => amount(i.number)).sort((a, b) => b - a)[0] ?? 0, prev = all.sort((a, b) => b.updatedAt - a.updatedAt)[0]; const iid = create('invoice', { dealId: id, number: String(last + 1).padStart(3, '0'), date: today(), due: d.payBy, to: [d.brand, d.contact, d.email].filter(Boolean).join('\n'), from: prev?.from || [kit?.name, kit?.email].filter(Boolean).join('\n'), payTo: prev?.payTo ?? '', lines: d.payments.filter((p) => !p.paidOn).length ? d.payments.filter((p) => !p.paidOn).map((p) => ({ what: `${p.label || 'Payment'} for ${d.brand}`, amount: p.amount })) : [{ what: d.deliverables.map((x) => x.text).join(', ') || d.asks.replace(/\n/g, ', '), amount: d.fee }], sample: d.sample }); onClose(); go(`brands/invoice/${iid}`); };
  return (
    <Sheet label="Brand deal" onClose={onClose} foot={<>{projects.some((p) => p.dealId === id && p.stage === 'Published') && <button className="btn" onClick={() => { onClose(); go(`brands/report/${id}`); }}>Results for the brand</button>}<button className="btn quiet" onClick={() => { remove(id); undoable(id, 'Deal deleted'); onClose(); }}>Delete deal</button></>}>
      {silent && <div className="notes"><p><strong>Quiet for {silent.days} days</strong> Draft a message below, send it yourself, then note it here.</p><button className="btn small" onClick={() => { set({ notes: `${d.notes.trim()}${d.notes.trim() ? '\n' : ''}Followed up on ${fromIso(today()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}` }); toast('Noted. You’ll be reminded if it stays quiet.'); }}>I’ve followed up</button></div>}
      <DealAlerts d={d} />
      <Field label="Brand" value={d.brand} onChange={(brand) => set({ brand })} autoFocus={!d.brand} />
      <Choice label="Stage" value={d.stage} options={[...DEAL_STAGES]} onChange={(s) => set({ stage: s as Deal['stage'], ...(s === 'Paid' && !d.paidOn ? { paidOn: today(), payments: d.payments.map((p) => ({ ...p, paidOn: p.paidOn || today() })) } : {}) })} />
      <div className="pair"><Field label="Contact" value={d.contact} onChange={(contact) => set({ contact })} /><Field label="Email" type="email" value={d.email} onChange={(email) => set({ email })} /></div>
      <DealOrigin deal={d} />
      <Choice label="What do you get?" value={d.pay} options={['Money', 'Barter']} onChange={(pay) => set({ pay: pay as Deal['pay'] })} />
      {d.pay === 'Money' && <div className="pair"><Field label="Total fee in rupees" inputMode="numeric" value={d.fee} onChange={(fee) => set({ fee })} />{!d.payments.length && <Field label="They pay by" type="date" value={d.payBy} onChange={(payBy) => set({ payBy })} />}</div>}
      <section><h2>What you’ll make</h2><ul className="lines">{d.deliverables.map((x) => { const p = projects.find((y) => y.id === x.projectId); return <li key={x.id}><label className="agree"><input type="checkbox" checked={x.done} onChange={(e) => putD(x.id, { done: e.target.checked })} /><span className="sr">Done</span></label><Field label="Deliverable" value={x.text} onChange={(text) => putD(x.id, { text })} /><Field label="Due" type="date" value={x.due} onChange={(due) => putD(x.id, { due })} /><div className="actions">{p ? <button className="btn small" onClick={() => { onClose(); edit('project', p.id); }}>{p.title || 'Open project'}, {p.stage.toLowerCase()}</button> : <button className="btn small solid" onClick={() => { const pid = create('project', { title: `${d.brand}: ${x.text}`, dealId: id, stage: 'Planning', date: x.due, brief: d.brief || d.asks, sample: d.sample }); putD(x.id, { projectId: pid }); toast('Project made and linked'); }}>Make a project for it</button>}<button className="btn small quiet" onClick={() => set({ deliverables: d.deliverables.filter((y) => y.id !== x.id) })}>Remove</button></div></li>; })}</ul><button className="btn small" onClick={() => set({ deliverables: [...d.deliverables, { id: newId(), text: '', done: false, due: d.due, projectId: '' }] })}>Add a deliverable</button></section>
      {d.pay === 'Money' && <section><h2>Payments</h2><ul className="lines">{d.payments.map((x) => <li key={x.id}><Field label="For" value={x.label} onChange={(label) => putP(x.id, { label })} /><Field label="Amount" inputMode="numeric" value={x.amount} onChange={(a) => putP(x.id, { amount: a })} /><Field label="Due" type="date" value={x.due} onChange={(due) => putP(x.id, { due })} /><div className="actions"><button className="btn small" aria-pressed={!!x.paidOn} onClick={() => putP(x.id, { paidOn: x.paidOn ? '' : today() })}>{x.paidOn ? `Paid ${when(x.paidOn)}` : 'Mark as paid'}</button><button className="btn small quiet" onClick={() => set({ payments: d.payments.filter((y) => y.id !== x.id) })}>Remove</button></div></li>)}</ul><div className="actions"><button className="btn small" onClick={() => set({ payments: [...d.payments, { id: newId(), label: d.payments.length ? 'Balance' : 'Advance', amount: '', due: '', paidOn: '' }] })}>Split into payments</button><button className="btn small" onClick={invoice}>Make an invoice</button></div>{invoices.map((i) => <p key={i.id}><a href={`#/brands/invoice/${i.id}`}>Invoice {i.number}, {i.status.toLowerCase()}</a></p>)}</section>}
      <section><h2>Details</h2><Field label="Their brief" value={d.brief} onChange={(brief) => set({ brief })} rows={3} /><Field label="Negotiation notes" value={d.notes} onChange={(notes) => set({ notes })} rows={3} placeholder="Usage rights, exclusivity, what was agreed and when" /><Files ids={d.fileIds} onChange={(fileIds) => set({ fileIds })} /></section>
      <DealMore d={d} />
      <Proposals task="dealreply" id={id} button="Draft a message to them" useLabel="Copy it" use={(t) => copy(t, 'Copied. Nothing is sent from here.')} />
    </Sheet>
  );
}
function Invoices() {
  const { go, make } = useApp(), all = useAll('invoice').sort((a, b) => b.date.localeCompare(a.date));
  return <><Head action={<button className="btn solid" onClick={() => make('invoice', { date: today(), number: String((all.map((i) => amount(i.number)).sort((a, b) => b - a)[0] ?? 0) + 1).padStart(3, '0') })}>New invoice</button>}>Check it, save it, send it yourself.</Head>{tabs('invoices')}
    {all.length ? <ul className="rows">{all.map((i) => <li key={i.id}><button className="row" onClick={() => go(`brands/invoice/${i.id}`)}><span><strong>{i.to.split('\n')[0] || 'No name yet'}{i.sample && <Sample />}</strong><small>Invoice {i.number}</small></span><em>{rupees(i.lines.reduce((n, l) => n + amount(l.amount), 0))}<small>{i.status}</small></em></button></li>)}</ul> : <p className="empty">No invoices yet. Open a deal to make one with the details filled in.</p>}</>;
}
export function InvoiceSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const i = useItem('invoice', id);
  if (!i) return null;
  // Any change means it needs checking again.
  const set = (p: Partial<Invoice>) => save('invoice', id, { ...p, ...(i.status === 'Reviewed' ? { status: 'Draft' as const } : {}) }), line = (n: number, p: object) => set({ lines: i.lines.map((l, k) => (k === n ? { ...l, ...p } : l)) });
  return <Sheet label={`Invoice ${i.number}`} onClose={onClose} foot={<button className="btn quiet" onClick={() => { remove(id); undoable(id, 'Invoice deleted'); onClose(); location.hash = '#/brands/invoices'; }}>Delete invoice</button>}>
    <div className="pair"><Field label="Number" value={i.number} onChange={(number) => set({ number })} /><Field label="Date" type="date" value={i.date} onChange={(date) => set({ date })} /></div><Field label="Pay by" type="date" value={i.due} onChange={(due) => set({ due })} />
    <Field label="From" value={i.from} onChange={(from) => set({ from })} rows={3} placeholder="Your name, address, and PAN or GST number if you use one" /><Field label="To" value={i.to} onChange={(to) => set({ to })} rows={3} />
    {i.lines.map((l, n) => <div className="pair" key={n}><Field label="For" value={l.what} onChange={(what) => line(n, { what })} /><Field label="Rupees" inputMode="numeric" value={l.amount} onChange={(a) => line(n, { amount: a })} aside={<button className="btn small quiet" onClick={() => set({ lines: i.lines.filter((_, k) => k !== n) })}>Remove</button>} /></div>)}<button className="btn small" onClick={() => set({ lines: [...i.lines, { what: '', amount: '' }] })}>Add a line</button>
    <Field label="How to pay you" value={i.payTo} onChange={(payTo) => set({ payTo })} rows={2} placeholder="UPI ID or bank details" /><Field label="Notes" value={i.notes} onChange={(notes) => set({ notes })} rows={2} /></Sheet>;
}
function InvoicePage({ id }: { id: string }) {
  const { edit } = useApp(), i = useItem('invoice', id);
  if (!i) return <p className="empty">This invoice was deleted.</p>;
  const total = i.lines.reduce((n, l) => n + amount(l.amount), 0), day = (s: string) => s && fromIso(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), checked = i.status !== 'Draft';
  const gaps = [!i.from && 'your details', !i.to && 'who it’s for', !total && 'an amount', !i.payTo && 'how to pay you'].filter(Boolean);
  const csv = () => { const q = (s: string | number) => `"${String(s).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`\ufeff${[['Invoice', 'Date', 'Due', 'To', 'For', 'Amount INR'], ...i.lines.map((l) => [i.number, i.date, i.due, i.to.replace(/\n/g, ', '), l.what, amount(l.amount)])].map((r) => r.map(q).join(',')).join('\r\n')}`], { type: 'text/csv' })); a.download = `invoice-${i.number}.csv`; a.click(); };
  return <div className="page"><p className="noprint"><a className="back" href="#/brands/invoices">All invoices</a></p>
    <article className="invoice"><header><h1>Invoice</h1><p>Number {i.number}<br />{day(i.date)}{i.due && <><br />Pay by {day(i.due)}</>}</p></header><div className="pair"><p><b>From</b><br />{i.from || 'Add your details'}</p><p><b>To</b><br />{i.to || 'Add their details'}</p></div><table><thead><tr><th>For</th><th>Amount</th></tr></thead><tbody>{i.lines.map((l, n) => <tr key={n}><td>{l.what}</td><td>{rupees(amount(l.amount))}</td></tr>)}</tbody><tfoot><tr><th>Total</th><th>{rupees(total)}</th></tr></tfoot></table>{i.payTo && <p><b>How to pay</b><br />{i.payTo}</p>}{i.notes && <p>{i.notes}</p>}{i.sample && <p><Sample /></p>}</article>
    <div className="noprint"><div className="actions"><button className="btn" onClick={() => edit('invoice', id)}>Edit</button>{!checked ? <button className="btn solid" disabled={gaps.length > 0} onClick={() => save('invoice', id, { status: 'Reviewed' })}>I’ve checked every detail</button> : <><button className="btn solid" onClick={() => print()}>Save as PDF</button><button className="btn" onClick={csv}>Download as CSV</button></>}</div>{gaps.length > 0 && !checked && <p className="hint">Still missing: {gaps.join(', ')}.</p>}{checked && <Choice label="Where is it now?" value={i.status} options={['Reviewed', 'Sent', 'Paid']} onChange={(s) => save('invoice', id, { status: s as Invoice['status'] })} />}<p className="hint">Nothing is sent from here. Save the PDF and send it yourself.</p></div></div>;
}
