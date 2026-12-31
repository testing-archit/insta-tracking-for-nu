// Light, dark or whatever the phone is set to. Kept on this device, because a phone and a laptop can differ.
import { useSyncExternalStore } from 'react';

export type Look = 'Automatic' | 'Light' | 'Dark';
export const LOOKS: Look[] = ['Automatic', 'Light', 'Dark'];
const KEY = 'avni-look', night = matchMedia('(prefers-color-scheme: dark)'), subs = new Set<() => void>();
const read = (): Look => { try { const v = localStorage.getItem(KEY); return v === 'Light' || v === 'Dark' ? v : 'Automatic'; } catch { return 'Automatic'; } };
let look = read();
/** Pages made for other people, such as the media kit, are always light: only the studio calls this. */
export function applyLook() { document.documentElement.dataset.theme = look === 'Dark' || (look === 'Automatic' && night.matches) ? 'dark' : 'light'; subs.forEach((f) => f()); }
export function setLook(v: Look) { look = v; try { localStorage.setItem(KEY, v); } catch { /* private window: it lasts until the page closes */ } applyLook(); }
night.addEventListener('change', () => { if (document.documentElement.dataset.theme) applyLook(); });
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useLook = () => useSyncExternalStore(sub, () => look);
export const useDark = () => useSyncExternalStore(sub, () => document.documentElement.dataset.theme === 'dark');
/** A theme colour for drawing on a canvas. */
export const ink = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
