// Record shapes for this area. Server only: the client takes types from here, never values.
import { z } from 'zod';
import { check, checks, day, id, ids, rec, ref, s } from '../base.ts';
import { GIG_STAGES, PERMISSION_FOR, PERMISSION_STATUS, RELEASE_TYPES } from './stage.ts';

const clock = z.string().regex(/^(\d\d:\d\d)?$/).default('');
const share = s(8); // a percentage as she typed it

/** New kinds of record. */
export const kinds = {
  release: rec('release', {
    title: s(), type: z.enum(RELEASE_TYPES).default('Single'), songId: ref, originalId: ref, date: day, notes: s(8000), distributor: s(), distributorUrl: s(2000), isrc: s(20), upc: s(20), coverId: ref,
    steps: z.array(check.extend({ due: day })).max(60).default([]), links: z.array(z.object({ id, name: s(80), url: s(2000) })).max(20).default([]), projectIds: ids,
  }),
  splits: rec('splits', { title: s(), songId: ref, originalId: ref, date: day, notes: s(8000), people: z.array(z.object({ id, name: s(), role: s(), song: share, recording: share, agreed: z.boolean().default(false) })).max(40).default([]) }),
  permission: rec('permission', { songId: ref, title: s(), what: z.enum(PERMISSION_FOR).default('The song'), askedOf: s(), askedOn: day, how: s(), status: z.enum(PERMISSION_STATUS).default('Not asked yet'), answeredOn: day, until: day, terms: s(8000), fileIds: ids }),
  gig: rec('gig', { title: s(), stage: z.enum(GIG_STAGES).default('Asked'), date: day, start: clock, soundCheck: clock, place: s(), city: s(), address: s(1000), tickets: s(2000), setlistId: ref, travel: s(4000), notes: s(8000), checklist: checks }),
  gigfee: rec('gigfee', { gigId: ref, fee: s(40), advance: s(40), due: day, paidOn: day, contact: s(), phone: s(60), email: s(), notes: s(4000) }),
  rider: rec('rider', { act: s(), contact: s(1000), lineup: z.array(z.object({ id, who: s(), does: s() })).max(20).default([]), inputs: z.array(z.object({ id, what: s(), gear: s(), note: s() })).max(40).default([]), monitors: s(2000), power: s(2000), stage: s(2000), care: s(2000), notes: s(4000) }),
  linkpage: rec('linkpage', { published: z.boolean().default(false), name: s(80), line: s(200), photo: z.boolean().default(false), instagram: s(60), showInstagram: z.boolean().default(false), email: s(), showEmail: z.boolean().default(false), links: z.array(z.object({ id, name: s(80), url: s(2000), show: z.boolean().default(false) })).max(30).default([]), releaseIds: ids, gigIds: ids }),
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
