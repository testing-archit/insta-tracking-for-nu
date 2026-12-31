import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';
import { fromIso } from './store';
import { Count } from './areas/celebrate-motion';

export const n0 = (n: number) => Math.round(n).toLocaleString('en-IN');
/** 1,240 stays whole; 40,011 becomes 40K and 1,20,000 becomes 1.2 lakh. */
export const brief = (n: number) => { const f = (x: number) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString('en-IN'); return Math.abs(n) >= 1e7 ? `${f(n / 1e7)} crore` : Math.abs(n) >= 1e5 ? `${f(n / 1e5)} lakh` : Math.abs(n) >= 1e4 ? `${f(n / 1e3)}K` : n0(n); };
export const dm = (d: string) => fromIso(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const thumb = (id: string) => `/api/instagram/thumb/${id}`;
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number, number] { const ref = useRef<T>(null), [w, setW] = useState(0), [h, setH] = useState(0); useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => { setW(Math.round(e.contentRect.width)); setH(Math.round(e.contentRect.height)); }); o.observe(el); return () => o.disconnect(); }, []); return [ref, w, h]; }
/** Round numbers for the scale: 0, 500, 1,000 … */
export function scale(top: number, steps = 3) { const raw = Math.max(1, top) / steps, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw)!; return Array.from({ length: steps + 1 }, (_, i) => i * step); }

