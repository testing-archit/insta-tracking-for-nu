// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

/** What a new record of each new kind starts with. */
export const blank = {
  homeview: { order: [] as string[], hidden: [] as string[] },
  weekplan: { week: '', picked: [] as string[], note: '', done: false },
  aimweek: { week: '', posts: 0, stories: 0, minutes: 0 },
};
/** Starting values for the fields added to kinds that already existed. The same names as in everyday.schema.ts. */
export const extra = {
  idea: {},
  project: {},
  song: {},
  take: {},
  deal: {},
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
  prefs: { quiet: { on: false, from: 22, to: 8 }, away: { on: false, from: '', to: '' }, aims: { on: false, posts: 2, stories: 0, minutes: 0 }, sunday: { on: true, hour: 18 }, badge: true },
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = {};

export interface Quiet { on: boolean; from: number; to: number }
/** Whether reminders should wait. Quiet hours can run past midnight. */
export const quietAt = (q: Quiet | undefined, hour: number) => !!q?.on && q.from !== q.to && (q.from < q.to ? hour >= q.from && hour < q.to : hour >= q.from || hour < q.to);
/** When the morning message stops being worth sending: three hours on, or three hours after quiet time that covered it. */
export const morningEnd = (q: Quiet | undefined, hour: number) => (quietAt(q, hour) && q!.to > hour ? q!.to : hour) + 3;
export interface Away { on: boolean; from: string; to: string }
export const awayOn = (a: Away | undefined, day: string) => !!a?.on && !!a.from && day >= a.from && day <= (a.to || a.from);
const DAY = 864e5, noon = (d: string) => Date.parse(`${d}T12:00:00Z`);
export const shift = (d: string, n: number) => new Date(noon(d) + n * DAY).toISOString().slice(0, 10);
/** How many days a stretch covers, both ends included. */
export const daysIn = (from: string, to: string) => Math.round((noon(to) - noon(from)) / DAY) + 1;
export const mondayOf = (d: string) => shift(d, -((new Date(noon(d)).getUTCDay() + 6) % 7));
/** The week worth planning: the coming one at the weekend, otherwise this one. */
export const planFor = (d: string) => { const m = mondayOf(d); return daysIn(m, d) >= 6 ? shift(m, 7) : m; };

/** The parts of Home she can move or hide. Wide ones take the whole row; the others sit in two columns. */
export const HOME = [['numbers', 'Numbers and what’s next', 'wide'], ['stats', 'Totals', 'wide'], ['week', 'This week', 'wide'], ['attention', 'Needs your attention', 'left'], ['capture', 'Capture an idea', 'right'], ['tasks', 'Tasks', 'left'], ['aims', 'Weekly targets', 'right'], ['list', 'My list', 'right'], ['progress', 'In progress', 'left'], ['coming', 'Coming up', 'right'], ['dos', 'Dos and don’ts', 'left']] as const;
export type Part = (typeof HOME)[number][0];
/** Off until she asks for them in Arrange Home, so Home stays about today. */
export const QUIET: Part[] = ['stats', 'week', 'progress', 'coming', 'dos'];
/** Her order, with anything added since she arranged it put at the end. */
export function arrange(order: string[]): Part[] { const all = HOME.map((h) => h[0] as Part), mine = [...new Set(order)].filter((k): k is Part => (all as string[]).includes(k)); return [...mine, ...all.filter((k) => !mine.includes(k))]; }

export interface Movable { kind: 'project' | 'shootday' | 'storyplan' | 'collab' | 'todo'; id: string; field: 'date' | 'shootDate'; title: string; what: string; date: string }
interface Dated { id: string; date: string; title?: string }
/** What a break touches: things that can move, and approved posts, which are only ever listed. */
export function inBreak(from: string, to: string, x: { projects: (Dated & { shootDate: string; stage: string; time: string })[]; shootdays: (Dated & { place: string })[]; stories: Dated[]; collabs: (Dated & { name: string; stage: string })[]; todos: (Dated & { done: boolean })[] }) {
  const on = (d: string) => !!d && d >= from && d <= to, move: Movable[] = [];
  for (const p of x.projects) {
    if (['Scheduled', 'Published'].includes(p.stage)) continue;
    if (on(p.shootDate)) move.push({ kind: 'project', id: p.id, field: 'shootDate', title: p.title || 'Untitled', what: 'Shoot day', date: p.shootDate });
    if (on(p.date)) move.push({ kind: 'project', id: p.id, field: 'date', title: p.title || 'Untitled', what: 'Post', date: p.date });
  }
  for (const s of x.shootdays) if (on(s.date)) move.push({ kind: 'shootday', id: s.id, field: 'date', title: s.place ? `Filming at ${s.place}` : 'Filming day', what: 'Filming day', date: s.date });
  for (const s of x.stories) if (on(s.date)) move.push({ kind: 'storyplan', id: s.id, field: 'date', title: s.title || 'Stories', what: 'Stories', date: s.date });
  for (const c of x.collabs) if (on(c.date) && c.stage !== 'Posted') move.push({ kind: 'collab', id: c.id, field: 'date', title: `With ${c.name || 'another creator'}`, what: 'Collab', date: c.date });
  for (const t of x.todos) if (on(t.date) && !t.done) move.push({ kind: 'todo', id: t.id, field: 'date', title: t.title || 'On your list', what: 'My list', date: t.date });
  return { move: move.sort((a, b) => a.date.localeCompare(b.date)), approved: x.projects.filter((p) => p.stage === 'Scheduled' && on(p.date)) };
}
