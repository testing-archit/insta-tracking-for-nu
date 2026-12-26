import { eventsOf } from '../shared/plan';
import { useAll } from './store';

export { nextStep, type Event } from '../shared/plan';
export const useEvents = () => eventsOf(useAll('project'), useAll('deal'), { shootdays: useAll('shootday'), stories: useAll('storyplan'), collabs: useAll('collab'), setlists: useAll('setlist') });
