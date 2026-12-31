// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

/** What a new record of each new kind starts with. */
export const blank = {
  fan: { username: '', note: '', who: '' },
  kept: { from: 'other', sourceId: '', text: '', username: '', about: '', at: 0 },
};
/** Starting values for the fields added to kinds that already existed. The same names as in fans.schema.ts. */
export const extra = {
  idea: { commentId: '' },
  project: {},
  song: {},
  take: {},
  deal: { igPerson: '', igSaid: '' },
  invoice: {},
  metric: {},
  posttag: {},
  experiment: {},
  todo: {},
  setlist: {},
  original: {},
  goal: {},
  money: {},
  contract: {},
  collab: {},
  shootday: {},
  riyaz: {},
  kit: {},
  prefs: { coverUnkind: true, coverWords: '', windowRemind: false },
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = { inbox: ['fan', 'kept'] };

const HOUR = 36e5;
const plainWords = (x: string) => ` ${x.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `;
const has = (text: string, list: string[]) => { const t = plainWords(text); return list.filter((w) => plainWords(w).trim() && t.includes(plainWords(w))); };
const atOf = (t: string) => Date.parse(t.replace('+0000', 'Z')) || 0;

// Song requests
interface Asked { sort: string; about: string; text: string; username: string; at: string; post: string }
export interface Request { key: string; title: string; people: number; asks: number; last: number; who: string[]; texts: string[] }
/** Songs by how many different people asked. Someone asking five times counts once. Requests with no song named come last. */
export function rankRequests(comments: Asked[]): Request[] {
  const by = new Map<string, Request & { ids: Set<string> }>();
  comments.forEach((c, i) => {
    if (c.sort !== 'Song request') return;
    const title = c.about.trim(), key = plainWords(title).trim(), x = by.get(key) ?? { key, title, people: 0, asks: 0, last: 0, who: [], texts: [], ids: new Set<string>() };
    x.asks++; x.texts.push(c.text); x.last = Math.max(x.last, atOf(c.at)); x.ids.add(c.username || `someone ${i}`); if (c.username && !x.who.includes(c.username)) x.who.push(c.username);
    x.people = x.ids.size; by.set(key, x);
  });
  return [...by.values()].map(({ ids: _, ...x }) => x).sort((a, b) => Number(!a.key) - Number(!b.key) || b.people - a.people || b.asks - a.asks || b.last - a.last);
}

// Unkind comments: covered on her screen only
const RUDE = ['ugly', 'stupid', 'idiot', 'shut up', 'pathetic', 'disgusting', 'loser', 'worst singer', 'can’t sing', 'cant sing', 'can\'t sing', 'stop singing', 'kill yourself', 'kys', 'besuri', 'besura', 'bakwas', 'bakwaas', 'chutiya', 'kutiya', 'kutti', 'randi', 'ghatiya', 'gandi awaaz'];
export const splitWords = (x: string) => x.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
/** Her own words always count. The short built-in list only counts until a comment has been sorted. */
export const unkind = (c: { sort?: string; text: string }, own: string) => c.sort === 'Unkind' || has(c.text, splitWords(own)).length > 0 || (!c.sort && has(c.text, RUDE).length > 0);

// Brand enquiries in messages, by keyword only
const SURE = ['collab', 'collabs', 'collaborate', 'collaboration', 'collaborations', 'sponsor', 'sponsored', 'sponsorship', 'paid partnership', 'brand deal', 'barter', 'campaign', 'influencer', 'influencers', 'deliverables', 'rate card', 'your rates', 'your charges', 'media kit', 'commercials', 'brand ambassador', 'paid promotion', 'promote our'];
const MAYBE = ['brand', 'budget', 'agency', 'marketing', 'product', 'products', 'launch', 'promotion', 'promote', 'gifting', 'partnership', 'work with you', 'pr team', 'reel for us', 'payment', 'pricing', 'charge', 'rates', 'event', 'talent'];
/** The words that make a message look like brand work: one clear word, or two weaker ones. */
export function enquiryWords(text: string): string[] { const sure = has(text, SURE), maybe = has(text, MAYBE); return sure.length || maybe.length > 1 ? [...sure, ...maybe].slice(0, 4) : []; }
export const emailIn = (text: string) => /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(text)?.[0] ?? '';

// The 24 hours Instagram gives for an answer
export const leftWords = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)), h = Math.floor(m / 60); return h >= 3 ? `${h} h` : h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : m ? `${m} min` : 'under a minute'; };
export const CLOSING = 3 * HOUR;
/** Time for a nudge: three hours left, or it would run out before she is up. Never between 10 at night and 8. */
export function nudgeNow(until: number, now: number, hour: number) { const left = until - now; return left > 5 * 60_000 && hour >= 8 && hour < 22 && (left <= CLOSING || (hour >= 20 && left <= (24 - hour + 9) * HOUR)); }
