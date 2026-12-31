// What the server accepts for each kind of record. The client's types come from here too.
import { z } from 'zod';
import { ACTIONS, COLLAB_STAGES, DEAL_STAGES, EXPERIMENT_STATUS, FORMATS, HOOKS, IDEA_STATUS, INVOICE_STATUS, LOOKS, METRICS, MONEY_TYPES, PILLARS, RIGHTS, SONG_STAGES, SPENT_ON, STAGES } from './constants.ts';

import * as safety from './areas/safety.schema.ts';
import * as posting from './areas/posting.schema.ts';
import * as deals from './areas/deals.schema.ts';
import * as billing from './areas/billing.schema.ts';
import * as singing from './areas/singing.schema.ts';
import * as stage from './areas/stage.schema.ts';
import * as learning from './areas/learning.schema.ts';
import * as fans from './areas/fans.schema.ts';
import * as everyday from './areas/everyday.schema.ts';
import { s, id, ref, ids, day, opt, num, check, checks, rec } from './base.ts';

/** Fields the areas add to records that already existed. */
const added = {
  idea: { ...safety.fields.idea, ...posting.fields.idea, ...deals.fields.idea, ...billing.fields.idea, ...singing.fields.idea, ...stage.fields.idea, ...learning.fields.idea, ...fans.fields.idea, ...everyday.fields.idea },
  project: { ...safety.fields.project, ...posting.fields.project, ...deals.fields.project, ...billing.fields.project, ...singing.fields.project, ...stage.fields.project, ...learning.fields.project, ...fans.fields.project, ...everyday.fields.project },
  song: { ...safety.fields.song, ...posting.fields.song, ...deals.fields.song, ...billing.fields.song, ...singing.fields.song, ...stage.fields.song, ...learning.fields.song, ...fans.fields.song, ...everyday.fields.song },
  take: { ...safety.fields.take, ...posting.fields.take, ...deals.fields.take, ...billing.fields.take, ...singing.fields.take, ...stage.fields.take, ...learning.fields.take, ...fans.fields.take, ...everyday.fields.take },
  deal: { ...safety.fields.deal, ...posting.fields.deal, ...deals.fields.deal, ...billing.fields.deal, ...singing.fields.deal, ...stage.fields.deal, ...learning.fields.deal, ...fans.fields.deal, ...everyday.fields.deal },
  invoice: { ...safety.fields.invoice, ...posting.fields.invoice, ...deals.fields.invoice, ...billing.fields.invoice, ...singing.fields.invoice, ...stage.fields.invoice, ...learning.fields.invoice, ...fans.fields.invoice, ...everyday.fields.invoice },
  metric: { ...safety.fields.metric, ...posting.fields.metric, ...deals.fields.metric, ...billing.fields.metric, ...singing.fields.metric, ...stage.fields.metric, ...learning.fields.metric, ...fans.fields.metric, ...everyday.fields.metric },
  posttag: { ...safety.fields.posttag, ...posting.fields.posttag, ...deals.fields.posttag, ...billing.fields.posttag, ...singing.fields.posttag, ...stage.fields.posttag, ...learning.fields.posttag, ...fans.fields.posttag, ...everyday.fields.posttag },
  experiment: { ...safety.fields.experiment, ...posting.fields.experiment, ...deals.fields.experiment, ...billing.fields.experiment, ...singing.fields.experiment, ...stage.fields.experiment, ...learning.fields.experiment, ...fans.fields.experiment, ...everyday.fields.experiment },
  todo: { ...safety.fields.todo, ...posting.fields.todo, ...deals.fields.todo, ...billing.fields.todo, ...singing.fields.todo, ...stage.fields.todo, ...learning.fields.todo, ...fans.fields.todo, ...everyday.fields.todo },
  setlist: { ...safety.fields.setlist, ...posting.fields.setlist, ...deals.fields.setlist, ...billing.fields.setlist, ...singing.fields.setlist, ...stage.fields.setlist, ...learning.fields.setlist, ...fans.fields.setlist, ...everyday.fields.setlist },
  original: { ...safety.fields.original, ...posting.fields.original, ...deals.fields.original, ...billing.fields.original, ...singing.fields.original, ...stage.fields.original, ...learning.fields.original, ...fans.fields.original, ...everyday.fields.original },
  goal: { ...safety.fields.goal, ...posting.fields.goal, ...deals.fields.goal, ...billing.fields.goal, ...singing.fields.goal, ...stage.fields.goal, ...learning.fields.goal, ...fans.fields.goal, ...everyday.fields.goal },
  money: { ...safety.fields.money, ...posting.fields.money, ...deals.fields.money, ...billing.fields.money, ...singing.fields.money, ...stage.fields.money, ...learning.fields.money, ...fans.fields.money, ...everyday.fields.money },
  contract: { ...safety.fields.contract, ...posting.fields.contract, ...deals.fields.contract, ...billing.fields.contract, ...singing.fields.contract, ...stage.fields.contract, ...learning.fields.contract, ...fans.fields.contract, ...everyday.fields.contract },
  collab: { ...safety.fields.collab, ...posting.fields.collab, ...deals.fields.collab, ...billing.fields.collab, ...singing.fields.collab, ...stage.fields.collab, ...learning.fields.collab, ...fans.fields.collab, ...everyday.fields.collab },
  shootday: { ...safety.fields.shootday, ...posting.fields.shootday, ...deals.fields.shootday, ...billing.fields.shootday, ...singing.fields.shootday, ...stage.fields.shootday, ...learning.fields.shootday, ...fans.fields.shootday, ...everyday.fields.shootday },
  riyaz: { ...safety.fields.riyaz, ...posting.fields.riyaz, ...deals.fields.riyaz, ...billing.fields.riyaz, ...singing.fields.riyaz, ...stage.fields.riyaz, ...learning.fields.riyaz, ...fans.fields.riyaz, ...everyday.fields.riyaz },
  kit: { ...safety.fields.kit, ...posting.fields.kit, ...deals.fields.kit, ...billing.fields.kit, ...singing.fields.kit, ...stage.fields.kit, ...learning.fields.kit, ...fans.fields.kit, ...everyday.fields.kit },
  prefs: { ...safety.fields.prefs, ...posting.fields.prefs, ...deals.fields.prefs, ...billing.fields.prefs, ...singing.fields.prefs, ...stage.fields.prefs, ...learning.fields.prefs, ...fans.fields.prefs, ...everyday.fields.prefs },
};
export const kinds = {
  idea: rec('idea', { ...added.idea, title: s(), note: s(20_000), link: s(2000), fileIds: ids, pillar: opt(PILLARS), campaign: s(), series: s(), mood: s(), board: s(), status: z.enum(IDEA_STATUS).default('New'), projectId: ref }),
  concept: rec('concept', { ideaId: ref, title: s(), format: z.enum(FORMATS).default('Reel'), angle: s(4000), hook: s(2000), shots: z.array(z.string().max(2000)).max(60).default([]), plan: s(8000), state: z.enum(['proposed', 'saved']).default('proposed') }),
  project: rec('project', { ...added.project,
    title: s(), ideaId: ref, pillar: opt(PILLARS), series: s(), format: z.enum(FORMATS).default('Reel'), stage: z.enum(STAGES).default('Idea'), date: day, time: z.string().regex(/^(\d\d:\d\d)?$/).default(''), shootDate: day,
    brief: s(20_000), hook: s(2000), hookType: opt(HOOKS), script: s(50_000), shots: checks, checklist: checks, caption: s(5000), coverText: s(), credits: s(4000), songId: ref, dealId: ref,
    fileIds: ids, finalIds: z.array(id).max(20).default([]), coverId: ref, lengthSec: s(10), url: s(2000), igMediaId: s(64), publishedOn: day,
  }),
  song: rec('song', { ...added.song, title: s(), artist: s(), writers: s(1000), stage: z.enum(SONG_STAGES).default('Want to learn'), sa: s(3), low: s(4), high: s(4), mood: s(), url: s(2000), lyrics: s(20_000), notes: s(20_000), rights: z.enum(RIGHTS).default('Not checked'), rightsNotes: s(8000), checklist: checks }),
  take: rec('take', { ...added.take,
    fileId: ref, title: s(), songId: ref, projectId: ref, notes: s(20_000), best: z.boolean().default(false), owned: z.boolean().default(false),
    marks: z.array(z.object({ id, t: num, text: s(2000) })).max(500).default([]),
    cues: z.array(z.object({ start: num, end: num, text: s(1000) })).max(4000).default([]),
    cuts: z.array(z.object({ id, start: num, end: num, label: s(), keep: z.boolean() })).max(500).default([]),
  }),
  deal: rec('deal', { ...added.deal,
    brand: s(), stage: z.enum(DEAL_STAGES).default('Talking'), pay: z.enum(['Money', 'Barter']).default('Money'), fee: s(40), asks: s(8000), due: day, payBy: day, paidOn: day, contact: s(), email: s(), brief: s(20_000), notes: s(20_000),
    deliverables: z.array(check.extend({ due: day, projectId: ref })).max(100).default([]),
    payments: z.array(z.object({ id, label: s(), amount: s(40), due: day, paidOn: day })).max(50).default([]), fileIds: ids,
  }),
  invoice: rec('invoice', { ...added.invoice, number: s(60), dealId: ref, date: day, due: day, from: s(2000), to: s(2000), payTo: s(2000), lines: z.array(z.object({ what: s(1000), amount: s(40) })).max(50).default([]), notes: s(4000), status: z.enum(INVOICE_STATUS).default('Draft') }),
  metric: rec('metric', { ...added.metric, projectId: ref, date: day, views: s(20), reach: s(20), likes: s(20), comments: s(20), shares: s(20), saves: s(20), follows: s(20), avgWatch: s(20) }),
  posttag: rec('posttag', { ...added.posttag, pillar: opt(PILLARS), series: s(), hookType: opt(HOOKS), projectId: ref, opening: s(2000) }),
  experiment: rec('experiment', { ...added.experiment, title: s(), why: s(4000), change: s(4000), measure: z.enum(METRICS).default('views'), status: z.enum(EXPERIMENT_STATUS).default('Planned'), projectIds: ids, outcome: s(8000) }),
  memo: rec('memo', { from: day, to: day, facts: z.array(z.string().max(1000)).max(60), hypotheses: z.array(z.object({ text: z.string().max(2000), because: z.array(z.number().int()).max(20) })).max(20), experiments: z.array(z.object({ title: s(), change: s(2000), measure: z.enum(METRICS), why: s(2000) })).max(10), model: s() }),
  voice: rec('voice', { examples: z.array(z.string().max(4000)).max(30).default([]), sound: s(4000), avoid: s(4000), languages: s(400) }),
  todo: rec('todo', { ...added.todo, title: s(2000), done: z.boolean().default(false), date: day }),
  snippet: rec('snippet', { type: z.enum(['hook', 'reply', 'faq']).default('hook'), title: s(2000), text: s(4000) }),
  template: rec('template', { title: s(), pillar: opt(PILLARS), series: s(), format: z.enum(FORMATS).default('Reel'), hook: s(2000), script: s(50_000), shots: z.array(z.string().max(2000)).max(60).default([]), checklist: z.array(z.string().max(2000)).max(60).default([]), caption: s(5000) }),
  board: rec('board', { title: s(), note: s(8000), projectId: ref, items: z.array(z.object({ id, fileId: ref, note: s(1000), link: s(2000) })).max(60).default([]) }),
  carousel: rec('carousel', { title: s(), projectId: ref, look: z.enum(LOOKS).default('Paper'), slides: z.array(z.object({ id, title: s(), text: s(2000), fileId: ref })).max(20).default([]) }),
  storyplan: rec('storyplan', { title: s(), date: day, frames: z.array(z.object({ id, text: s(1000), sticker: s(200), done: z.boolean().default(false) })).max(40).default([]) }),
  collab: rec('collab', { ...added.collab, name: s(), handle: s(60), stage: z.enum(COLLAB_STAGES).default('Idea'), idea: s(8000), notes: s(8000), date: day, projectId: ref }),
  original: rec('original', { ...added.original, title: s(), text: s(20_000), notes: s(8000), finished: z.boolean().default(false), fileIds: ids }),
  setlist: rec('setlist', { ...added.setlist, title: s(), date: day, place: s(), items: z.array(z.object({ id, songId: ref, title: s(), minutes: num, note: s(1000) })).max(80).default([]) }),
  range: rec('range', { date: day, low: num, high: num }),
  shootday: rec('shootday', { ...added.shootday, date: day, start: z.string().regex(/^(\d\d:\d\d)?$/).default('10:00'), place: s(), items: z.array(z.object({ id, projectId: ref, minutes: num, place: s(), outfit: s() })).max(30).default([]) }),
  goal: rec('goal', { ...added.goal, what: s(40), target: s(20), by: day, from: z.number().finite().min(0).max(1e9).default(0), since: day }),
  money: rec('money', { ...added.money, type: z.enum(MONEY_TYPES).default('Expense'), what: s(), amount: s(40), date: day, category: z.enum(SPENT_ON).default('Other'), fileIds: ids }),
  contract: rec('contract', { ...added.contract, title: s(), dealId: ref, fileIds: ids, text: s(60_000), read: z.object({ summary: s(4000), points: z.array(z.object({ topic: s(), says: s(2000), quote: s(2000) })).max(30), dates: z.array(z.object({ what: s(), date: s(40) })).max(20), ask: z.array(z.string().max(1000)).max(15) }).nullable().default(null) }),
  // What an agent proposes. Accepting one happens on her device; the server never applies it.
  suggestion: rec('suggestion', {
    agent: s(20), action: z.enum(ACTIONS), title: s(), why: s(2000), ref, about: s(), date: day, shootDate: day, format: z.enum(FORMATS).default('Reel'), pillar: opt(PILLARS), hook: s(2000), shots: z.array(z.string().max(2000)).max(20).default([]),
    text: s(8000), measure: z.enum(METRICS).default('views'), state: z.enum(['waiting', 'accepted', 'dismissed']).default('waiting'),
  }),
  // What an agent found. Each point carries the evidence it rests on, copied from her records by the server.
  report: rec('report', {
    agent: s(20), day, note: s(2000), basis: s(1000),
    sections: z.array(z.object({ title: s(), tone: z.enum(['good', 'poor', 'plain']), items: z.array(z.object({ text: s(2000), because: z.array(z.string().max(1500)).max(8) })).max(12) })).max(6),
  }),
  chat: rec('chat', { messages: z.array(z.object({ id, by: z.enum(['her', 'agent']), text: s(8000), suggestions: ids })).max(80).default([]) }),
  riyaz: rec('riyaz', { ...added.riyaz, date: day, minutes: num }),
  kit: rec('kit', { ...added.kit,
    published: z.boolean().default(false), showRates: z.boolean().default(false), name: s(), handle: s(60), city: s(), bio: s(), about: s(4000), email: s(), photo: s(800_000), /** The finished PDF, and the day it was added. Hers to send: never part of the public page. */ pdfId: ref, pdfDate: day,
    stats: z.array(z.object({ label: s(), value: s() })).max(20).default([]), statsDate: day, work: z.array(z.object({ brand: s(), what: s() })).max(50).default([]), rates: z.array(z.object({ what: s(), price: s().optional() })).max(30).default([]),
  }),
  prefs: rec('prefs', { ...added.prefs, sound: z.boolean().default(true), sa: s(3), letterOpened: z.boolean().default(false), tutorialSeen: z.boolean().default(false), welcomed: z.boolean().default(false), igLater: z.boolean().default(false), samples: z.enum(['on', 'off']).optional(), remind: z.object({ morning: z.boolean(), posts: z.boolean(), winners: z.boolean(), inbox: z.boolean(), hour: z.number().int().min(5).max(22) }).optional() }),
  ...safety.kinds,
  ...posting.kinds,
  ...deals.kinds,
  ...billing.kinds,
  ...singing.kinds,
  ...stage.kinds,
  ...learning.kinds,
  ...fans.kinds,
  ...everyday.kinds,
};
export type Kind = keyof typeof kinds;
export type Item<K extends Kind> = z.infer<(typeof kinds)[K]>;
export type AnyItem = { [K in Kind]: Item<K> }[Kind];
export const isKind = (k: unknown): k is Kind => typeof k === 'string' && Object.hasOwn(kinds, k);
