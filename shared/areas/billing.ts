// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

export const GST_MODES = ['Off', 'Same state', 'Other state'] as const;
export const NUDGE_TONES = ['Friendly', 'Firm', 'Final'] as const;
export const SOURCES = ['Brands', 'Gigs', 'Music', 'Other'] as const;
export type GstMode = (typeof GST_MODES)[number];
export type Tone = (typeof NUDGE_TONES)[number];

/** What a new record of each new kind starts with. */
export const blank = {
  billing: { upi: '', upiName: '', from: '', payTo: '', gstin: '', gstRate: '', heldRate: '', potRate: '', used: [] as { year: string; n: number }[] },
  client: { brand: '', to: '', email: '', gstin: '', gst: 'Off', held: '', notes: '' },
  taxcert: { brand: '', quarter: '', got: '', fileIds: [] as string[] },
  potmove: { type: 'Put aside', amount: '', date: '', note: '' },
};
/** Starting values for the fields added to kinds that already existed. The same names as in billing.schema.ts. */
export const extra = {
  idea: {},
  project: {},
  song: {},
  take: {},
  deal: { held: [] as { payId: string; amount: string }[], banked: [] as { payId: string; key: string }[], nudges: [] as { id: string; payId: string; date: string; tone: Tone }[], hours: [] as { id: string; date: string; hours: string; what: string }[] },
  invoice: { upi: '', upiName: '', gst: 'Off', gstRate: '', gstin: '', clientGstin: '', sac: '', held: '', nudges: [] as { id: string; payId: string; date: string; tone: Tone }[] },
  metric: {},
  posttag: {},
  experiment: {},
  todo: {},
  setlist: {},
  original: {},
  goal: {},
  money: { dealId: '', source: '', bankKey: '' },
  contract: {},
  collab: {},
  shootday: {},
  riyaz: {},
  kit: {},
  prefs: {},
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = { money: ['billing', 'client', 'taxcert', 'potmove'] };

// Sums. Everything is worked out in paise, so halves add up.
const n = (x: string | number | undefined) => Number(String(x ?? '').replace(/[^\d.]/g, '')) || 0;
const round = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;
/** ₹1,234 or ₹1,234.50: paise only when there are some. */
export const exact = (x: number) => `₹${x.toLocaleString('en-IN', Number.isInteger(round(x)) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const percent = (x: string) => { const v = n(x); return v > 0 && v <= 100 ? v : 0; };
/** What an invoice adds up to. Tax held back is counted on the fee before GST. */
export function invoiceSums(i: { lines: { amount: string }[]; gst?: string; gstRate?: string; held?: string }) {
  const base = round(i.lines.reduce((sum, l) => sum + n(l.amount), 0)), rate = i.gst && i.gst !== 'Off' ? percent(i.gstRate ?? '') : 0;
  const taxes = !rate ? [] : i.gst === 'Same state' ? ['CGST', 'SGST'].map((name) => ({ name, rate: rate / 2, amount: round((base * rate) / 200) })) : [{ name: 'IGST', rate, amount: round((base * rate) / 100) }];
  const total = round(base + taxes.reduce((sum, t) => sum + t.amount, 0)), held = round((base * percent(i.held ?? '')) / 100);
  return { base, taxes, total, held, toPay: round(total - held) };
}

// UPI
export const upiOk = (x: string) => /^[a-z0-9][a-z0-9._-]{1,254}@[a-z][a-z0-9]{1,63}$/i.test(x.trim());
/** The address inside a UPI QR code, or nothing if the UPI ID can't be right. */
export function upiLink({ id, name, amount, note }: { id: string; name: string; amount: number; note?: string }) {
  if (!upiOk(id)) return '';
  const parts = [['pa', id.trim()], ['pn', name.trim().slice(0, 60)], ...(amount > 0 ? [['am', amount.toFixed(2)]] : []), ['cu', 'INR'], ...(note ? [['tn', note.replace(/[^\w ./-]/g, ' ').slice(0, 50)]] : [])];
  return `upi://pay?${parts.filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%40/g, '@')}`).join('&')}`;
}

