// The seam between features and models. To add a model company, write one file like gemini.ts and register it here.
import { z } from 'zod';
import { DEFAULT_BUDGET, DEFAULT_TRANSCRIBE_BUDGET, dayIn, DEEPGRAM_KEY, GEMINI_KEY, MODEL_TRANSCRIBE, MODEL_WRITE, plain, Problem, TZ } from '../config.ts';
import { all, getSetting, one, run, setSetting } from '../db.ts';
import { rates } from '../money.ts';
import { deepgram } from './deepgram.ts';
import { gemini } from './gemini.ts';
import type { Word } from '../../shared/edit.ts';

export interface Ask { model: string; system: string; prompt: string; schema: object; maxOutput: number; audio?: { data: Buffer; mime: string }; file?: { data: Buffer; mime: string } }
export interface Answer { json: unknown; tokensIn: number; tokensOut: number; usd: number }
export interface Writer { name: string; ready: () => boolean; ask: (a: Ask) => Promise<Answer>; estimate: (model: string, inChars: number, maxOutput: number) => number }
export interface Listener { name: string; ready: () => boolean; hear: (audio: Buffer, mime: string, seconds: number, names: string[]) => Promise<{ words: Word[]; usd: number; model: string }>; estimate: (seconds: number) => number }
export class ModelError extends Error { retry: boolean; constructor(m: string, retry: boolean) { super(m); this.retry = retry; } }

const writers: Record<string, Writer> = { gemini };
const listeners: Record<string, Listener> = { deepgram };
export const registerWriter = (n: string, w: Writer) => { writers[n] = w; };
export const registerListener = (n: string, l: Listener) => { listeners[n] = l; };
const writer = () => writers[process.env.AI_PROVIDER || 'gemini'];
const listener = () => listeners[process.env.TRANSCRIBE_PROVIDER || 'deepgram'];

