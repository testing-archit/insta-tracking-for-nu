// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { id, rec, s } from '../base.ts';

/** New kinds of record. */
export const kinds = {
  // A note about someone who comments often. Private: only for people who may read comments.
  fan: rec('fan', { username: s(60), note: s(8000), who: s(40) }),
  // Something kind, copied here so it stays even if it goes from Instagram.
  kept: rec('kept', { from: z.enum(['comment', 'message', 'other']).default('other'), sourceId: s(400), text: s(4000), username: s(60), about: s(), at: z.number().finite().min(0).default(0) }),
};
/** New fields on kinds that already existed. Every one needs a default, so older records still load. */
export const fields = {
  idea: { commentId: id.default('') },
  project: {},
  song: {},
  take: {},
  deal: { igPerson: id.default(''), igSaid: s(4000) },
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
  prefs: { coverUnkind: z.boolean().default(true), coverWords: s(2000), windowRemind: z.boolean().default(false) },
};
