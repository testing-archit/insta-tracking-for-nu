// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { day, id, num, rec, ref, s } from '../base.ts';
import { EAR_GAMES, EAR_LEVELS, FEELS, MARKS } from './singing.ts';

/** New kinds of record. */
export const kinds = {
  // One a day. How her voice felt, for her own eyes and the admins'.
  voicelog: rec('voicelog', { date: day, feel: z.enum(FEELS).or(z.literal('')).default(''), slept: z.number().finite().min(0).max(24).nullable().default(null), water: z.number().int().min(0).max(40).nullable().default(null), note: s(2000) }),
  earscore: rec('earscore', { date: day, game: z.enum(EAR_GAMES).default('Name the note'), level: z.enum(EAR_LEVELS).default('Easy'), right: num.default(0), of: num.default(10) }),
};
/** New fields on kinds that already existed. Every one needs a default, so older records still load. */
export const fields = {
  idea: {},
  project: {},
  song: { sung: z.array(z.string().regex(/^\d{4}-\d\d-\d\d$/)).max(400).default([]), marks: z.array(z.object({ id, line: s(1000), n: num, word: num, kind: z.enum(MARKS) })).max(1000).default([]), lineNotes: z.array(z.object({ id, line: s(1000), n: num, text: s(1000) })).max(300).default([]) },
  take: { loops: z.array(z.object({ id, start: num, end: num, label: s() })).max(60).default([]), backingId: ref, backingKey: z.number().int().min(-12).max(12).default(0), heard: z.object({ inTune: num, steady: num, drift: z.number().finite().nullable(), low: num, high: num, on: day }).nullable().default(null) },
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
