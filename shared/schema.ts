// What the server accepts for each kind of record. The client's types come from here too.
import { z } from 'zod';
import { ACTIONS, COLLAB_STAGES, DEAL_STAGES, EXPERIMENT_STATUS, FORMATS, HOOKS, IDEA_STATUS, INVOICE_STATUS, LOOKS, METRICS, MONEY_TYPES, PILLARS, RIGHTS, SONG_STAGES, SPENT_ON, STAGES } from './constants.ts';

const s = (max = 400) => z.string().max(max).default('');
const id = z.string().max(64);
const ref = id.default('');
const ids = z.array(id).max(200).default([]);
const day = z.string().regex(/^(\d{4}-\d\d-\d\d)?$/).default('');
const opt = <T extends readonly [string, ...string[]]>(v: T) => z.enum(v).or(z.literal('')).default('');
const num = z.number().finite().min(0).max(1e6);
const check = z.object({ id, text: s(2000), done: z.boolean().default(false) });
const checks = z.array(check).max(200).default([]);
const base = { id, updatedAt: z.number().finite(), deleted: z.boolean().optional(), sample: z.boolean().optional() };
const rec = <K extends string, S extends z.ZodRawShape>(kind: K, shape: S) => z.object({ ...base, kind: z.literal(kind), ...shape });

