import * as safety from './safety.ts';
import * as posting from './posting.ts';
import * as deals from './deals.ts';
import * as billing from './billing.ts';
import * as singing from './singing.ts';
import * as stage from './stage.ts';
import * as learning from './learning.ts';
import * as fans from './fans.ts';
import * as everyday from './everyday.ts';
import * as newyear from './newyear.ts';
import { plain } from '../config.ts';

const areas = { safety, posting, deals, billing, singing, stage, learning, fans, everyday, newyear };
export const routes = Object.values(areas).flatMap((a) => a.routes);
/** One area failing must not stop the others. */
const each = (what: 'often' | 'nightly' | 'wipe') => { for (const [name, a] of Object.entries(areas)) try { void Promise.resolve((a[what] as () => unknown)()).catch((e) => console.error(`${name}:`, plain(e))); } catch (e) { console.error(`${name}:`, plain(e)); } };
export const often = () => each('often'), nightly = () => each('nightly'), wipe = () => each('wipe');
export const copies = () => Object.assign({}, ...Object.values(areas).map((a) => a.copies())) as Record<string, unknown>;