// Years and invoice numbers
export const yearOf = (d: string) => { const [y, m] = d.split('-').map(Number); return m >= 4 ? y : y - 1; };
export const yearName = (d: string) => { const y = yearOf(d); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
export const quarterOf = (d: string) => `${yearName(d)} Q${Math.floor(((Number(d.slice(5, 7)) + 8) % 12) / 3) + 1}`;
export const readNumber = (x: string) => { const m = /^(\d{4}-\d\d)\/(\d+)$/.exec(x.trim()); return m ? { year: m[1], n: Number(m[2]) } : null; };
export const nextNumber = (date: string, taken: string[], used: { year: string; n: number }[] = []) => {
  const year = yearName(date), last = Math.max(0, ...used.filter((u) => u.year === year).map((u) => u.n), ...taken.map(readNumber).filter((x) => x?.year === year).map((x) => x!.n));
  return `${year}/${String(last + 1).padStart(3, '0')}`;
};

// What brands owe and have paid
interface Pay { id: string; label: string; amount: string; due: string; paidOn: string }
export interface DealLike { id: string; brand: string; stage: string; pay: string; fee: string; payBy: string; paidOn: string; payments: Pay[]; held?: { payId: string; amount: string }[]; sample?: boolean }
export interface Due { dealId: string; payId: string; brand: string; label: string; amount: number; held: number; due: string; paidOn: string }
/** Payments if she split the fee, otherwise the whole fee as one. */
export function duesOf(d: DealLike): Due[] {
  if (d.pay !== 'Money' || !['Agreed', 'Delivered', 'Paid'].includes(d.stage)) return [];
  const held = (payId: string) => n(d.held?.find((h) => h.payId === payId)?.amount), one = (payId: string, label: string, fee: string, due: string, paidOn: string): Due => ({ dealId: d.id, payId, brand: d.brand || 'Unnamed brand', label, amount: n(fee), held: Math.min(held(payId), n(fee)), due, paidOn });
  return (d.payments.length ? d.payments.map((p) => one(p.id, p.label || 'Payment', p.amount, p.due, p.paidOn)) : [one('whole', 'Whole fee', d.fee, d.payBy, d.stage === 'Paid' ? d.paidOn : '')]).filter((x) => x.amount > 0);
}
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5);
export const AGES = [['1 to 7 days', 1, 7], ['8 to 30 days', 8, 30], ['31 to 60 days', 31, 60], ['Over 60 days', 61, 1e9]] as const;
export const ageing = <T extends { due: string }>(list: T[], today: string) => AGES.map(([name, a, b]) => ({ name, items: list.filter((x) => { const d = x.due ? daysBetween(x.due, today) : 0; return d >= a && d <= b; }).sort((x, y) => x.due.localeCompare(y.due)) }));

/** Splits a fee into named parts. Any odd rupee goes on the last one, so it always adds up. */
export const SPLITS = [['Half and half', [50, 50]], ['30 now, 70 after', [30, 70]], ['In three parts', [40, 30, 30]], ['All after posting', [100]]] as const;
export function splitFee(fee: string, parts: readonly number[], dates: { first: string; last: string }) {
  const all = Math.round(n(fee)); let left = all;
  return parts.map((p, i) => { const last = i === parts.length - 1, a = last ? left : Math.round((all * p) / 100); left -= a; return { label: parts.length === 1 ? 'After posting' : !i ? 'Advance' : last ? 'Balance' : 'After filming', amount: String(a), due: last ? dates.last : !i ? dates.first : '', paidOn: '' }; });
}

/** A message about a late payment. Plain wording, made here without AI. She sends it herself. */
export function nudgeText(tone: Tone, x: { brand: string; contact: string; amount: string; due: string; days: number; what: string; me: string; payTo: string }) {
  const hi = `Hi ${x.contact.trim().split(/\s+/)[0] || `${x.brand} team`},`, late = `${x.days} ${x.days === 1 ? 'day' : 'days'}`, pay = x.payTo.trim() ? `\n\nPayment details:\n${x.payTo.trim()}` : '', bye = `\n\n${tone === 'Friendly' ? 'Thank you' : 'Regards'},\n${x.me || 'Avni'}`;
  const body = {
    Friendly: `Hope you’re doing well! A small reminder that ${x.amount} for ${x.what} was due on ${x.due}. Could you check where it is and let me know when to expect it? If it’s already on its way, please ignore this.`,
    Firm: `I’m following up on ${x.amount} for ${x.what}. It was due on ${x.due} and is now ${late} late. Please confirm the date it will be paid, and share the reference once it’s done.`,
    Final: `This is my final reminder about ${x.amount} for ${x.what}, due on ${x.due} and now ${late} late. Please pay it within 7 days of this message. Until it’s settled I won’t be able to take on new work with ${x.brand}, and I’ll need to look at what our agreement says about late payment.`,
  }[tone];
  return `${hi}\n\n${body}${pay}${bye}`;
}

/** The months ahead: what is due in, and her own usual spending. Spending is left out until there is some to go by. */
export function forecast(dues: Due[], expenses: { date: string; amount: number }[], today: string, months = 3) {
  const key = (k: number) => { const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + k); return d.toISOString().slice(0, 7); };
  const past = [1, 2, 3].map((k) => key(-k)), had = past.filter((k) => expenses.some((e) => e.date.startsWith(k))), usual = had.length ? Math.round(expenses.filter((e) => past.includes(e.date.slice(0, 7))).reduce((s, e) => s + e.amount, 0) / had.length) : null;
  const open = dues.filter((d) => !d.paidOn), net = (d: Due) => d.amount - d.held, sum = (l: Due[]) => l.reduce((s, d) => s + net(d), 0), last = key(months - 1);
  return { usual, basedOn: had.length, months: Array.from({ length: months }, (_, i) => { const k = key(i), its = open.filter((d) => d.due.startsWith(k) && d.due >= today); return { key: k, due: sum(its), items: its }; }), late: open.filter((d) => d.due && d.due < today), undated: open.filter((d) => !d.due), later: open.filter((d) => d.due.slice(0, 7) > last), sum };
}
