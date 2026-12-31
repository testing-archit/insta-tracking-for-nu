// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';
import { median } from '../results.ts';

/** Who a new reel is shown to first. By hand means she shares it with everyone from the Instagram app. */
export const TRIALS = ['Off', 'By hand', 'Automatic'] as const;
export interface Tagged { id: string; fileId: string; name: string; x: number; y: number }
export interface Alt { fileId: string; text: string }

/** What a new record of each new kind starts with. */
export const blank = {
  tagset: { title: '', tags: '' },
};
/** Starting values for the fields added to kinds that already existed. The same names as in posting.schema.ts. */
export const extra = {
  idea: {},
  project: { trial: 'Off', invites: [] as string[], placeId: '', placeName: '', tagged: [] as Tagged[], alts: [] as Alt[], audioName: '', aiMade: false, firstComment: '', coverAt: -1, spare: false, adOnScreen: '', adSeconds: '' },
  song: {},
  take: {},
  deal: {},
  invoice: {},
  metric: {},
  posttag: {},
  experiment: {},
  todo: {},
  setlist: {},
  original: {},
  goal: {},
  money: {},
  contract: {},
  collab: {},
  shootday: {},
  riyaz: {},
  kit: {},
  prefs: {},
};
/** New kinds only some people may see. */
export const behind: Partial<Record<Access, string[]>> = {};

