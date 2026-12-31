// Brands: usage rights, exclusivity, barter, quotes, media kits, and reading a deal for anything odd. Used by both sides, no zod.
import type { Access } from '../access.ts';

export const AGAIN = ['Yes', 'Maybe', 'No'] as const;
export const QUOTE_STATUS = ['Draft', 'Sent', 'Accepted', 'Declined'] as const;
export const AREAS = ['Beauty', 'Fashion', 'Jewellery', 'Food and drink', 'Music and audio', 'Tech and apps', 'Home', 'Health and fitness', 'Travel', 'Finance', 'Education', 'Film and events', 'Other'] as const;
export interface Usage { id: string; what: string; from: string; until: string; fee: string; settled: boolean }
export interface Exclusive { id: string; areas: string[]; rivals: string; from: string; until: string }
export interface Round { id: string; on: string; what: string }
export interface QuoteLine { id: string; what: string; note: string; amount: string }

/** What a new record of each new kind starts with. */
export const blank = {
  kitver: { title: '', slug: '', published: false, showRates: false, showStats: true, bio: '', about: '', work: [] as { brand: string; what: string }[], rates: [] as { what: string; price: string }[] },
  kitlink: { name: '', code: '', kitId: 'kit', dealId: '', secret: false, showRates: false, until: '' },
  quote: { title: '', dealId: '', brand: '', contact: '', date: '', until: '', lines: [] as QuoteLine[], rounds: '', cancel: '', terms: '', status: 'Draft' },
  brandnote: { brand: '', again: '', note: '' },
};
/** Starting values for the fields added to kinds that already existed. The same names as in deals.schema.ts. */
export const extra = {
  idea: {}, project: {}, song: {}, take: {},
  deal: {
    source: '', via: '', category: '', safe: false, usage: [] as Usage[], exclusive: [] as Exclusive[], roundsAgreed: '', rounds: [] as Round[], cancel: '', cancelText: '',
    product: '', worth: '', arrived: '', returnBy: '', returned: '', disclosed: false,
  },
  invoice: {}, metric: {}, posttag: {}, experiment: {}, todo: {}, setlist: {}, original: {}, goal: {}, money: {}, contract: {}, collab: {}, shootday: {}, riyaz: {}, kit: {}, prefs: {},
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = { money: ['kitver', 'kitlink', 'quote', 'brandnote'] };

type D = { id: string; brand: string; stage: string; pay: string; email: string; brief: string; asks: string; notes: string; due: string; sample?: boolean; deliverables: { due: string }[] } & typeof extra.deal;
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const daysTo = (d: string, from: string) => Math.round((Date.parse(d) - Date.parse(from)) / 864e5);
const named = (d: { brand: string }) => d.brand || 'Unnamed brand';
/** Deals she has said yes to. */
const held = (d: { stage: string }) => ['Agreed', 'Delivered', 'Paid'].includes(d.stage);

/** One spelling for a brand, so “Leaf Tea” and “leaf tea ” are the same. */
export const brandKey = (name: string) => name.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50);

