import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Access, Me } from '../shared/access.ts';

export type Ctx = { req: IncomingMessage; res: ServerResponse; q: URLSearchParams; p: string[]; body: any; me: Me };
/** The last part says who may use it: nobody signed in needed, admins, or people with that access. Left out, anyone signed in. */
export type Route = [method: string, path: RegExp, run: (c: Ctx) => unknown, need?: 'open' | 'admin' | Access];
