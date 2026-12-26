// Agents read her studio and leave suggestions. They cannot post, send, or change a record: she accepts each one on her own device.
import { z } from 'zod';
import { ACTIONS, FORMATS, METRICS, PILLARS } from '../shared/constants.ts';
import { eventsOf, nextStep } from '../shared/plan.ts';
import { facts, postFacts } from '../shared/results.ts';
import type { Item, Kind } from '../shared/schema.ts';
import { ask, limits } from './ai/provider.ts';
import { describe, RULES, voice } from './ai/tasks.ts';
import { dayIn, Problem } from './config.ts';
import { all, allItems, getItem, getSetting, newId, patchItem, setSetting, tx } from './db.ts';
import { getFile } from './files.ts';
import * as ig from './instagram.ts';
import { accountFacts } from './social.ts';
import { handle, latest, once, Stop } from './jobs.ts';
import { posts } from './work.ts';

type Action = (typeof ACTIONS)[number];
const real = <K extends Kind>(kind: K): Item<K>[] => allItems(kind).filter((x) => !x.sample);
const plus = (n: number) => dayIn(Date.now() + n * 864e5);
const since = (d: string) => Math.round((Date.parse(dayIn()) - Date.parse(d)) / 864e5);
const cut = (s: string, n = 600) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** Short names such as P1 for records, so the model never handles real ids and can only point at things it was shown. */
class Refs {
  private byId = new Map<string, string>(); private byName = new Map<string, { kind: string; id: string; about: string }>(); private n: Record<string, number> = {};
  name(letter: 'P' | 'I' | 'D' | 'C', kind: string, id: string, about: string) {
    let k = this.byId.get(id);
    if (!k) { k = `${letter}${(this.n[letter] = (this.n[letter] ?? 0) + 1)}`; this.byId.set(id, k); this.byName.set(k, { kind, id, about }); }
    return k;
  }
  /** Her words, not ours: labels become titles and dates become readable. */
  clean(text: string) {
    return text.replace(/\b[PIDC]\d{1,3}\b/g, (k) => { const r = this.byName.get(k); return r ? `“${cut(r.about || 'Untitled', 60)}”` : k; }).replace(/\b\d{4}-\d\d-\d\d\b/g, (d) => (Number.isNaN(Date.parse(d)) ? d : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })));
  }
  find(name: string) { return this.byName.get(name.trim().replace(/[[\]]/g, '')); }
}
const projectLine = (r: Refs, p: Item<'project'>) => `${r.name('P', 'project', p.id, p.title)}: “${p.title || 'Untitled'}”, ${p.format}${p.pillar ? `, ${p.pillar}` : ''}, stage ${p.stage}${p.shootDate ? `, shoot day ${p.shootDate}` : ', no shoot day'}${p.date ? `, posts on ${p.date}` : ', no posting date'}. Next: ${nextStep(p)}`;
const ideaLine = (r: Refs, i: Item<'idea'>) => { const heard = i.fileIds.map((f) => latest('transcribe', f)?.result?.text).filter(Boolean).join(' '); return `${r.name('I', 'idea', i.id, i.title)}: “${i.title}”${i.pillar ? ` (${i.pillar})` : ''}. ${cut([i.note, heard].filter(Boolean).join(' '))}`; };
const dealLine = (r: Refs, d: Item<'deal'>) => [`${r.name('D', 'deal', d.id, d.brand)}: ${d.brand || 'Unnamed brand'}, stage ${d.stage}, ${d.pay}${d.fee ? ` ₹${d.fee}` : ''}. Wants: ${cut(d.asks || d.brief || 'not written down', 400)}`, ...d.deliverables.map((x) => `  - ${x.text}: ${x.done ? 'done' : `due ${x.due || 'unset'}`}`), ...d.payments.map((x) => `  - payment ${x.label} ₹${x.amount}: ${x.paidOn ? `paid ${x.paidOn}` : `due ${x.due || 'unset'}`}`), !d.payments.length && d.payBy && `  - payment due ${d.payBy}`].filter(Boolean).join('\n');
const calendar = (from: string, to: string) => eventsOf(real('project'), real('deal')).filter((e) => e.date >= from && e.date <= to).map((e) => `${e.date}: ${e.title}, ${e.note}`).join('\n') || 'Nothing.';
const openProjects = () => real('project').filter((p) => !['Scheduled', 'Published'].includes(p.stage)).sort((a, b) => b.updatedAt - a.updatedAt);
const freeIdeas = () => real('idea').filter((i) => !i.projectId && i.status !== 'Parked').sort((a, b) => b.updatedAt - a.updatedAt);

