// Local-first: every change is saved on this device at once and sent to the server when there is a connection.
import { useMemo, useSyncExternalStore } from 'react';
import { blank, fill } from '../shared/constants';
import { extra } from '../shared/areas/index';
import { can, hiddenKinds, type Access, type Me } from '../shared/access';
import type { Item, Kind } from '../shared/schema';

export type { Item, Kind };
export type Project = Item<'project'>; export type Idea = Item<'idea'>; export type Concept = Item<'concept'>; export type Song = Item<'song'>; export type Take = Item<'take'>; export type Deal = Item<'deal'>;
export type Invoice = Item<'invoice'>; export type Experiment = Item<'experiment'>; export type Todo = Item<'todo'>; export type Riyaz = Item<'riyaz'>; export type Kit = Item<'kit'>; export type Prefs = Item<'prefs'>; export type Memo = Item<'memo'>; export type Voice = Item<'voice'>;
type Any = { id: string; kind: Kind; updatedAt: number; deleted?: boolean; sample?: boolean } & Record<string, any>;

interface State { items: Record<string, Any>; dirty: string[]; seq: number; letter: string; me: Me | null }
const KEY = 'avni-data';
const EMPTY: State = { items: {}, dirty: [], seq: 0, letter: '', me: null };
let state: State = (() => { try { const s: State = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; return { ...s, items: Object.fromEntries(Object.entries(s.items).map(([id, x]) => [id, fill(x)])) }; } catch { return EMPTY; } })();
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const tell = () => subs.forEach((f) => f());
function set(next: Partial<State>) {
  state = { ...state, ...next };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full: the server copy still updates */ }
  tell();
}
export const newId = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
export const getItem = <K extends Kind>(kind: K, id: string): Item<K> | undefined => { const it = state.items[id]; return it && !it.deleted && it.kind === kind ? (it as unknown as Item<K>) : undefined; };
export const list = <K extends Kind>(kind: K): Item<K>[] => Object.values(state.items).filter((i) => i.kind === kind && !i.deleted) as unknown as Item<K>[];

let timer: ReturnType<typeof setTimeout> | undefined;
export function save<K extends Kind>(kind: K, id: string, patch: Partial<Item<K>>) {
  const prev = state.items[id];
  const next = { ...(blank as any)[kind], ...prev, ...patch, id, kind, updatedAt: Math.max(Date.now(), (prev?.updatedAt ?? 0) + 1) } as Any;
  set({ items: { ...state.items, [id]: next }, dirty: state.dirty.includes(id) ? state.dirty : [...state.dirty, id] });
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), 700);
}
export function create<K extends keyof typeof blank>(kind: K, fields: Partial<Item<K>> = {}): string {
  const id = newId();
  if (['idea', 'project', 'song', 'deal'].includes(kind) && getPrefs().samples === 'on' && !(fields as any).sample) clearSamples();
  save(kind, id, fields);
  return id;
}
export const remove = (id: string) => { const it = state.items[id]; if (it) save(it.kind, id, { deleted: true }); };
export const restore = (id: string) => { const it = state.items[id]; if (it) save(it.kind, id, { deleted: false }); };

