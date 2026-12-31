// The top of Home: one thing to do next, with one button. And, in Instagram, the clearest thing her own posts have taught her.
import { learnt } from '../../shared/say';
import { oneThing } from '../../shared/next';
import type { Event } from '../../shared/plan';
import type { Post } from '../../shared/results';
import { useApp } from '../App';
import { useFiles } from '../api';
import { Cover } from '../cover';
import { today, useAll } from '../store';

export function Now({ events }: { events: Event[] }) {
  const { edit, go, make } = useApp(), projects = useAll('project'), ideas = useAll('idea'), files = useFiles().data?.files, t = oneThing({ projects, events, ideas, now: today() }), p = projects.find((x) => x.id === t.projectId);
  const act = () => (t.open[0] === 'new' ? make('idea') : t.open[0] === 'page' ? go(t.open[1]) : edit(t.open[0], t.open[1]));
  return <section className="now-card" aria-label="Do this next">{p && <Cover p={p} files={files} />}<div><h2>{t.title}</h2><p>{t.about}</p><button className="btn solid" onClick={act}>{t.button}</button></div></section>;
}
export function Learnt({ posts }: { posts: Post[] }) {
  const { make } = useApp(), x = learnt(posts); if (!x) return null;
  return <section className="learnt"><div><h2>{x.text}</h2><p>{x.note}</p></div><button className="btn" onClick={() => make('project', { stage: 'Planning', ...x.start } as object)}>Make another</button></section>;
}
