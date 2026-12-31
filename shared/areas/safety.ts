// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

/** What a new record of each new kind starts with. */
export const blank = {
};
/** Starting values for the fields added to kinds that already existed. The same names as in safety.schema.ts. */
export const extra = {
  idea: {}, project: {}, song: {}, take: {}, deal: {}, invoice: {}, metric: {}, posttag: {}, experiment: {}, todo: {}, setlist: {}, original: {}, goal: {}, money: {}, contract: {}, collab: {}, shootday: {}, riyaz: {}, kit: {}, prefs: {},
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = {};

const NAMES = ['title', 'brand', 'name', 'what', 'number', 'place', 'handle', 'note', 'text', 'notes', 'hook', 'caption', 'script', 'brief'];
/** What to call a record in a list. Empty when nothing was ever typed into it. */
export function titleOf(x: any, start: Record<string, unknown> = {}): string {
  for (const k of NAMES) if (typeof x[k] === 'string' && x[k].trim() && x[k] !== start[k]) return x[k].trim().split('\n')[0].slice(0, 120);
  const filled = Object.keys(start).some((k) => Array.isArray(x[k]) ? x[k].length > 0 : typeof x[k] === 'number' && x[k] !== start[k]);
  return filled ? `Untitled${x.date ? `, ${x.date}` : ''}` : '';
}
