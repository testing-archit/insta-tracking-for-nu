import { placeOf, placesFor, type Page } from './places';
import { ShareFile } from './areas/everyday-share';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Check } from '../shared/constants';
import { askAi, del, mb, post, upload, useFiles, type FileRow } from './api';
import { Field } from './fields';
import { newId, restore, useMe } from './store';
import { Empty, Hint, fail } from './parts';

export { Field };

let showToast: (t: { text: string; undo?: () => void }) => void = () => {};
export const toast = (text: string, undo?: () => void) => showToast({ text, undo });
export const undoable = (id: string, text: string) => toast(text, () => restore(id));
export function Toasts() {
  const [t, setT] = useState<{ text: string; undo?: () => void; n: number } | null>(null);
  useEffect(() => { let n = 0; showToast = (x) => setT({ ...x, n: ++n }); }, []);
  useEffect(() => { if (!t) return; const id = setTimeout(() => setT(null), t.undo ? 7000 : 3000); return () => clearTimeout(id); }, [t]);
  const box = useRef<HTMLDivElement>(null);
  // A popover sits above an open dialog.
  useEffect(() => { const el = box.current; if (!el?.showPopover) return; if (t) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } else if (el.matches(':popover-open')) el.hidePopover(); }, [t]);
  return <div className="toast" role="status" popover="manual" ref={box}>{t && <><span>{t.text}</span>{t.undo && <button onClick={() => { t.undo!(); setT(null); }}>Undo</button>}</>}</div>;
}

export async function copy(text: string, said = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(said); } catch { toast('Your browser blocked copying. Select the text and copy it.'); }
}

export function Sheet({ label, onClose, children, foot, cancel }: { label: string; onClose: () => void; children: ReactNode; foot?: ReactNode; cancel?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const done = useRef(onClose); done.current = onClose;
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // On a phone, pulling the top of the panel down closes it, like any app.
    const top = d.querySelector('header')!; let y0 = 0, t0 = 0, by = 0;
    const down = (e: TouchEvent) => { y0 = e.touches[0].clientY; t0 = e.timeStamp; by = 0; d.style.transition = 'none'; };
    const move = (e: TouchEvent) => { by = Math.max(0, e.touches[0].clientY - y0); if (by) { e.preventDefault(); d.style.translate = `0 ${by}px`; } };
    const up = (e: TouchEvent) => { d.style.transition = ''; if (by > 110 || (by > 40 && by / (e.timeStamp - t0) > 0.6)) { d.style.translate = '0 100%'; setTimeout(() => done.current(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160); } else d.style.translate = ''; };
    top.addEventListener('touchstart', down, { passive: true }); top.addEventListener('touchmove', move, { passive: false }); top.addEventListener('touchend', up); top.addEventListener('touchcancel', up);
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onCancel={(e) => { e.preventDefault(); done.current(); }}
      onMouseDown={(e) => { if (e.target === ref.current) done.current(); }}>
      <div className="sheet-in">
        <header><h2>{label}</h2><button className={cancel ? 'btn' : 'btn solid'} onClick={onClose}>{cancel ? 'Cancel' : 'Done'}</button></header>
        <div className="sheet-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  );
}

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>;
}
export function Choice({ label, value, options, onChange, hideLabel }: { label: string; value: string; options: string[]; onChange: (v: string) => void; hideLabel?: boolean }) {
  const name = useId();
  return (
    <fieldset className="choice"><legend className={hideLabel ? 'sr' : ''}>{label}</legend>
      <div>{options.map((o) => <label key={o}><input type="radio" name={name} checked={value === o} onChange={() => onChange(o)} /><span>{o}</span></label>)}</div>
    </fieldset>
  );
}
export function Switch({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return <label className="switch"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /></label>;
}

export function Prompter({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const [on, setOn] = useState(false);
  const [speed, setSpeed] = useState(40);
  const [size, setSize] = useState(38);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on) return;
    let raf = 0, last = performance.now(), y = box.current!.scrollTop;
    let lock: { release: () => Promise<void> } | undefined, gone = false;
    void (navigator as any).wakeLock?.request('screen').then((l: any) => { if (gone) void l.release(); else lock = l; }).catch(() => {});
    const go = (t: number) => {
      const b = box.current!;
      if (Math.abs(b.scrollTop - y) > 3) y = b.scrollTop; // she scrolled by hand
      y += ((t - last) / 1000) * speed; last = t; b.scrollTop = y;
      if (b.scrollTop + b.clientHeight >= b.scrollHeight - 1) setOn(false); else raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
    return () => { gone = true; cancelAnimationFrame(raf); void lock?.release(); };
  }, [on, speed]);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className="prompter" aria-label={`Prompter: ${title}`} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="prompter-text" ref={box} style={{ fontSize: size }}><p>{text}</p></div>
      <div className="prompter-bar">
        <button className="btn solid" onClick={() => setOn(!on)}>{on ? 'Pause' : 'Start'}</button>
        <label>Speed<input type="range" min="10" max="140" value={speed} onChange={(e) => setSpeed(+e.target.value)} /></label>
        <label>Size<input type="range" min="22" max="72" value={size} onChange={(e) => setSize(+e.target.value)} /></label>
        <button className="btn" onClick={onClose}>Close</button>
      </div>
    </dialog>
  );
}

