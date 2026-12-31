// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { day, id, ids, rec, ref, s } from '../base.ts';
import { GST_MODES, NUDGE_TONES, SOURCES } from './billing.ts';

const nudges = z.array(z.object({ id, payId: id, date: day, tone: z.enum(NUDGE_TONES) })).max(200).default([]);
/** New kinds of record. */
export const kinds = {
  // One record, "billing": her own details, and the last invoice number used in each year.
  billing: rec('billing', { upi: s(120), upiName: s(), from: s(2000), payTo: s(2000), gstin: s(20), gstRate: s(10), heldRate: s(10), potRate: s(10), used: z.array(z.object({ year: s(10), n: z.number().int().min(0).max(1e6) })).max(60).default([]) }),
  client: rec('client', { brand: s(), to: s(2000), email: s(), gstin: s(20), gst: z.enum(GST_MODES).default('Off'), held: s(10), notes: s(4000) }),
  // A certificate for tax a brand held back. The id says which deal and quarter it is for.
  taxcert: rec('taxcert', { brand: s(), quarter: s(20), got: day, fileIds: ids }),
  potmove: rec('potmove', { type: z.enum(['Put aside', 'Paid in tax']).default('Put aside'), amount: s(40), date: day, note: s() }),
};
/** New fields on kinds that already existed. Every one needs a default, so older records still load. */
export const fields = {
  idea: {},
  project: {},
  song: {},
  take: {},
  deal: {
    // Kept beside the payments. "whole" is the full fee, for a deal that was never split.
    held: z.array(z.object({ payId: id, amount: s(40) })).max(60).default([]), banked: z.array(z.object({ payId: id, key: s(200) })).max(60).default([]),
    nudges, hours: z.array(z.object({ id, date: day, hours: s(10), what: s() })).max(400).default([]),
  },
  invoice: { upi: s(120), upiName: s(), gst: z.enum(GST_MODES).default('Off'), gstRate: s(10), gstin: s(20), clientGstin: s(20), sac: s(20), held: s(10), nudges },
  metric: {},
  posttag: {},
  experiment: {},
  todo: {},
  setlist: {},
  original: {},
  goal: {},
  money: { dealId: ref, source: z.enum(SOURCES).or(z.literal('')).default(''), bankKey: s(200) },
  contract: {},
  collab: {},
  shootday: {},
  riyaz: {},
  kit: {},
  prefs: {},
};
