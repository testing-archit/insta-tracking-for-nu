// Planning a week in three steps, weekly targets, and time off.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { awayOn, daysIn, inBreak, mondayOf, planFor, shift, type Movable } from '../../shared/areas/everyday';
import { bestTimes, PARTS, usual, WEEK } from '../../shared/grow';
import { Head, useApp } from '../App';
import { useDiary } from '../plan';
import { useResults } from '../screens/Insights';
import { useOverview } from '../screens/Pulse';
import { create, fromIso, getItem, getPrefs, iso, long, save, savePrefs, today, useAll, useItem, usePrefs, when } from '../store';
import { Field, Sheet, Switch, toast } from '../ui';

const dm = (d: string) => fromIso(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), n0 = (n: number) => Math.round(n).toLocaleString('en-IN');
const weekOf = (m: string) => Array.from({ length: 7 }, (_, i) => shift(m, i));

// Targets
interface Aim { posts: number; stories: number; minutes: number }
const NAMES: [keyof Aim, string, string][] = [['posts', 'Posts', 'reels, photos and carousels'], ['stories', 'Stories', ''], ['minutes', 'Practice', 'minutes of singing']];
export function useAim(week: string) {
  const usualAim = usePrefs().aims, own = useItem('aimweek', `aim-${week}`), { posts, sample } = useResults(), o = useOverview().data, live = o?.stories ?? [], riyaz = useAll('riyaz'), inside = (d: string) => d >= week && d <= shift(week, 6);
  const stories = new Set([...live.filter((s) => inside(iso(new Date(s.at)))).map((s) => s.id), ...posts.filter((p) => p.format === 'Story' && inside(p.date)).map((p) => p.igMediaId || p.key)]).size;
  const did: Omit<Aim, 'stories'> & { stories?: number } = { posts: sample ? 0 : posts.filter((p) => p.format !== 'Story' && !p.sample && inside(p.date)).length, stories: stories || o?.connected ? stories : undefined, minutes: riyaz.filter((r) => inside(r.date)).reduce((n, r) => n + r.minutes, 0) };
  return { on: usualAim.on, aim: (own ?? usualAim) as Aim, own, did };
}
export function AimBars({ week }: { week: string }) {
  const { aim, did } = useAim(week), its = NAMES.filter(([k]) => aim[k] > 0);
  return its.length ? <ul className="ev-aims">{its.map(([k, name]) => { const d = did[k]; return <li key={k}><span>{name}</span>{d === undefined ? <small>Counted once Instagram is connected</small> : <b>{n0(d)}<small> of {n0(aim[k])}{k === 'minutes' && ' min'}</small></b>}<i>{d !== undefined && <u style={{ width: `${Math.min(100, (d / aim[k]) * 100)}%` }} />}</i></li>; })}</ul> : <p className="empty">Nothing set for this week, and that’s fine.</p>;
}
const whole = (v: string) => Math.min(5000, Number(v.replace(/\D/g, '')) || 0);
export function AimSheet({ week, onClose }: { week: string; onClose: () => void }) {
  const { aims } = usePrefs(), { aim, own } = useAim(week), [only, setOnly] = useState(!!own), now = only ? aim : aims;
  const set = (k: keyof Aim, v: string) => (only ? save('aimweek', `aim-${week}`, { ...pick(aim), week, [k]: whole(v) }) : savePrefs({ aims: { ...aims, [k]: whole(v) } }));
  return <Sheet label="Weekly targets" onClose={onClose}>
    <Switch label="Show targets" hint="A gentle marker, not a rule. Nothing counts streaks, and nobody gets told if a week falls short." on={aims.on} onChange={(on) => savePrefs({ aims: { ...aims, on } })} />
    {aims.on && <><div className="filters" role="group" aria-label="Which weeks"><button aria-pressed={!only} onClick={() => { setOnly(false); if (own) { save('aimweek', own.id, { deleted: true }); toast('Back to your usual week', () => save('aimweek', own.id, { deleted: false })); } }}>Every week</button><button aria-pressed={only} onClick={() => { setOnly(true); if (!own) save('aimweek', `aim-${week}`, { ...pick(aims), week, deleted: false }); }}>Only the week of {dm(week)}</button></div>
      {NAMES.map(([k, name, note]) => <Field key={k} label={note ? `${name} (${note})` : name} inputMode="numeric" value={now[k] ? String(now[k]) : ''} placeholder="None" onChange={(v) => set(k, v)} />)}
      <button className="btn" onClick={() => { const less = lighter(now); save('aimweek', `aim-${week}`, { ...less, week, deleted: false }); setOnly(true); toast('Lighter week set'); }}>Make this week lighter</button></>}
  </Sheet>;
}
const pick = (a: Aim): Aim => ({ posts: a.posts, stories: a.stories, minutes: a.minutes }), lighter = (a: Aim): Aim => ({ posts: Math.floor(a.posts / 2), stories: Math.floor(a.stories / 2), minutes: Math.floor(a.minutes / 2) });
export function HomeAims() {
  const week = mondayOf(today()), { on } = useAim(week), [open, setOpen] = useState(false);
  return <>{on && <section><div className="section-head"><h2>This week’s targets</h2><button className="btn small quiet" onClick={() => setOpen(true)}>Change</button></div><AimBars week={week} /></section>}{open && <AimSheet week={week} onClose={() => setOpen(false)} />}</>;
}

