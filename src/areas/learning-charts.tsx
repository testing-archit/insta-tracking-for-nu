// Two line charts for learning: a post's first day, and followers with notes pinned to them.
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Point } from '../../shared/areas/learning-sums';
import { brief, dm, n0, scale, useWidth, type Day } from '../charts';

const L = 46, R = 16, T = 20, B = 28;
/** One post against her usual, hour by hour. */
export function PaceChart({ post, usual, name, hours = 24 }: { post: Point[]; usual: Point[]; name: string; hours?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState(-1), H = 280, line = [{ h: 0, v: 0 }, ...post.filter((p) => p.h > 0 && p.h <= hours)], ticks = scale(Math.max(1, ...line.map((p) => p.v), ...usual.map((p) => p.v))), top = ticks.at(-1)!;
  const x = (h: number) => L + (h / hours) * (w - L - R), y = (v: number) => T + (1 - v / top) * (H - T - B), d = (ps: Point[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.h).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const near = (e: PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(), h = ((e.clientX - b.left - L) / (w - L - R)) * hours; setAt(line.reduce((k, p, i) => (Math.abs(p.h - h) < Math.abs(line[k].h - h) ? i : k), 0)); };
  const keys = (e: KeyboardEvent) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); setAt((i) => Math.max(0, Math.min(line.length - 1, (i < 0 ? line.length : i) + s))); } };
  const on = line[at], mid = on && usual.find((u) => u.h === Math.round(on.h)), last = line.at(-1)!;
  return <><div ref={ref} className="trend pace" style={{ minHeight: H }} role="img" tabIndex={0} aria-label={`${name}: ${n0(last.v)} views after ${last.h.toFixed(0)} hours. Use the arrow keys to read each check.`} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(-1)} onBlur={() => setAt(-1)} onKeyDown={keys}>
    {w > 0 && <svg width={w} height={H} aria-hidden="true">{ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className="rule" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{brief(t)}</text></g>)}{[0, 6, 12, 18, 24].map((h) => <text key={h} x={x(h)} y={H - 8} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}>{h ? `${h} h` : 'Posted'}</text>)}
      {usual.length > 1 && <path d={d(usual)} className="usual" />}<path d={d(line)} className="line" />{line.slice(1).map((p) => <circle key={p.h} cx={x(p.h)} cy={y(p.v)} r="3" className="post" />)}{on && <><line x1={x(on.h)} x2={x(on.h)} y1={T - 8} y2={y(0)} className="cross" /><circle cx={x(on.h)} cy={y(on.v)} r="5" className="here" /></>}</svg>}
    {on && <div className={`tip${on.h > hours / 2 ? ' left' : ''}`} style={{ left: x(on.h) }} role="status"><b>{n0(on.v)}</b><span>{on.h ? `after ${on.h < 1 ? 'under an hour' : `${on.h.toFixed(0)} h`}` : 'posted'}</span>{mid && on.h > 0 && <em>Usually {n0(mid.v)}</em>}</div>}
  </div><ul className="key"><li><i style={{ background: 'var(--c1)' }} />This post</li>{usual.length > 1 && <li><i className="dashes" />Your middle post</li>}</ul></>;
}
export interface Flag { id: string; day: string; n: number; text: string }
/** Followers each day. The scale starts near her lowest count, so small moves show; the labels say so. */
export function NoteChart({ rows, flags, onFlag }: { rows: Day[]; flags: Flag[]; onFlag: (id: string) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [at, setAt] = useState(-1), H = 300, vals = rows.map((r) => r.value), lo0 = Math.min(...vals), hi0 = Math.max(...vals), step = scale(Math.max(3, hi0 - lo0))[1], lo = Math.floor(lo0 / step) * step, ticks = Array.from({ length: Math.ceil((hi0 - lo) / step) + 1 }, (_, i) => lo + i * step), hi = Math.max(ticks.at(-1)!, lo + step), top = 46;
  const x = (i: number) => L + (rows.length > 1 ? (i / (rows.length - 1)) * (w - L - R) : 0), y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (H - top - B), idx = new Map(rows.map((r, i) => [r.day, i]));
  const near = (e: PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(rows.length - 1, Math.round(((e.clientX - b.left - L) / (w - L - R)) * (rows.length - 1))))); };
  const keys = (e: KeyboardEvent) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); setAt((i) => Math.max(0, Math.min(rows.length - 1, (i < 0 ? rows.length : i) + s))); } };
  const on = rows[at], there = on ? flags.filter((f) => f.day === on.day) : [], every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor(w / 92)))); let edge = -99, up = 0;
  const placed = flags.flatMap((f) => { const i = idx.get(f.day); return i === undefined ? [] : [{ f, i }]; }).sort((a, b) => a.i - b.i).map((p) => { up = x(p.i) - edge < 32 ? (up + 1) % 2 : 0; edge = x(p.i); return { ...p, up }; });
  return <div ref={ref} className="trend notes-chart" style={{ minHeight: H }} role="img" tabIndex={0} aria-label={`Followers each day, ${dm(rows[0].day)} to ${dm(rows.at(-1)!.day)}, from ${n0(vals[0])} to ${n0(vals.at(-1)!)}. Use the arrow keys to read each day.`} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(-1)} onBlur={() => setAt(-1)} onKeyDown={keys}>
    {w > 0 && <svg width={w} height={H} aria-hidden="true">{ticks.map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className="rule" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{brief(t)}</text></g>)}{rows.map((r, i) => (rows.length - 1 - i) % every === 0 && <text key={r.day} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle'}>{dm(r.day)}</text>)}
      {placed.map(({ f, i, up: k }) => <line key={f.id} x1={x(i)} x2={x(i)} y1={22 + k * 16} y2={y(lo)} className="flagline" />)}<path d={rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r.value).toFixed(1)}`).join('')} className="line" />{on && <><line x1={x(at)} x2={x(at)} y1={top - 8} y2={y(lo)} className="cross" /><circle cx={x(at)} cy={y(on.value)} r="5" className="here" /></>}</svg>}
    {w > 0 && placed.map(({ f, i, up: k }) => <button key={f.id} type="button" tabIndex={-1} className="flag" style={{ left: x(i), top: 14 + k * 16 }} aria-label={`${f.text}, ${dm(f.day)}`} onClick={() => onFlag(f.id)}>{f.n}</button>)}
    {on && <div className={`tip${at > rows.length / 2 ? ' left' : ''}`} style={{ left: x(at) }} role="status"><b>{n0(on.value)}</b><span>{dm(on.day)}</span>{there.map((f) => <em key={f.id}>{f.text}</em>)}</div>}
  </div>;
}
