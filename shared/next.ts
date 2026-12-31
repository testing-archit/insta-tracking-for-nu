// The one thing worth doing now, for the top of Home. One answer, never a list.
import { stepOf, type Event, type Phase } from './plan.ts';
import type { Item } from './schema.ts';

type Project = Item<'project'>;
export interface Thing { title: string; about: string; button: string; open: ['project' | 'deal' | 'page' | 'new', string]; projectId?: string }
const ORDER: Phase[] = ['Post', 'Edit', 'Film', 'Idea'], VERB: Record<Phase, string> = { Idea: 'Start writing', Film: 'Open the shot list', Edit: 'Open the edit', Post: 'Open the post' };
export function oneThing({ projects, events, ideas, now }: { projects: Project[]; events: Event[]; ideas: Item<'idea'>[]; now: string }): Thing {
  const open = projects.filter((p) => !p.sample && !['Scheduled', 'Published'].includes(p.stage)), name = (p: Project) => p.title || 'your untitled project';
  const ready = open.find((p) => p.stage === 'Ready for review' && p.finalIds.length);
  if (ready) return { title: `Watch ${name(ready)} once more`, about: 'It’s finished and waiting for your yes.', button: 'Watch and approve', open: ['page', `content/review/${ready.id}`], projectId: ready.id };
  // Something promised for today comes before whatever is furthest along.
  const due = events.find((e) => !e.sample && e.date === now && (e.type === 'work' || e.type === 'shoot'));
  if (due) { const p = due.open[0] === 'project' ? open.find((x) => x.id === due.open[1]) : undefined; return { title: due.type === 'shoot' && p ? `Film ${name(p)} today` : due.title, about: p ? stepOf(p).todo : `${due.note}, today`, button: due.type === 'shoot' ? 'Open the shot list' : 'Open it', open: due.open, projectId: p?.id }; }
  const [p] = open.map((x) => ({ x, step: stepOf(x) })).sort((a, b) => (a.x.date || '9').localeCompare(b.x.date || '9') || ORDER.indexOf(a.step.phase) - ORDER.indexOf(b.step.phase) || b.x.updatedAt - a.x.updatedAt);
  if (p) return { title: p.step.todo, about: `For ${name(p.x)}`, button: VERB[p.step.phase], open: ['project', p.x.id], projectId: p.x.id };
  const saved = ideas.filter((i) => !i.sample && !i.projectId && i.status !== 'Parked').length;
  return saved ? { title: 'Pick an idea to film next', about: saved === 1 ? 'You have one saved.' : `You have ${saved} saved.`, button: 'See your ideas', open: ['page', 'content/ideas'] } : { title: 'Write down one idea', about: 'A line is enough. The rest can wait.', button: 'New idea', open: ['new', 'idea'] };
}
