import type { Access } from '../access.ts';
import * as safety from './safety.ts';
import * as posting from './posting.ts';
import * as deals from './deals.ts';
import * as billing from './billing.ts';
import * as singing from './singing.ts';
import * as stage from './stage.ts';
import * as learning from './learning.ts';
import * as fans from './fans.ts';
import * as everyday from './everyday.ts';

export const blanks = { ...safety.blank, ...posting.blank, ...deals.blank, ...billing.blank, ...singing.blank, ...stage.blank, ...learning.blank, ...fans.blank, ...everyday.blank };
export const extra = {
  idea: { ...safety.extra.idea, ...posting.extra.idea, ...deals.extra.idea, ...billing.extra.idea, ...singing.extra.idea, ...stage.extra.idea, ...learning.extra.idea, ...fans.extra.idea, ...everyday.extra.idea },
  project: { ...safety.extra.project, ...posting.extra.project, ...deals.extra.project, ...billing.extra.project, ...singing.extra.project, ...stage.extra.project, ...learning.extra.project, ...fans.extra.project, ...everyday.extra.project },
  song: { ...safety.extra.song, ...posting.extra.song, ...deals.extra.song, ...billing.extra.song, ...singing.extra.song, ...stage.extra.song, ...learning.extra.song, ...fans.extra.song, ...everyday.extra.song },
  take: { ...safety.extra.take, ...posting.extra.take, ...deals.extra.take, ...billing.extra.take, ...singing.extra.take, ...stage.extra.take, ...learning.extra.take, ...fans.extra.take, ...everyday.extra.take },
  deal: { ...safety.extra.deal, ...posting.extra.deal, ...deals.extra.deal, ...billing.extra.deal, ...singing.extra.deal, ...stage.extra.deal, ...learning.extra.deal, ...fans.extra.deal, ...everyday.extra.deal },
  invoice: { ...safety.extra.invoice, ...posting.extra.invoice, ...deals.extra.invoice, ...billing.extra.invoice, ...singing.extra.invoice, ...stage.extra.invoice, ...learning.extra.invoice, ...fans.extra.invoice, ...everyday.extra.invoice },
  metric: { ...safety.extra.metric, ...posting.extra.metric, ...deals.extra.metric, ...billing.extra.metric, ...singing.extra.metric, ...stage.extra.metric, ...learning.extra.metric, ...fans.extra.metric, ...everyday.extra.metric },
  posttag: { ...safety.extra.posttag, ...posting.extra.posttag, ...deals.extra.posttag, ...billing.extra.posttag, ...singing.extra.posttag, ...stage.extra.posttag, ...learning.extra.posttag, ...fans.extra.posttag, ...everyday.extra.posttag },
  experiment: { ...safety.extra.experiment, ...posting.extra.experiment, ...deals.extra.experiment, ...billing.extra.experiment, ...singing.extra.experiment, ...stage.extra.experiment, ...learning.extra.experiment, ...fans.extra.experiment, ...everyday.extra.experiment },
  todo: { ...safety.extra.todo, ...posting.extra.todo, ...deals.extra.todo, ...billing.extra.todo, ...singing.extra.todo, ...stage.extra.todo, ...learning.extra.todo, ...fans.extra.todo, ...everyday.extra.todo },
  setlist: { ...safety.extra.setlist, ...posting.extra.setlist, ...deals.extra.setlist, ...billing.extra.setlist, ...singing.extra.setlist, ...stage.extra.setlist, ...learning.extra.setlist, ...fans.extra.setlist, ...everyday.extra.setlist },
  original: { ...safety.extra.original, ...posting.extra.original, ...deals.extra.original, ...billing.extra.original, ...singing.extra.original, ...stage.extra.original, ...learning.extra.original, ...fans.extra.original, ...everyday.extra.original },
  goal: { ...safety.extra.goal, ...posting.extra.goal, ...deals.extra.goal, ...billing.extra.goal, ...singing.extra.goal, ...stage.extra.goal, ...learning.extra.goal, ...fans.extra.goal, ...everyday.extra.goal },
  money: { ...safety.extra.money, ...posting.extra.money, ...deals.extra.money, ...billing.extra.money, ...singing.extra.money, ...stage.extra.money, ...learning.extra.money, ...fans.extra.money, ...everyday.extra.money },
  contract: { ...safety.extra.contract, ...posting.extra.contract, ...deals.extra.contract, ...billing.extra.contract, ...singing.extra.contract, ...stage.extra.contract, ...learning.extra.contract, ...fans.extra.contract, ...everyday.extra.contract },
  collab: { ...safety.extra.collab, ...posting.extra.collab, ...deals.extra.collab, ...billing.extra.collab, ...singing.extra.collab, ...stage.extra.collab, ...learning.extra.collab, ...fans.extra.collab, ...everyday.extra.collab },
  shootday: { ...safety.extra.shootday, ...posting.extra.shootday, ...deals.extra.shootday, ...billing.extra.shootday, ...singing.extra.shootday, ...stage.extra.shootday, ...learning.extra.shootday, ...fans.extra.shootday, ...everyday.extra.shootday },
  riyaz: { ...safety.extra.riyaz, ...posting.extra.riyaz, ...deals.extra.riyaz, ...billing.extra.riyaz, ...singing.extra.riyaz, ...stage.extra.riyaz, ...learning.extra.riyaz, ...fans.extra.riyaz, ...everyday.extra.riyaz },
  kit: { ...safety.extra.kit, ...posting.extra.kit, ...deals.extra.kit, ...billing.extra.kit, ...singing.extra.kit, ...stage.extra.kit, ...learning.extra.kit, ...fans.extra.kit, ...everyday.extra.kit },
  prefs: { ...safety.extra.prefs, ...posting.extra.prefs, ...deals.extra.prefs, ...billing.extra.prefs, ...singing.extra.prefs, ...stage.extra.prefs, ...learning.extra.prefs, ...fans.extra.prefs, ...everyday.extra.prefs },
};
export const behind = (a: Access) => [safety, posting, deals, billing, singing, stage, learning, fans, everyday].flatMap((x) => x.behind[a] ?? []);
