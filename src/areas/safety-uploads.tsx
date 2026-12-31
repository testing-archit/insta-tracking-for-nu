// Uploads that stopped halfway. The server keeps what arrived for three days; this finds them and carries on.
import { useEffect, useState } from 'react';
import { del, get, post, sendRest, type FileRow } from '../api';
import { useMe } from '../store';
import { toast } from '../ui';
import { fail } from '../parts';

interface Half { id: string; name: string; size: number; received: number; print: string; until: number }
const SMALL = 80e6; // a copy this size can wait on the device, so it carries on by itself
const busy = new Set<string>(), subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());

// A small shelf in the browser's own storage for files still on their way
const shelf = <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T | undefined>((done) => {
  try {
    const o = indexedDB.open('avni-uploads', 1); o.onupgradeneeded = () => o.result.createObjectStore('files'); o.onerror = () => done(undefined);
    o.onsuccess = () => { try { const t = o.result.transaction('files', mode), r = f(t.objectStore('files')); t.oncomplete = () => { done(r.result); o.result.close(); }; t.onerror = t.onabort = () => { done(undefined); o.result.close(); }; } catch { o.result.close(); done(undefined); } };
  } catch { done(undefined); }
});
/** Tells this file from others: name, size, date, and its first part. */
export async function printOf(file: File | Blob, name: string) {
  const head = new Uint8Array(await file.slice(0, 65_536).arrayBuffer()), when = file instanceof File ? file.lastModified : 0; let h = 2166136261;
  for (const b of head) h = Math.imul(h ^ b, 16777619); for (const c of `${name}|${file.size}|${when}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return `${(h >>> 0).toString(36)}-${file.size.toString(36)}-${when.toString(36)}`;
}
export async function track<T>(id: string, file: File | Blob, run: () => Promise<T>) {
  busy.add(id); tell(); if (file.size <= SMALL) void shelf('readwrite', (s) => s.put(file, id));
  try { const r = await run(); void shelf('readwrite', (s) => s.delete(id)); return r; } finally { busy.delete(id); tell(); }
}
const finished = (f: FileRow) => toast(`${f.name} has finished uploading. It’s under your uploads.`);

export function Unfinished() {
  const me = useMe(), [list, setList] = useState<Half[]>([]), [now, setNow] = useState<Record<string, number>>({}), [, again] = useState(0);
  const look = async () => { try { setList(await get<Half[]>('/api/uploads')); } catch { /* offline: later */ } };
  const carry = async (h: Half, file: Blob) => {
    if (busy.has(h.id)) return; setNow((n) => ({ ...n, [h.id]: h.received / h.size }));
    try { finished(await track(h.id, file, () => sendRest(h.id, file, h.received, (n) => setNow((x) => ({ ...x, [h.id]: n }))))); } catch (e) { toast(`${h.name}: ${(e as Error).message}`); }
    setNow(({ [h.id]: _, ...rest }) => rest); await look();
  };
  useEffect(() => {
    let on = true; const f = () => { if (on) again((n) => n + 1); }; subs.add(f);
    const start = async () => { let halves: Half[] = []; try { halves = await get<Half[]>('/api/uploads'); } catch { return; } if (!on) return; setList(halves); for (const h of halves) { if (busy.has(h.id)) continue; const file = await shelf<Blob>('readonly', (s) => s.get(h.id)); if (file && file.size === h.size) await carry(h, file); } };
    void start(); const t = setInterval(() => { if (!document.hidden) void look(); }, 120_000), back = () => void start(); addEventListener('online', back);
    return () => { on = false; subs.delete(f); clearInterval(t); removeEventListener('online', back); };
  }, [me?.id]);
  const shown = list.filter((h) => now[h.id] !== undefined || !busy.has(h.id)); if (!shown.length) return null;
  const choose = (h: Half) => { const i = document.createElement('input'); i.type = 'file'; i.onchange = async () => { const f = i.files?.[0]; if (!f) return; if (f.size !== h.size || (h.print && (await printOf(f, h.name)) !== h.print)) return toast(`That’s a different file. Choose ${h.name}.`); void carry(h, f); }; i.click(); };
  return <section className="halves noprint" aria-label="Unfinished uploads"><h2>{shown.length === 1 ? 'An upload stopped halfway' : `${shown.length} uploads stopped halfway`}</h2><ul>{shown.map((h) => { const at = now[h.id], n = Math.floor((at ?? h.received / h.size) * 100); return <li key={h.id}><span><strong>{h.name}</strong><small>{at !== undefined ? `Carrying on, ${n}%` : `${n}% is here. The rest can follow until ${new Date(h.until).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}.`}</small><progress value={n} max={100} aria-label={`How much of ${h.name} has arrived`} /></span>
    {at === undefined && <div className="actions"><button className="btn small solid" onClick={() => choose(h)}>Choose it again to carry on</button><button className="btn small quiet" onClick={async () => { try { await del(`/api/files/${h.id}`); void shelf('readwrite', (s) => s.delete(h.id)); } catch (e) { fail(e); } void look(); }}>Throw it away</button></div>}</li>; })}</ul></section>;
}
export const begin = async (file: File | Blob, name: string) => post<FileRow>('/api/files', { name, size: file.size, print: await printOf(file, name) });
