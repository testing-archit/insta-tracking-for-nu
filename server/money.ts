// Live exchange rates, so everything she sees is in rupees. Two free public services, no key, nothing about her is sent.
import { getSetting, setSetting } from './db.ts';

export interface Rates { at: number; date: string; source: string; inr: Record<string, number> } // rupees for one unit
const WANT = ['USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'], HOUR = 36e5;
const ok = (r: Record<string, number>) => WANT.every((c) => Number.isFinite(r[c]) && r[c] > 0) && r.USD > 20 && r.USD < 500;
const SOURCES: [string, () => Promise<Omit<Rates, 'at' | 'source'>>][] = [
  ['open.er-api.com', async () => { const j = await get('https://open.er-api.com/v6/latest/USD'), inr = j.rates.INR; return { date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10), inr: Object.fromEntries(WANT.map((c) => [c, inr / j.rates[c]])) }; }],
  ['frankfurter.dev, from the European Central Bank', async () => { const j = await get(`https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR,${WANT.filter((c) => c !== 'USD' && c !== 'AED').join(',')}`), inr = j.rates.INR; return { date: j.date, inr: Object.fromEntries(WANT.map((c) => [c, c === 'USD' ? inr : c === 'AED' ? inr / 3.6725 : inr / j.rates[c]])) }; }], // the dirham is pegged to the dollar
];
async function get(url: string) { const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<any>; }
export const rates = (): Rates | null => JSON.parse(getSetting('rates') ?? 'null');
let busy: Promise<void> | null = null, tried = 0;
/** Refreshes when the last answer is over six hours old. Keeps the old rate if both services fail. */
export function freshRates(force = false): Promise<void> {
  if (process.env.NODE_ENV === 'test' && !force) return Promise.resolve();
  if (busy) return busy;
  if (!force && (Date.now() - (rates()?.at ?? 0) < 6 * HOUR || Date.now() - tried < 10 * 60_000)) return Promise.resolve();
  tried = Date.now();
  return (busy = (async () => { for (const [source, f] of SOURCES) try { const r = await f(); if (ok(r.inr)) { setSetting('rates', JSON.stringify({ at: Date.now(), source, ...r })); return; } } catch { /* try the next one */ } })().finally(() => { busy = null; }));
}
