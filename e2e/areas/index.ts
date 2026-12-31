import * as safety from './safety.ts';
import * as posting from './posting.ts';
import * as deals from './deals.ts';
import * as billing from './billing.ts';
import * as singing from './singing.ts';
import * as stage from './stage.ts';
import * as learning from './learning.ts';
import * as fans from './fans.ts';
import * as everyday from './everyday.ts';
import * as celebrate from './celebrate.ts';
import * as newyear from './newyear.ts';

export const areas: Record<string, typeof safety> = { safety, posting, deals, billing, singing, stage, learning, fans, everyday, celebrate, newyear } as any;
