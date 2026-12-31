// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { id, rec, ref, s } from '../base.ts';
import { TRIALS } from './posting.ts';

/** New kinds of record. */
export const kinds = {
  /** A saved group of hashtags. */
  tagset: rec('tagset', { title: s(), tags: s(2000) }),
};
/** New fields on kinds that already existed. Every one needs a default, so older records still load. */
export const fields = {
  idea: {},
  project: {
    trial: z.enum(TRIALS).default('Off'), invites: z.array(z.string().max(60)).max(10).default([]), placeId: s(40), placeName: s(),
    tagged: z.array(z.object({ id, fileId: ref, name: s(60), x: z.number().min(0).max(1), y: z.number().min(0).max(1) })).max(40).default([]),
    alts: z.array(z.object({ fileId: ref, text: s(2000) })).max(20).default([]), audioName: s(), aiMade: z.boolean().default(false), firstComment: s(5000),
    coverAt: z.number().finite().min(-1).max(1e6).default(-1), spare: z.boolean().default(false), adOnScreen: s(), adSeconds: s(10),
  },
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