/** What to remember about rights and products, for the calendar and the morning reminder. */
export function dealEvents(deals: any[]) {
  const out: { key: string; date: string; type: 'work' | 'money'; title: string; note: string; id: string; sample: boolean }[] = [];
  for (const d of deals as D[]) {
    if (d.stage === 'Said no') continue;
    const base = { title: named(d), id: d.id, sample: !!d.sample };
    // A week before the brand has to stop using her work, so there is time to agree a fee.
    if (held(d)) for (const u of d.usage ?? []) if (u.until && !u.settled) out.push({ ...base, key: `${d.id}-use-${u.id}`, date: shift(u.until, -7), type: 'money', note: `${u.what || 'Usage rights'} end ${short(u.until)}. Charge to renew?` });
    if (d.pay === 'Barter' && d.returnBy && !d.returned) out.push({ ...base, key: `${d.id}-return`, date: d.returnBy, type: 'work', note: `Send back ${d.product || 'the product'}` });
  }
  return out;
}
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** When this deal's work would be on her page. Without any dates, from today on. */
const window = (d: D, today: string): [string, string] => { const ds = [d.due, ...d.deliverables.map((x) => x.due)].filter(Boolean).sort(); return ds.length ? [ds[0], ds.at(-1)!] : [today, '']; };
const overlap = (x: Exclusive, [from, to]: [string, string]) => (!x.until || x.until >= from) && (!to || !x.from || x.from <= to);
const rivalOf = (x: Exclusive, d: D) => x.areas.includes(d.category) || x.rivals.split(/[,\n]/).map(brandKey).filter(Boolean).includes(brandKey(d.brand));
export interface Clash { other: string; id: string; text: string }
/** Promises that get in each other's way: hers to another brand, or this brand's wish against work already agreed. */
export function clashes(d: D, all: D[], today: string): Clash[] {
  if (d.stage === 'Said no' || d.stage === 'Paid') return [];
  const out: Clash[] = [], span = window(d, today), till = (x: Exclusive) => (x.until ? `until ${short(x.until)}` : 'with no end date written down');
  for (const o of all) {
    if (o.id === d.id || !held(o) || !!o.sample !== !!d.sample || brandKey(o.brand) === brandKey(d.brand)) continue;
    const theirs = (o.exclusive ?? []).find((x) => rivalOf(x, d) && overlap(x, span));
    if (theirs) out.push({ id: o.id, other: named(o), text: `You promised ${named(o)} no ${theirs.areas.includes(d.category) ? `other ${d.category.toLowerCase()} brands` : `work with ${named(d)}`} ${till(theirs)}.` });
    const mine = !held(d) && o.stage !== 'Paid' && (d.exclusive ?? []).find((x) => rivalOf(x, o) && overlap(x, window(o, today)));
    if (mine) out.push({ id: o.id, other: named(o), text: `They want you to avoid brands like ${named(o)}, which you’ve already agreed to.` });
  }
  return out;
}