export function Tabs({ at, base }: { at: string; base: string }) {
  const me = useMe(), [all, setAll] = useState(false), key = base === 'team' ? 'team/' : `${base}/${at}`, whole = placeOf([base, at]), place = placesFor(me).find((p) => p.key === whole.key);
  useEffect(() => { const f = () => setAll(false); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  if (!place) return null;
  const here = place.more.flatMap(([, xs]) => xs).find(([k]) => k === key), to = (k: string) => `#/${k.replace(/\/$/, '')}`, tab = ([k, n]: Page) => <a key={k} href={to(k)} aria-current={k === key ? 'page' : undefined}>{n}</a>;
  return <><nav className="tabs in-section" aria-label="In this section" ref={(n) => { const on = n?.querySelector<HTMLElement>('[aria-current]'); if (n && on) n.scrollLeft = on.offsetLeft - 60; }}>{here && tab(here)}{place.main.map(tab)}{place.more.length > 0 && <button type="button" aria-haspopup="dialog" onClick={() => setAll(true)}>More</button>}</nav>
    {all && <Sheet label={`More in ${place.name}`} onClose={() => setAll(false)}><nav className="all-pages" aria-label="More pages">{place.more.map(([g, xs]) => <section key={g}><h3>{g}</h3><ul>{xs.map(([k, n, note]) => <li key={k}><a href={to(k)} aria-current={k === key ? 'page' : undefined} onClick={() => setAll(false)}><strong>{n}</strong><small>{note}</small></a></li>)}</ul></section>)}</nav></Sheet>}</>;
}
/** A small coloured label for where something stands. */
export const Pill = ({ children }: { children: string }) => <span className={`pill p-${children.toLowerCase().replace(/ /g, '-')}`}>{children}</span>;
export const Sample = () => <>{' '}<b className="sample">Sample</b></>;
/** A big title that grows onto more lines instead of being cut off. */
export function Title({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const fit = () => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; } }; fit(); void document.fonts.ready.then(fit); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, [value]);
  return <textarea ref={ref} className="title" rows={1} value={value} aria-label={label} placeholder={placeholder} onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />;
}