export const CAROUSEL_MAX = 20, INVITES_MAX = 3, TAGS_MAX = 20, ALT_MAX = 1000;
/** Roughly what shows before "more". Instagram gives no figure, and it changes with the phone and the format. */
export const FOLD = 125;
export const handle = (x: string) => x.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?].*$/, '').toLowerCase();
export const isHandle = (x: string) => /^[a-z0-9_.]{1,30}$/.test(x);
export const tagsIn = (text: string) => [...new Set((text.match(/#[\p{L}\p{N}\p{M}_]+/gu) ?? []).map((x) => x.toLowerCase()))];

/** The parts of a project that travel with a post. */
export interface Extras { format: string; finalIds: string[]; coverId: string; trial: string; invites: string[]; placeId: string; placeName: string; tagged: Tagged[]; alts: Alt[]; audioName: string; aiMade: boolean; firstComment: string; coverAt: number }
export interface Options { trial?: string; invites?: string[]; place?: { id: string; name: string }; tags?: Omit<Tagged, 'id'>[]; alts?: Alt[]; audio?: string; ai?: true; comment?: string; frame?: number }
/** Only what this format can carry, and only what she set. Empty when nothing extra was chosen, so older approvals still match. */
export function optionsOf(p: Extras): Options {
  const o: Options = {}, reel = p.format === 'Reel', story = p.format === 'Story', still = p.format === 'Photo' || p.format === 'Carousel';
  const invites = (p.invites ?? []).map(handle).filter(Boolean), tags = (p.tagged ?? []).filter((t) => handle(t.name) && p.finalIds.includes(t.fileId)).map((t) => ({ fileId: t.fileId, name: handle(t.name), x: t.x, y: t.y })), alts = (p.alts ?? []).filter((a) => a.text.trim() && p.finalIds.includes(a.fileId)).map((a) => ({ fileId: a.fileId, text: a.text.trim() }));
  if (reel && p.trial !== 'Off') o.trial = p.trial;
  if (!story && invites.length) o.invites = invites;
  if (!story && p.placeId.trim()) o.place = { id: p.placeId.trim(), name: p.placeName.trim() };
  if (tags.length) o.tags = tags;
  if (still && alts.length) o.alts = alts;
  if (reel && p.audioName.trim()) o.audio = p.audioName.trim();
  if (!story && p.aiMade) o.ai = true;
  if (!story && p.firstComment.trim()) o.comment = p.firstComment.trim();
  if (reel && !p.coverId && p.coverAt >= 0) o.frame = Math.round(p.coverAt * 1000);
  return o;
}
const people = (n: string[]) => n.map((x) => `@${x}`).join(', ');
/** Each extra as [name, what it is set to], for the last look before approving and for the log. */
export function saysOf(o: Options): [string, string][] {
  const out: [string, string][] = [];
  if (o.trial) out.push(['Trial reel', o.trial === 'Automatic' ? 'Shown to people who don’t follow you first. Instagram shares it with everyone if it does well.' : 'Shown to people who don’t follow you first. You share it with everyone from the Instagram app.']);
  if (o.invites) out.push(['Collaborators', people(o.invites)]);
  if (o.tags) out.push(['Tagged', people([...new Set(o.tags.map((t) => t.name))])]);
  if (o.place) out.push(['Location', o.place.name || `Page ${o.place.id}`]);
  if (o.audio) out.push(['Audio name', o.audio]);
  if (o.ai) out.push(['AI label', 'On']);
  if (o.alts) out.push(['Alt text', o.alts.length === 1 ? o.alts[0].text : `On ${o.alts.length} pictures`]);
  if (o.frame !== undefined) out.push(['Cover', `The frame at ${(o.frame / 1000).toFixed(1)} seconds`]);
  if (o.comment) out.push(['First comment', o.comment]);
  return out;
}
export function optionProblems(o: Options): string[] {
  const out: string[] = [];
  if ((o.invites?.length ?? 0) > INVITES_MAX) out.push(`Instagram allows ${INVITES_MAX} collaborators.`);
  for (const x of [...(o.invites ?? []), ...(o.tags ?? []).map((t) => t.name)]) if (!isHandle(x)) out.push(`“${x}” doesn’t look like an Instagram name.`);
  if (new Set(o.invites).size !== (o.invites?.length ?? 0)) out.push('The same collaborator is there twice.');
  if ((o.tags?.length ?? 0) > TAGS_MAX) out.push(`Tag up to ${TAGS_MAX} people.`);
  if (o.place && !/^\d+$/.test(o.place.id)) out.push('The location needs the number of a Facebook Page that has an address. Search for the place, or clear it.');
  if (o.alts?.some((a) => a.text.length > ALT_MAX)) out.push(`Alt text can be up to ${ALT_MAX.toLocaleString('en-IN')} characters.`);
  if ((o.comment?.length ?? 0) > 2200) out.push('The first comment is over 2,200 characters.');
  return [...new Set(out)];
}

// The ad label. A guide to India's ASCI rules, taken from secondary sources, so it warns and never blocks.
const LABEL = /(^|[^\p{L}\p{N}_])#?(paid partnership|paidpartnership|advertisement|ad|sponsored|collaboration|partnership|employee|free ?gift|affiliate)(?![\p{L}\p{N}_])/iu, WEAK = /(^|[^\p{L}\p{N}_])(#?(collab|spon|sp|gifted|pr|ambassador)|thanks to|thank you to|in association with)(?![\p{L}\p{N}_])/iu;
export interface Finding { ok: boolean; text: string }
/** How long a label should stay on screen, or null when it should stay for the whole part about the brand. */
export const labelSeconds = (length: number) => (length <= 15 ? 3 : length < 120 ? Math.ceil(length / 3) : null);
export function adCheck(p: { caption: string; format: string; adOnScreen: string; adSeconds: string }, length: number | null): Finding[] {
  const out: Finding[] = [], say = (ok: boolean, text: string) => out.push({ ok, text });
  if (p.format !== 'Story') {
    const m = LABEL.exec(p.caption), at = m ? m.index + m[1].length : -1, word = m?.[0].slice(m[1].length) ?? '';
    if (!m) { const w = WEAK.exec(p.caption); say(false, w ? `This is brand work and the caption only says “${w[0].slice(w[1].length)}”. Use a plain label such as “Ad” or “Sponsored”.` : 'This is brand work and the caption doesn’t say so.'); }
    else {
      const before = p.caption.slice(0, at), hidden = at > FOLD || before.split('\n').length > 2, pile = word.startsWith('#') && tagsIn(before).length >= 3;
      say(true, `The caption says “${word}”.`);
      say(!hidden, hidden ? `“${word}” sits below “more”, where most people won’t see it. Move it to the start.` : 'The label shows before “more”.');
      if (pile) say(false, `“${word}” is lost among other hashtags. Put it first.`);
    }
  }
  if (length !== null || p.format === 'Story') {
    const words = p.adOnScreen.trim(), secs = parseFloat(p.adSeconds), need = length === null ? 0 : labelSeconds(length);
    if (!words) say(false, 'Nothing noted for the label on the picture itself. Add the words you put on screen.');
    else if (!LABEL.test(words)) say(false, `“${words}” on screen isn’t a plain label. “Ad” or “Sponsored” is clearer.`);
    else say(true, `On screen: “${words}”.`);
    if (words && length !== null) {
      if (need === null) say(false, 'For a video of two minutes or more, keep the label up for the whole part about the brand.');
      else if (!Number.isFinite(secs)) say(false, `Note how long the label stays up. For this length, at least ${need} seconds.`);
      else say(secs >= need, secs >= need ? `It stays up ${secs} seconds; ${need} is the guide.` : `The label is up for ${secs} seconds. For this length, at least ${need}.`);
    }
  }
  return out;
}

/** How posts that carried every hashtag in a set did, against her middle post. */
export function setResults(tags: string, posts: { caption: string; type: string; metrics: { views?: number } }[]) {
  const want = tagsIn(tags), seen = posts.filter((p) => p.type !== 'Story' && typeof p.metrics.views === 'number'), used = want.length ? posts.filter((p) => { const has = tagsIn(p.caption); return want.every((t) => has.includes(t)); }) : [], views = used.filter((p) => typeof p.metrics.views === 'number').map((p) => p.metrics.views!);
  return { used: used.length, counted: views.length, views: views.length ? median(views) : null, usual: seen.length ? median(seen.map((p) => p.metrics.views!)) : null };
}

interface Slot extends Pick<Extras, 'finalIds'> { id: string; date: string; time: string; stage: string; spare: boolean; caption: string; format: string; sample?: boolean; updatedAt: number }
const waiting = (p: Slot) => !['Scheduled', 'Published'].includes(p.stage) && !p.sample;
/** Posts due in the next three days with nothing finished, and finished ones with no day that could go instead. */
export function rescues<P extends Slot>(projects: P[], today: string, days = 3) {
  const end = new Date(Date.parse(`${today}T12:00:00Z`) + (days - 1) * 864e5).toISOString().slice(0, 10);
  return { risky: projects.filter((p) => waiting(p) && p.date >= today && p.date <= end && !p.finalIds.length).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    spares: projects.filter((p) => waiting(p) && !p.date && p.finalIds.length > 0 && (p.spare || p.stage === 'Ready for review')).sort((a, b) => Number(b.spare) - Number(a.spare) || Number(!!b.caption) - Number(!!a.caption) || b.updatedAt - a.updatedAt) };
}
