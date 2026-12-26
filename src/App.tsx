import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { blank } from '../shared/constants';
import { clearSamples, create, forget, getItem, getPrefs, isEmpty, loadSamples, remove, signedInAgain, sync, useAll, usePrefs, useRefused, useStatus, useSynced, useUnsent, type Item } from './store';
import { useSound } from './audio';
import { Icon, type IconName } from './icons';
import { Account } from './instagram';
import { post, useGet } from './api';
import { n0 } from './charts';
import { Sheet, Toasts } from './ui';
import { Agents } from './screens/Agents';
import { Home } from './screens/Home';
import { Content, IdeaSheet } from './screens/Content';
import { Music, SongSheet } from './screens/Music';
import { CalendarPages } from './screens/Calendar';
import { Brands, DealSheet, InvoiceSheet } from './screens/Brands';
import { Insights, ExperimentSheet } from './screens/Insights';
import { Instagram } from './screens/Instagram';
import { useOverview } from './screens/Pulse';
import { Profile } from './screens/Profile';

const SHEETS = { idea: IdeaSheet, song: SongSheet, deal: DealSheet, invoice: InvoiceSheet, experiment: ExperimentSheet };
type SheetKind = keyof typeof SHEETS;
export type Openable = SheetKind | 'project';
interface AppCtx { edit: (kind: Openable | 'page', id: string) => void; make: <K extends Openable>(kind: K, fields?: Partial<Item<K>>) => void; go: (path: string) => void }
const Ctx = createContext<AppCtx>(null!);
export const useApp = () => useContext(Ctx);

