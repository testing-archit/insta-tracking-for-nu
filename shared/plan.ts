// What is happening when, and what each project needs next.
import { STAGES } from './constants.ts';
import type { Item } from './schema.ts';
import { dealEvents } from './areas/deals.ts';

type Project = Item<'project'>;
export interface Extra { shootdays: Item<'shootday'>[]; stories: Item<'storyplan'>[]; collabs: Item<'collab'>[]; setlists: Item<'setlist'>[]; gigs?: Item<'gig'>[]; releases?: Item<'release'>[] }

export interface Event { key: string; date: string; time: string; type: 'shoot' | 'post' | 'posted' | 'work' | 'money'; title: string; note: string; open: ['project' | 'deal' | 'page', string]; drag: string; sample: boolean }
export function eventsOf(projects: Project[], deals: Item<'deal'>[], more?: Extra): Event[] {
  // A project filmed on a planned filming day, or a collab that has its own project, shows once.
  const out: Event[] = [], batched = new Set(more?.shootdays.flatMap((x) => x.items.map((i) => `${i.projectId} ${x.date}`))), known = new Set(projects.map((p) => p.id));
  for (const p of projects) {
    const title = p.title || 'Untitled', base = { title, time: '', open: ['project', p.id] as ['project', string], sample: !!p.sample };
    if (p.stage === 'Published') { if (p.publishedOn || p.date) out.push({ ...base, key: `${p.id}-posted`, date: p.publishedOn || p.date, type: 'posted', note: 'Posted', drag: '' }); continue; }
    if (p.shootDate && !batched.has(`${p.id} ${p.shootDate}`) && STAGES.indexOf(p.stage) <= 2) out.push({ ...base, key: `${p.id}-shoot`, date: p.shootDate, type: 'shoot', note: 'Shoot day', drag: `shoot:${p.id}` });
    if (p.date) out.push({ ...base, key: `${p.id}-post`, date: p.date, time: p.time, type: 'post', note: p.stage === 'Scheduled' ? 'Scheduled' : `Post it, ${p.stage.toLowerCase()}`, drag: p.stage === 'Scheduled' ? '' : `post:${p.id}` });
  }
  for (const d of deals) {
    if (d.stage === 'Said no') continue;
    const base = { title: d.brand || 'Unnamed brand', time: '', open: ['deal', d.id] as ['deal', string], drag: '', sample: !!d.sample };
    if (d.due && !['Delivered', 'Paid'].includes(d.stage) && !d.deliverables.some((x) => x.due)) out.push({ ...base, key: `${d.id}-due`, date: d.due, type: 'work', note: 'Brand work due' });
    for (const x of d.deliverables) if (x.due && !x.done) out.push({ ...base, key: `${d.id}-${x.id}`, date: x.due, type: 'work', note: `${x.text || 'Brand work'} due` });
    if (d.payBy && d.stage !== 'Paid' && !d.payments.length) out.push({ ...base, key: `${d.id}-pay`, date: d.payBy, type: 'money', note: 'Payment due to you' });
    for (const x of d.payments) if (x.due && !x.paidOn) out.push({ ...base, key: `${d.id}-${x.id}`, date: x.due, type: 'money', note: `${x.label || 'Payment'} due to you` });
  }
  for (const { id, ...e } of dealEvents(deals)) out.push({ ...e, time: '', open: ['deal', id], drag: '' });
  if (more) {
    const base = { time: '', drag: '', sample: false }, page = (p: string): ['page', string] => ['page', p];
    for (const x of more.shootdays) if (x.date && x.items.length) out.push({ ...base, key: `${x.id}-film`, date: x.date, time: x.start, type: 'shoot', title: x.place ? `Filming at ${x.place}` : 'Filming day', note: `${x.items.length} ${x.items.length === 1 ? 'project' : 'projects'} to film`, open: page('calendar/filming') });
    for (const x of more.stories) if (x.date && x.frames.some((f) => !f.done)) out.push({ ...base, key: `${x.id}-story`, date: x.date, type: 'post', title: x.title || 'Stories', note: 'Stories to post by hand', open: page('content/stories') });
    for (const x of more.collabs) if (x.date && x.stage !== 'Posted' && !known.has(x.projectId)) out.push({ ...base, key: `${x.id}-collab`, date: x.date, type: 'shoot', title: `With ${x.name || 'another creator'}`, note: `Collab, ${x.stage.toLowerCase()}`, open: page('content/collabs') });
    const gigs = (more.gigs ?? []).filter((x) => x.date && x.stage !== 'Cancelled'), sung = new Set(gigs.map((x) => x.setlistId).filter(Boolean));
    for (const x of gigs) out.push({ ...base, sample: !!x.sample, key: `${x.id}-show`, date: x.date, time: x.start, type: 'work', title: x.title || x.place || 'Gig', note: `${x.stage === 'Asked' ? 'Gig, not confirmed' : 'Gig'}${x.place && x.title ? ` at ${x.place}` : ''}${x.soundCheck ? `, sound check ${x.soundCheck}` : ''}`, open: page('music/gigs') });
    for (const x of more.releases ?? []) {
      if (x.date) out.push({ ...base, sample: !!x.sample, key: `${x.id}-out`, date: x.date, type: 'work', title: x.title || 'Release', note: 'Comes out', open: page('music/releases') });
      for (const y of x.steps) if (y.due && !y.done && y.text !== 'Launch post') out.push({ ...base, sample: !!x.sample, key: `${x.id}-${y.id}`, date: y.due, type: 'work', title: y.text || 'Release step', note: `For ${x.title || 'a release'}`, open: page('music/releases') });
    }
    for (const x of more.setlists) if (x.date && !sung.has(x.id)) out.push({ ...base, key: `${x.id}-gig`, date: x.date, type: 'work', title: x.title || x.place || 'Gig', note: x.place ? `Singing at ${x.place}` : 'Singing', open: page('music/setlists') });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}
export const PHASES = ['Idea', 'Film', 'Edit', 'Post'] as const;
export type Phase = (typeof PHASES)[number];
/** Where a project is and the one thing it needs. Her own stage counts, and so does work already there: footage means it was filmed. */
export function stepOf(p: Project): { phase: Phase; todo: string } {
  const left = p.shots.filter((x) => !x.done).length, stage = STAGES.indexOf(p.stage);
  // Files that came along from an idea are references, not footage.
  const at = p.finalIds.length ? 3 : Math.max(stage <= 1 ? 0 : Math.min(stage - 1, 3), p.fileIds.length && !left && (!p.ideaId || p.shots.length) ? 2 : 0);
  if (p.stage === 'Published') return { phase: 'Post', todo: 'Posted' };
  if (at === 0) { if (!p.hook && !p.script) return { phase: 'Idea', todo: 'Write the opening' }; if (!p.script && p.format === 'Reel') return { phase: 'Idea', todo: 'Write the script' }; }
  if (at <= 1) {
    if (!p.shots.length && at === 0) return { phase: 'Film', todo: 'List the shots' };
    if (!p.shootDate && at === 0) return { phase: 'Film', todo: 'Pick a shoot day' };
    return { phase: 'Film', todo: left ? `Film ${left} more ${left === 1 ? 'shot' : 'shots'}` : 'Add your footage' };
  }
  if (!p.finalIds.length) return { phase: 'Edit', todo: p.fileIds.length ? 'Finish the edit' : 'Add your footage' };
  return { phase: 'Post', todo: !p.caption ? 'Write the caption' : p.stage === 'Scheduled' ? 'Ready to go' : 'Review and approve' };
}
export const nextStep = (p: Project): string => stepOf(p).todo;
