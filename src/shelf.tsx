// A list of records with an editor that slides in. Most of the smaller tools are this plus their own fields.
import { useState, type ReactNode } from 'react';
import { blank } from '../shared/constants';
import { Head } from './App';
import { create, getItem, remove, save, useAll, useItem, type Item, type Kind } from './store';
import { Sheet, undoable } from './ui';
import { Empty } from './parts';

type Making = Extract<Kind, keyof typeof blank>;
export interface Line { title: string; note?: string; end?: ReactNode; img?: string }
export function useShelf<K extends Making>(kind: K) {
  const [open, setOpen] = useState(''), [fresh, setFresh] = useState('');
  const strip = (id: string) => { const { updatedAt: _, ...x } = (getItem(kind, id) ?? {}) as any; return JSON.stringify(x); };
  return { open, show: setOpen, make: (fields: Partial<Item<K>> = {}) => { const id = create(kind, fields as any); setFresh(strip(id)); setOpen(id); return id; }, close: () => { if (open && fresh && strip(open) === fresh) remove(open); setFresh(''); setOpen(''); } };
}
export function Editor<K extends Making>({ kind, id, label, onClose, children, foot }: { kind: K; id: string; label: string; onClose: () => void; children: (x: Item<K>, set: (p: Partial<Item<K>>) => void) => ReactNode; foot?: (x: Item<K>) => ReactNode }) {
  const x = useItem(kind, id);
  if (!x) return null;
  return <Sheet label={label} onClose={onClose} foot={<>{foot?.(x)}<button className="btn quiet" onClick={() => { remove(id); undoable(id, `${label} deleted`); onClose(); }}>Delete</button></>}>{children(x, (p) => save(kind, id, p))}</Sheet>;
}
export function Shelf<K extends Making>({ kind, label, add, sub, tabs, empty, eg, line, sort, children, foot, above, below, start }: {
  kind: K; label: string; add: string; sub: string; tabs: ReactNode; empty: string; eg?: [string, string]; line: (x: Item<K>) => Line; sort?: (a: Item<K>, b: Item<K>) => number;
  children: (x: Item<K>, set: (p: Partial<Item<K>>) => void) => ReactNode; foot?: (x: Item<K>) => ReactNode; above?: ReactNode; below?: ReactNode; start?: () => Partial<Item<K>>;
}) {
  const s = useShelf(kind), all = [...useAll(kind)].sort(sort ?? ((a, b) => b.updatedAt - a.updatedAt));
  return <><Head action={all.length > 0 && <button className="btn solid" onClick={() => s.make(start?.())}>{add}</button>}>{sub}</Head>{tabs}{above}
    {all.length ? <ul className="rows">{all.map((x) => { const l = line(x); return <li key={x.id}><button className="row" onClick={() => s.show(x.id)}>{l.img && <img src={l.img} alt="" loading="lazy" />}<span><strong>{l.title}</strong>{l.note && <small className="clip">{l.note}</small>}</span>{l.end !== undefined && <em>{l.end}</em>}</button></li>; })}</ul> : <Empty eg={eg} act={[add, () => s.make(start?.())]}>{empty}</Empty>}
    {below}{s.open && <Editor kind={kind} id={s.open} label={label} onClose={s.close} foot={foot}>{children}</Editor>}</>;
}
/** Up, down and remove for anything in an ordered list. */
export function Order<T extends { id: string }>({ items, at, name, onChange }: { items: T[]; at: number; name: string; onChange: (v: T[]) => void }) {
  const move = (by: number) => { const n = [...items], [x] = n.splice(at, 1); n.splice(at + by, 0, x); onChange(n); };
  return <div className="actions"><button className="btn small quiet" disabled={!at} aria-label={`Move up: ${name}`} onClick={() => move(-1)}>Up</button><button className="btn small quiet" disabled={at === items.length - 1} aria-label={`Move down: ${name}`} onClick={() => move(1)}>Down</button><button className="btn small quiet" aria-label={`Remove: ${name}`} onClick={() => onChange(items.filter((x) => x.id !== items[at].id))}>Remove</button></div>;
}