const TABS: { path: IconName; name: string; Screen: (p: { route: string[] }) => ReactNode }[] = [
  { path: 'home', name: 'Home', Screen: Home },
  { path: 'content', name: 'Content', Screen: Content },
  { path: 'calendar', name: 'Calendar', Screen: CalendarPages },
  { path: 'music', name: 'Music', Screen: Music },
  { path: 'instagram', name: 'Instagram', Screen: Instagram },
  { path: 'agents', name: 'Agents', Screen: Agents },
  { path: 'brands', name: 'Brands', Screen: Brands },
  { path: 'insights', name: 'Insights', Screen: Insights },
  { path: 'profile', name: 'Profile', Screen: Profile },
];
const ON_PHONE = 4; // the rest sit behind More
const readRoute = () => { const r = location.hash.replace(/^#\//, '').split('/').map(decodeURIComponent); return `${r[0]}/${r[1]}` === 'insights/comments' ? ['instagram', 'comments'] : TABS.some((t) => t.path === r[0]) ? r : ['home']; };
const tabOf = (r: string[]) => TABS.findIndex((t) => t.path === r[0]);

const Brand = () => <a className="brand" href="#/home"><img src="/icon-192.png" alt="" />Avni’s Studio</a>;
function Nav({ at }: { at: number }) {
  const [more, setMore] = useState(false), { playing } = useSound(), ig = useOverview().data, waiting = useGet<{ replied: boolean; hidden: boolean }[]>(ig?.connected ? '/api/comments' : null, () => 120_000).data?.filter((c) => !c.replied && !c.hidden).length ?? 0;
  useEffect(() => { const f = () => setMore(false); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const link = (t: (typeof TABS)[number], i: number, cls = '') => <a key={t.path} className={cls} href={`#/${t.path}`} aria-current={at === i ? 'page' : undefined} onClick={() => setMore(false)}><Icon name={t.path} /><span>{t.name}</span>{t.path === 'music' && playing && <i title="Tanpura is playing" />}{t.path === 'instagram' && waiting > 0 && <span className="count" title="Comments waiting for a reply">{waiting > 99 ? '99+' : waiting}</span>}</a>;
  const p = ig?.connected ? ig.profile : null, who = p && <a className="who" href="#/instagram">{p.picture && <img src="/api/instagram/picture" alt="" />}<span><b>{p.name || `@${ig!.account!.username}`}</b>{p.followers !== null && <small>{n0(p.followers)} followers</small>}</span></a>;
  return (
    <>
      <div className="sidebar"><Brand />{who}<nav aria-label="Sections">{TABS.map((t, i) => link(t, i))}</nav>{!who && <Account />}{ig?.problem && <Account />}</div>
      <nav className="tabbar" aria-label="Sections">{TABS.slice(0, ON_PHONE).map((t, i) => link(t, i))}<button aria-current={at >= ON_PHONE ? 'page' : undefined} onClick={() => setMore(true)}><Icon name="more" /><span>{at >= ON_PHONE ? TABS[at].name : 'More'}</span></button></nav>
      {more && <Sheet label="More" onClose={() => setMore(false)}><nav className="more" aria-label="More sections">{TABS.slice(ON_PHONE).map((t, i) => link(t, i + ON_PHONE))}</nav><Account /></Sheet>}
    </>
  );
}
export function Head({ title, children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) {
  return <header className="head"><div><h1>{title ?? TABS[tabOf(readRoute())].name}</h1>{children && <p>{children}</p>}</div>{action}</header>;
}
function SampleBar({ home }: { home: boolean }) {
  const prefs = usePrefs(), projects = useAll('project'), ideas = useAll('idea'), any = [...projects, ...ideas].some((x) => x.sample);
  if (prefs.samples !== 'on' || !any) return null;
  return <p className="samplebar noprint"><span>{home ? 'This is made-up sample content. It clears itself when you add something of your own.' : 'Showing made-up samples.'}</span><button className="btn small quiet" onClick={clearSamples}>Clear samples</button></p>;
}
const PASSIVE = ['stage', 'status', 'pay', 'pillar', 'format', 'ideaId', 'projectId', 'measure', 'date', 'due', 'number', 'dealId', 'from', 'payTo', 'to'];
const isBlank = (it: any, kind: SheetKind) => Object.entries(blank[kind]).every(([k, v]) => PASSIVE.includes(k) || JSON.stringify(it[k] ?? v) === JSON.stringify(v));

export function App() {
  const [auth, setAuth] = useState<'loading' | 'in' | 'out'>('loading'), [route, setRoute] = useState(readRoute), [open, setOpen] = useState<{ kind: SheetKind; id: string } | null>(null);
  const status = useStatus(), unsent = useUnsent(), synced = useSynced(), refused = useRefused(), tab = tabOf(route);
  useEffect(() => {
    if (/^#invite=/.test(location.hash)) { setAuth('out'); return; }
    fetch('/api/me').then((r) => r.json()).then((m) => { setAuth(m.signedIn ? 'in' : 'out'); if (m.signedIn) void sync(); }).catch(() => setAuth(localStorage.getItem('avni-data') ? 'in' : 'out'));
  }, []);
  useEffect(() => { if (status === 'signedout') setAuth('out'); }, [status]);
  useEffect(() => { if (synced && !getPrefs().samples && isEmpty()) void loadSamples(); }, [synced]);
  useEffect(() => { const f = () => { setRoute(readRoute()); setOpen(null); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);

  if (auth === 'loading') return null;
  if (auth === 'out') return <><Door onIn={() => { setAuth('in'); setRoute(readRoute()); void signedInAgain(); }} /><Toasts /></>;
  const close = () => { if (open) { const it = getItem(open.kind, open.id); if (it && isBlank(it, open.kind)) remove(open.id); } setOpen(null); };
  const go = (path: string) => { location.hash = `#/${path}`; };
  const edit: AppCtx['edit'] = (kind, id) => (kind === 'page' ? go(id) : kind === 'project' ? go(`content/project/${id}`) : setOpen({ kind, id }));
  const app: AppCtx = { edit, go, make: (kind, fields) => edit(kind, create(kind, fields as any)) };
  const { Screen, path } = TABS[tab], Open = open && SHEETS[open.kind];
  return (
    <Ctx.Provider value={app}>
      <div className="app">
        <Nav at={tab} />
        <main>
          {status === 'offline' && <p className="offline" role="status">{unsent ? `No connection. ${unsent} ${unsent === 1 ? 'change is' : 'changes are'} saved here and will sync later.` : 'No connection. You can keep working.'}</p>}
          {refused.length > 0 && <p className="offline" role="alert">Something you just changed is only on this device: the server could not save it. Shorten very long text, then change it again.</p>}
          {path !== 'instagram' && <SampleBar home={path === 'home'} />}
          <Screen key={route.slice(0, 3).join('/')} route={route} />
        </main>
      </div>
      {Open && <Open key={open.id} id={open.id} onClose={close} />}
      <Toasts />
    </Ctx.Provider>
  );
}

function Door({ onIn }: { onIn: () => void }) {
  const [invite] = useState(() => /^#invite=([\w-]+)/.exec(location.hash)?.[1]);
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await post(invite ? '/api/setup' : '/api/login', { invite, passcode: pass });
      if (invite) forget();
      history.replaceState(null, '', '/');
      onIn();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <main className="door">
      <div className="door-in">
        <img src="/icon-192.png" alt="" />
        <h1>Avni’s Studio</h1>
        <p>{invite ? 'Welcome, Avni. Choose a passcode that only you know.' : 'Enter your passcode to continue.'}</p>
        <form onSubmit={submit}>
          <input type="text" name="username" autoComplete="username" defaultValue="avni" hidden readOnly />
          <label htmlFor="pass">Passcode</label>
          <input id="pass" type="password" autoComplete={invite ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)} minLength={invite ? 6 : 1} required autoFocus />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn solid" disabled={busy}>{invite ? 'Open my app' : 'Sign in'}</button>
        </form>
      </div>
    </main>
  );
}