const Sug = <A extends [Action, ...Action[]]>(actions: A) => z.object({ action: z.enum(actions), title: z.string(), why: z.string(), ref: z.string(), date: z.string(), shootDate: z.string(), format: z.enum(FORMATS), pillar: z.enum(['', ...PILLARS]), hook: z.string(), shots: z.array(z.string()).max(12), text: z.string(), measure: z.enum(METRICS) });
const HOW: Record<Action, string> = {
  todo: 'todo: one small task she can tick off. title is the task. date if it has one.',
  project: 'project: a new post to make. title under 8 words, format, pillar, hook (what happens in the first three seconds), 3 to 6 shots, text is the idea in one or two sentences. ref is the idea it grows from (I…), if any.',
  schedule: 'schedule: move or set dates for an existing project. ref is the project (P…). shootDate and date (posting day), only the ones that should change.',
  experiment: 'experiment: change one thing in upcoming posts and watch one number. title, text says exactly what to change, measure is the number.',
  message: 'message: a message for her to copy and send to a brand. ref is the deal (D…), text is the full message, in her voice, promising nothing new.',
  comment: 'comment: a short public reply. ref is the comment (C…), text is the reply, under 20 words.',
};
const rulesFor = (actions: readonly Action[]) => `You only suggest. You cannot post, send, browse the web or see trends; if she needs that, say you can't.
Each suggestion uses one action:
${actions.map((a) => `- ${HOW[a]}`).join('\n')}
why: one plain sentence naming the fact in the material it rests on. Dates are YYYY-MM-DD, today or later. Leave fields that don't apply empty. Refs only from the material. Fewer good suggestions beat many; none is fine.`;

const future = (d: string) => (/^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && d >= dayIn() ? d : '');
/** Keeps only suggestions that point at something real and could actually be used. */
function keep(agent: string, list: z.infer<ReturnType<typeof Sug<[Action, ...Action[]]>>>[], refs: Refs) {
  const saved: string[] = [];
  for (const s of list) {
    const to = refs.find(s.ref), needs = { schedule: 'project', message: 'deal', comment: 'comment' }[s.action as string], date = future(s.date), shootDate = future(s.shootDate);
    if (needs && to?.kind !== needs) continue;
    if (['message', 'comment', 'experiment'].includes(s.action) && !s.text.trim()) continue;
    if (s.action === 'schedule' && !date && !shootDate) continue;
    if (s.action === 'schedule' && ['Scheduled', 'Published'].includes(getItem('project', to!.id)?.stage ?? 'Published')) continue; // approved posts are left alone
    if (!s.title.trim() && !['schedule', 'message', 'comment'].includes(s.action)) continue;
    if (agent === 'reels') s.format = 'Reel';
    const ref = needs || (s.action === 'project' && to?.kind === 'idea') ? to!.id : '', id = newId();
    patchItem('suggestion', id, { agent, action: s.action, title: refs.clean(s.title).slice(0, 380), why: refs.clean(s.why).slice(0, 1900), ref, about: ref ? to!.about.slice(0, 380) : '', date, shootDate, format: s.format, pillar: s.pillar, hook: s.hook.slice(0, 1900), shots: s.shots.map((x) => x.slice(0, 1900)), text: refs.clean(s.text).slice(0, 7900), measure: s.measure, state: 'waiting' });
    saved.push(id);
  }
  return saved;
}
const wrap = (x: string) => `<material>\n${x.slice(0, 40_000).replace(/<\/?material>/gi, '')}\n</material>`;

