// Whether things may move on this device, and numbers that count up. Imports nothing of the app, so charts can use it.
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

const KEY = 'avni-motion', subs = new Set<() => void>(), calm = matchMedia('(prefers-reduced-motion: reduce)');
const mark = () => { document.documentElement.dataset.motion = localStorage.getItem(KEY) === 'off' ? 'off' : 'on'; };
mark();
/** Her switch, for this device. */
export const isOn = () => document.documentElement.dataset.motion !== 'off';
export const setOn = (yes: boolean) => { try { if (yes) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); } catch { /* full */ } document.documentElement.dataset.motion = yes ? 'on' : 'off'; subs.forEach((f) => f()); };
export const useOn = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, isOn);
/** The device asks for less movement. */
export const isCalm = () => calm.matches;
/** Tests drive the browser and read the screen at once, so nothing plays by itself there unless they ask. */
export const byItself = () => !navigator.webdriver || !!(window as any).avniCelebrate;

/** A number that counts up once, when it first appears. The real value is always what React holds. */
export function Count({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, m = /\d[\d,]*(\.\d+)?/.exec(children), to = m ? Number(m[0].replace(/,/g, '')) : 0;
    if (!m || !to || !isOn() || isCalm() || !byItself()) return;
    const places = m[1] ? m[1].length - 1 : 0, start = performance.now(), wide = el.offsetWidth; let raf = 0;
    const put = (n: number) => { el.textContent = children.slice(0, m.index) + n.toLocaleString('en-IN', { minimumFractionDigits: places, maximumFractionDigits: places }) + children.slice(m.index + m[0].length); };
    const end = () => { el.textContent = children; el.style.minWidth = ''; };
    const step = (t: number) => { const k = Math.min(1, Math.max(0, (t - start) / 650)); if (k >= 1) return end(); put(to * (1 - (1 - k) ** 3)); raf = requestAnimationFrame(step); };
    el.style.minWidth = `${wide}px`; put(0); raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); end(); };
  }, []); // only the first time: later changes just show
  return <span ref={ref} className="count-up">{children}</span>;
}