const FREE = /^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|rediffmail|proton|protonmail|icloud|aol|zoho|mail|gmx)\.(com|in|co\.in|me|net|co)$/;
const near = (a: string, b: string) => { // letters that differ between two short names
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let was = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const up = row[j]; row[j] = Math.min(up + 1, row[j - 1] + 1, was + (a[i - 1] === b[j - 1] ? 0 : 1)); was = up; } }
  return row[b.length];
};
export interface Flag { sign: string; why: string; do: string }
/** Signs that a message is worth checking first. Plain rules, read on this device or server. They say nothing about whether a brand is honest. */
export function oddities(d: { brand: string; email: string; brief: string; asks?: string }): Flag[] {
  const out: Flag[] = [], text = `${d.brief}\n${d.asks ?? ''}`.replace(/[’‘]/g, "'"), host = d.email.trim().toLowerCase().split('@')[1] ?? '', name = brandKey(d.brand).replace(/-/g, ''), site = host.split('.')[0].replace(/-/g, '');
  if (host && FREE.test(host)) out.push({ sign: `The email is a personal ${host} address`, why: 'Small brands and agencies often use one, so it can be fine.', do: 'Ask them to write once from their company address, or message the brand’s own Instagram page.' });
  else if (host && name.length > 3 && site !== name && near(site, name) <= 2) out.push({ sign: `The email ends in ${host}, which is close to the brand’s name but not the same`, why: 'A letter or two out can be a copy of the real address.', do: 'Look up the address on the brand’s own website and compare.' });
  const fee = /\b(registration|security|refundable|processing|courier|shipping|customs|onboarding|verification|activation|joining)\s+(fee|fees|deposit|charge|charges|amount|payment)\b/i.exec(text) ?? /\b(you|creator|influencer)s?\s+(will\s+)?(need|have|must|should|required)\s*(to)?\s+(pay|transfer|deposit|purchase|buy)\b/i.exec(text) ?? /\b(pay|transfer|deposit)\b[^.\n]{0,40}\b(to (confirm|book|reserve|secure) (your|the) (slot|spot|place|collab))/i.exec(text);
  if (fee) out.push({ sign: `It mentions you paying: “${fee[0].trim()}”`, why: 'In a paid collab the money comes to you.', do: 'Don’t send money before you’ve checked with the brand itself.' });
  const login = /\b(password|otp|one[- ]time (code|password)|verification code|login (details|id|credentials)|log ?in (with|to) your (instagram|account)|backup codes?|recovery codes?)\b/i.exec(text);
  if (login) out.push({ sign: `It asks about signing in: “${login[0].trim()}”`, why: 'A brand never needs your password or a code from your phone.', do: 'Keep them to yourself. For ads, Instagram has its own partnership permission.' });
  const link = /\b(?:https?:\/\/)?(bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|t\.ly|is\.gd|shorturl\.at)\/\S+/i.exec(text);
  if (link) out.push({ sign: `It has a shortened link (${link[1].toLowerCase()})`, why: 'You can’t see where it goes.', do: 'Ask for the full address before opening it.' });
  const file = /\b\S+\.(exe|scr|apk|msi|bat|zip|rar)\b/i.exec(text);
  if (file) out.push({ sign: `It mentions a file to open (${file[0].slice(-40)})`, why: 'Briefs normally come as a PDF or a document.', do: 'Ask for the brief as a PDF, and don’t install anything.' });
  if (/\b(within (an?|1|2|two|24) ?(hours?|hrs?)|immediately|last chance|right now|expires? today)\b/i.test(text)) out.push({ sign: 'It pushes for a quick answer', why: 'Hurry makes it harder to check.', do: 'It’s fine to say you’ll answer tomorrow.' });
  return out;
}

/** What each extra adds to a fee, as its own line. The first line takes the rounding so the total stays the same. */
export function priceLines(base: number, extras: { what: string; percent: number }[], total: number, pieces: string) {
  const adds = extras.filter((x) => x.percent > 0).map((x) => ({ what: x.what, amount: Math.round((base * x.percent) / 100) }));
  return [{ what: pieces, amount: total - adds.reduce((n, x) => n + x.amount, 0) }, ...adds];
}
export const cancelWords = (percent: string) => { const n = percent.replace(/[^\d.]/g, ''); return n ? `If the brand cancels after work has started, ${n}% of the agreed fee is payable within 7 days of the cancellation. If the finished work has already been delivered, the full fee is payable. Any costs already paid for this job are payable in full.` : ''; };

/** Everything known about one brand, counted from its deals and invoices. */
export function brandRecord(all: any[], invoices: { dealId: string; date: string; status: string }[], amount: (s: string) => number) {
  const deals = all as (D & { fee: string; payBy: string; paidOn: string; payments: { amount: string; due: string; paidOn: string }[] })[], waits: number[] = [], late: number[] = []; let paid = 0, owed = 0;
  const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  for (const d of deals) {
    if (d.pay !== 'Money') continue;
    const billed = invoices.filter((i) => i.dealId === d.id && i.date && i.status !== 'Draft').map((i) => i.date).sort()[0];
    const parts = d.payments.length ? d.payments : [{ amount: d.fee, due: d.payBy, paidOn: d.paidOn }];
    for (const p of parts) { const n = amount(p.amount); if (p.paidOn) { paid += n; if (billed && p.paidOn >= billed) waits.push(span(billed, p.paidOn)); if (p.due) late.push(span(p.due, p.paidOn)); } else if (['Agreed', 'Delivered'].includes(d.stage)) owed += n; }
  }
  const mean = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null);
  return { deals: deals.length, paid, owed, waits: mean(waits), late: mean(late), timed: waits.length, dated: late.length };
}
