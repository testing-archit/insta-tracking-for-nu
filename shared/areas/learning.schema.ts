// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { day, id, opt, rec, ref, s } from '../base.ts';
import { SANG } from './learning.ts';

/** New kinds of record. */
export const kinds = {
  chartnote: rec('chartnote', { date: day, text: s(), note: s(2000) }),
  creator: rec('creator', {
    name: s(), handle: s(60), link: s(2000), why: s(4000),
    seen: z.array(z.object({ id, date: day, followers: s(20) })).max(200).default([]),
    learned: z.array(z.object({ id, date: day, text: s(2000), link: s(2000) })).max(200).default([]),
  }),
};
/** New fields on kinds that already existed. Every one needs a default, so older records still load. */
export const fields = {
  idea: {},
  project: { mood: s(), sang: opt(SANG) },
  song: {},
  take: {},
  deal: {},
  invoice: {},
  metric: {},
  posttag: { songId: ref, mood: s(), sang: opt(SANG), lengthSec: s(10), collabId: ref },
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
  prefs: { recap: z.boolean().optional() },
};