export type Status = 'ok' | 'offline' | 'signedout';
let status: Status = 'ok', synced = false, refused: string[] = [];
const setStatus = (s: Status) => { if (s !== status) { status = s; tell(); } };
let running: Promise<void> | null = null;
export function sync(): Promise<void> { return (running ??= send().finally(() => { running = null; })); }
/** Resolves once the server has everything typed so far. */
export async function flush() { clearTimeout(timer); for (let i = 0; i < 4; i++) { await sync(); if (!state.dirty.length) return; } if (state.dirty.length) throw new Error('No connection. Check your internet and try again.'); }
async function send() {
  const sent = new Map(state.dirty.map((id) => [id, state.items[id].updatedAt]));
  try {
    const res = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ since: state.seq, changes: [...sent.keys()].map((id) => state.items[id]) }) });
    if (res.status === 401) { signedOut(); return; }
    if (!res.ok) throw new Error(String(res.status));
    const got: { seq: number; items: Any[]; letter: string; me: Me; refused: { id: string; why: string }[] } = await res.json();
    const dirty = state.dirty.filter((id) => state.items[id].updatedAt !== sent.get(id)), items = { ...state.items };
    for (const it of got.items) if (!dirty.includes(it.id)) items[it.id] = fill(it);
    refused = got.refused.map((r) => r.id);
    if (got.refused.length) console.warn('Not saved on the server:', got.refused);
    synced = true;
    // When someone's access changes, drop what they may no longer see and fetch everything again, so nothing newly opened is missed.
    const hidden = hiddenKinds(got.me), changed = !!state.me && hiddenKinds(state.me).join() !== hidden.join();
    for (const id of Object.keys(items)) if (hidden.includes(items[id].kind)) delete items[id];
    set({ items, dirty: dirty.filter((id) => items[id]), seq: changed ? 0 : got.seq, letter: got.letter, me: got.me });
    setStatus('ok');
    if (changed) await send();
  } catch { setStatus('offline'); }
}
export function forget() { localStorage.removeItem(KEY); state = EMPTY; synced = false; tell(); }
/** Keeps only what hasn't reached the server, so a device that was signed out holds nothing else. */
function signedOut() { set({ items: Object.fromEntries(state.dirty.map((id) => [id, state.items[id]])), seq: 0, letter: '' }); synced = false; setStatus('signedout'); }
/** One device can be shared: someone else signing in starts from a clean copy. */
export function signedInAs(me: Me) { if (state.me && state.me.id !== me.id) forget(); set({ me }); setStatus('ok'); return sync(); }
export const useMe = () => useSyncExternalStore(subscribe, () => state.me);
/** Whether to show something. The server checks again on every request. */
export const useCan = (a: Access | 'admin') => can(useMe(), a);
addEventListener('online', () => void sync());
// Scheduled posts and memos change on the server, so look once a minute while the app is on screen.
setInterval(() => { if (!document.hidden && synced && status !== 'signedout') void sync(); }, 60_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && status !== 'signedout') void sync(); });

export const useStatus = () => useSyncExternalStore(subscribe, () => status);
export const useSynced = () => useSyncExternalStore(subscribe, () => synced);
export const useUnsent = () => useSyncExternalStore(subscribe, () => state.dirty.length);
export const useRefused = () => useSyncExternalStore(subscribe, () => refused);
export const useLetter = () => useSyncExternalStore(subscribe, () => state.letter);
const useItems = () => useSyncExternalStore(subscribe, () => state.items);
export function useAll<K extends Kind>(kind: K): Item<K>[] { const items = useItems(); return useMemo(() => list(kind), [items, kind]); }
export function useItem<K extends Kind>(kind: K, id: string | undefined): Item<K> | undefined { const items = useItems(); return useMemo(() => (id ? getItem(kind, id) : undefined), [items, kind, id]); }
const PREFS: Prefs = { ...extra.prefs, id: 'prefs', kind: 'prefs', updatedAt: 0, sound: true, sa: 'A', letterOpened: false, welcomed: false, igLater: false };
export const getPrefs = (): Prefs => ({ ...PREFS, ...getItem('prefs', 'prefs') });
export const usePrefs = (): Prefs => ({ ...PREFS, ...useItem('prefs', 'prefs') });
export const savePrefs = (p: Partial<Prefs>) => save('prefs', 'prefs', { ...getPrefs(), ...p });

// Sample content, always marked, gone when she adds something of her own
export function clearSamples() { for (const it of Object.values(state.items)) if (it.sample && !it.deleted) remove(it.id); savePrefs({ samples: 'off' }); }
export async function loadSamples() {
  const { samples } = await import('./samples');
  for (const { kind, id, ...rest } of samples()) save(kind as Kind, id, { ...rest, sample: true, deleted: false } as any);
  savePrefs({ samples: 'on' });
}
export const isEmpty = () => !Object.values(state.items).some((i) => ['idea', 'project', 'song', 'deal', 'take'].includes(i.kind));

// Dates are plain local YYYY-MM-DD strings
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const long = (s: string) => fromIso(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
export function when(s: string): string {
  const diff = Math.round((fromIso(s).getTime() - fromIso(today()).getTime()) / 864e5);
  if (diff === 0) return 'today'; if (diff === 1) return 'tomorrow'; if (diff === -1) return 'yesterday';
  if (diff > 1 && diff < 7) return fromIso(s).toLocaleDateString('en-IN', { weekday: 'long' });
  return fromIso(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(Math.abs(diff) > 300 ? { year: 'numeric' } : {}) });
}
export const ago = (ms: number) => { const m = Math.round((Date.now() - ms) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