/** Suggestions she can edit, use, reject or ask for again. Nothing is applied until she presses Use. */
export function Proposals({ task, id, text, button, use, useLabel = 'Use this', small, pick = (r) => r.options, keep }: { task: string; id?: string; text?: string; button: string; use: (v: string) => void; useLabel?: string; small?: boolean; pick?: (r: any) => string[]; keep?: string }) {
  const [busy, setBusy] = useState(false), [list, setList] = useState<{ k: string; v: string }[]>([]);
  const run = async () => {
    setBusy(true);
    try { setList(pick(await askAi(task, { id, text })).map((v) => ({ k: newId(), v }))); } catch (e) { fail(e); }
    setBusy(false);
  };
  const accept = async (x: { k: string; v: string }) => {
    if (keep) await post(`/api/versions/${keep}`, { note: 'Before a suggestion' }).catch(() => {});
    use(x.v); setList([]);
  };
  return (
    <div className="suggest">
      <button className={`btn ${small ? 'small' : ''}`} onClick={run} disabled={busy}>{busy ? 'Writing…' : list.length ? 'Try again' : button}</button>
      {list.length > 0 && <ul aria-label="Suggestions">{list.map((x) => <li key={x.k}><Field label="Suggestion" value={x.v} rows={2} onChange={(v) => setList(list.map((y) => (y.k === x.k ? { ...y, v } : y)))} /><div className="actions"><button className="btn small solid" onClick={() => void accept(x)}>{useLabel}</button><button className="btn small quiet" onClick={() => setList(list.filter((y) => y.k !== x.k))}>Reject</button></div></li>)}</ul>}
    </div>
  );
}

export function Checks({ label, items, onChange, add, children }: { label: string; items: Check[]; onChange: (v: Check[]) => void; add: string; children?: ReactNode }) {
  const [text, setText] = useState('');
  const put = (id: string, p: Partial<Check>) => onChange(items.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const move = (i: number, by: number) => { const n = [...items], [x] = n.splice(i, 1); n.splice(i + by, 0, x); onChange(n); };
  return (
    <div className="checks"><div className="section-head"><h3>{label}</h3>{items.length > 0 && <small>{items.filter((x) => x.done).length} of {items.length} done</small>}</div>
      <ul>{items.map((x, i) => <li key={x.id}><input type="checkbox" checked={x.done} aria-label={`Done: ${x.text}`} onChange={(e) => put(x.id, { done: e.target.checked })} /><input className={x.done ? 'done' : ''} value={x.text} aria-label="Edit" onChange={(e) => put(x.id, { text: e.target.value })} />
        <button className="btn small quiet" aria-label={`Move up: ${x.text}`} disabled={!i} onClick={() => move(i, -1)}>Up</button><button className="btn small quiet" aria-label={`Remove: ${x.text}`} onClick={() => onChange(items.filter((y) => y.id !== x.id))}>Remove</button></li>)}</ul>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onChange([...items, { id: newId(), text: text.trim(), done: false }]); setText(''); } }}><input value={text} onChange={(e) => setText(e.target.value)} placeholder={add} aria-label={add} /><button className="btn small">Add</button></form>
      {children}
    </div>
  );
}

export const src = (f: FileRow) => `/api/files/${f.id}/play`;
export const Thumb = ({ f }: { f: FileRow }) => (f.info?.thumb ? <img src={`/api/files/${f.id}/thumb`} alt="" loading="lazy" /> : <span className="thumb-text">{f.type === 'audio' ? 'Audio' : f.type === 'other' ? f.name.split('.').pop()!.toUpperCase() : f.status === 'broken' ? 'Can’t read' : 'Preparing'}</span>);

export function Upload({ accept, label, onDone, multiple = true, solid }: { accept: string; label: string; onDone: (f: FileRow) => void; multiple?: boolean; solid?: boolean }) {
  const [state, setState] = useState<{ name: string; n: number } | null>(null), input = useRef<HTMLInputElement>(null);
  const send = async (list: FileList | null) => {
    for (const file of [...(list ?? [])]) {
      setState({ name: file.name, n: 0 });
      try { onDone(await upload(file, file.name, (n) => setState({ name: file.name, n }))); } catch (e) { toast(`${file.name}: ${(e as Error).message}`); }
    }
    setState(null);
    if (input.current) input.current.value = '';
  };
  return <span className="upload"><input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => void send(e.target.files)} />
    <button className={`btn ${solid ? 'solid' : ''}`} disabled={!!state} onClick={() => input.current!.click()}>{state ? `Uploading ${Math.round(state.n * 100)}%` : label}</button></span>;
}

