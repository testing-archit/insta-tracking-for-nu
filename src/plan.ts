import { eventsOf } from '../shared/plan';
import type { Event } from '../shared/plan';
import { useAll } from './store';
import { useResults } from './screens/Insights';

export { nextStep, PHASES, stepOf, type Event, type Phase } from '../shared/plan';
export const useEvents = () => eventsOf(useAll('project'), useAll('deal'), { shootdays: useAll('shootday'), stories: useAll('storyplan'), collabs: useAll('collab'), setlists: useAll('setlist'), gigs: useAll('gig'), releases: useAll('release') });

/** Plans, plus what actually went up on Instagram, with its picture. */
export function useDiary(): (Event & { img?: string })[] {
  const plans = useEvents(), { posts } = useResults(), pic = new Map(posts.filter((p) => p.igMediaId && p.projectId).map((p) => [p.projectId, p.igMediaId])), views = (p: (typeof posts)[number]) => (p.metrics.views === undefined ? p.format : `${p.format}, ${p.metrics.views.toLocaleString('en-IN')} views`);
  return [...plans.map((e) => (e.type === 'posted' && pic.has(e.open[1]) ? { ...e, img: pic.get(e.open[1]) } : e)), ...posts.filter((p) => p.igMediaId && p.date && !p.projectId).map((p) => ({ key: p.key, date: p.date, time: p.time, type: 'posted' as const, title: p.title, note: views(p), open: ['page', `instagram/posts/${p.igMediaId}`] as ['page', string], drag: '', sample: false, img: p.igMediaId }))].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}