interface Brief { material: string; refs: Refs; prompt: string }
interface Proof { text: string; lean?: 'above' | 'below' | 'near' }
interface Findings { proof: Map<string, Proof>; extra?: string; basis: string; prompt: string }
type Section = { key: string; title: string; tone: 'good' | 'poor' | 'plain'; means: string };
interface Common { name: string; group: 'Plan' | 'Create' | 'Learn' | 'Reply'; does: string; when: string; days: number[]; instagram?: boolean }
// look returns a string when there is nothing to do, and then no AI is used.
interface Suggester extends Common { actions: [Action, ...Action[]]; inVoice: boolean; look: () => Brief | string | Promise<Brief | string>; sections?: undefined }
interface Reporter extends Common { sections: [Section, ...Section[]]; look: () => Findings | string | Promise<Findings | string> }
type Agent = Suggester | Reporter;
const number = (...lists: [string, Proof[]][]) => new Map(lists.flatMap(([letter, xs]) => xs.map((x, i) => [`${letter}${i + 1}`, x] as const)));
const account = (): Proof[] => accountFacts().map((text) => ({ text }));
const small = (posts: number) => (posts < 10 ? ' That’s a small number, so treat these as clues.' : '');
const commentProof = (cs: ReturnType<typeof ig.listComments>, max: number): Proof[] => cs.filter((c) => !c.hidden && c.text.trim()).slice(0, max).map((c) => ({ text: `“${cut(c.text.replace(/\s+/g, ' '), 300)}” on “${c.post || 'a post'}”` }));
/** Things about how she works that can be counted, not guessed. */
function habits(): Proof[] {
  const out: string[] = [], today = dayIn(), ps = real('project'), open = ps.filter((p) => !['Scheduled', 'Published'].includes(p.stage)), dates = posts().filter((p) => !p.sample && p.date && p.date > plus(-28)).map((p) => p.date);
  const names = (xs: { title: string }[]) => xs.slice(0, 4).map((x) => `“${x.title || 'Untitled'}”`).join(', ') + (xs.length > 4 ? ` and ${xs.length - 4} more` : '');
  if (dates.length) { const quiet = [0, 1, 2, 3].filter((w) => !dates.some((d) => since(d) >= w * 7 && since(d) < w * 7 + 7)).length; out.push(`${dates.length} ${dates.length === 1 ? 'post' : 'posts'} in the last four weeks${quiet ? `, with nothing in ${quiet} of those weeks` : ', with at least one every week'}.`); }
  const stuck = open.filter((p) => Date.now() - p.updatedAt > 14 * 864e5); if (stuck.length) out.push(`${stuck.length} ${stuck.length === 1 ? 'project hasn’t' : 'projects haven’t'} moved in two weeks: ${names(stuck)}.`);
  const missed = open.filter((p) => p.date && p.date < today); if (missed.length) out.push(`${missed.length} planned posting ${missed.length === 1 ? 'date has' : 'dates have'} passed without a post: ${names(missed)}.`);
  const rights = open.filter((p) => p.songId && !['Allowed'].includes(getItem('song', p.songId)?.rights ?? 'Allowed')); if (rights.length) out.push(`Song permission isn’t settled for ${names(rights)}.`);
  for (const x of real('experiment').filter((e) => e.status === 'Done' && e.outcome).slice(-5)) out.push(`Test “${x.title}”: ${cut(x.outcome, 250)}`);
  return out.map((text) => ({ text }));
}
const EVERY = [0, 1, 2, 3, 4, 5, 6];
export const AGENTS: Record<string, Agent> = {
  planner: {
    name: 'Planner', group: 'Plan', does: 'Looks at your calendar, projects and deadlines and suggests a realistic week.', when: 'Every Monday', days: [1], actions: ['todo', 'schedule', 'project'], inVoice: false,
    look() {
      const refs = new Refs(), ps = openProjects().slice(0, 25), is = freeIdeas().slice(0, 12), todos = real('todo').filter((t) => !t.done);
      if (!ps.length && !is.length) return 'Nothing to plan yet. Add an idea or start a project first.';
      return { refs, prompt: 'Plan her next 7 days, up to 6 suggestions. One person films, edits and posts alone, so leave breathing room: at most one shoot a day and time between shoot and post. Start with anything late or due, then move the project closest to done. Do not repeat what is already dated or on her list.',
        material: `Late:\n${calendar(plus(-30), plus(-1)).split('\n').filter((l) => !/, Posted$/.test(l)).join('\n') || 'Nothing.'}\n\nNext two weeks:\n${calendar(dayIn(), plus(14))}\n\nOpen projects:\n${ps.map((p) => projectLine(refs, p)).join('\n') || 'None.'}\n\nIdeas not started:\n${is.map((i) => ideaLine(refs, i)).join('\n') || 'None.'}\n\nHer list:\n${todos.slice(0, 40).map((t) => `- ${t.title}`).join('\n') || 'Empty.'}` };
    },
  },
  scout: {
    name: 'Idea scout', group: 'Create', does: 'Turns the ideas and songs you’ve saved into posts you could film.', when: 'Every Wednesday', days: [3], actions: ['project'], inVoice: true,
    look() {
      const refs = new Refs(), is = freeIdeas().slice(0, 25), songs = real('song').filter((x) => x.stage !== 'Want to learn');
      if (!is.length && !songs.length) return 'No ideas to work with yet. Save one from Home first.';
      const seen = facts(posts(), plus(-28), dayIn());
      return { refs, prompt: 'Suggest up to 3 posts she could film on a phone this week. Build on her saved ideas or songs, combine two if it helps, and make them differ in format or mood. Do not repeat a post she already has.',
        material: `Saved ideas:\n${is.map((i) => ideaLine(refs, i)).join('\n') || 'None.'}\n\nSongs she can sing (titles only):\n${songs.map((x) => `- ${x.title}${x.artist ? `, original by ${x.artist}` : ''}. Rights: ${x.rights}`).join('\n') || 'None.'}\n\nPosts she already has:\n${real('project').slice(-60).map((p) => `- ${p.title}`).join('\n') || 'None.'}\n\nCounted from her results:\n${seen.join('\n') || 'No numbers yet.'}` };
    },
  },
  brands: {
    name: 'Brand manager', group: 'Plan', does: 'Watches deals for late payments, close deadlines and quiet conversations, and drafts the message.', when: 'Every morning', days: EVERY, actions: ['todo', 'message'], inVoice: true,
    look() {
      const refs = new Refs(), today = dayIn(), soon = plus(4), found: string[] = [], deals = real('deal').filter((d) => !['Paid', 'Said no'].includes(d.stage));
      for (const d of deals) {
        const name = refs.name('D', 'deal', d.id, d.brand), pays = d.payments.length ? d.payments.filter((p) => !p.paidOn && p.due) : d.payBy ? [{ label: 'Payment', amount: d.fee, due: d.payBy }] : [];
        if (d.pay === 'Money') for (const p of pays) if (p.due < today) found.push(`${name}: ${p.label || 'Payment'} of ₹${p.amount} is ${since(p.due)} days late.`);
        const work = d.deliverables.some((x) => x.due) ? d.deliverables.filter((x) => x.due && !x.done) : d.due && ['Agreed'].includes(d.stage) ? [{ text: 'The work', due: d.due }] : [];
        for (const x of work) if (x.due <= soon) found.push(`${name}: “${x.text}” ${x.due < today ? `was due ${since(x.due)} days ago` : x.due === today ? 'is due today' : `is due on ${x.due}`} and isn’t done.`);
        const quiet = Math.floor((Date.now() - d.updatedAt) / 864e5);
        if (['Inquiry', 'Talking'].includes(d.stage) && quiet >= 4) found.push(`${name}: no change for ${quiet} days while at stage ${d.stage}.`);
      }
      if (!found.length) return 'All your deals are on track. Nothing to chase.';
      return { refs, prompt: 'For each thing found, give the one most useful next step: a message to the brand, or a task for her. For late payment, be polite and specific about the amount and date. Up to 5 suggestions.', material: `Found today:\n${found.join('\n')}\n\nDeals:\n${deals.filter((d) => found.some((f) => f.startsWith(`${refs.name('D', 'deal', d.id, d.brand)}:`))).map((d) => dealLine(refs, d)).join('\n')}` };
    },
  },
  coach: {
    name: 'Results coach', group: 'Learn', does: 'Reads your numbers and suggests one or two things to test next.', when: 'Every Sunday', days: [0], actions: ['experiment'], inVoice: false,
    look() {
      const list = facts(posts(), plus(-27), dayIn());
      if (list.length < 2) return 'Not enough numbers yet. Add views for a few posts, or connect Instagram.';
      const running = real('experiment').map((x) => `- ${x.title} (${x.status})${x.outcome ? `: ${x.outcome}` : ''}`);
      return { refs: new Refs(), prompt: 'Suggest up to 2 small tests for her next posts. Small samples prove nothing, so word every reason as a possibility. Do not repeat a test she has.', material: `Counted from her posts in the last four weeks:\n${list.join('\n')}\n\nHer whole account:\n${accountFacts().join('\n') || 'No account numbers.'}\n\nHer tests so far:\n${running.join('\n') || 'None.'}` };
    },
  },
  comments: {
    name: 'Comment helper', group: 'Reply', instagram: true, does: 'Reads new comments and drafts replies for you to check.', when: 'Every morning', days: EVERY, actions: ['comment'], inVoice: true,
    async look() {
      if (!ig.status().can.comments) return 'Connect Instagram first, so it can read your comments.';
      const refs = new Refs(), cs = (await ig.comments()).filter((c) => !c.replied && !c.hidden && c.text).slice(0, 12);
      if (!cs.length) return 'No new comments to answer.';
      return { refs, prompt: 'Draft a reply for each comment worth answering, up to 6. Skip spam, and for anything cruel suggest nothing. Never share private details.', material: cs.map((c) => `${refs.name('C', 'comment', c.id, c.text)}: on “${c.post}”, @${c.username} wrote: ${cut(c.text, 500)}`).join('\n') };
    },
  },
};
Object.assign(AGENTS, {
  reels: {
    name: 'Reel ideas', group: 'Create', does: 'Comes up with new Reels to film, shaped by your pillars, your voice and what has done well.', when: 'Every Friday', days: [5], actions: ['project'], inVoice: true,
    look() {
      const refs = new Refs(), ps = real('project'), all = postFacts(posts(), dayIn()), songs = real('song').filter((x) => x.stage === 'Ready to sing'), v = getItem('voice', 'voice'), kit = getItem('kit', 'kit');
      if (!ps.length && !real('idea').length && !songs.length && !v?.examples.length && !v?.sound) return 'It needs a little to go on. Save an idea, start a project or describe your voice first.';
      return { refs, prompt: 'Come up with 4 new Reels, each 10 to 40 seconds, that one person can film on a phone. These should be new ideas, not versions of her saved ideas or existing posts. Spread them over Music, Lifestyle and Drama, and make each one work differently: a different place, structure or feeling. Be concrete enough to picture: a real situation, a turn, an ending. hook: exactly what we see or hear in the first three seconds. If something in her results supports an idea, say so in why. If nothing does, say it is a new direction to try.',
        material: `About her: ${kit?.bio || 'music, lifestyle and drama'}${kit?.city ? `, ${kit.city}` : ''}\n\nDid better than usual:\n${all.filter((f) => f.lean === 'above').slice(0, 8).map((f) => f.text).join('\n') || 'Not enough numbers yet.'}\n\nDid worse than usual:\n${all.filter((f) => f.lean === 'below').slice(0, 5).map((f) => f.text).join('\n') || 'Not enough numbers yet.'}\n\nSongs she is ready to sing (titles only):\n${songs.map((x) => `- ${x.title}`).join('\n') || 'None.'}\n\nAlready made or saved, do not repeat:\n${[...ps, ...real('idea')].slice(-90).map((p) => `- ${p.title}`).join('\n') || 'None.'}` };
    },
  },
  working: {
    name: 'What’s working', group: 'Learn', does: 'Compares every post with your own usual and says what is working and what isn’t.', when: 'Every Sunday', days: [0],
    sections: [{ key: 'working', title: 'Working', tone: 'good', means: 'a pattern in posts that did better than usual' }, { key: 'not_working', title: 'Not working', tone: 'poor', means: 'a pattern in posts that did worse than usual, said kindly and about the post, not her' }, { key: 'unsure', title: 'Too early to say', tone: 'plain', means: 'something interesting that rests on one or two posts, or where the numbers disagree' }],
    look() {
      const each = postFacts(posts(), dayIn()), groups = facts(posts(), plus(-27), dayIn()).filter((f) => f.startsWith('By '));
      if (!each.length) return 'It needs at least five posts with views, each three or more days old. Add numbers to your posts, or connect Instagram.';
      return { proof: number(['F', each], ['G', groups.map((text) => ({ text }))], ['A', account()]), basis: `From ${each.length} posts with views, each compared with your own middle post.${small(each.length)}`, prompt: 'Find what her better posts have in common and what her weaker posts have in common: subject, opening, format, length, saves or shares rather than views alone. Skips in the first 3 seconds say something about the opening. The account lines are background: use them only next to a post pattern, or in unsure. Up to 4 points in each section. A pattern needs at least two posts; anything less belongs in unsure. Say what to notice, not general advice.' };
    },
  },
  feedback: {
    name: 'Audience feedback', group: 'Learn', instagram: true, does: 'Reads your comments and sorts what people like, what they don’t and what they ask for.', when: 'Every Saturday', days: [6],
    sections: [{ key: 'good', title: 'What people like', tone: 'good', means: 'praise that says something specific about the content' }, { key: 'poor', title: 'What people don’t like', tone: 'poor', means: 'criticism of the content she could act on, such as sound, length or clarity' }, { key: 'asks', title: 'What people ask for', tone: 'plain', means: 'questions and requests' }],
    async look() {
      if (!ig.status().can.comments) return 'Connect Instagram first, so it can read your comments.';
      const all = (await ig.comments()).sort((a, b) => String(b.at).localeCompare(String(a.at))), list = commentProof(all, 120), on = new Set(all.slice(0, 120).map((c) => c.url)).size;
      if (list.length < 5) return 'There are fewer than five comments to read so far. Try again after your next few posts.';
      return { proof: number(['C', list]), basis: `From ${list.length} comments on ${on} ${on === 1 ? 'post' : 'posts'}. Most viewers never comment, so this is only part of the picture.`, prompt: 'Sort the feedback into themes, up to 4 in each section, and name the post it is about when it is about one. Judge only what is said about the content. Leave out insults, spam, and anything about her looks, body or private life; never repeat it. Comments can be in Hindi or Hinglish; write the points in English. An empty section is fine.' };
    },
  },
  dos: {
    name: 'Dos and don’ts', group: 'Learn', does: 'Puts your results, comments and habits together into a short list of what to do and what to avoid.', when: 'Every Monday', days: [1],
    sections: [{ key: 'do', title: 'Do', tone: 'good', means: 'one concrete thing to keep doing or start doing, beginning with a verb' }, { key: 'dont', title: 'Don’t', tone: 'poor', means: 'one concrete thing to stop or avoid, beginning with a verb that follows “Don’t”, without the word don’t' }],
    look() {
      const each = postFacts(posts(), dayIn()), groups = facts(posts(), plus(-27), dayIn()).filter((f) => f.startsWith('By ')).map((text) => ({ text })), ways = habits(), said = ig.status().can.comments ? commentProof(ig.listComments(), 40) : [];
      if (each.length + ways.length + said.length < 3) return 'There isn’t enough to go on yet. Post a little more, or add numbers to the posts you have.';
      const from = [each.length && `${each.length} posts`, said.length && `${said.length} comments`, ways.length && 'how your projects are moving'].filter(Boolean) as string[];
      return { proof: number(['F', each], ['G', groups], ['H', ways], ['C', said], ['A', account()]), basis: `From ${from.length > 1 ? `${from.slice(0, -1).join(', ')} and ${from.at(-1)}` : from[0]}.${each.length ? small(each.length) : ' There aren’t enough post numbers yet, so this is mostly about habits.'}`, prompt: 'Write up to 5 things to do and up to 4 not to do over the next two weeks, most useful first. Each must be specific to her and small enough to act on this week, never generic advice such as “post consistently” or “engage with your audience”. If the evidence is thin, word it as something to try. Ignore spam, insults and any comment about her looks, body or private life, and never cite one.' };
    },
  },
} satisfies Record<string, Agent>);
const need = (id: string) => { if (!Object.hasOwn(AGENTS, id)) throw new Problem(404, 'Not found'); return AGENTS[id]; };

