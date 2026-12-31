// The small pieces every screen is built from. Look here before writing one again.
import { useState, type ReactNode } from 'react';
import { toast } from './ui';

export { addDays, count, dm, fromIso, full, iso, long, n0, n1, today, when } from '../shared/format';

/** Says what went wrong, in the server's own words. */
export const fail = (e: unknown) => toast((e as Error).message);
/** What shows where a list has nothing in it yet. */
export const Empty = ({ children, eg, act }: { children: ReactNode; /** What one could look like: a title and a line under it. */ eg?: [string, string]; act?: [string, () => void] }) => !eg && !act ? <p className="empty">{children}</p>
  : <div className="starter"><p>{children}</p>{eg && <div className="starter-eg"><small>For example</small><strong>{eg[0]}</strong><span>{eg[1]}</span></div>}{act && <button className="btn solid" onClick={act[1]}>{act[0]}</button>}</div>;
/** Things most people can leave alone, folded away until asked for. */
export function More({ title, note, open = false, children }: { title: string; note?: string; open?: boolean; children: ReactNode }) {
  const [on, set] = useState(open);
  return <div className="more-part"><button type="button" aria-expanded={on} onClick={() => set(!on)}><b>{title}</b>{note && <small>{note}</small>}</button>{on && <div>{children}</div>}</div>;
}
/** The quiet line under something that explains it. */
export const Hint = ({ children }: { children: ReactNode }) => <p className="hint">{children}</p>;
/** Two fields side by side where there's room. */
export const Pair = ({ children }: { children: ReactNode }) => <div className="pair">{children}</div>;
/** A heading with something beside it: a button, a count or a key. */
export const SectionHead = ({ title, children }: { title: ReactNode; children?: ReactNode }) => <div className="section-head"><h2>{title}</h2>{children}</div>;

/** For anything that takes a moment: `run` keeps the button off while it works and says what went wrong. `set` is for the rare case that ends later. */
export function useBusy(): [busy: boolean, run: (work: () => Promise<unknown>) => Promise<void>, set: (on: boolean) => void] {
  const [busy, set] = useState(false);
  return [busy, async (work) => { set(true); try { await work(); } catch (e) { fail(e); } finally { set(false); } }, set];
}
/** Hands a file to the browser to save. */
export function saveFile(name: string, what: Blob | string) {
  const a = document.createElement('a'), url = URL.createObjectURL(typeof what === 'string' ? new Blob([what], { type: 'text/plain' }) : what);
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
