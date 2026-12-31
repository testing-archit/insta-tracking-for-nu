// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { check, checks, day, id, ids, num, opt, rec, ref, s } from '../base.ts';

/** New kinds of record. */
export const kinds = {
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
  prefs: {},
};