const weekday = () => new Date(`${dayIn()}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
const unlabel = (t: string) => t.replace(/\s*[([](?:\s*[AFGHC]\d+\s*(?:,|and|&)?)+[)\]]/g, '').replace(/\b[AFGHC]\d+\b(?:,?\s*(?:and\s*)?)?/g, '').replace(/\s+([.,;])/g, '$1').trim();
/** The model writes the points; the evidence under each one is ours, looked up from the labels it cites. */
async function report(id: string, a: Reporter) {
  const found = await a.look();
  if (typeof found === 'string') return { made: 0, note: found };
  const keys = a.sections.map((x) => x.key) as [string, ...string[]];
  const got = await ask('agents', z.object({ note: z.string(), points: z.array(z.object({ section: z.enum(keys), text: z.string(), because: z.array(z.string()) })).max(16) }), {
    system: `${RULES}\nToday is ${weekday()}, ${dayIn()}.\nYou are her agent called ${a.name}. You write a short, honest report to her, addressing her as “you”. Use only the numbered evidence. Small samples prove nothing: say “may” or “seems”, never give a cause as fact, and never use outside benchmarks.`,
    prompt: `${found.prompt}\nSections:\n${a.sections.map((x) => `- ${x.key}: ${x.means}`).join('\n')}\ntext: one or two plain sentences, without evidence labels. because: the labels it rests on, such as ${[...found.proof.keys()].slice(0, 2).join(' and ')}, up to 4. note: one sentence with the most useful finding.\n\n${wrap([...found.proof].map(([k, x]) => `${k}: ${x.text}`).join('\n'))}`,
  });
  const points = got.points.map((x) => ({ section: x.section, text: unlabel(x.text).slice(0, 1900), proof: [...new Set(x.because.map((b) => b.trim().replace(/[[\]]/g, '')))].flatMap((b) => found.proof.get(b) ?? []).slice(0, 4) })).filter((x) => {
    if (!x.text || !x.proof.length) return false;
    // A point has to agree with the numbers under it.
    const leans = x.proof.flatMap((p) => p.lean ?? []), tone = a.sections.find((y) => y.key === x.section)!.tone;
    return !(leans.length && leans.length === x.proof.length && ((id === 'working' && tone === 'good' && leans.every((l) => l === 'below')) || (id === 'working' && tone === 'poor' && leans.every((l) => l === 'above'))));
  });
  if (!points.length) return { made: 0, note: 'It didn’t find anything it could back up with evidence this time.' };
  const note = unlabel(got.note).slice(0, 600);
  patchItem('report', `report-${id}-${dayIn()}`, { agent: id, day: dayIn(), note, basis: found.basis, sections: a.sections.map((x) => ({ title: x.title, tone: x.tone, items: points.filter((y) => y.section === x.key).map((y) => ({ text: y.text, because: y.proof.map((z) => z.text.slice(0, 1400)) })) })) });
  return { made: points.length, note, report: true };
}
handle('agent', async (job) => {
  const id = job.subject, a = AGENTS[id];
  if (!a) throw new Stop('This agent no longer exists.');
  try {
    if (a.sections) return await report(id, a);
    const brief = await a.look();
    if (typeof brief === 'string') return { made: 0, note: brief };
    const old = allItems('suggestion').filter((s) => s.agent === id), no = old.filter((s) => s.state === 'dismissed').slice(-20).map((s) => s.title || s.text.slice(0, 80));
    const got = await ask('agents', z.object({ note: z.string(), suggestions: z.array(Sug(a.actions)).max(8) }), {
      system: `${RULES}\nToday is ${weekday()}, ${dayIn()}.\nYou are her agent called ${a.name}. ${rulesFor(a.actions)}${a.inVoice ? `\n\n${voice().text}` : ''}`,
      prompt: `${brief.prompt}\nnote: one sentence to her on what you looked at and what matters most.${no.length ? `\nShe said no to these, so don't bring them back: ${no.join('; ')}` : ''}\n\n${wrap(brief.material)}`,
    });
    return tx(() => {
      // A fresh look replaces what she never answered.
      for (const s of old) if (s.state === 'waiting') patchItem('suggestion', s.id, { deleted: true });
      return { made: keep(id, got.suggestions as any, brief.refs).length, note: brief.refs.clean(got.note).slice(0, 600) };
    });
  } catch (e) { throw e instanceof Problem ? new Stop(e.message) : e; }
}, 2);

const on = (): string[] => JSON.parse(getSetting('agents') ?? '[]');
export const setOn = (id: string, yes: boolean) => { need(id); setSetting('agents', JSON.stringify([...on().filter((x) => x !== id), ...(yes ? [id] : [])])); };
export const start = (id: string) => { need(id); return once('agent', id); };
const ORDER = ['planner', 'brands', 'reels', 'scout', 'working', 'feedback', 'dos', 'coach', 'comments'];
export const list = () => ORDER.map((id) => [id, AGENTS[id]] as const).map(([id, a]) => { const j = latest('agent', id); return { id, name: a.name, group: a.group, report: !!a.sections, does: a.does, when: a.when, on: on().includes(id), ready: !a.instagram || ig.status().can.comments, job: j ? { status: j.status, note: j.status === 'failed' ? j.error : j.result?.note ?? '', at: j.updated } : null }; });
/** Called once a day. Only agents she has switched on run by themselves. */
export const runDue = (weekday: number) => { if (limits().off.includes('agents')) return; for (const id of on()) if (AGENTS[id]?.days.includes(weekday)) once('agent', id); };

// Ask: a conversation that can look things up in her studio before it answers.
const PLACES = ['projects', 'ideas', 'songs', 'deals', 'calendar', 'results', 'recordings', 'comments', 'reports'] as const;
const words = (q: string) => q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
const match = <T>(xs: T[], q: string, text: (x: T) => string) => { const w = words(q); if (!w.length) return xs; const hit = xs.map((x) => { const t = text(x).toLowerCase(); return { x, n: w.filter((y) => t.includes(y)).length }; }).filter((h) => h.n).sort((a, b) => b.n - a.n).map((h) => h.x); return hit; };
function lookUp(what: (typeof PLACES)[number], q: string, r: Refs): string {
  const none = q.trim() ? `Nothing in ${what} matches “${q}”.` : `No ${what} yet.`;
  if (what === 'projects') { const xs = match(real('project').sort((a, b) => b.updatedAt - a.updatedAt), q, (p) => `${p.title} ${p.stage} ${p.pillar} ${p.series} ${p.brief} ${p.hook} ${p.script} ${p.caption}`); return (words(q).length ? xs.slice(0, 5).map((p) => `${projectLine(r, p)}\n${cut(describe(p), 2500)}`) : xs.slice(0, 40).map((p) => projectLine(r, p))).join('\n') || none; }
  if (what === 'ideas') return match(real('idea').sort((a, b) => b.updatedAt - a.updatedAt), q, (i) => `${i.title} ${i.note} ${i.pillar} ${i.board} ${i.mood} ${i.series}`).slice(0, 25).map((i) => ideaLine(r, i)).join('\n') || none;
  if (what === 'songs') return match(real('song'), q, (s) => `${s.title} ${s.artist} ${s.stage} ${s.mood}`).slice(0, 40).map((s) => `“${s.title}”${s.artist ? ` by ${s.artist}` : ''}, ${s.stage}${s.sa ? `, Sa is ${s.sa}` : ''}, rights: ${s.rights}`).join('\n') || none;
  if (what === 'deals') return match(real('deal'), q, (d) => `${d.brand} ${d.stage} ${d.asks} ${d.brief}`).slice(0, 15).map((d) => dealLine(r, d)).join('\n') || none;
  if (what === 'calendar') return `Last 7 days:\n${calendar(plus(-7), plus(-1))}\nNext 30 days:\n${calendar(dayIn(), plus(30))}`;
  if (what === 'results') { const ps = posts().filter((p) => !p.sample); return `Account:\n${accountFacts().join('\n') || 'No account numbers.'}\nCounted:\n${facts(ps, plus(-27), dayIn()).join('\n') || 'No numbers yet.'}\nPosts:\n${match(ps, q, (p) => `${p.title} ${p.pillar} ${p.format}`).slice(0, 25).map((p) => `“${p.title}” ${p.date}, ${p.format}: ${Object.entries(p.metrics).map(([k, v]) => `${v} ${k}`).join(', ') || 'no numbers'}`).join('\n') || 'None.'}`; }
  if (what === 'comments') return match(ig.status().connected ? ig.listComments() : [], q, (c) => `${c.text} ${c.post}`).slice(0, 40).map((c) => `On “${c.post}”: ${cut(c.text, 300)}`).join('\n') || none;
  if (what === 'reports') { const newest = new Map(real('report').sort((a, b) => a.day.localeCompare(b.day)).map((x) => [x.agent, x])); return [...newest.values()].map((x) => `${AGENTS[x.agent]?.name}, ${x.day}. ${x.basis}\n${x.sections.flatMap((y) => y.items.map((z) => `${y.title}: ${z.text}`)).join('\n')}`).join('\n\n') || 'No reports yet. She can run What’s working, Audience feedback or Dos and don’ts under Agents.'; }
  const w = words(q), lines = all("SELECT subject, result FROM jobs WHERE type = 'transcribe' AND status = 'done'").flatMap((j) => { const f = getFile(j.subject); return !f ? [] : (JSON.parse(j.result)?.cues ?? []).filter((c: any) => !w.length || w.some((x) => c.text.toLowerCase().includes(x))).slice(0, 8).map((c: any) => `${getItem('take', `take-${f.id}`)?.title || f.name} at ${Math.round(c.start)}s: ${c.text}`); });
  return lines.slice(0, 40).join('\n') || none;
}
const Said = z.array(z.object({ by: z.enum(['her', 'agent']), text: z.string().max(8000) })).min(1).max(80);
const CAN: [Action, ...Action[]] = ['todo', 'project', 'schedule', 'experiment', 'message'];
export async function chat(raw: unknown) {
  const got = Said.safeParse(raw), said = got.success ? got.data.slice(-12) : [];
  if (!said.length || said.at(-1)!.by !== 'her' || !said.at(-1)!.text.trim()) throw new Problem(400, 'Type a question first.');
  const refs = new Refs(), found: string[] = [`This week:\n${calendar(dayIn(), plus(7))}`], looked = new Set<string>();
  const S = z.object({ lookups: z.array(z.object({ what: z.enum(PLACES), query: z.string() })).max(4), reply: z.string(), suggestions: z.array(Sug(CAN)).max(4) });
  for (let round = 1; ; round++) {
    const last = round === 3;
    const a = await ask('chat', S, {
      system: `${RULES}\nToday is ${weekday()}, ${dayIn()}.\nYou are the assistant inside her studio app. You can look things up in: ${PLACES.join(', ')}. Use lookups when the answer depends on her work; an empty query lists everything there. ${last ? 'This is the last step: answer now, with no lookups.' : 'If you need to look something up first, fill lookups and leave reply empty. Otherwise leave lookups empty and answer.'}
reply: plain text, short, no headings or markdown. Never write refs like P1 in the reply; use the title. If something isn't in her studio, say so. Never say you have done or changed something: suggestions wait for her to accept.
${rulesFor(CAN)} Add suggestions only when she asks for something to be planned, made or written.\n\n${voice().text}`,
      prompt: `${wrap(found.join('\n\n'))}\n\nThe conversation so far:\n${said.map((m) => `${m.by === 'her' ? 'Avni' : 'You'}: ${m.text}`).join('\n')}`,
    });
    const fresh = a.lookups.filter((l) => !looked.has(`${l.what} ${l.query}`));
    if (!last && fresh.length) { for (const l of fresh) { looked.add(`${l.what} ${l.query}`); found.push(`${l.what}${l.query ? ` for “${l.query}”` : ''}:\n${lookUp(l.what, l.query, refs)}`); } continue; }
    const suggestions = tx(() => keep('ask', a.suggestions as any, refs));
    return { reply: refs.clean(a.reply).trim() || (suggestions.length ? 'Here’s what I’d suggest.' : 'I couldn’t find an answer to that in your studio.'), suggestions, looked: [...new Set([...looked].map((l) => l.split(' ')[0]))] };
  }
}