// Time off
export function AwayNote() {
  const { away } = usePrefs(), now = today(); if (!away.on || !away.from || (away.to || away.from) < now) return null;
  const on = awayOn(away, now);
  return <section className="notice"><p>{on ? `Time off until ${long(away.to || away.from)}.` : `Time off from ${long(away.from)}.`}<small>{on ? 'Reminders are quiet. Posts you already approved still go out.' : 'Reminders will go quiet then.'}</small></p><button className="btn" onClick={() => { savePrefs({ away: { ...away, on: false } }); toast(on ? 'Welcome back. Reminders are on again.' : 'Time off cancelled', () => savePrefs({ away })); }}>{on ? 'I’m back' : 'Cancel it'}</button></section>;
}
export function AwaySheet({ onClose }: { onClose: () => void }) {
  const { away } = usePrefs(), { go } = useApp(), now = today(), had = away.on && (away.to || away.from) >= now, [from, setFrom] = useState(had ? away.from : now), [to, setTo] = useState(had ? away.to : shift(now, 6)), [stay, setStay] = useState<string[]>([]);
  const good = !!from && !!to && to >= from, projects = useAll('project').filter((p) => !p.sample), found = inBreak(from, to, { projects, shootdays: useAll('shootday'), stories: useAll('storyplan'), collabs: useAll('collab'), todos: useAll('todo') });
  const diary = useDiary(), promised = good ? diary.filter((e) => e.type === 'work' && !e.sample && e.date >= from && e.date <= to) : [], gap = good ? daysIn(from, to) : 0, key = (m: Movable) => `${m.kind}-${m.id}-${m.field}`, moving = good ? found.move.filter((m) => !stay.includes(key(m))) : [];
  const start = () => {
    const before = getPrefs().away, old = moving.map((m) => ({ m, was: m.date }));
    for (const m of moving) save(m.kind, m.id, { [m.field]: shift(m.date, gap) } as any);
    savePrefs({ away: { on: true, from, to } }); onClose();
    toast(moving.length ? `Enjoy it. ${moving.length} ${moving.length === 1 ? 'thing' : 'things'} moved.` : 'Enjoy it. Reminders will be quiet.', () => { savePrefs({ away: before }); for (const { m, was } of old) if ((getItem(m.kind, m.id) as any)?.[m.field] === shift(was, gap)) save(m.kind, m.id, { [m.field]: was } as any); });
  };
  return <Sheet label="Time off" cancel onClose={onClose}><p className="lead">Reminders and nudges go quiet, and plans can move to after you’re back.</p>
    <div className="pair"><Field label="From" type="date" value={from} onChange={setFrom} /><Field label="Last day off" type="date" value={to} onChange={setTo} /></div>
    {!good ? <p className="error">The last day has to be on or after the first.</p> : <>
      {found.approved.length > 0 && <div className="notes"><p><strong>{found.approved.length === 1 ? 'One post is approved and will still go out' : `${found.approved.length} posts are approved and will still go out`}</strong> Nothing here cancels them. Open one if you’d rather it didn’t.</p><ul className="rows">{found.approved.map((p) => <li key={p.id}><button className="row" onClick={() => { onClose(); go(`content/review/${p.id}`); }}><span><strong>{p.title || 'Untitled'}</strong><small>{long(p.date)}{p.time && `, ${p.time}`}</small></span></button></li>)}</ul></div>}
      {found.move.length > 0 && <><h3>Move these by {gap} {gap === 1 ? 'day' : 'days'}</h3><ul className="ev-move">{found.move.map((m) => { const k = key(m), on = !stay.includes(k); return <li key={k}><label className="agree"><input type="checkbox" checked={on} onChange={() => setStay(on ? [...stay, k] : stay.filter((x) => x !== k))} /><span><strong>{m.title}</strong><small>{m.what}: {dm(m.date)}{on ? ` to ${dm(shift(m.date, gap))}` : ', stays'}</small></span></label></li>; })}</ul></>}
      {promised.length > 0 && <><h3>Promised to others</h3><ul className="points">{promised.map((e) => <li key={e.key}>{e.title}: {e.note.toLowerCase()} {when(e.date)}. This one isn’t moved, so tell them first.</li>)}</ul></>}
      {!found.move.length && !found.approved.length && !promised.length && <p className="empty">Nothing is planned for those days.</p>}
    </>}
    <button className="btn solid" disabled={!good || to < now} onClick={start}>{had ? 'Save time off' : 'Take the time off'}</button></Sheet>;
}

