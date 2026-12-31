// The everyday tools: adding from anywhere, arranging Home, the number on the icon, and how this device looks.
import { useEffect, useState, type ReactNode } from 'react';
import { can } from '../../shared/access';
import { arrange, HOME, type Part } from '../../shared/areas/everyday';
import { useApp } from '../App';
import { useGet } from '../api';
import { Icon } from '../icons';
import { create, save, savePrefs, today, useItem, useMe, usePrefs } from '../store';
import { Choice, Field, Recorder, Select, Sheet, Switch, toast } from '../ui';
import { applyLook, LOOKS, setLook, useLook, type Look } from './everyday-look';
import { Search } from './everyday-search';
import { NewTask } from './everyday-tasks';

/** Pages anyone can open without signing in, by address. */
export const open: Record<string, () => ReactNode> = {};

const Glass = () => <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M13 13l4 4M14.500 8.800a5.700 5.700 0 1 1-11.400 0 5.700 5.700 0 0 1 11.400 0Z" /></svg>;
const Plus = () => <svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>;
const ask = (what: 'search' | 'add') => dispatchEvent(new CustomEvent('avni-open', { detail: what }));
/** The search button beside each page’s title. */
export const SearchButton = () => <button className="btn quiet ev-find" aria-label="Search everything" onClick={() => ask('search')}><Glass /></button>;
export const SideTools = () => <div className="ev-side"><button aria-label="Search everything" onClick={() => ask('search')}><Glass /><span>Search</span><kbd>{/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'}</kbd></button><button onClick={() => ask('add')}><Plus /><span>Add something</span></button></div>;

function QuickAdd({ onClose, find }: { onClose: () => void; find: () => void }) {
  const { make } = useApp(), me = useMe(), money = can(me, 'money'), [at, setAt] = useState<'' | 'list' | 'cost' | 'task'>(''), [text, setText] = useState(''), [cost, setCost] = useState(''), [date, setDate] = useState('');
  const then = (f: () => void) => () => { onClose(); f(); };
  if (at === 'task') return <NewTask onClose={onClose} />;
  if (at === 'list') return <Sheet label="Add to my list" cancel onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; create('todo', { title: text.trim(), date }); toast('Added to your list'); onClose(); }}><Field label="What is it?" value={text} onChange={setText} autoFocus /><Field label="Day" type="date" value={date} onChange={setDate} /><button className="btn solid" disabled={!text.trim()}>Add it</button></form></Sheet>;
  if (at === 'cost') return <Sheet label="Add an expense" cancel onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (!cost.trim()) return; create('money', { type: 'Expense', what: text.trim(), amount: cost.trim(), date: today() }); toast('Expense saved'); onClose(); }}><Field label="What was it?" value={text} onChange={setText} autoFocus /><Field label="Rupees" inputMode="numeric" value={cost} onChange={setCost} /><button className="btn solid" disabled={!cost.trim()}>Save it</button></form></Sheet>;
  const its: [string, Parameters<typeof Icon>[0]['name'], () => void, boolean?][] = [['Idea', 'idea', then(() => make('idea'))], ['Post', 'content', then(() => make('project', { stage: 'Planning' }))], ['On my list', 'yes', () => setAt('list')], ['Song', 'music', then(() => make('song'))], ['Task for someone', 'team', () => setAt('task')], ['Brand deal', 'brands', then(() => make('deal')), money], ['Expense', 'rupee', () => setAt('cost'), money]];
  return <Sheet label="Add something" cancel onClose={onClose}><ul className="ev-add">{its.filter((x) => x[3] !== false).map(([name, icon, act]) => <li key={name}><button onClick={act}><Icon name={icon} /><span>{name}</span></button></li>)}</ul>
    <div className="ev-voice"><Recorder label="Say it instead" onDone={(f) => { create('idea', { title: f.name.replace(/\.\w+$/, ''), fileIds: [f.id] }); toast('Voice note saved to your ideas. It will be written out in a moment.'); onClose(); }} /><button className="btn" onClick={() => { onClose(); find(); }}>Search instead</button></div></Sheet>;
}
/** Sits around every page: the plus button on phones, both dialogs, the shortcut, the theme and the icon’s number. */
export function Everywhere() {
  const [show, setShow] = useState<'' | 'search' | 'add'>(''), prefs = usePrefs(), { data } = useGet<{ total: number }>('/api/waiting', () => 120_000);
  useEffect(() => {
    applyLook(); // only here, so the pages brands open stay light
    const keys = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && (!document.querySelector('dialog[open]') || document.querySelector('.ev-search'))) { e.preventDefault(); setShow((s) => (s === 'search' ? '' : 'search')); } };
    const asked = (e: Event) => setShow((e as CustomEvent).detail);
    addEventListener('keydown', keys); addEventListener('avni-open', asked); return () => { removeEventListener('keydown', keys); removeEventListener('avni-open', asked); };
  }, []);
  // Phones only show the number once notifications are allowed, so it never asks by itself.
  useEffect(() => { const n = navigator as any; if (!n.setAppBadge || !('Notification' in window) || Notification.permission !== 'granted') return; if (prefs.badge && data?.total) void n.setAppBadge(data.total).catch(() => {}); else if (data || !prefs.badge) void n.clearAppBadge().catch(() => {}); }, [data, prefs.badge]);
  const close = () => setShow('');
  return <><button className="ev-plus noprint" aria-label="Add something" onClick={() => setShow('add')}><Plus /></button>{show === 'search' && <Search onClose={close} />}{show === 'add' && <QuickAdd onClose={close} find={() => setShow('search')} />}</>;
}

