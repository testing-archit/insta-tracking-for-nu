import { today } from '../shared/format';
import { createContext, startTransition, Suspense, useContext, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { blank } from '../shared/constants';
import { clearSamples, create, getItem, getPrefs, isEmpty, loadSamples, remove, signedInAs, useAll, useMe, usePrefs, useRefused, useStatus, useSynced, useUnsent, type Item } from './store';
import { useSound } from './audio';
import { Icon } from './icons';
import { pageOf, placeOf, placesFor, type Place } from './places';
import { SideNav } from './side';
import { Account } from './instagram';
import { useGet } from './api';
import { can, type Access, type Me } from '../shared/access';
import { n0 } from './charts';
import { Toasts } from './ui';
import { Agents, Brands, CalendarPages, Content, DealSheet, ExperimentSheet, Home, IdeaSheet, Insights, Instagram, InvoiceSheet, loadRest, Music, Part, Profile, SongSheet, Team } from './sections';
import { useOverview } from './screens/Pulse';
import { SignIn } from './screens/SignIn';
import { Unfinished } from './areas/safety-uploads';
import { Everywhere, SearchButton, SideTools } from './areas/everyday';
import { Wins } from './areas/celebrate';
import { count } from './parts';

const SHEETS = { idea: IdeaSheet, song: SongSheet, deal: DealSheet, invoice: InvoiceSheet, experiment: ExperimentSheet };
type SheetKind = keyof typeof SHEETS;
export type Openable = SheetKind | 'project';
interface AppCtx { edit: (kind: Openable | 'page', id: string) => void; make: <K extends Openable>(kind: K, fields?: Partial<Item<K>>) => void; go: (path: string) => void }
const Ctx = createContext<AppCtx>(null!);
export const useApp = () => useContext(Ctx);

const SCREENS: Record<string, { Screen: ComponentType<{ route: string[] }>; need?: Access | 'admin' }> = {
  home: { Screen: Home }, content: { Screen: Content }, calendar: { Screen: CalendarPages }, music: { Screen: Music }, instagram: { Screen: Instagram }, agents: { Screen: Agents, need: 'agents' },
  brands: { Screen: Brands, need: 'money' }, insights: { Screen: Insights }, team: { Screen: Team, need: 'admin' }, profile: { Screen: Profile },
};
const readRoute = () => { const r = location.hash.replace(/^#\//, '').split('/').map(decodeURIComponent); return `${r[0]}/${r[1]}` === 'insights/comments' ? ['instagram', 'comments'] : Object.hasOwn(SCREENS, r[0]) ? r : ['home']; };

/** Her photo of the day, or one of the days after it. It takes itself away when there is none. */
const Face = ({ ahead = 0 }: { ahead?: number }) => <img src={`/api/photo/${ahead ? `next/${ahead}` : 'today'}?${today()}`} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} />;
export const initials = (name: string) => name.split(' ').filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
/** The short address of a place. */
const door = (p: Place) => p.main[0][0].split('/')[0];
function Nav({ route }: { route: string[] }) {
  const me = useMe(), here = placeOf(route).key, mine = placesFor(me).filter((p) => p.key !== 'you'), { playing } = useSound(), ig = useOverview().data, waiting = useGet<{ replied: boolean; hidden: boolean }[]>(ig?.connected && can(me, 'inbox') ? '/api/comments' : null, () => 120_000).data?.filter((c) => !c.replied && !c.hidden).length ?? 0;
  const link = (t: Place) => <a key={t.key} href={`#/${door(t)}`} aria-current={here === t.key ? 'page' : undefined}><Icon name={t.icon} /><span>{t.name}</span>{t.key === 'music' && playing && <i title="Tanpura is playing" />}{t.key === 'instagram' && waiting > 0 && <span className="count" title="Comments waiting for a reply">{waiting > 99 ? '99+' : waiting}</span>}</a>;
  const p = ig?.connected ? ig.profile : null, who = <a className="who" href="#/home">{p?.picture && <img src="/api/instagram/picture" alt="" />}<span><b>Avni’s Studio</b>{p && p.followers !== null && <small>{n0(p.followers)} followers</small>}</span></a>;
  return (
    <>
      <div className="sidebar">{who}<SideTools /><SideNav me={me} route={route} link={link} /><div className="day-photo"><Face /></div><div className="foot">{(!p || ig?.problem) && can(me, 'admin') && <Account />}{me && <a className="signed" href="#/profile/account" aria-current={here === 'you' ? 'page' : undefined}><i aria-hidden="true">{initials(me.name)}<Face /></i><span>{me.name}<small>Settings and more</small></span></a>}</div></div>
      <nav className="tabbar" aria-label="Sections">{mine.map(link)}</nav>
    </>
  );
}
/** The top of a page. On a phone, Home also carries search and the way to her settings. */
export function Head({ title, children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  const me = useMe(), route = readRoute(), place = placeOf(route), page = pageOf(route);
  return <header className="head"><div>{/* A phone has the tabs to say which page this is; a computer says it here. */}<h1>{title ?? (page && page !== place.name ? <><span className="on-phone">{place.name}</span><span className="on-computer">{page}</span></> : place.name)}</h1>{children && <p>{children}</p>}</div><div className="ev-acts">{action}{place.key === 'home' && <><div className="her-photos">{[0, 1, 2, 3, 4].map((n) => <Face key={n} ahead={n} />)}</div><SearchButton />{me && <a className="my-door" href="#/profile/account" aria-label="Your account and settings">{initials(me.name)}<Face /></a>}</>}</div></header>;
}
function SampleBar({ home }: { home: boolean }) {
  const prefs = usePrefs(), projects = useAll('project'), ideas = useAll('idea'), any = [...projects, ...ideas].some((x) => x.sample);
  if (prefs.samples !== 'on' || !any) return null;
  return <p className="samplebar noprint"><span>{home ? 'This is made-up sample content. It clears itself when you add something of your own.' : 'Showing made-up samples.'}</span><button className="btn small quiet" onClick={clearSamples}>Clear samples</button></p>;
}
const PASSIVE = ['stage', 'status', 'pay', 'pillar', 'format', 'ideaId', 'projectId', 'measure', 'date', 'due', 'number', 'dealId', 'from', 'payTo', 'to'];
const isBlank = (it: any, kind: SheetKind) => Object.entries(blank[kind]).every(([k, v]) => PASSIVE.includes(k) || JSON.stringify(it[k] ?? v) === JSON.stringify(v));

export function App() {
  const [auth, setAuth] = useState<'loading' | 'in' | 'out'>('loading'), [photo, setPhoto] = useState(false), [route, setRoute] = useState(readRoute), [open, setOpen] = useState<{ kind: SheetKind; id: string } | null>(null);
  const status = useStatus(), me = useMe(), unsent = useUnsent(), synced = useSynced(), refused = useRefused(), need = SCREENS[route[0]].need, path = !need || can(me, need) ? route[0] : 'home';
  useEffect(() => {
    fetch('/api/me').then((r) => r.json()).then((m: { me: Me | null; photo: boolean }) => { const invited = /^#invite=/.test(location.hash); setPhoto(m.photo); setAuth(m.me && !invited ? 'in' : 'out'); if (m.me && !invited) void signedInAs(m.me); }).catch(() => setAuth(localStorage.getItem('avni-data') ? 'in' : 'out'));
  }, []);
  // A move keeps the old screen up until the new one is ready, then starts at the top.
  useEffect(() => { scrollTo(0, 0); }, [route]);
  useEffect(() => { if (auth !== 'in') return; const id = setTimeout(() => void loadRest(), 1500); return () => clearTimeout(id); }, [auth]);
  useEffect(() => { if (status === 'signedout') setAuth('out'); }, [status]);
  useEffect(() => { if (synced && can(me, 'admin') && !getPrefs().samples && isEmpty()) void loadSamples(); }, [synced, me]);
  useEffect(() => { const f = () => startTransition(() => { setRoute(readRoute()); setOpen(null); }); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);

  if (auth === 'loading') return null;
  if (auth === 'out') return <><SignIn photo={photo} onIn={(who) => { setAuth('in'); setRoute(readRoute()); void signedInAs(who); }} /><Toasts /></>;
  const close = () => { if (open) { const it = getItem(open.kind, open.id); if (it && isBlank(it, open.kind)) remove(open.id); } setOpen(null); };
  const go = (path: string) => { location.hash = `#/${path}`; };
  const edit: AppCtx['edit'] = (kind, id) => (kind === 'page' ? go(id) : kind === 'project' ? go(`content/project/${id}`) : startTransition(() => setOpen({ kind, id })));
  const app: AppCtx = { edit, go, make: (kind, fields) => edit(kind, create(kind, fields as any)) };
  const { Screen } = SCREENS[path], Open = open && SHEETS[open.kind];
  return (
    <Ctx.Provider value={app}>
      <div className="app">
        <Nav route={path === route[0] ? route : ['home']} />
        <main>
          {status === 'offline' && <p className="offline" role="status">{unsent ? `No connection. ${count(unsent, 'change is', 'changes are')} saved here and will sync later.` : 'No connection. You can keep working.'}</p>}
          {refused.length > 0 && <p className="offline" role="alert">Something you just changed is only on this device: the server could not save it. Shorten very long text, then change it again.</p>}
          <Unfinished />
          {path !== 'instagram' && <SampleBar home={path === 'home'} />}
          <Suspense fallback={null}><Part key={route.slice(0, 3).join('/')}><Screen route={route} /></Part></Suspense>
        </main>
      </div>
      <Everywhere />
      <Suspense fallback={null}>{Open && <Part key={open.id}><Open id={open.id} onClose={close} /></Part>}</Suspense>
      <Wins /><Toasts />
    </Ctx.Provider>
  );
}
