// Each section is its own download. The first one opens right away; the rest follow quietly, so moving around stays instant and works offline.
import { Component, lazy, type ComponentType, type ReactNode } from 'react';

const all: (() => Promise<unknown>)[] = [];
/** A screen or sheet that is fetched when it's first needed. */
function part<P>(get: () => Promise<ComponentType<P>>) {
  let got: Promise<{ default: ComponentType<P> }> | undefined;
  const load = () => (got ??= get().then((c) => ({ default: c }), (e) => { got = undefined; throw e; }));
  all.push(load); return lazy(load);
}
type Screen = { route: string[] }; type Sheet = { id: string; onClose: () => void };
export const Home = part<Screen>(() => import('./screens/Home').then((m) => m.Home));
export const Content = part<Screen>(() => import('./screens/Content').then((m) => m.Content));
export const CalendarPages = part<Screen>(() => import('./screens/Calendar').then((m) => m.CalendarPages));
export const Music = part<Screen>(() => import('./screens/Music').then((m) => m.Music));
export const Instagram = part<Screen>(() => import('./screens/Instagram').then((m) => m.Instagram));
export const Agents = part<Screen>(() => import('./screens/Agents').then((m) => m.Agents));
export const Brands = part<Screen>(() => import('./screens/Brands').then((m) => m.Brands));
export const Insights = part<Screen>(() => import('./screens/Insights').then((m) => m.Insights));
export const Team = part<Screen>(() => import('./screens/Team').then((m) => m.Team));
export const Profile = part<Screen>(() => import('./screens/Profile').then((m) => m.Profile));
export const IdeaSheet = part<Sheet>(() => import('./screens/Content').then((m) => m.IdeaSheet));
export const SongSheet = part<Sheet>(() => import('./screens/Music').then((m) => m.SongSheet));
export const DealSheet = part<Sheet>(() => import('./screens/Brands').then((m) => m.DealSheet));
export const InvoiceSheet = part<Sheet>(() => import('./screens/Brands').then((m) => m.InvoiceSheet));
export const ExperimentSheet = part<Sheet>(() => import('./screens/Insights').then((m) => m.ExperimentSheet));

/** Fetches the remaining sections one at a time. One that fails is tried again when it's opened. */
export async function loadRest() { for (const load of all) await load().catch(() => {}); }

/** Around each section: offers another try if it can't be fetched: no connection, or an update replaced the files. */
export class Part extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: Error) { console.error(e); }
  render() {
    if (this.state.failed) return <section className="empty" role="alert"><p>This part didn’t open. Check your connection, then try again.</p><button className="btn solid" onClick={() => location.reload()}>Try again</button></section>;
    return this.props.children;
  }
}
