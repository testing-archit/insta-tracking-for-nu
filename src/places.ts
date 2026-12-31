// Where everything is. Five places, each with a few pages up front; the rest wait under More with a line on what they do.
import { can, type Access, type Me } from '../shared/access.ts';
import type { IconName } from './icons.tsx';

type Need = Access | 'admin' | 'owner';
/** The address, the name, what it is for, and who may open it. */
export type Page = [at: string, name: string, note: string, need?: Need];
export interface Place { key: string; name: string; icon: IconName; main: Page[]; more: [string, Page[]][] }

export const PLACES: Place[] = [
  { key: 'home', name: 'Home', icon: 'home', main: [['home', 'Home', '']], more: [] },
  { key: 'create', name: 'Create', icon: 'content',
    main: [['content/projects', 'Projects', 'Posts you’re making'], ['content/ideas', 'Ideas', 'Thoughts, links and voice notes'], ['calendar/calendar', 'Calendar', 'What’s planned and posted']],
    more: [
      ['Plan', [['calendar/week', 'Plan the week', 'Choose what to post in three steps'], ['calendar/tasks', 'Tasks', 'Who is doing what'], ['calendar/pipeline', 'Pipeline', 'Every project by stage'], ['calendar/filming', 'Filming days', 'Shoot several posts in one go'], ['calendar/dates', 'Key dates', 'Festivals and days to plan for'], ['calendar/grid', 'Profile grid', 'How your profile will look']]],
      ['Make', [['content/hooks', 'Openings', 'First lines, and how they did'], ['content/templates', 'Templates', 'Start from a post you made before'], ['content/carousels', 'Carousels', 'Slides from a few lines of text'], ['content/stories', 'Stories', 'Story sets and what’s in them'], ['content/boards', 'Moodboards', 'Pictures for a look or a shoot'], ['content/collabs', 'Collabs', 'People you’re making posts with'], ['content/hashtags', 'Hashtags', 'Sets you can reuse']]],
      ['Check', [['calendar/log', 'Publishing log', 'Every time the app posted, or tried to']]],
    ] },
  { key: 'music', name: 'Music', icon: 'music',
    main: [['music/songs', 'Songs', 'Covers you’re learning or ready to sing'], ['music/practice', 'Practice', 'Tanpura, pitch and warm-ups'], ['music/recordings', 'Recordings', 'Your takes']],
    more: [
      ['Perform', [['music/setlists', 'Setlists', 'Songs in order, with the time they take'], ['music/gigs', 'Gigs', 'Dates, places and fees'], ['music/requests', 'Requests', 'Songs people asked for']]],
      ['Your own music', [['music/originals', 'Your songs', 'Lyrics and drafts'], ['music/releases', 'Releases', 'Everything before a song comes out'], ['music/range', 'Range', 'Your notes and the keys that suit you']]],
    ] },
  { key: 'instagram', name: 'Instagram', icon: 'instagram',
    main: [['instagram/overview', 'Overview', 'Views, followers and who’s watching'], ['instagram/posts', 'Posts', 'Every post and its numbers'], ['instagram/comments', 'Comments', 'Read and reply', 'inbox'], ['instagram/messages', 'Messages', 'Private messages', 'inbox']],
    more: [
      ['What’s working', [['insights/results', 'Results', 'Compare your posts'], ['insights/songs', 'Songs and moods', 'What you sang, and what it brought'], ['insights/length', 'Length and watching', 'How long people stay'], ['insights/times', 'Best times', 'When your posts do best'], ['insights/pace', 'First 24 hours', 'A new post against your usual'], ['insights/side', 'Side by side', 'Two or three posts, number by number'], ['insights/remake', 'Worth remaking', 'Older posts that did well']]],
      ['Growing', [['insights/followers', 'Followers', 'The line, with your notes on it'], ['insights/goal', 'Goal', 'A follower number to aim for'], ['insights/collabs', 'Collab results', 'Followers around each collab'], ['insights/experiments', 'Experiments', 'Change one thing, then compare'], ['insights/creators', 'Creators', 'People you learn from'], ['insights/review', 'Month and year', 'Pictures to save and share'], ['insights/memo', 'Weekly memo', 'What happened, in words']]],
      ['People', [['instagram/mentions', 'Mentions', 'Posts that tag you', 'inbox'], ['instagram/questions', 'Questions', 'What people ask you', 'inbox'], ['instagram/people', 'Regulars', 'Who comes back most', 'inbox'], ['instagram/nice', 'Nice things', 'Kind comments you kept', 'inbox']]],
    ] },
  { key: 'brands', name: 'Brands', icon: 'brands',
    main: [['brands/deals', 'Deals', 'Brands you’re working with', 'money'], ['brands/invoices', 'Invoices', 'Bills to send', 'money'], ['brands/money', 'Money', 'What came in and went out', 'money']],
    more: [
      ['Show brands', [['profile/kit', 'Media kit', 'Your page for brands', 'money'], ['profile/links', 'Link page', 'One page for songs, gigs and links', 'money'], ['brands/reports', 'Reports', 'Results after a campaign', 'money']]],
      ['Work it out', [['brands/rates', 'Rates', 'What to charge', 'money'], ['brands/contracts', 'Contracts', 'Terms, and what to watch for', 'money']]],
    ] },
  { key: 'you', name: 'You', icon: 'profile',
    main: [['profile/account', 'Account', 'How you sign in, and dark mode'], ['profile/settings', 'Settings', 'Connections, reminders and look', 'admin'], ['agents/team', 'Agents', 'Helpers that look through your studio', 'agents'], ['team/', 'Team', 'Who can open the studio', 'admin']],
    more: [
      ['From your agents', [['agents/ask', 'Ask', 'Questions about your own studio', 'agents'], ['agents/reports', 'Agent reports', 'What they found', 'agents']]],
      ['About you', [['profile/voice', 'My voice', 'So suggestions sound like you'], ['profile/firsts', 'Firsts', 'The first time for everything', 'owner']]],
      ['Your data', [['profile/safety', 'Safety', 'Backups, and who did what', 'admin'], ['profile/deleted', 'Recently deleted', 'Bring something back']]],
    ] },
];
const allowed = (me: Me | null, [, , , need]: Page) => !need || (need === 'owner' ? !!me?.owner : can(me, need));
/** The places and pages this person may open. A place with nothing left in it goes too. */
export const placesFor = (me: Me | null): Place[] => PLACES.map((p) => ({ ...p, main: p.main.filter((x) => allowed(me, x)), more: p.more.map(([g, xs]): [string, Page[]] => [g, xs.filter((x) => allowed(me, x))]).filter(([, xs]) => xs.length) })).filter((p) => p.main.length);
const SECTION: Record<string, string> = { home: 'home', content: 'create', calendar: 'create', music: 'music', instagram: 'instagram', insights: 'instagram', brands: 'brands', profile: 'you', agents: 'you', team: 'you' };
/** Which place an address belongs to. */
export const placeOf = ([a, b = '']: string[]) => PLACES.find((p) => p.key === (a === 'profile' && (b === 'kit' || b === 'links') ? 'brands' : SECTION[a]))!;
/** The page an address opens, as the lists above write it. A short address opens the first page that starts with it. */
export const pageKey = ([a, b]: string[]) => (b ? `${a}/${b}` : (pagesOf(placeOf([a])).find(([k]) => k.startsWith(`${a}/`)) ?? placeOf([a]).main[0])[0]);
const pagesOf = (p: Place) => [...p.main, ...p.more.flatMap(([, xs]) => xs)];
export const pageOf = (route: string[]) => pagesOf(placeOf(route)).find(([k]) => k === pageKey(route))?.[1];