export const FEATURES = {
  concepts: 'Concepts from ideas', hooks: 'Opening lines', script: 'Scripts', caption: 'Captions', plan: 'Shot lists and checklists', review: 'Script review', captions_roman: 'Subtitle spelling', openings: 'Alternate openings',
  inquiry: 'Brand messages', reply: 'Replies', memo: 'Weekly memo', sort: 'Comment sorting', contract: 'Contract reader', numbers: 'Numbers from screenshots', receipt: 'Receipts', agents: 'Agents', chat: 'Ask', transcribe: 'Transcription',
} as const;
export type Feature = keyof typeof FEATURES;
export interface Limits { budget: number; transcribeBudget: number; off: Feature[] }
export const limits = (): Limits => ({ budget: DEFAULT_BUDGET, transcribeBudget: DEFAULT_TRANSCRIBE_BUDGET, off: [], ...JSON.parse(getSetting('limits') ?? '{}') });
export function setLimits(raw: unknown) {
  const got = z.object({ budget: z.number().min(0).max(2000), transcribeBudget: z.number().min(0).max(2000), off: z.array(z.enum(Object.keys(FEATURES) as [Feature, ...Feature[]])) }).safeParse(raw);
  if (!got.success) throw new Problem(400, 'That limit is too high. Try a smaller amount.');
  setSetting('limits', JSON.stringify(got.data));
}
function monthStart() {
  // Midnight on the 1st where she lives.
  const guess = Date.parse(`${dayIn().slice(0, 7)}-01T00:00:00Z`);
  const local = Date.parse(new Date(guess).toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T') + 'Z');
  return guess - (local - guess);
}
const spent = (listening: boolean) => one<{ n: number }>(`SELECT COALESCE(SUM(usd), 0) AS n FROM ai_usage WHERE at >= ? AND feature ${listening ? '=' : '<>'} 'transcribe'`, monthStart())!.n;
let holding = { write: 0, listen: 0 };
function reserve(feature: Feature, usd: number) {
  const l = limits(), listening = feature === 'transcribe', pot = listening ? 'listen' : 'write';
  if (l.off.includes(feature)) throw new Problem(403, `${FEATURES[feature]} is turned off in Settings.`);
  if (spent(listening) + holding[pot] + usd > (listening ? l.transcribeBudget : l.budget)) throw new Problem(402, `This would go over this month’s ${listening ? 'transcription' : 'writing help'} limit. You can raise it in Settings.`);
  holding[pot] += usd;
  return () => { holding[pot] -= usd; };
}
const log = (feature: Feature, model: string, a: { tokensIn?: number; tokensOut?: number; usd: number }, ok: boolean) =>
  run('INSERT INTO ai_usage (at, feature, model, tokens_in, tokens_out, usd, ok) VALUES (?, ?, ?, ?, ?, ?, ?)', Date.now(), feature, model, a.tokensIn ?? 0, a.tokensOut ?? 0, a.usd, ok ? 1 : 0);
export const usage = () => ({
  limits: limits(), written: spent(false), heard: spent(true), names: FEATURES,
  features: all('SELECT feature, COUNT(*) AS uses, SUM(usd) AS usd FROM ai_usage WHERE at >= ? GROUP BY feature ORDER BY usd DESC', monthStart()),
  rates: rates(),
  writer: { name: writer().name, model: MODEL_WRITE, ready: writer().ready() }, listener: { name: listener().ready() ? listener().name : writer().name, ready: listener().ready() || writer().ready() },
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One question, one checked answer. The schema goes to the model and is checked again here. */
export async function ask<T extends z.ZodType>(feature: Feature, schema: T, a: { system: string; prompt: string; maxOutput?: number; audio?: Ask['audio']; file?: Ask['file']; model?: string }): Promise<z.infer<T>> {
  const w = writer(), model = a.model ?? MODEL_WRITE, maxOutput = a.maxOutput ?? 6000;
  if (!w.ready()) throw new Problem(503, 'Writing help needs a Gemini key on the server. Everything else works without it.');
  const release = reserve(feature, w.estimate(model, a.prompt.length + a.system.length + (a.audio || a.file ? 60_000 : 0), maxOutput));
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        const { $schema: _, ...json } = z.toJSONSchema(schema) as any;
        const r = await w.ask({ model, system: a.system, prompt: a.prompt, audio: a.audio, file: a.file, maxOutput, schema: json });
        const got = schema.safeParse(r.json);
        log(feature, model, r, got.success);
        if (got.success) return got.data;
        throw new ModelError('The answer came back in the wrong shape.', true);
      } catch (e) {
        if (!(e instanceof ModelError)) throw e;
        if (!e.retry || attempt >= 2) { console.error('AI', feature, plain(e)); throw new Problem(502, 'Writing help isn’t answering right now. Your work is safe. Try again in a minute.'); }
        await wait(Number(process.env.RETRY_MS) || 1500);
      }
    }
  } finally { release(); }
}

const Heard = z.object({ segments: z.array(z.object({ start: z.number(), end: z.number(), text: z.string() })) });
export async function hear(audio: Buffer, mime: string, seconds: number, names: string[]): Promise<{ words: Word[]; by: string }> {
  const l = listener();
  if (l.ready()) {
    const release = reserve('transcribe', l.estimate(seconds));
    try { const r = await l.hear(audio, mime, seconds, names); log('transcribe', r.model, { usd: r.usd }, true); return { words: r.words, by: l.name }; } finally { release(); }
  }
  const r = await ask('transcribe', Heard, { model: MODEL_TRANSCRIBE, audio: { data: audio, mime }, maxOutput: 20_000, system: 'You transcribe recordings exactly as spoken or sung.', prompt: 'Transcribe this recording as short segments of under 8 words. start and end are seconds from the beginning, with decimals.' });
  return { words: r.segments, by: writer().name };
}
export const canWrite = () => writer().ready();
export const canHear = () => listener().ready() || writer().ready();
export const keys = { gemini: !!GEMINI_KEY, deepgram: !!DEEPGRAM_KEY };
