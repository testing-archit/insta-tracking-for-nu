// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { day, id, rec, ref, s } from '../base.ts';
import { AGAIN, QUOTE_STATUS } from './deals.ts';

/** New kinds of record. */
export const kinds = {
  /** A media kit for one kind of work. Name, photo and contact come from the main kit. */
  kitver: rec('kitver', {
    title: s(80), slug: s(40), published: z.boolean().default(false), showRates: z.boolean().default(false), showStats: z.boolean().default(true), bio: s(), about: s(4000),
    work: z.array(z.object({ brand: s(), what: s() })).max(50).default([]), rates: z.array(z.object({ what: s(), price: s() })).max(30).default([]),
  }),
  /** A link made for one brand, so its views can be counted. A private one also works while the kit isn’t public, until its date. */
  kitlink: rec('kitlink', { name: s(120), code: s(64), kitId: ref, dealId: ref, secret: z.boolean().default(false), showRates: z.boolean().default(false), until: day }),
  quote: rec('quote', {
    title: s(), dealId: ref, brand: s(), contact: s(), date: day, until: day, lines: z.array(z.object({ id, what: s(1000), note: s(1000), amount: s(40) })).max(40).default([]),
    rounds: s(10), cancel: s(40), terms: s(4000), status: z.enum(QUOTE_STATUS).default('Draft'),
  }),
  /** What she thinks of a brand, kept apart from its deals. The id is made from the name. */
  brandnote: rec('brandnote', { brand: s(), again: z.enum(AGAIN).or(z.literal('')).default(''), note: s(8000) }),
};
/** New fields on kinds that already existed. Every one needs a default, so older records still load. */
export const fields = {
  idea: {},
  project: {},
  song: {},
  take: {},
  deal: {
    source: s(20), via: ref, category: s(40), safe: z.boolean().default(false),
    usage: z.array(z.object({ id, what: s(), from: day, until: day, fee: s(40), settled: z.boolean().default(false) })).max(20).default([]),
    exclusive: z.array(z.object({ id, areas: z.array(s(40)).max(20).default([]), rivals: s(1000), from: day, until: day })).max(10).default([]),
    roundsAgreed: s(4), rounds: z.array(z.object({ id, on: day, what: s(2000) })).max(60).default([]),
    cancel: s(40), cancelText: s(4000),
    product: s(), worth: s(40), arrived: day, returnBy: day, returned: day, disclosed: z.boolean().default(false),
  },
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
  prefs: {},
};