/** Records a voice note with the phone's microphone. */
export function Recorder({ onDone, label = 'Record a voice note' }: { onDone: (f: FileRow) => void; label?: string }) {
  const [on, setOn] = useState(false), [secs, setSecs] = useState(0), [busy, setBusy] = useState(false), rec = useRef<MediaRecorder | null>(null);
  useEffect(() => { if (!on) return; const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [on]);
  useEffect(() => () => rec.current?.stream.getTracks().forEach((t) => t.stop()), []);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t)), r = new MediaRecorder(stream, type ? { mimeType: type } : {}), parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); setOn(false); setBusy(true);
        const ext = r.mimeType.includes('mp4') ? 'm4a' : 'weba';
        try { onDone(await upload(new Blob(parts), `Voice note ${new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).replace(/:/g, '.')}.${ext}`, () => {})); } catch (e) { fail(e); }
        setBusy(false);
      };
      rec.current = r; setSecs(0); r.start(1000); setOn(true);
    } catch { toast('The microphone is blocked. Allow it in your browser settings, then try again.'); }
  };
  return <button type="button" className={`btn ${on ? 'recording' : ''}`} disabled={busy} onClick={() => (on ? rec.current?.stop() : void start())}>{busy ? 'Saving…' : on ? `Stop, ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : label}</button>;
}

/** Files attached to a record: add new ones, or pick from what is already uploaded. */
export function Files({ ids, onChange, accept = 'image/*,video/*,audio/*,.pdf', extra }: { ids: string[]; onChange: (ids: string[]) => void; accept?: string; extra?: (f: FileRow) => ReactNode }) {
  const { data, reload, error } = useFiles(), [picking, setPicking] = useState(false);
  const latest = useRef(ids); latest.current = ids;
  const has = ids.map((id) => data?.files.find((f) => f.id === id)).filter((f): f is FileRow => !!f);
  return (
    <div className="files">
      {error && <Hint>{error}</Hint>}
      {has.length > 0 && <ul className="grid">{has.map((f) => <li key={f.id}><a href={f.type === 'image' || f.type === 'other' ? src(f) : `#/music/take/${f.id}`} target={f.type === 'image' || f.type === 'other' ? '_blank' : undefined} rel="noreferrer"><Thumb f={f} /><small>{f.name}</small></a>{extra?.(f)}<ShareFile f={f} quiet /><button className="btn small quiet" onClick={() => onChange(ids.filter((x) => x !== f.id))} aria-label={`Remove ${f.name}`}>Remove</button></li>)}</ul>}
      <div className="actions"><Upload accept={accept} label="Upload files" onDone={(f) => { latest.current = [...latest.current, f.id]; onChange(latest.current); void reload(); }} /><button className="btn" onClick={() => { setPicking(true); void reload(); }}>Choose from uploads</button></div>
      {picking && <Sheet label="Your uploads" onClose={() => setPicking(false)}>{data?.files.length ? <ul className="grid">{data.files.map((f) => <li key={f.id}><button aria-pressed={ids.includes(f.id)} onClick={() => onChange(ids.includes(f.id) ? ids.filter((x) => x !== f.id) : [...ids, f.id])}><Thumb f={f} /><small>{f.name}</small></button></li>)}</ul> : <Empty>Nothing uploaded yet.</Empty>}</Sheet>}
    </div>
  );
}
export async function deleteFile(f: FileRow) { try { await del(`/api/files/${f.id}`); toast(`Deleted, ${mb(f.size)} freed`); return true; } catch (e) { toast((e as Error).message); return false; } }

