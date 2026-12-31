// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { day, ids, num, rec, s } from '../base.ts';

const hour = z.number().int().min(0).max(23), few = num.max(5000).default(0);

/** New kinds of record. */
export const kinds = {
  // How one person has arranged Home. Its id is home-<their id>.
  homeview: rec('homeview', { order: z.array(s(20)).max(30).default([]), hidden: z.array(s(20)).max(30).default([]) }),
  // One planned week, by its Monday.
  weekplan: rec('weekplan', { week: day, picked: ids, note: s(4000), done: z.boolean().default(false) }),
  // Targets for one week only, when it should be lighter or fuller than usual.
  aimweek: rec('aimweek', { week: day, posts: few, stories: few, minutes: few }),
};
/** New fields on kinds that already existed. Every one needs a default, so older records still load. */
export const fields = {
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
  prefs: {
    quiet: z.object({ on: z.boolean(), from: hour, to: hour }).default({ on: false, from: 22, to: 8 }),
    away: z.object({ on: z.boolean(), from: day, to: day }).default({ on: false, from: '', to: '' }),
    aims: z.object({ on: z.boolean(), posts: few, stories: few, minutes: few }).default({ on: false, posts: 2, stories: 0, minutes: 0 }),
    sunday: z.object({ on: z.boolean(), hour }).default({ on: true, hour: 18 }),
    badge: z.boolean().default(true),
  },
};
