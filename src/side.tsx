// The one menu on a computer: every place with its pages listed, and the rest a click away under More. Phones use the bar at the bottom and the tabs instead.
import { useState, type ReactNode } from 'react';
import type { Me } from '../shared/access.ts';
import { pageKey, placeOf, placesFor, type Page, type Place } from './places';

export function SideNav({ me, route, link }: { me: Me | null; route: string[]; link: (t: Place) => ReactNode }) {
  const at = pageKey(route), here = placeOf(route).key, places = placesFor(me).filter((p) => p.key !== 'you' || here === 'you');
  const inMore = places.find((t) => t.key === here)?.more.some(([, xs]) => xs.some(([k]) => k === at)) ?? false;
  // What she opened or closed by hand counts until she goes to another place.
  const [by, setBy] = useState({ here, key: '', set: false }), wide = by.set && by.here === here ? by.key : inMore ? here : '';
  const row = ([k, name, note]: Page) => <a key={k} href={`#/${k.replace(/\/$/, '')}`} title={note} aria-current={k === at ? 'page' : undefined}>{name}</a>;
  return <nav aria-label="Sections">{places.map((t) => {
    const open = wide === t.key, lone = !open && t.more.flatMap(([, xs]) => xs).find(([k]) => k === at);
    return <div className={`place${open ? ' open' : wide ? ' folded' : t.key === here ? ' near' : ''}`} key={t.key}>{link(t)}
      {t.main.length > 1 && <div className="pages">{t.main.map(row)}{lone && row(lone)}
        {open && t.more.map(([g, xs]) => <div className="group" key={g} role="group" aria-label={g}><small>{g}</small>{xs.map(row)}</div>)}
        {t.more.length > 0 && <button type="button" aria-expanded={open} aria-label={`${open ? 'Fewer' : 'More'} pages in ${t.name}`} onClick={() => setBy({ here, key: open ? '' : t.key, set: true })}>{open ? 'Less' : 'More'}</button>}</div>}</div>;
  })}</nav>;
}
