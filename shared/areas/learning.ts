// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

export const SANG = ['Full cover', 'Short piece', 'Own song', 'Unplugged', 'Over a track', 'No singing'] as const;
export interface Seen { id: string; date: string; followers: string }
export interface Learned { id: string; date: string; text: string; link: string }

/** What a new record of each new kind starts with. */
export const blank = {
  chartnote: { date: '', text: '', note: '' },
  creator: { name: '', handle: '', link: '', why: '', seen: [] as Seen[], learned: [] as Learned[] },
};
/** Starting values for the fields added to kinds that already existed. The same names as in learning.schema.ts. */
export const extra = {
  idea: {},
  project: { mood: '', sang: '' },
  song: {},
  take: {},
  deal: {},
  invoice: {},
  metric: {},
  posttag: { songId: '', mood: '', sang: '', lengthSec: '', collabId: '' },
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