/** Drag with a mouse, or press and hold on a phone. Anything draggable can also be changed by opening it. */
export function useDrag(onDrop: (id: string, target: string) => void) {
  const done = useRef(onDrop); done.current = onDrop;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!;
    let item: HTMLElement | null = null, ghost: HTMLElement | null = null, x0 = 0, y0 = 0, px = 0, py = 0, raf = 0, hold: ReturnType<typeof setTimeout> | undefined, over: Element | null = null, moved = false;
    // Dragging a card towards an edge scrolls the board or the page, so far-off places can be reached.
    const edge = () => { if (!ghost) return; raf = requestAnimationFrame(edge); const b = el.querySelector('.board'), r = b?.getBoundingClientRect(); const dx = b && r ? (px > x0 + 40 && px > Math.min(r.right, innerWidth) - 56 ? 12 : px < x0 - 40 && px < Math.max(r.left, 0) + 56 ? -12 : 0) : 0, dy = py < y0 - 40 && py < 60 ? -10 : py > y0 + 40 && py > innerHeight - (innerWidth < 900 ? 150 : 50) ? 10 : 0; if (dx) b!.scrollLeft += dx; if (dy) scrollBy(0, dy); if (dx || dy) place(px, py); };
    const lift = () => { if (!item) return; ghost = item.cloneNode(true) as HTMLElement; ghost.className += ' ghost'; ghost.style.width = `${Math.min(item.offsetWidth, 260)}px`; document.body.append(ghost); place(x0, y0); edge(); el.querySelector('.board')?.classList.add('dragging'); item.classList.add('lifted'); navigator.vibrate?.(12); };
    const place = (x: number, y: number) => { px = x; py = y; ghost!.style.transform = `translate(${x - 30}px, ${y - 24}px)`; const t = document.elementFromPoint(x, y)?.closest('[data-drop]') ?? null; if (t !== over) { over?.classList.remove('over'); over = t; over?.classList.add('over'); } };
    const end = (drop: boolean) => { clearTimeout(hold); cancelAnimationFrame(raf); el.querySelector('.board')?.classList.remove('dragging'); ghost?.remove(); item?.classList.remove('lifted'); over?.classList.remove('over'); if (drop && ghost && item && over) { moved = true; setTimeout(() => { moved = false; }, 50); done.current(item.dataset.drag!, (over as HTMLElement).dataset.drop!); } item = ghost = null; over = null; };
    const down = (e: PointerEvent) => { const t = (e.target as Element).closest<HTMLElement>('[data-drag]'); if (!t || e.button) return; item = t; x0 = e.clientX; y0 = e.clientY; if (e.pointerType !== 'mouse') hold = setTimeout(lift, 320); };
    const move = (e: PointerEvent) => { if (!item) return; const far = Math.hypot(e.clientX - x0, e.clientY - y0) > 7; if (!ghost) { if (!far) return; if (e.pointerType === 'mouse') lift(); else return end(false); } if (ghost) place(e.clientX, e.clientY); };
    const up = () => end(true), off = () => end(false), touch = (e: TouchEvent) => { if (ghost) e.preventDefault(); }, click = (e: MouseEvent) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, no = (e: Event) => e.preventDefault(), menu = (e: Event) => { if (ghost) e.preventDefault(); };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', off); el.addEventListener('touchmove', touch, { passive: false }); el.addEventListener('click', click, true); el.addEventListener('dragstart', no); el.addEventListener('contextmenu', menu);
    return () => { end(false); el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', off); el.removeEventListener('touchmove', touch); el.removeEventListener('click', click, true); el.removeEventListener('dragstart', no); el.removeEventListener('contextmenu', menu); };
  }, []);
  return box;
}

/** True on a wide window, where lists and details sit side by side. */
export function useWide(min = 1000) { const q = `(min-width: ${min}px)`, [on, set] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]); return on; }