export const kinds = {
  idea: rec('idea', { title: s(), note: s(20_000), link: s(2000), fileIds: ids, pillar: opt(PILLARS), campaign: s(), series: s(), mood: s(), board: s(), status: z.enum(IDEA_STATUS).default('New'), projectId: ref }),
  concept: rec('concept', { ideaId: ref, title: s(), format: z.enum(FORMATS).default('Reel'), angle: s(4000), hook: s(2000), shots: z.array(z.string().max(2000)).max(60).default([]), plan: s(8000), state: z.enum(['proposed', 'saved']).default('proposed') }),
  project: rec('project', {
    title: s(), ideaId: ref, pillar: opt(PILLARS), series: s(), format: z.enum(FORMATS).default('Reel'), stage: z.enum(STAGES).default('Idea'), date: day, time: z.string().regex(/^(\d\d:\d\d)?$/).default(''), shootDate: day,
    brief: s(20_000), hook: s(2000), hookType: opt(HOOKS), script: s(50_000), shots: checks, checklist: checks, caption: s(5000), coverText: s(), credits: s(4000), songId: ref, dealId: ref,
    fileIds: ids, finalIds: z.array(id).max(20).default([]), coverId: ref, lengthSec: s(10), url: s(2000), igMediaId: s(64), publishedOn: day,
  }),
  song: rec('song', { title: s(), artist: s(), writers: s(1000), stage: z.enum(SONG_STAGES).default('Want to learn'), sa: s(3), low: s(4), high: s(4), mood: s(), url: s(2000), lyrics: s(20_000), notes: s(20_000), rights: z.enum(RIGHTS).default('Not checked'), rightsNotes: s(8000), checklist: checks }),
  take: rec('take', {
    fileId: ref, title: s(), songId: ref, projectId: ref, notes: s(20_000), best: z.boolean().default(false), owned: z.boolean().default(false),
    marks: z.array(z.object({ id, t: num, text: s(2000) })).max(500).default([]),
    cues: z.array(z.object({ start: num, end: num, text: s(1000) })).max(4000).default([]),
    cuts: z.array(z.object({ id, start: num, end: num, label: s(), keep: z.boolean() })).max(500).default([]),
  }),
  deal: rec('deal', {
    brand: s(), stage: z.enum(DEAL_STAGES).default('Talking'), pay: z.enum(['Money', 'Barter']).default('Money'), fee: s(40), asks: s(8000), due: day, payBy: day, paidOn: day, contact: s(), email: s(), brief: s(20_000), notes: s(20_000),
    deliverables: z.array(check.extend({ due: day, projectId: ref })).max(100).default([]),
    payments: z.array(z.object({ id, label: s(), amount: s(40), due: day, paidOn: day })).max(50).default([]), fileIds: ids,
  }),
  invoice: rec('invoice', { number: s(60), dealId: ref, date: day, due: day, from: s(2000), to: s(2000), payTo: s(2000), lines: z.array(z.object({ what: s(1000), amount: s(40) })).max(50).default([]), notes: s(4000), status: z.enum(INVOICE_STATUS).default('Draft') }),
  metric: rec('metric', { projectId: ref, date: day, views: s(20), reach: s(20), likes: s(20), comments: s(20), shares: s(20), saves: s(20), follows: s(20), avgWatch: s(20) }),
  posttag: rec('posttag', { pillar: opt(PILLARS), series: s(), hookType: opt(HOOKS), projectId: ref, opening: s(2000) }),
  experiment: rec('experiment', { title: s(), why: s(4000), change: s(4000), measure: z.enum(METRICS).default('views'), status: z.enum(EXPERIMENT_STATUS).default('Planned'), projectIds: ids, outcome: s(8000) }),
  memo: rec('memo', { from: day, to: day, facts: z.array(z.string().max(1000)).max(60), hypotheses: z.array(z.object({ text: z.string().max(2000), because: z.array(z.number().int()).max(20) })).max(20), experiments: z.array(z.object({ title: s(), change: s(2000), measure: z.enum(METRICS), why: s(2000) })).max(10), model: s() }),
  voice: rec('voice', { examples: z.array(z.string().max(4000)).max(30).default([]), sound: s(4000), avoid: s(4000), languages: s(400) }),
  todo: rec('todo', { title: s(2000), done: z.boolean().default(false), date: day }),
  snippet: rec('snippet', { type: z.enum(['hook', 'reply', 'faq']).default('hook'), title: s(2000), text: s(4000) }),
  template: rec('template', { title: s(), pillar: opt(PILLARS), series: s(), format: z.enum(FORMATS).default('Reel'), hook: s(2000), script: s(50_000), shots: z.array(z.string().max(2000)).max(60).default([]), checklist: z.array(z.string().max(2000)).max(60).default([]), caption: s(5000) }),
  board: rec('board', { title: s(), note: s(8000), projectId: ref, items: z.array(z.object({ id, fileId: ref, note: s(1000), link: s(2000) })).max(60).default([]) }),
  carousel: rec('carousel', { title: s(), projectId: ref, look: z.enum(LOOKS).default('Paper'), slides: z.array(z.object({ id, title: s(), text: s(2000), fileId: ref })).max(10).default([]) }),
  storyplan: rec('storyplan', { title: s(), date: day, frames: z.array(z.object({ id, text: s(1000), sticker: s(200), done: z.boolean().default(false) })).max(40).default([]) }),
  collab: rec('collab', { name: s(), handle: s(60), stage: z.enum(COLLAB_STAGES).default('Idea'), idea: s(8000), notes: s(8000), date: day, projectId: ref }),
  original: rec('original', { title: s(), text: s(20_000), notes: s(8000), finished: z.boolean().default(false), fileIds: ids }),
  setlist: rec('setlist', { title: s(), date: day, place: s(), items: z.array(z.object({ id, songId: ref, title: s(), minutes: num, note: s(1000) })).max(80).default([]) }),
  range: rec('range', { date: day, low: num, high: num }),
  shootday: rec('shootday', { date: day, start: z.string().regex(/^(\d\d:\d\d)?$/).default('10:00'), place: s(), items: z.array(z.object({ id, projectId: ref, minutes: num, place: s(), outfit: s() })).max(30).default([]) }),
  goal: rec('goal', { what: s(40), target: s(20), by: day, from: z.number().finite().min(0).max(1e9).default(0), since: day }),
  money: rec('money', { type: z.enum(MONEY_TYPES).default('Expense'), what: s(), amount: s(40), date: day, category: z.enum(SPENT_ON).default('Other'), fileIds: ids }),
  contract: rec('contract', { title: s(), dealId: ref, fileIds: ids, text: s(60_000), read: z.object({ summary: s(4000), points: z.array(z.object({ topic: s(), says: s(2000), quote: s(2000) })).max(30), dates: z.array(z.object({ what: s(), date: s(40) })).max(20), ask: z.array(z.string().max(1000)).max(15) }).nullable().default(null) }),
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
  riyaz: rec('riyaz', { date: day, minutes: num }),
  kit: rec('kit', {
    published: z.boolean().default(false), showRates: z.boolean().default(false), name: s(), handle: s(60), city: s(), bio: s(), about: s(4000), email: s(), photo: s(800_000),
    stats: z.array(z.object({ label: s(), value: s() })).max(20).default([]), statsDate: day, work: z.array(z.object({ brand: s(), what: s() })).max(50).default([]), rates: z.array(z.object({ what: s(), price: s().optional() })).max(30).default([]),
  }),
  prefs: rec('prefs', { sound: z.boolean().default(true), sa: s(3), letterOpened: z.boolean().default(false), welcomed: z.boolean().default(false), igLater: z.boolean().default(false), samples: z.enum(['on', 'off']).optional(), remind: z.object({ morning: z.boolean(), posts: z.boolean(), winners: z.boolean(), inbox: z.boolean(), hour: z.number().int().min(5).max(22) }).optional() }),
};
export type Kind = keyof typeof kinds;
export type Item<K extends Kind> = z.infer<(typeof kinds)[K]>;
export type AnyItem = { [K in Kind]: Item<K> }[Kind];
export const isKind = (k: unknown): k is Kind => typeof k === 'string' && Object.hasOwn(kinds, k);
