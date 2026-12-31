// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

/** What a new record of each new kind starts with. */
export const blank = {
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
  prefs: {},
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = {};
