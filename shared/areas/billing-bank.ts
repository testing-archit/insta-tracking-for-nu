// Reads bank statements saved as CSV, and pairs what came in with what brands owe. Runs in the browser only.
import { daysBetween, type Due } from './billing.ts';

export interface Entry { key: string; date: string; text: string; amount: number; out: boolean }
export interface Statement { entries: Entry[]; skipped: number; from: string; to: string }

export function rowsOf(text: string): string[][] {
  const clean = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), head = clean.split('\n').slice(0, 40), count = (d: string) => head.reduce((s, l) => s + l.split(d).length - 1, 0), by = ['\t', ';', '|', ','].reduce((a, b) => (count(b) > count(a) ? b : a), ',');
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) { if (c === '"') { if (clean[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === by) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Indian order: day first. 01/12/26, 1-12-2026, 1 Dec 2026, 01-Dec-26 and 2026-12-01 all work. */
export function readDate(raw: string): string {
  const t = raw.trim().replace(/[ T]\d{1,2}:\d\d.*$/, ''), isoed = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t), num = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/.exec(t), word = /^(\d{1,2})[-/. ]?([a-z]{3})[a-z]*[-/., ]*(\d{4}|\d{2})$/i.exec(t);
  const [y, m, d] = isoed ? [isoed[1], isoed[2], isoed[3]].map(Number) : num ? [num[3], num[2], num[1]].map(Number) : word ? [Number(word[3]), MONTHS.indexOf(word[2].toLowerCase()) + 1, Number(word[1])] : [0, 0, 0], year = y < 100 ? 2000 + y : y;
  if (!m || !d || m > 12 || d > new Date(Date.UTC(year, m, 0)).getUTCDate()) return '';
  return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const sum = (raw: string) => { const t = raw.replace(/(?:inr|rs\.?|₹|,|\s)/gi, ''), m = /^\(?([+-]?\d*\.?\d+)\)?(cr|dr)?\.?$/i.exec(t); return m ? { n: Math.abs(Number(m[1])), out: m[2] ? /dr/i.test(m[2]) : /^\(|^-/.test(t) ? true : null } : null; };
const NAMES = { date: /^(txn|tran|transaction|trans|posting)?\.? ?date$|^date ?\(|^transaction date/i, value: /^value ?(dt|date)/i, text: /narration|particular|description|remark|details/i, out: /withdraw|^debit|^dr\.?$|debit ?am|paid out|^dr ?am/i, in: /deposit|^credit|^cr\.?$|credit ?am|paid in|^cr ?am/i, amount: /^(transaction |txn |tran )?amount|^amt/i, side: /^(dr ?\/ ?cr|cr ?\/ ?dr|type|debit ?\/ ?credit|dr\|cr)/i, ref: /ref|chq|cheque|utr|transaction id/i };

export function readStatement(text: string): Statement {
  const rows = rowsOf(text); let at = -1, col = {} as Record<keyof typeof NAMES, number>;
  for (let i = 0; i < Math.min(rows.length, 60) && at < 0; i++) {
    const find = (re: RegExp, not = /a^/) => rows[i].findIndex((c) => re.test(c.replace(/\s+/g, ' ').trim()) && !not.test(c));
    const c = { date: find(NAMES.date), value: find(NAMES.value), text: find(NAMES.text), side: find(NAMES.side), out: find(NAMES.out, /\/|\|/), in: find(NAMES.in, /\/|\|/), amount: find(NAMES.amount), ref: find(NAMES.ref) };
    if ((c.date >= 0 || c.value >= 0) && ((c.out >= 0 && c.in >= 0) || c.amount >= 0)) { at = i; col = c; }
  }
  if (at < 0) throw new Error('No dates and amounts could be found in that file. Download the statement from your bank as CSV, not PDF or Excel, and try again.');
  const entries: Entry[] = [], seen = new Map<string, number>(); let skipped = 0;
  for (const r of rows.slice(at + 1)) {
    const date = readDate(r[col.date >= 0 ? col.date : col.value] ?? '') || readDate(r[col.value] ?? '');
    if (!date) { if (r.filter(Boolean).length > 3) skipped++; continue; }
    let money: { n: number; out: boolean } | null = null;
    if (col.out >= 0 && col.in >= 0) { const o = sum(r[col.out] ?? ''), i = sum(r[col.in] ?? ''); money = i?.n ? { n: i.n, out: false } : o?.n ? { n: o.n, out: true } : null; }
    else { const a = sum(r[col.amount] ?? ''), side = col.side >= 0 ? r[col.side] ?? '' : ''; if (a?.n) { const out = /^d|withdraw/i.test(side) ? true : /^c|deposit/i.test(side) ? false : a.out; money = { n: a.n, out: out ?? false }; } }
    if (!money) { skipped++; continue; }
    const words = (r[col.text] ?? '').replace(/\s+/g, ' ').trim(), base = `${date}|${money.out ? '-' : ''}${money.n}|${`${words} ${r[col.ref] ?? ''}`.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 120)}`, k = (seen.get(base) ?? 0) + 1;
    seen.set(base, k); entries.push({ key: k > 1 ? `${base}|${k}` : base, date, text: words || 'No description', amount: money.n, out: money.out });
  }
  if (!entries.length) throw new Error('No money in or out was found in that file.');
  const days = entries.map((e) => e.date).sort();
  return { entries, skipped, from: days[0], to: days.at(-1)! };
}

export interface Match { entry: Entry; due: Due; held: number; why: string; sure: boolean }
const COMMON = new Set(['the', 'and', 'for', 'pvt', 'ltd', 'private', 'limited', 'india', 'brand', 'company', 'media', 'neft', 'imps', 'upi', 'payment']);
/** For each amount that came in, the unpaid payment it is most likely to be. Each payment is offered once. */
export function matches(entries: Entry[], dues: Due[]): Match[] {
  const found: (Match & { score: number })[] = [];
  for (const entry of entries) if (!entry.out) for (const due of dues) {
    if (due.paidOn) continue;
    const text = entry.text.toLowerCase(), squeezed = text.replace(/[^a-z0-9]/g, ''), words = due.brand.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !COMMON.has(w)), named = words.some((w) => new RegExp(`(^|[^a-z0-9])${w}`).test(text)) || (words.join('').length > 5 && squeezed.includes(words.join('')));
    const net = due.amount - due.held, full = Math.abs(entry.amount - net) < 1, before = Math.abs(entry.amount - due.amount) < 1, gap = due.amount - entry.amount, less = named && gap >= 1 && gap <= due.amount * 0.2;
    if (!full && !before && !less) continue;
    const far = due.due ? Math.abs(daysBetween(due.due, entry.date)) : 60; if (!named && far > 90) continue;
    const held = full ? due.held : before ? 0 : Math.round(gap * 100) / 100;
    found.push({ entry, due, held, sure: named && (full || before), score: (named ? 100 : 0) + (full || before ? 50 : 0) - Math.min(far, 120) / 4, why: `${named ? 'Name and ' : ''}${full || before ? 'amount' : 'most of the amount'} ${named ? 'match' : 'matches'}`.replace(/^a/, 'A') });
  }
  const usedE = new Set<string>(), usedD = new Set<string>();
  return found.sort((a, b) => b.score - a.score).filter((m) => { const d = `${m.due.dealId}/${m.due.payId}`; if (usedE.has(m.entry.key) || usedD.has(d)) return false; usedE.add(m.entry.key); usedD.add(d); return true; }).map(({ score: _, ...m }) => m);
}