export function LookChoice() {
  const look = useLook();
  return <section><h2>Light or dark</h2><Choice hideLabel label="Look" value={look} options={LOOKS} onChange={(v) => setLook(v as Look)} /><p className="hint">For this device only. Automatic follows your phone. Your media kit, invoices and anything you print stay light.</p></section>;
}

const hours = Array.from({ length: 24 }, (_, h): [string, string] => [String(h), h === 0 ? '12 midnight' : h === 12 ? '12 noon' : `${h % 12} ${h < 12 ? 'am' : 'pm'}`]);
/** Quiet hours and the smaller reminder switches. */
export function QuietHours() {
  const { quiet, sunday, badge } = usePrefs(), set = (p: Partial<typeof quiet>) => savePrefs({ quiet: { ...quiet, ...p } });
  return <><Switch label="On Sunday, a nudge to plan the week" on={sunday.on} onChange={(on) => savePrefs({ sunday: { ...sunday, on } })} />{sunday.on && <Select label="Sunday at" value={String(sunday.hour)} onChange={(h) => savePrefs({ sunday: { ...sunday, hour: Number(h) } })} options={hours.slice(8, 22)} />}
    <Switch label="Number on the app icon" hint="Comments from the last week, posts to approve and tasks for you. Shows once notifications are allowed" on={badge} onChange={(on) => savePrefs({ badge: on })} />
    <Switch label="Quiet hours" hint="Nothing buzzes. What still matters comes when they end" on={quiet.on} onChange={(on) => set({ on })} />{quiet.on && <><div className="pair"><Select label="Quiet from" value={String(quiet.from)} onChange={(h) => set({ from: Number(h) })} options={hours} /><Select label="Until" value={String(quiet.to)} onChange={(h) => set({ to: Number(h) })} options={hours} /></div>{quiet.from === quiet.to && <p className="hint">Both times are the same, so there are no quiet hours.</p>}</>}</>;
}

// Home, the way this person likes it
export function useHomeView() { const me = useMe(), v = useItem('homeview', `home-${me?.id ?? ''}`); return { order: arrange(v?.order ?? []), hidden: (v?.hidden ?? []) as string[], id: `home-${me?.id ?? ''}` }; }
export function ArrangeHome() {
  const [open, setOpen] = useState(false), v = useHomeView(), put = (p: { order?: string[]; hidden?: string[] }) => save('homeview', v.id, { order: v.order, hidden: v.hidden, ...p });
  const move = (i: number, by: number) => { const n: Part[] = [...v.order], [x] = n.splice(i, 1); n.splice(i + by, 0, x); put({ order: n }); };
  return <><p className="ev-arrange"><button className="btn small quiet" onClick={() => setOpen(true)}>Arrange Home</button></p>{open && <Sheet label="Arrange Home" onClose={() => setOpen(false)} foot={<button className="btn quiet" onClick={() => put({ order: [], hidden: [] })}>Back to the usual</button>}><p className="lead">Only you see it this way. A part with nothing to show stays out of sight.</p>
    <ul className="ev-parts">{v.order.map((k, i) => { const name = HOME.find((h) => h[0] === k)![1], on = !v.hidden.includes(k); return <li key={k}><label className="agree"><input type="checkbox" checked={on} onChange={() => put({ hidden: on ? [...v.hidden, k] : v.hidden.filter((x) => x !== k) })} /><span>{name}</span></label><div className="actions"><button className="btn small quiet" disabled={!i} aria-label={`Move up: ${name}`} onClick={() => move(i, -1)}>Up</button><button className="btn small quiet" disabled={i === v.order.length - 1} aria-label={`Move down: ${name}`} onClick={() => move(i, 1)}>Down</button></div></li>; })}</ul></Sheet>}</>;
}
/** Puts the parts in her order. Wide ones take a row; the ones between them share two columns, and on a phone everything follows one line. */
export function Laid({ parts }: { parts: Partial<Record<Part, ReactNode>> }) {
  const v = useHomeView(), out: ReactNode[] = []; let left: ReactNode[] = [], right: ReactNode[] = [], n = 0;
  const flush = () => { if (!left.length && !right.length) return; out.push(<div key={`d${out.length}`} className={`dash ev-dash${!left.length || !right.length ? ' one' : ''}`}>{left.length > 0 && <div className="work">{left}</div>}{right.length > 0 && <div className="side">{right}</div>}</div>); left = []; right = []; };
  for (const k of v.order) { const it = parts[k]; if (!it || v.hidden.includes(k)) continue; const where = HOME.find((h) => h[0] === k)![2]; if (where === 'wide') { flush(); out.push(<div key={k} className="ev-wide">{it}</div>); } else (where === 'left' ? left : right).push(<div key={k} className="ev-part" style={{ order: n++ }}>{it}</div>); }
  flush();
  return <>{out}</>;
}
