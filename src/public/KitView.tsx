// What a brand sees on the media kit. Used by the public page, which the server draws, and by the preview in the studio.
import { full } from '../../shared/format';
import type { Item } from '../../shared/schema';

export type View = Pick<Item<'kit'>, 'name' | 'handle' | 'city' | 'bio' | 'about' | 'email' | 'photo' | 'stats' | 'statsDate' | 'work' | 'rates'>;
/** What the server hands over for a public kit. `form` is whether brands can write from it. */
export interface ShownKit extends View { title: string; form: boolean }
export function KitView({ k }: { k: View }) {
  const work = k.work.filter((w) => w.brand), rates = k.rates.filter((r) => r.what), stats = k.stats.filter((s) => s.value);
  return (
    <article className="kit">
      <div className={k.photo ? 'kit-top has-photo' : 'kit-top'}><div><h2>{k.name}</h2><p className="kit-bio">{k.bio}</p><p>{k.city}</p><p><a href={`https://www.instagram.com/${encodeURIComponent(k.handle)}/`} target="_blank" rel="noreferrer">@{k.handle}</a></p></div>{k.photo && <img src={k.photo} alt={k.name} />}</div>
      {k.about && <p className="kit-about">{k.about}</p>}
      {stats.length > 0 && <><dl className="kit-stats">{stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>{k.statsDate && <p className="hint">Instagram numbers on {full(k.statsDate)}</p>}</>}
      {rates.length > 0 && <><h3>What I make</h3><ul className="kit-list">{rates.map((r) => <li key={r.what}><span>{r.what}</span>{r.price && <b>{r.price}</b>}</li>)}</ul></>}
      {work.length > 0 && <><h3>Who I’ve worked with</h3><ul className="kit-list">{work.map((w) => <li key={w.brand}><span>{w.brand}</span><small>{w.what}</small></li>)}</ul></>}
      {k.email && <a className="btn solid big" href={`mailto:${k.email}`}>Email me about a collab</a>}
    </article>
  );
}
export const Closed = () => <main className="public"><p className="lead">This page isn’t public right now.</p></main>;
