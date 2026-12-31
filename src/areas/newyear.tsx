// The New Year film: her year, then a wish and a letter, one tap at a time. Only the owner sees it.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { followerDays, recap } from '../../shared/areas/learning-sums';
import { season } from '../../shared/areas/celebrate';
import { opensOn, paidBy, slides, type FilmExtras, type Slide, type Wish } from '../../shared/areas/newyear';
import { post, useGet } from '../api';
import { count, fail, full, n0 } from '../parts';
import { savePrefs, useAll, useLetter, useMe } from '../store';
import { Count, isCalm, isOn } from './celebrate-motion';
import { play } from './celebrate-sky';
import { useRich } from './learning';

const useExtras = (on = true) => useGet<FilmExtras>(on ? '/api/newyear' : null);
/** Rockets behind whatever is in front, without catching a tap. */
function Sky() {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (isOn() && !isCalm()) return play(c.current!, { fireworks: 24_000 }); }, []);
  return <canvas ref={c} className="nyf-sky" aria-hidden="true" />;
}
function WishSlide({ year, wish, onSealed }: { year: number; wish?: Wish; onSealed: (x: FilmExtras) => void }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false);
  if (wish) return <><h2>Your wish for {year} is sealed.</h2><p>It opens on {full(wish.opens)}.</p></>;
  const seal = async () => { setBusy(true); try { onSealed(await post<FilmExtras>('/api/newyear/wish', { year, text })); } catch (e) { fail(e); setBusy(false); } };
  return <><h2>Make a wish for {year}</h2><label className="nyf-wish">Write it here<textarea rows={5} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} /></label><p>Once you seal it, it can’t be read or changed in the app until {full(opensOn(year))}.</p><button className="btn solid" disabled={busy || !text.trim()} onClick={seal}>Seal it</button></>;
}
function LetterSlide({ text }: { text: string }) {
  const [open, setOpen] = useState(false), paper = useRef<HTMLDivElement>(null);
  if (!open) return <><h2>One last thing</h2><button className="nyf-envelope" onClick={() => { setOpen(true); savePrefs({ letterOpened: true }); }}><i aria-hidden="true" /><span>Open your letter</span></button></>;
  return <><Sky /><div className="nyf-paper" ref={paper} tabIndex={0} role="region" aria-label="Your letter">{text.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i} style={{ '--n': i } as CSSProperties}>{l}</p>)}</div></>;
}
function View({ s, year, name, letter, x, onExtras }: { s: Slide; year: number; name: string; letter: string; x: FilmExtras | null; onExtras: (x: FilmExtras) => void }): ReactNode {
  switch (s.kind) {
    case 'intro': return <><h2 className="nyf-big">Your {year - 1}</h2><p>{name ? `${name}, look` : 'Look'} what you did this year.</p></>;
    case 'posts': return <><p>You made</p><b className="nyf-num"><Count>{n0(s.posts)}</Count></b><p>{s.posts === 1 ? 'post' : 'posts'}{s.views ? ', watched' : ''}</p>{s.views ? <><b className="nyf-num gold"><Count>{n0(s.views)}</Count></b><p>times</p></> : null}</>;
    case 'best': return <><p>The one people watched most</p>{s.img && <img className="nyf-cover" src={`/api/instagram/thumb/${s.img}`} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}<h2 className="nyf-title">{s.title}</h2><p><b>{n0(s.views)}</b> views</p></>;
    case 'followers': return <><b className="nyf-num gold"><Count>{`+${n0(s.up)}`}</Count></b><p>new followers since {full(s.since)}</p><p><b>{n0(s.now)}</b> people follow you now</p></>;
    case 'songs': return <><p>You sang</p><ul className="nyf-list">{s.songs.map((t, i) => <li key={t} style={{ '--n': i } as CSSProperties}>{t}</li>)}</ul></>;
    case 'brands': return <><p>{count(s.brands.length, 'brand')} paid for your work</p><ul className="nyf-list">{s.brands.map((t, i) => <li key={t} style={{ '--n': i } as CSSProperties}>{t}</li>)}</ul></>;
    case 'photo': return <figure className="nyf-photo"><img src={`/api/newyear/photo/${s.n}`} alt={s.caption} />{s.caption && <figcaption>{s.caption}</figcaption>}</figure>;
    case 'voice': return <><h2>Someone has something to say</h2><audio controls preload="auto" src="/api/newyear/voice" aria-label="Voice note" /></>;
    case 'wish': return <WishSlide year={year} wish={x?.wishes.find((w) => w.year === year)} onSealed={onExtras} />;
    case 'letter': return <LetterSlide text={letter} />;
    case 'end': return <><Sky /><h2 className="nyf-big">Here’s to {year}</h2></>;
  }
}
export function Film({ year, name, onDone }: { year: number; name: string; onDone: () => void }) {
  const box = useRef<HTMLDialogElement>(null), stage = useRef<HTMLDivElement>(null), [at, setAt] = useState(0);
  const rich = useRich(), ig = useGet<any>('/api/instagram/overview'), extras = useExtras(), letter = useLetter(), deals = useAll('deal'), was = String(year - 1);
  const ready = (!!rich.data || !!rich.error) && (!!ig.data || !!ig.error) && (!!extras.data || !!extras.error);
  const list = useMemo(() => slides(recap(rich.sample ? [] : rich.posts, was, followerDays(ig.data?.daily ?? [], ig.data?.growth ?? [])), paidBy(deals, year - 1), extras.data, !!letter), [rich.data, ig.data, extras.data, deals, letter, was]);
  const s = list[Math.min(at, list.length - 1)], last = at >= list.length - 1, go = (n: number) => { if (ready) setAt(Math.max(0, Math.min(list.length - 1, at + n))); };
  useEffect(() => { const d = box.current!; d.showModal(); return () => d.close(); }, []);
  useEffect(() => { stage.current?.focus(); }, [at]);
  // The next photo is fetched early, so a tap never lands on an empty screen.
  useEffect(() => { const n = list[at + 1]; if (n?.kind === 'photo') new Image().src = `/api/newyear/photo/${n.n}`; }, [at, list]);
  return <dialog ref={box} className="nyf" aria-label={`Your ${was}`} onCancel={(e) => { e.preventDefault(); onDone(); }} onKeyDown={(e) => { if (/^(TEXTAREA|AUDIO)$/.test((e.target as HTMLElement).tagName)) return; if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}>
    <div className="nyf-top"><div className="nyf-dots" role="img" aria-label={`${at + 1} of ${list.length}`}>{list.map((_, i) => <i key={i} className={i <= at ? 'on' : ''} />)}</div><button className="btn small" onClick={onDone}>Close</button></div>
    <div key={`${at}-${s.kind}`} ref={stage} tabIndex={-1} className={`nyf-stage k-${s.kind}`} onClick={(e) => { if (!last && s.kind !== 'wish' && !(e.target as HTMLElement).closest('button, audio, textarea, label')) go(1); }}><View s={s} year={year} name={name} letter={letter} x={extras.data} onExtras={extras.setData} /></div>
    <div className="nyf-foot">{at > 0 ? <button className="btn" onClick={() => go(-1)}>Back</button> : <span />}{last ? (extras.data?.lanterns ? <a className="btn solid" href="/api/newyear/lanterns">There’s one more thing</a> : <button className="btn solid" onClick={onDone}>Done</button>) : <button className="btn solid" disabled={!ready} onClick={() => go(1)}>{s.kind === 'intro' ? (ready ? 'Start' : 'Getting it ready…') : 'Next'}</button>}</div>
  </dialog>;
}

function Opened({ w }: { w: Wish }) { const [open, setOpen] = useState(false); return open ? <blockquote className="nyf-said">{w.text}</blockquote> : <button className="btn small" onClick={() => setOpen(true)}>Open your {w.year} wish</button>; }
/** On the New Year band, once a sealed wish has reached its day. */
export function WishOpen() { const w = useExtras().data?.wishes.find((x) => x.text); return w ? <Opened key={w.year} w={w} /> : null; }
/** A page of its own, from midnight on. It has its own way back. */
export function Lanterns() {
  const me = useMe(), there = useExtras(!!me?.owner).data?.lanterns;
  return there && season((window as any).avniNow?.() ?? Date.now())?.phase !== 'countdown' ? <a className="btn small" href="/api/newyear/lanterns">2027 lanterns</a> : null;
}
/** Under Your account: sealed ones by date, opened ones to read. */
export function OldWishes() {
  const me = useMe(), all = useExtras(!!me?.owner).data?.wishes ?? [];
  return <><Lanterns />{all.length > 0 && <ul className="nyf-wishes">{all.map((w) => <li key={w.year}>{w.text ? <Opened w={w} /> : `Your ${w.year} wish is sealed until ${full(w.opens)}.`}</li>)}</ul>}</>;
}
