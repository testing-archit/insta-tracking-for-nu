// Saving and working out, without any screens.
import { invoiceSums, nextNumber, upiOk, yearOf, duesOf, type Due } from '../../shared/areas/billing';
import { amount } from '../../shared/constants';
import { post } from '../api';
import { flush, getItem, list, save, today, useAll, useItem, type Deal, type Invoice, type Item } from '../store';
import { toast } from '../ui';
import { fail } from '../parts';

export type Client = Item<'client'>; export type Entry = Item<'money'>;
const START = { upi: '', upiName: '', from: '', payTo: '', gstin: '', gstRate: '', heldRate: '', potRate: '', used: [] as { year: string; n: number }[] };
export type Mine = typeof START;
export const useMine = (): Mine => ({ ...START, ...useItem('billing', 'billing') });
export const getMine = (): Mine => ({ ...START, ...getItem('billing', 'billing') });
export const saveMine = (p: Partial<Mine>) => save('billing', 'billing', p);
/** Her own records, or the samples while there is nothing else. */
export const real = <T extends { sample?: boolean }>(all: T[]) => (all.some((x) => !x.sample) ? all.filter((x) => !x.sample) : all);
const plain = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export const clientFor = (brand: string) => (plain(brand) ? list('client').find((c) => plain(c.brand) === plain(brand)) : undefined);

// Invoices
export const freshNumber = (date = today()) => nextNumber(date, list('invoice').map((i) => i.number), getMine().used);
export function startInvoice(d?: Deal): Partial<Invoice> {
  const m = getMine(), kit = getItem('kit', 'kit'), prev = list('invoice').filter((i) => !i.sample).sort((a, b) => b.updatedAt - a.updatedAt)[0], c = d && clientFor(d.brand), open = d?.payments.filter((p) => !p.paidOn) ?? [];
  const own = { number: freshNumber(), date: today(), from: m.from || prev?.from || '', payTo: m.payTo || prev?.payTo || '', upi: m.upi, upiName: m.upiName, gstin: m.gstin, gstRate: m.gstRate };
  if (!d) return own;
  return { ...own, dealId: d.id, sample: d.sample, due: open.length ? open.map((p) => p.due).filter(Boolean).sort()[0] ?? d.payBy : d.payBy, from: own.from || [kit?.name, kit?.email].filter(Boolean).join('\n'), to: c?.to || [d.brand, d.contact, d.email].filter(Boolean).join('\n'), clientGstin: c?.gstin ?? '', gst: c?.gst ?? 'Off', held: c?.held ?? '',
    lines: open.length ? open.map((p) => ({ what: `${p.label || 'Payment'} for ${d.brand}`, amount: p.amount })) : [{ what: d.deliverables.map((x) => x.text).join(', ') || d.asks.replace(/\n/g, ', '), amount: d.fee }] };
}
export const gapsIn = (i: Invoice) => [!i.from && 'your details', !i.to && 'who it’s for', !invoiceSums(i).total && 'an amount', !i.payTo && !i.upi && 'how to pay you', i.upi && !upiOk(i.upi) && 'a UPI ID like name@bank', i.gst !== 'Off' && !invoiceSums(i).taxes.length && 'a GST rate'].filter(Boolean) as string[];
const started = (i: Invoice) => !i.sample && !!i.number.trim() && (!!i.to || i.lines.some((l) => l.what || l.amount));
const remember = (more: Mine['used']) => { const was = getMine().used, next = [...new Set([...was, ...more].map((u) => u.year))].sort().map((year) => ({ year, n: Math.max(...[...was, ...more].filter((u) => u.year === year).map((u) => u.n)) })); if (JSON.stringify(next) !== JSON.stringify(was)) saveMine({ used: next }); };
const kept = new Set<string>();
/** Tells the server which numbers are in use, so they stay taken after an invoice is deleted. */
export async function keepNumbers(all: Invoice[]) {
  const its = all.filter((i) => started(i) && !kept.has(`${i.id} ${i.number}`)); if (!its.length) return;
  remember(its.flatMap((i) => { const m = /^(\d{4}-\d\d)\/(\d+)$/.exec(i.number.trim()); return m ? [{ year: m[1], n: Number(m[2]) }] : []; }));
  try {
    const r = await post<{ answers: { id: string; ok: boolean; free: string }[]; used: Mine['used'] }>('/api/billing/numbers', { claims: its.map((i) => ({ id: i.id, number: i.number.trim(), date: i.date })) });
    remember(r.used);
    for (const a of r.answers) { const i = its.find((x) => x.id === a.id)!; if (a.ok) kept.add(`${i.id} ${i.number}`); else if (getItem('invoice', a.id)?.status === 'Draft') { save('invoice', a.id, { number: a.free }); toast(`${i.number} was already used, so this is now ${a.free}`); } }
  } catch { /* offline: asked again next time the list opens */ }
}
/** The last look before an invoice can be saved. Its number has to be free, and only the server knows them all. */
export async function approveInvoice(id: string) {
  const now = getItem('invoice', id); if (now && (now.sample || kept.has(`${id} ${now.number}`))) return save('invoice', id, { status: 'Reviewed' }); // already ours
  try {
    await flush(); const i = getItem('invoice', id); if (!i) return;
    if (!i.sample) { const { answers: [a] } = await post('/api/billing/numbers', { claims: [{ id, number: i.number.trim(), date: i.date }] }); if (!a.ok) { save('invoice', id, { number: a.free }); toast(`Number ${i.number} was used before. It’s now ${a.free}: look again, then approve.`); return; } }
    save('invoice', id, { status: 'Reviewed' });
  } catch (e) { fail(e); }
}

// What has come in
export interface Income { date: string; amount: number; source: string; name: string }
export const incomeOf = (deals: Deal[], book: Entry[]): Income[] => [...deals.flatMap(duesOf).filter((d) => d.paidOn).map((d) => ({ date: d.paidOn, amount: d.amount, source: 'Brands', name: d.brand })), ...book.filter((m) => m.type === 'Other income' && m.date && amount(m.amount)).map((m) => ({ date: m.date, amount: amount(m.amount), source: m.source || 'Other', name: m.what || 'No name' }))];
export function useBook() { const deals = useAll('deal').filter((d) => !d.sample), book = useAll('money').filter((m) => !m.sample); return { deals, book, dues: deals.flatMap(duesOf), income: incomeOf(deals, book), expenses: book.filter((m) => m.type === 'Expense' && m.date).map((m) => ({ ...m, n: amount(m.amount) })) }; }
export const yearsOf = (dates: string[]) => [...new Set([yearOf(today()), ...dates.filter(Boolean).map(yearOf)])].sort((a, b) => b - a);
/** Marks one payment as paid. A fee that was never split becomes a single payment, so the deal keeps its stage. */
export function markPaid(due: Due, on: string, held: number, key = '') {
  const d = getItem('deal', due.dealId); if (!d) return;
  const id = due.payId === 'whole' ? `whole-${d.id}`.slice(0, 64) : due.payId, payments = due.payId === 'whole' ? [{ id, label: 'Whole fee', amount: d.fee, due: d.payBy, paidOn: on }] : d.payments.map((p) => (p.id === id ? { ...p, paidOn: on } : p)), done = d.stage === 'Delivered' && payments.every((p) => p.paidOn);
  save('deal', d.id, { payments, held: [...d.held.filter((h) => ![id, due.payId].includes(h.payId)), ...(held ? [{ payId: id, amount: String(held) }] : [])], ...(key ? { banked: [...d.banked, { payId: id, key }] } : {}), ...(done ? { stage: 'Paid' as const, paidOn: on } : {}) });
}
