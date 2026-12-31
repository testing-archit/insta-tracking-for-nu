// The link page. The public one is drawn on the server; the studio shows the same thing as a preview.
import type { PublicLinks } from '../../shared/areas/stage';
import { dm, fromIso, full } from '../../shared/format';

export function LinksView({ k, art, day }: { k: PublicLinks; art: (id: string) => string; day: string }) {
  return <article className="linkpage">{k.photo && <img className="face-big" src="/api/photo" alt={k.name} />}<h1>{k.name}</h1>{k.line && <p>{k.line}</p>}
    {k.links.length > 0 && <ul className="big-links">{k.links.map((l) => <li key={l.url + l.name}><a href={l.url} target="_blank" rel="noreferrer noopener">{l.name}</a></li>)}</ul>}
    {k.releases.length > 0 && <section><h2>Songs</h2><ul className="tunes">{k.releases.map((r) => <li key={r.id}>{r.art && <img src={art(r.id)} alt="" />}<div><b>{r.title || 'Untitled'}</b><small>{r.date > day ? `Out ${dm(r.date)}` : r.date && full(r.date)}</small>{r.links.length > 0 && <p>{r.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer noopener">{l.name}</a>)}</p>}</div></li>)}</ul></section>}
    {k.gigs.length > 0 && <section><h2>Coming up</h2><ul className="dates">{k.gigs.map((g) => <li key={g.id}><time dateTime={g.date}><b>{fromIso(g.date).getDate()}</b>{fromIso(g.date).toLocaleDateString('en-IN', { month: 'short' })}</time><span><b>{g.title || g.place || 'Live'}</b><small>{[g.title && g.place, g.city, g.start].filter(Boolean).join(', ')}</small></span>{g.tickets && <a className="btn small" href={g.tickets} target="_blank" rel="noreferrer noopener">Tickets</a>}</li>)}</ul></section>}
    {(k.instagram || k.email) && <p className="say">{k.instagram && <a href={`https://www.instagram.com/${encodeURIComponent(k.instagram)}/`} target="_blank" rel="noreferrer noopener">@{k.instagram}</a>}{k.email && <a href={`mailto:${k.email}`}>{k.email}</a>}</p>}</article>;
}