export interface Day { day: string; value: number }
export interface Pin { id: string; day: string; title: string; views?: number }
/** A line over days, with the posts that went up that day pinned to it. */
export function Trend({ rows, name, pins = [], height: least = 230, onPin }: { rows: Day[]; name: string; pins?: Pin[]; height?: number; onPin?: (p: Pin) => void }) {
  const [ref, w, tall] = useWidth<HTMLDivElement>(), height = Math.max(least, tall), [at, setAt] = useState(-1), L = 44, R = 14, T = 26, B = 26, ticks = scale(Math.max(...rows.map((r) => r.value), 1)), top = ticks.at(-1)!, x = (i: number) => L + (rows.length > 1 ? (i / (rows.length - 1)) * (w - L - R) : 0), y = (v: number) => T + (1 - v / top) * (height - T - B), line = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r.value).toFixed(1)}`).join('');
  const index = new Map(rows.map((r, i) => [r.day, i])), placed: { p: Pin; i: number }[] = [], dots: number[] = [];
  for (const p of [...pins].sort((a, b) => (b.views ?? 0) - (a.views ?? 0))) { const i = index.get(p.day); if (i === undefined) continue; if (placed.length < 12 && placed.every((q) => Math.abs(x(q.i) - x(i)) > 38)) placed.push({ p, i }); else dots.push(i); }
  const near = (e: PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(rows.length - 1, Math.round(((e.clientX - b.left - L) / (w - L - R)) * (rows.length - 1))))); };
  const keys = (e: KeyboardEvent) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setAt((i) => Math.max(0, Math.min(rows.length - 1, (i < 0 ? rows.length - 1 : i) + d))); } };
  const on = rows[at], there = on ? pins.filter((p) => p.day === on.day) : [], every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(w / 92)))), best = rows.reduce((b, r, i) => (r.value > rows[b].value ? i : b), 0);
  return <div ref={ref} className="trend" style={{ minHeight: least }} role="img" tabIndex={0} aria-label={`${name} each day, ${dm(rows[0].day)} to ${dm(rows.at(-1)!.day)}. Highest ${n0(rows[best].value)} on ${dm(rows[best].day)}. Use the arrow keys to read each day.`} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(-1)} onBlur={() => setAt(-1)} onKeyDown={keys}>
    {w > 0 && <svg width={w} height={height} aria-hidden="true">{ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className="rule" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{brief(t)}</text></g>)}{rows.map((r, i) => (rows.length - 1 - i) % every === 0 && <text key={r.day} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'}>{dm(r.day)}</text>)}
      <path d={`${line}L${x(rows.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} className="fill" /><path d={line} className="line" />{dots.map((i, k) => <circle key={k} cx={x(i)} cy={y(rows[i].value)} r="3.5" className="post" />)}{on && <><line x1={x(at)} x2={x(at)} y1={T - 8} y2={y(0)} className="cross" /><circle cx={x(at)} cy={y(on.value)} r="5" className="here" /></>}</svg>}
    {w > 0 && placed.map(({ p, i }) => <button key={p.id} type="button" tabIndex={-1} className="pin" style={{ left: x(i), top: Math.max(17, y(rows[i].value) - 4) }} aria-label={p.title} onClick={() => onPin?.(p)}><img src={thumb(p.id)} alt="" onError={(e) => { e.currentTarget.parentElement!.hidden = true; }} /></button>)}
    {on && <div className={`tip${at > rows.length / 2 ? ' left' : ''}`} style={{ left: x(at) }} role="status"><b>{n0(on.value)}</b><span>{fromIso(on.day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>{there.slice(0, 2).map((p) => <em key={p.id}>Posted: {p.title}</em>)}</div>}
  </div>;
}
export function Spark({ rows }: { rows: number[] }) { const hi = Math.max(1, ...rows), lo = Math.min(...rows), k = Math.max(1, hi - lo), pt = rows.map((v, i) => `${(i / Math.max(1, rows.length - 1)) * 100},${30 - ((v - lo) / k) * 26}`); return <svg className="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><polygon points={`0,32 ${pt.join(' ')} 100,32`} /><polyline points={pt.join(' ')} /></svg>; }
/** Up or down against the 28 days before. */
export function Delta({ now, before, good = 1 }: { now?: number; before?: number; good?: 1 | -1 }) { if (now === undefined || !before) return null; const d = Math.round(((now - before) / before) * 100); return <span className={`delta ${d === 0 ? '' : d * good > 0 ? 'up' : 'down'}`} title="Against the 28 days before">{d !== 0 && <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d={d > 0 ? 'M5 1.5 9 8H1z' : 'M5 8.500 1 2h8z'} fill="currentColor" /></svg>}{d === 0 ? 'Same' : `${Math.abs(d)}%`}<span className="sr">{d > 0 ? ' more' : d < 0 ? ' less' : ''} than the 28 days before</span></span>; }
export interface Part { name: string; value: number; tone?: number }
export function Ring({ parts, big, small }: { parts: Part[]; big: string; small: string }) {
  const sum = parts.reduce((n, p) => n + p.value, 0) || 1, C = 2 * Math.PI * 42; let from = 0;
  return <div className="ring"><div><svg viewBox="0 0 108 108" aria-hidden="true">{parts.map((p, i) => { const len = (p.value / sum) * C, gap = parts.length > 1 ? 2.2 : 0, el = <circle key={p.name} cx="54" cy="54" r="42" fill="none" strokeWidth="15" stroke={`var(--c${p.tone ?? i + 1})`} strokeDasharray={`${Math.max(0.8, len - gap)} ${C}`} strokeDashoffset={-from} transform="rotate(-90 54 54)"><title>{`${p.name}: ${n0(p.value)}`}</title></circle>; from += len; return el; })}</svg><p><b>{big}</b><small>{small}</small></p></div>
    <ul>{parts.map((p, i) => <li key={p.name}><i style={{ background: `var(--c${p.tone ?? i + 1})` }} /><span>{p.name}</span><b>{(p.value / sum) * 100 < 1 ? 'Under 1' : Math.round((p.value / sum) * 100)}%</b></li>)}</ul></div>;
}
export function Bars({ rows, format = n0, tone = 1, max }: { rows: { key?: string; name: ReactNode; value: number; note?: string; img?: string; onOpen?: () => void }[]; format?: (n: number) => string; tone?: number; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return <ul className="hbars">{rows.map((r, i) => { const body = <>{r.img && <img src={r.img} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}<span>{r.name}{r.note && <small>{r.note}</small>}</span><b>{format(r.value)}</b><i><u style={{ width: `${Math.max(1, (r.value / top) * 100)}%`, background: `var(--c${tone})` }} /></i></>; return <li key={r.key ?? i}>{r.onOpen ? <button type="button" onClick={r.onOpen}>{body}</button> : <div>{body}</div>}</li>; })}</ul>;
}
/** Two groups side by side: her followers, and the people who actually watch or react. */
export function Versus({ rows, a, b, top }: { rows: { name: string; a: number; b: number }[]; a: string; b: string; top?: number }) {
  const hi = top ?? Math.max(1, ...rows.flatMap((r) => [r.a, r.b]));
  return <><ul className="versus">{rows.map((r) => <li key={r.name}><span>{r.name}</span><div title={`${r.name}: ${a} ${r.a}%, ${b} ${r.b}%`}><i style={{ width: `${(r.a / hi) * 100}%`, background: 'var(--c1)' }} /><i style={{ width: `${(r.b / hi) * 100}%`, background: 'var(--c2)' }} /></div><b>{Math.round(r.a)}%<small>{Math.round(r.b)}%</small></b></li>)}</ul><ul className="key"><li><i style={{ background: 'var(--c1)' }} />{a}</li><li><i style={{ background: 'var(--c2)' }} />{b}</li></ul></>;
}
export function Pyramid({ rows }: { rows: { age: string; women: number; men: number }[] }) {
  const hi = Math.max(1, ...rows.flatMap((r) => [r.women, r.men])), f = (n: number) => (n > 0 && n < 1 ? 'under 1%' : `${Math.round(n)}%`);
  return <div className="pyramid"><p><b style={{ color: 'var(--t3)' }}>Women</b><span>Age</span><b style={{ color: 'var(--t4)' }}>Men</b></p><ul>{rows.map((r) => <li key={r.age}><div><small>{f(r.women)}</small><i style={{ width: `${(r.women / hi) * 72}%`, background: 'var(--c3)' }} /></div><span>{r.age}</span><div><i style={{ width: `${(r.men / hi) * 72}%`, background: 'var(--c4)' }} /><small>{f(r.men)}</small></div></li>)}</ul></div>;
}
export const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
/** A day as a clock face: longer wedges mean more followers online. */
export function Clock({ hours }: { hours: number[] }) {
  const top = Math.max(1, ...hours), low = Math.min(...hours), order = [...hours.keys()].sort((a, b) => hours[b] - hours[a]), best = new Set(order.slice(0, 3)), arc = (h: number, r0: number, r1: number) => { const a = ((h - 0.44) / 24) * 2 * Math.PI, b = ((h + 0.44) / 24) * 2 * Math.PI, p = (r: number, t: number) => `${(100 + r * Math.sin(t)).toFixed(2)} ${(100 - r * Math.cos(t)).toFixed(2)}`; return `M${p(r0, a)}L${p(r1, a)}A${r1} ${r1} 0 0 1 ${p(r1, b)}L${p(r0, b)}A${r0} ${r0} 0 0 0 ${p(r0, a)}Z`; };
  return <div className="hours"><svg viewBox="0 0 200 200" role="img" aria-label={`Followers online by hour in India. Busiest at ${hourName(order[0])}, with about ${n0(top)}. Quietest at ${hourName(order.at(-1)!)}.`}><circle cx="100" cy="100" r="80" className="edge" />{hours.map((v, h) => <path key={h} d={arc(h, 34, 34 + ((v - low * 0.6) / (top - low * 0.6)) * 46)} className={best.has(h) ? 'best' : ''}><title>{`${hourName(h)}: about ${n0(v)} online`}</title></path>)}{[0, 6, 12, 18].map((h) => { const t = (h / 24) * 2 * Math.PI; return <text key={h} x={100 + 91 * Math.sin(t)} y={100 - 91 * Math.cos(t) + 4} textAnchor="middle">{h % 12 || 12}{h < 12 ? 'a' : 'p'}</text>; })}<text x="100" y="98" textAnchor="middle" className="mid">{hourName(order[0])}</text><text x="100" y="112" textAnchor="middle">busiest</text></svg></div>;
}
/** Ninety days at a glance, one square each. */
export function DayGrid({ rows, pins }: { rows: Day[]; pins: Pin[] }) {
  if (!rows.length) return null;
  const top = [...rows].sort((a, b) => a.value - b.value)[Math.floor(rows.length * 0.95)]?.value || 1, lead = (fromIso(rows[0].day).getDay() + 6) % 7, had = new Set(pins.map((p) => p.day)), months = rows.map((r, i) => ({ i, m: r.day.slice(5, 7) })).filter((x, i, a) => !i || a[i - 1].m !== x.m);
  return <div className="daygrid"><div className="months" style={{ gridTemplateColumns: `repeat(${Math.ceil((rows.length + lead) / 7)}, 1fr)` }}>{months.map(({ i }, k) => (k || lead < 4) && <span key={i} style={{ gridColumnStart: Math.floor((i + lead) / 7) + 1 }}>{fromIso(rows[i].day).toLocaleDateString('en-IN', { month: 'short' })}</span>)}</div><div className="cells" role="img" aria-label={`Views each day for ${rows.length} days. Darker is more. Dots are days you posted.`}>{Array.from({ length: lead }, (_, i) => <span key={`x${i}`} className="off" />)}{rows.map((r) => <span key={r.day} title={`${dm(r.day)}: ${n0(r.value)} views${had.has(r.day) ? ', posted' : ''}`} style={{ background: `color-mix(in srgb, var(--c1) ${Math.round(8 + Math.min(1, Math.sqrt(r.value / top)) * 92)}%, var(--card, #fff))` }}>{had.has(r.day) && <i />}</span>)}</div></div>;
}
export interface Dot { id: string; title: string; x: number; y: number; views: number }
/** Every post by how many people it reached and how many of them reacted. The lines are her own middle values. */
export function PostMap({ dots, midX, midY, onOpen }: { dots: Dot[]; midX: number; midY: number; onOpen: (id: string) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(), h = 330, L = 42, R = 26, T = 24, B = 34, lx = (v: number) => Math.log10(Math.max(1, v)), lo = Math.floor(lx(Math.min(...dots.map((d) => d.x))) * 2) / 2, hi = Math.max(lo + 0.5, lx(Math.max(...dots.map((d) => d.x))) + 0.08), sorted = [...dots].sort((a, b) => a.y - b.y), ticks = scale(sorted[Math.floor(sorted.length * 0.97)]?.y ?? 1), top = ticks.at(-1)!, x = (v: number) => L + ((lx(v) - lo) / (hi - lo)) * (w - L - R), y = (v: number) => T + (1 - Math.min(1, v / top)) * (h - T - B), big: Dot[] = [];
  for (const d of [...dots].sort((a, b) => b.views - a.views)) if (big.length < 9 && big.every((q) => Math.hypot(x(q.x) - x(d.x), y(q.y) - y(d.y)) > 40)) big.push(d);
  const wide = w > 560, marks = (wide ? [10, 30, 100, 300, 1000, 3000, 10_000, 30_000, 100_000, 300_000, 1e6] : [10, 100, 1000, 10_000, 100_000, 1e6]).filter((v) => lx(v) >= lo && lx(v) <= hi);
  return <div ref={ref} className="postmap" style={{ height: h }}>{w > 0 && <><svg width={w} height={h} aria-hidden="true">{ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className="rule" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t}%</text></g>)}{marks.map((v) => <text key={v} x={x(v)} y={h - 12} textAnchor="middle">{brief(v)}</text>)}<line x1={x(midX)} x2={x(midX)} y1={T} y2={h - B} className="mid" /><line x1={L} x2={w - R} y1={y(midY)} y2={y(midY)} className="mid" />{wide && <><text x={L + 6} y={T + 2} className="corner">Loved, but few saw it</text><text x={w - R} y={T + 2} textAnchor="end" className="corner">Loved and seen</text><text x={w - R} y={h - B - 8} textAnchor="end" className="corner">Seen, little reaction</text></>}</svg>
    {dots.filter((d) => !big.includes(d)).map((d) => <button key={d.id} type="button" className={d.y >= midY && d.x < midX ? 'gem' : ''} style={{ left: x(d.x), top: y(d.y) }} data-tip={`${d.title}: reached ${n0(d.x)}, ${d.y.toFixed(1)}% reacted`} aria-label={`${d.title}: reached ${n0(d.x)}, ${d.y.toFixed(1)}% reacted`} onClick={() => onOpen(d.id)} />)}{big.map((d) => <button key={d.id} type="button" className="pic" style={{ left: x(d.x), top: y(d.y) }} data-tip={`${d.title}: reached ${n0(d.x)}, ${d.y.toFixed(1)}% reacted`} aria-label={`${d.title}: reached ${n0(d.x)}, ${d.y.toFixed(1)}% reacted`} onClick={() => onOpen(d.id)}><img src={thumb(d.id)} alt="" /></button>)}</>}</div>;
}
/** From seeing a post to following, each step out of the one before. */
export function Path({ steps }: { steps: { name: string; value: number; note: string }[] }) { const top = Math.max(1, ...steps.map((s) => s.value)); return <ol className="path">{steps.map((s, i) => <li key={s.name}><span>{s.name}<small>{s.note}</small></span><i><u style={{ width: `${Math.max(0.6, (s.value / top) * 100)}%`, background: `color-mix(in srgb, var(--c1) ${100 - i * 12}%, var(--night))` }} /></i><b>{n0(s.value)}</b></li>)}</ol>; }
export interface Column { key: string; label: string; value: number; tip: string; soft?: boolean; onOpen?: () => void }
/** Columns from zero. The tallest carries its number; the rest show theirs on hover or focus. */
export function Columns({ items, format }: { items: Column[]; format: (n: number) => string }) {
  const top = Math.max(1, ...items.map((x) => x.value)), best = items.findIndex((x) => x.value === top);
  return (
    <>
      <div className="columns">{items.map((x, i) => { const h = `${(x.value / top) * 88}%`; return <button key={x.key} type="button" className={`${x.soft ? 'soft' : ''} ${i === best ? 'on' : ''}`} style={{ '--h': h } as React.CSSProperties} data-tip={x.tip} aria-label={x.tip} onClick={x.onOpen}>{x.value > 0 && <i style={{ height: h }} />}{i === best && x.value > 0 && <span className="top">{format(x.value)}</span>}</button>; })}</div>
      <div className="axis" aria-hidden="true">{items.map((x) => <span key={x.key}>{x.label}</span>)}</div>
    </>
  );
}
export interface Stat { name: string; value: string; note?: string; icon?: IconName; href?: string }
export const Stats = ({ items }: { items: Stat[] }) => <dl className={`stats n${items.length}`}>{items.map((x) => <div key={x.name}>{x.icon && <span className="chip"><Icon name={x.icon} /></span>}<dt>{x.href ? <a href={x.href}>{x.name}</a> : x.name}</dt><dd className={x.value === 'Not available' ? 'none' : ''}><Count>{x.value}</Count>{x.note && <small>{x.note}</small>}</dd></div>)}</dl>;

/** Two columns a month: money in and money out. */
export function Flow({ items, a, b, format }: { items: { key: string; label: string; a: number; b: number }[]; a: string; b: string; format: (n: number) => string }) {
  const ticks = scale(Math.max(1, ...items.flatMap((x) => [x.a, x.b]))), top = ticks.at(-1)!;
  return <><div className="flow"><ol className="ticks" aria-hidden="true">{[...ticks].reverse().map((t) => <li key={t}>{format(t)}</li>)}</ol><ul>{items.map((x) => <li key={x.key} title={`${x.label}: ${format(x.a)} ${a.toLowerCase()}, ${format(x.b)} ${b.toLowerCase()}`}><div><i style={{ height: `${(x.a / top) * 100}%`, background: 'var(--c1)' }} /><i style={{ height: `${(x.b / top) * 100}%`, background: 'var(--c2)' }} /></div><small>{x.label}</small></li>)}</ul></div><ul className="key"><li><i style={{ background: 'var(--c1)' }} />{a}</li><li><i style={{ background: 'var(--c2)' }} />{b}</li></ul></>;
}
