import { behind } from './areas/index.ts';
import type { Kind } from './schema.ts';

/** What an admin can switch on for a team member. Everything else in the studio is open to the whole team. */
export const ACCESS = {
  post: ['Posting', 'Approve posts, so they go out on Instagram'],
  inbox: ['Comments and messages', 'Read and answer comments, mentions and private messages'],
  money: ['Brands and money', 'Brand deals, invoices, contracts, rates and the media kit'],
  agents: ['Agents', 'Agents, reports and Ask. They draw on everything, brand deals and comments included'],
} as const;
export type Access = keyof typeof ACCESS;
export const isAccess = (x: unknown): x is Access => typeof x === 'string' && Object.hasOwn(ACCESS, x);
export type Role = 'admin' | 'member';
export interface Me { id: string; name: string; email: string; role: Role; access: Access[]; owner: boolean }
export const can = (m: Pick<Me, 'role' | 'access'> | null | undefined, a: Access | 'admin') => !!m && (m.role === 'admin' || (a !== 'admin' && m.access.includes(a)));

const BEHIND: Partial<Record<Access, Kind[]>> = { money: ['deal', 'invoice', 'money', 'contract', 'kit'], agents: ['suggestion', 'report', 'chat'] };
/** Records that never leave the server for this person. */
export const hiddenKinds = (m: Pick<Me, 'role' | 'access'>): Kind[] => (Object.keys(BEHIND) as Access[]).flatMap((a) => (can(m, a) ? [] : BEHIND[a]!)).concat((Object.keys(ACCESS) as Access[]).flatMap((a) => (can(m, a) ? [] : (behind(a) as Kind[]))));
