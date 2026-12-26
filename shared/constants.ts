export const PILLARS = ['Music', 'Lifestyle', 'Drama'] as const;
export const STAGES = ['Idea', 'Planning', 'Ready to shoot', 'Editing', 'Ready for review', 'Scheduled', 'Published'] as const;
export const FORMATS = ['Reel', 'Carousel', 'Photo', 'Story'] as const;
export const HOOKS = ['Singing first', 'Question', 'Statement', 'Story', 'Visual'] as const;
export const IDEA_STATUS = ['New', 'Exploring', 'Project', 'Parked'] as const;
export const SONG_STAGES = ['Want to learn', 'Learning', 'Ready to sing'] as const;
export const RIGHTS = ['Not checked', 'Asking', 'Allowed', 'Not allowed'] as const;
export const DEAL_STAGES = ['Inquiry', 'Talking', 'Agreed', 'Delivered', 'Paid', 'Said no'] as const;
export const EXPERIMENT_STATUS = ['Planned', 'Running', 'Done'] as const;
export const INVOICE_STATUS = ['Draft', 'Reviewed', 'Sent', 'Paid'] as const;
export const ACTIONS = ['todo', 'project', 'schedule', 'experiment', 'message', 'comment'] as const;
export const COLLAB_STAGES = ['Idea', 'Asked', 'Planning', 'Filming', 'Posted'] as const;
export const MONEY_TYPES = ['Expense', 'Other income', 'Tax held back'] as const;
export const SPENT_ON = ['Travel', 'Clothes and props', 'Equipment', 'Editing and apps', 'Music and rights', 'Studio', 'Other'] as const;
export const LOOKS = ['Paper', 'Ink', 'Rose', 'Photo'] as const;
export const COMMENT_SORTS = ['Question', 'Song request', 'Praise', 'Brand', 'Unkind', 'Spam', 'Other'] as const;
export const METRICS = ['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'follows', 'avgWatch'] as const;
export type Metric = (typeof METRICS)[number];
export const TEXT_FIELDS = ['title', 'brief', 'hook', 'script', 'caption', 'coverText', 'credits'] as const;

/** Every field a new record starts with. */
export const blank = {
  idea: { title: '', note: '', link: '', fileIds: [] as string[], pillar: '', campaign: '', series: '', mood: '', board: '', status: 'New', projectId: '' },
  concept: { ideaId: '', title: '', format: 'Reel', angle: '', hook: '', shots: [] as string[], plan: '', state: 'proposed' },
  project: {
    title: '', ideaId: '', pillar: '', series: '', format: 'Reel', stage: 'Idea', date: '', time: '', shootDate: '', brief: '', hook: '', hookType: '', script: '',
    shots: [] as Check[], checklist: [] as Check[], caption: '', coverText: '', credits: '', songId: '', dealId: '', fileIds: [] as string[], finalIds: [] as string[], coverId: '',
    lengthSec: '', url: '', igMediaId: '', publishedOn: '',
  },
  song: { title: '', artist: '', writers: '', stage: 'Want to learn', sa: '', low: '', high: '', mood: '', url: '', lyrics: '', notes: '', rights: 'Not checked', rightsNotes: '', checklist: [] as Check[] },
  take: { fileId: '', title: '', songId: '', projectId: '', notes: '', best: false, marks: [] as Mark[], cues: [] as Cue[], cuts: [] as Cut[], owned: false },
  deal: {
    brand: '', stage: 'Talking', pay: 'Money', fee: '', asks: '', due: '', payBy: '', paidOn: '', contact: '', email: '', brief: '', notes: '',
    deliverables: [] as Deliverable[], payments: [] as Payment[], fileIds: [] as string[],
  },
  invoice: { number: '', dealId: '', date: '', due: '', from: '', to: '', payTo: '', lines: [] as Line[], notes: '', status: 'Draft' },
  metric: { projectId: '', date: '', views: '', reach: '', likes: '', comments: '', shares: '', saves: '', follows: '', avgWatch: '' },
  posttag: { pillar: '', series: '', hookType: '', projectId: '', opening: '' },
  experiment: { title: '', why: '', change: '', measure: 'views', status: 'Planned', projectIds: [] as string[], outcome: '' },
  todo: { title: '', done: false, date: '' },
  snippet: { type: 'hook', title: '', text: '' },
  template: { title: '', pillar: '', series: '', format: 'Reel', hook: '', script: '', shots: [] as string[], checklist: [] as string[], caption: '' },
  board: { title: '', note: '', projectId: '', items: [] as Pin[] },
  carousel: { title: '', projectId: '', look: 'Paper', slides: [] as Slide[] },
  storyplan: { title: '', date: '', frames: [] as Frame[] },
  collab: { name: '', handle: '', stage: 'Idea', idea: '', notes: '', date: '', projectId: '' },
  original: { title: '', text: '', notes: '', finished: false, fileIds: [] as string[] },
  setlist: { title: '', date: '', place: '', items: [] as SetItem[] },
  range: { date: '', low: 0, high: 0 },
  shootday: { date: '', start: '10:00', place: '', items: [] as ShootItem[] },
  goal: { what: 'Followers', target: '', by: '', from: 0, since: '' },
  money: { type: 'Expense', what: '', amount: '', date: '', category: 'Other', fileIds: [] as string[] },
  contract: { title: '', dealId: '', fileIds: [] as string[], text: '', read: null },
};
export interface Pin { id: string; fileId: string; note: string; link: string }
export interface Slide { id: string; title: string; text: string; fileId: string }
export interface Frame { id: string; text: string; sticker: string; done: boolean }
export interface SetItem { id: string; songId: string; title: string; minutes: number; note: string }
export interface ShootItem { id: string; projectId: string; minutes: number; place: string; outfit: string }
export interface Check { id: string; text: string; done: boolean }
export interface Mark { id: string; t: number; text: string }
export interface Cue { start: number; end: number; text: string }
export interface Cut { id: string; start: number; end: number; label: string; keep: boolean }
export interface Deliverable extends Check { due: string; projectId: string }
export interface Payment { id: string; label: string; amount: string; due: string; paidOn: string }
export interface Line { what: string; amount: string }
export const amount = (s: string | number) => Number(String(s).replace(/[^\d.]/g, '')) || 0;