// Planning the week
export function PlanNudge() {
  const now = today(), day = fromIso(now).getDay(), week = planFor(now), plan = useItem('weekplan', `week-${week}`), { away, sunday } = usePrefs(), { go } = useApp();
  if (!sunday.on || ![0, 1, 6].includes(day) || plan?.done || awayOn(away, now)) return null;
  return <section className="notice"><p>Plan the week of {dm(week)}?<small>Look back, choose a few things, give them a day.</small></p><button className="btn solid" onClick={() => go('calendar/week')}>Plan it</button></section>;
}
const STEPS = ['Look back', 'Choose', 'Give it a day'];
export function PlanWeek({ tabs }: { tabs: ReactNode }) {
  const now = today(), [week, setWeek] = useState(planFor(now)), [step, setStep] = useState(0), [aiming, setAiming] = useState(false), id = `week-${week}`, plan = useItem('weekplan', id), { edit, go } = useApp(), r = useResults(), events = useDiary(), days = weekOf(week), last = shift(week, -7);
  const projects = useAll('project').filter((p) => !p.sample), ideas = useAll('idea').filter((i) => !i.sample && ['New', 'Exploring'].includes(i.status) && !i.projectId), todos = useAll('todo'), picked = plan?.picked ?? [], set = (p: object) => save('weekplan', id, { ...(plan ?? { picked: [], note: '', done: false }), week, ...p });
  const went = r.posts.filter((p) => !p.sample && p.format !== 'Story' && p.date >= last && p.date < week).sort((a, b) => (b.metrics.views ?? -1) - (a.metrics.views ?? -1)), mid = usual(r.posts, now), views = went.filter((p) => p.metrics.views !== undefined);
  const looseP = projects.filter((p) => p.date && p.date < now && !['Scheduled', 'Published'].includes(p.stage)), looseT = todos.filter((t) => t.date && t.date < now && !t.done), loose = looseP.length + looseT.length;
  const open = projects.filter((p) => !['Scheduled', 'Published'].includes(p.stage) && (picked.includes(p.id) || !p.date || p.date < now)).sort((a, b) => b.updatedAt - a.updatedAt), toggle = (x: string) => set({ picked: picked.includes(x) ? picked.filter((y) => y !== x) : [...picked, x] });
  const { on: aims, aim } = useAim(week), best = bestTimes(r.sample ? [] : r.posts, now), hint = [best.days[0] && WEEK[best.days[0].k], best.parts[0] && PARTS[best.parts[0].k][0].toLowerCase()].filter(Boolean).join(', ');
  const chosen = picked.map((x) => ({ id: x, project: projects.find((p) => p.id === x), idea: ideas.find((i) => i.id === x) })).filter((x) => x.project || x.idea), placed = chosen.filter((x) => x.project && days.includes(x.project.date)).length;
  // An idea becomes a project once it has a day, and takes the idea's place in the plan.
  const place = (x: (typeof chosen)[number], p: { date?: string; time?: string; shootDate?: string }) => {
    if (x.project) { save('project', x.id, { ...p, ...(x.project.stage === 'Idea' ? { stage: 'Planning' as const } : {}) }); return; }
    const i = x.idea!, pid = create('project', { title: i.title, brief: i.note, pillar: i.pillar, series: i.series, ideaId: i.id, fileIds: i.fileIds, stage: 'Planning', ...p });
    save('idea', i.id, { status: 'Project', projectId: pid }); set({ picked: picked.map((y) => (y === i.id ? pid : y)) });
  };
  // On a phone the week scrolls sideways, so start it at today.
  const strip = useRef<HTMLElement>(null);
  useEffect(() => { const now = strip.current?.querySelector<HTMLElement>('[aria-current]'); if (now) strip.current!.scrollLeft = now.offsetLeft - strip.current!.offsetLeft - 16; }, [step, week]);
  const other = week === mondayOf(now) ? shift(week, 7) : mondayOf(now);
  return <><Head action={<button className="btn" onClick={() => { setWeek(other); setStep(0); }}>{other > week ? 'Next week' : 'This week'} instead</button>}>{dm(week)} to {dm(shift(week, 6))}{plan?.done && ', planned'}</Head>{tabs}
    <ol className="ev-steps">{STEPS.map((s, i) => <li key={s}><button aria-current={step === i ? 'step' : undefined} onClick={() => setStep(i)}><b>{i + 1}</b>{s}</button></li>)}</ol>
    {step === 0 && <div className="cols even"><section><h2>The week before</h2>{went.length ? <><p className="big-number">{went.length} {went.length === 1 ? 'post' : 'posts'}{views.length > 0 && <small>, {n0(views.reduce((n, p) => n + p.metrics.views!, 0))} views so far</small>}</p><ul className="rows">{went.slice(0, 6).map((p) => <li key={p.key}><button className="row" onClick={() => (p.projectId ? edit('project', p.projectId) : go(`instagram/posts/${p.igMediaId}`))}>{p.igMediaId && <img src={`/api/instagram/thumb/${p.igMediaId}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.hidden = true; }} />}<span><strong>{p.title}</strong><small>{p.format}, {long(p.date)}</small></span><em>{p.metrics.views === undefined ? 'No views yet' : n0(p.metrics.views)}{mid && p.metrics.views !== undefined ? <small>{(p.metrics.views / mid).toFixed(1)} times your usual</small> : null}</em></button></li>)}</ul></> : <p className="empty">Nothing was posted. A quiet week is allowed.</p>}</section>
      <section><h2>Left over{loose > 0 && <small>{loose}</small>}</h2>{loose ? <ul className="ev-loose">{looseP.map((p) => <li key={p.id}><span><strong>{p.title || 'Untitled'}</strong><small>Was planned for {dm(p.date)}</small></span><div className="actions"><button className="btn small" aria-label={`Keep ${p.title}`} onClick={() => { const was = p.date; save('project', p.id, { date: '' }); if (!picked.includes(p.id)) toggle(p.id); toast('Kept for this plan', () => save('project', p.id, { date: was })); }}>Keep</button><button className="btn small quiet" aria-label={`Put ${p.title} aside`} onClick={() => { const was = p.date; save('project', p.id, { date: '' }); toast('Date taken off. It’s still in your projects.', () => save('project', p.id, { date: was })); }}>Not now</button></div></li>)}{looseT.map((t) => <li key={t.id}><span><strong>{t.title}</strong><small>On your list for {dm(t.date)}</small></span><div className="actions"><button className="btn small" aria-label={`Move ${t.title}`} onClick={() => { const was = t.date, to = week > now ? week : now; save('todo', t.id, { date: to }); toast(`Moved to ${when(to)}`, () => save('todo', t.id, { date: was })); }}>Move</button><button className="btn small quiet" aria-label={`${t.title} is done`} onClick={() => { save('todo', t.id, { done: true }); toast('Done', () => save('todo', t.id, { done: false })); }}>Done</button></div></li>)}</ul> : <p className="empty">Nothing is hanging over from before.</p>}</section></div>}
    {step === 1 && <><div className="cols even"><section><h2>Already started</h2>{open.length ? <ul className="ev-pick">{open.slice(0, 30).map((p) => <li key={p.id}><label className="agree"><input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} /><span><strong>{p.title || 'Untitled'}</strong><small>{[p.format, p.stage].join(', ')}</small></span></label></li>)}</ul> : <p className="empty">No projects without a day.</p>}</section>
      <section><h2>From your ideas</h2>{ideas.length ? <ul className="ev-pick">{[...ideas].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 30).map((i) => <li key={i.id}><label className="agree"><input type="checkbox" checked={picked.includes(i.id)} onChange={() => toggle(i.id)} /><span><strong>{i.title || 'Untitled'}</strong><small>{[i.pillar, i.mood].filter(Boolean).join(', ') || i.status}</small></span></label></li>)}</ul> : <p className="empty">No new ideas. Save one with the plus button.</p>}</section></div>
      <section className="ev-count"><p><b>{chosen.length}</b> chosen{aims && aim.posts > 0 && `. You’re aiming for ${aim.posts} ${aim.posts === 1 ? 'post' : 'posts'}`}. Fewer is fine.</p><button className="btn small" onClick={() => setAiming(true)}>{aims ? 'Change targets' : 'Set a target'}</button></section></>}
    {step === 2 && <><section className="ev-days" ref={strip}><ol>{days.map((d) => { const its = events.filter((e) => e.date === d && !e.sample && e.type !== 'posted'); return <li key={d} aria-current={d === now ? 'date' : undefined}><header><small>{fromIso(d).toLocaleDateString('en-IN', { weekday: 'short' })}</small><b>{fromIso(d).getDate()}</b></header>{its.slice(0, 4).map((e) => <button key={e.key} className={e.type} onClick={() => edit(e.open[0], e.open[1])}>{e.title}</button>)}{!its.length && <span>Free</span>}</li>; })}</ol>{hint && <p className="hint">Your best so far: {hint}. What you post matters more.</p>}</section>
      <section><h2>Give each one a day</h2>{chosen.length ? <ul className="ev-place">{chosen.map((x) => { const p = x.project, title = p?.title || x.idea?.title || 'Untitled'; return <li key={x.id}><strong>{title}</strong><div className="chips-days" role="group" aria-label={`Post day for ${title}`}>{days.map((d) => <button key={d} type="button" aria-pressed={p?.date === d} aria-label={long(d)} disabled={d < now} onClick={() => place(x, { date: p?.date === d ? '' : d })}>{fromIso(d).toLocaleDateString('en-IN', { weekday: 'short' })}</button>)}</div>
        <div className="pair"><Field label={`Time for ${title}`} type="time" value={p?.time ?? ''} onChange={(time) => place(x, { time })} /><Field label={`Filming day for ${title}`} type="date" value={p?.shootDate ?? ''} onChange={(shootDate) => place(x, { shootDate })} /></div></li>; })}</ul> : <p className="empty">Nothing chosen yet. Go back a step and pick one or two.</p>}
        <Field label="Anything to keep in mind?" value={plan?.note ?? ''} rows={2} onChange={(note) => set({ note })} placeholder="Family wedding on Thursday, voice needs rest" /></section></>}
    <div className="ev-next">{step > 0 && <button className="btn" onClick={() => { setStep(step - 1); scrollTo(0, 0); }}>Back</button>}{step < 2 ? <button className="btn solid" onClick={() => { setStep(step + 1); scrollTo(0, 0); }}>Next: {STEPS[step + 1].toLowerCase()}</button> : <button className="btn solid" onClick={() => { set({ done: true }); toast(`Planned. ${placed} ${placed === 1 ? 'thing has' : 'things have'} a day.`); go('calendar/calendar'); }}>Finish the plan</button>}</div>
    {aiming && <AimSheet week={week} onClose={() => setAiming(false)} />}</>;
}
