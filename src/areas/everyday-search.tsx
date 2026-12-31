// One search over everything on this device. It only knows what this person’s device holds, so it can’t show what they may not see.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { can } from '../../shared/access';
import { useApp } from '../App';
import { get } from '../api';
import { useResults } from '../screens/Insights';
import { list, useMe, useSynced, when, type Kind } from '../store';
import { Sheet } from '../ui';
import { Empty, Hint } from '../parts';

type X = Record<string, any>;
interface Hit { key: string; group: string; title: string; note: string; go: () => void; rank: number }
interface Source { kind: Kind; group: string; title: (x: X) => string; text: (x: X) => (string | undefined)[]; note?: (x: X) => string; open: [string] | ((x: X) => string) }
const day = (d?: string) => (d ? when(d) : ''), lines = (v?: { text?: string }[]) => (v ?? []).map((x) => x.text ?? '').join(' ');
// open: a kind that has its own editor, or the page where the record lives.
const SOURCES: Source[] = [
  { kind: 'project', group: 'Projects', title: (x) => x.title, text: (x) => [x.hook, x.script, x.caption, x.brief, x.credits, x.series, x.pillar, lines(x.shots)], note: (x) => [x.stage, day(x.publishedOn || x.date)].filter(Boolean).join(', '), open: ['project'] },
  { kind: 'idea', group: 'Ideas', title: (x) => x.title, text: (x) => [x.note, x.link, x.series, x.mood, x.board, x.campaign, x.pillar], note: (x) => x.status, open: ['idea'] },
  { kind: 'song', group: 'Songs', title: (x) => x.title, text: (x) => [x.artist, x.writers, x.mood, x.lyrics, x.notes, x.rightsNotes], note: (x) => x.artist || x.stage, open: ['song'] },
  { kind: 'take', group: 'Recordings', title: (x) => x.title, text: (x) => [x.notes, lines(x.marks), lines(x.cues)], open: (x) => `music/take/${x.fileId}` },
  { kind: 'original', group: 'Your songs', title: (x) => x.title, text: (x) => [x.text, x.notes], open: () => 'music/originals' },
  { kind: 'setlist', group: 'Setlists', title: (x) => x.title, text: (x) => [x.place, (x.items ?? []).map((i: X) => `${i.title} ${i.note}`).join(' ')], note: (x) => [x.place, day(x.date)].filter(Boolean).join(', '), open: (x) => `music/setlist/${x.id}` },
  { kind: 'todo', group: 'My list', title: (x) => x.title, text: () => [], note: (x) => (x.done ? 'Done' : day(x.date)), open: () => 'home' },
  { kind: 'deal', group: 'Brand deals', title: (x) => x.brand, text: (x) => [x.contact, x.email, x.brief, x.notes, x.asks, lines(x.deliverables)], note: (x) => x.stage, open: ['deal'] },
  { kind: 'invoice', group: 'Invoices', title: (x) => `Invoice ${x.number}`, text: (x) => [x.to, x.notes, (x.lines ?? []).map((l: X) => l.what).join(' ')], note: (x) => [String(x.to ?? '').split('\n')[0], x.status].filter(Boolean).join(', '), open: (x) => `brands/invoice/${x.id}` },
  { kind: 'money', group: 'Money', title: (x) => x.what || x.type, text: (x) => [x.category, x.type], note: (x) => [x.amount && `₹${x.amount}`, day(x.date)].filter(Boolean).join(', '), open: () => 'brands/money' },
  { kind: 'contract', group: 'Contracts', title: (x) => x.title, text: (x) => [x.text, x.read?.summary], open: () => 'brands/contracts' },
  { kind: 'collab', group: 'Collabs', title: (x) => x.name, text: (x) => [x.handle, x.idea, x.notes], note: (x) => x.stage, open: () => 'content/collabs' },
  { kind: 'template', group: 'Templates', title: (x) => x.title, text: (x) => [x.hook, x.script, x.caption], open: () => 'content/templates' },
  { kind: 'board', group: 'Moodboards', title: (x) => x.title, text: (x) => [x.note, (x.items ?? []).map((i: X) => i.note).join(' ')], open: () => 'content/boards' },
  { kind: 'carousel', group: 'Carousels', title: (x) => x.title, text: (x) => [(x.slides ?? []).map((i: X) => `${i.title} ${i.text}`).join(' ')], open: () => 'content/carousels' },
  { kind: 'storyplan', group: 'Stories', title: (x) => x.title, text: (x) => [lines(x.frames)], note: (x) => day(x.date), open: () => 'content/stories' },
  { kind: 'snippet', group: 'Saved lines', title: (x) => x.title || x.text, text: (x) => [x.text], open: (x) => (x.type === 'hook' ? 'content/hooks' : 'instagram/questions') },
  { kind: 'experiment', group: 'Experiments', title: (x) => x.title, text: (x) => [x.why, x.change, x.outcome], note: (x) => x.status, open: ['experiment'] },
  { kind: 'shootday', group: 'Filming days', title: (x) => (x.place ? `Filming at ${x.place}` : 'Filming day'), text: (x) => [(x.items ?? []).map((i: X) => `${i.place} ${i.outfit}`).join(' ')], note: (x) => day(x.date), open: () => 'calendar/filming' },
  { kind: 'report', group: 'Reports', title: (x) => x.note, text: (x) => [(x.sections ?? []).flatMap((s: X) => s.items.map((i: X) => i.text)).join(' ')], note: (x) => day(x.day), open: (x) => `agents/reports/${x.agent}` },
];
const PAGES: [name: string, path: string, need?: 'money' | 'inbox' | 'agents' | 'admin'][] = [
  ['Projects', 'content/projects'], ['Ideas', 'content/ideas'], ['Openings', 'content/hooks'], ['Templates', 'content/templates'], ['Moodboards', 'content/boards'], ['Carousels', 'content/carousels'], ['Story plans', 'content/stories'], ['Collabs', 'content/collabs'],
  ['Calendar', 'calendar/calendar'], ['Plan the week', 'calendar/week'], ['Tasks', 'calendar/tasks'], ['Pipeline', 'calendar/pipeline'], ['Filming days', 'calendar/filming'], ['Key dates and festivals', 'calendar/dates'], ['Publishing log', 'calendar/log'],
  ['Songs', 'music/songs'], ['Recordings', 'music/recordings'], ['Practice and tanpura', 'music/practice'], ['Vocal range', 'music/range'], ['Setlists', 'music/setlists'], ['Song requests', 'music/requests'], ['Instagram overview', 'instagram'], ['Instagram posts', 'instagram/posts'], ['Comments', 'instagram/comments', 'inbox'], ['Messages', 'instagram/messages', 'inbox'],
  ['Results', 'insights/results'], ['Best times', 'insights/times'], ['Worth remaking', 'insights/remake'], ['Goal', 'insights/goal'], ['Experiments', 'insights/experiments'], ['Weekly memo', 'insights/memo'], ['Deals', 'brands/deals', 'money'], ['Invoices', 'brands/invoices', 'money'], ['Money and expenses', 'brands/money', 'money'], ['Rates', 'brands/rates', 'money'], ['Contracts', 'brands/contracts', 'money'], ['Media kit', 'profile/kit', 'money'],
  ['Agents', 'agents/team', 'agents'], ['Ask', 'agents/ask', 'agents'], ['Team', 'team', 'admin'], ['My voice', 'profile/voice'], ['Your account and dark mode', 'profile/account'], ['Settings, reminders and quiet hours', 'profile/settings', 'admin'],
];
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Every word has to be there. A title that starts with it comes first, then titles that hold it, then the rest. */
export function score(want: string[], title: string, text: string) { const t = plain(title), all = `${t} ${plain(text)}`; return !want.every((w) => all.includes(w)) ? 0 : t.startsWith(want.join(' ')) ? 4 : want.every((w) => t.includes(w)) ? 3 : 1; }
const around = (text: string, w: string) => { const flat = text.replace(/\s+/g, ' '), i = plain(flat).indexOf(w); return i < 0 ? '' : `${i > 30 ? '…' : ''}${flat.slice(Math.max(0, i - 30), i + 70)}${flat.length > i + 70 ? '…' : ''}`; };

export function Search({ onClose }: { onClose: () => void }) {
  const { edit, go } = useApp(), me = useMe(), synced = useSynced(), { posts } = useResults(), [q, setQ] = useState(''), [heard, setHeard] = useState<{ fileId: string; name: string; start: number; text: string }[]>([]), box = useRef<HTMLDivElement>(null);
  const want = plain(q).split(/\s+/).filter(Boolean), words = want.join(' ');
  useEffect(() => { setHeard([]); if (words.length < 3) return; let on = true; const t = setTimeout(() => void get(`/api/transcripts?q=${encodeURIComponent(q.trim())}`).then((r) => { if (on) setHeard(r); }).catch(() => {}), 250); return () => { on = false; clearTimeout(t); }; }, [words]);
  const hits = useMemo(() => {
    const out: Hit[] = []; if (!words) return out;
    for (const [name, path, need] of PAGES) { const r = (!need || can(me, need)) && score(want, name, ''); if (r) out.push({ key: path, group: 'Go to', title: name, note: '', rank: r, go: () => go(path) }); }
    for (const s of SOURCES) for (const x of list(s.kind) as X[]) { const title = s.title(x) || 'Untitled', text = s.text(x).filter(Boolean).join(' · '), rank = score(want, title, text); if (rank) out.push({ key: x.id, group: s.group, title, note: [x.sample && 'Sample', s.note?.(x), rank === 1 ? around(text, want.find((w) => !plain(title).includes(w)) ?? want[0]) : ''].filter(Boolean).join('. '), rank, go: () => (typeof s.open === 'function' ? go(s.open(x)) : edit(s.open[0] as 'idea', x.id)) }); }
    for (const p of posts) if (p.igMediaId && !p.projectId) { const rank = score(want, p.title, ''); if (rank) out.push({ key: p.key, group: 'Instagram posts', title: p.title, note: [day(p.date), p.metrics.views === undefined ? '' : `${p.metrics.views.toLocaleString('en-IN')} views`].filter(Boolean).join(', '), rank, go: () => go(`instagram/posts/${p.igMediaId}`) }); }
    return out;
  }, [words, me, posts, synced]);
  const said: Hit[] = heard.map((h, i) => ({ key: `said-${i}`, group: 'Said in a recording', title: `“${h.text}”`, note: `${h.name}, at ${Math.floor(h.start / 60)}:${String(Math.floor(h.start % 60)).padStart(2, '0')}`, rank: 1, go: () => go(`music/take/${h.fileId}/${h.start}`) }));
  const by = new Map<string, Hit[]>(); for (const h of [...hits, ...said]) by.set(h.group, [...(by.get(h.group) ?? []), h]);
  const groups = [...by].map(([name, its]) => ({ name, its: [...its].sort((a, b) => b.rank - a.rank), top: Math.max(...its.map((x) => x.rank)) })).sort((a, b) => b.top - a.top), few = groups.length < 3 ? 12 : 5;
  const pick = (h: Hit) => { onClose(); h.go(); };
  const keys = (e: KeyboardEvent) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const all = [...box.current!.querySelectorAll<HTMLElement>('input, .row')], at = all.indexOf(document.activeElement as HTMLElement); all[Math.max(0, Math.min(all.length - 1, at + d))]?.focus(); };
  return <Sheet label="Search" onClose={onClose}><div className="ev-search" ref={box} onKeyDown={keys}>
    <form role="search" onSubmit={(e) => { e.preventDefault(); const h = groups[0]?.its[0]; if (h) pick(h); }}><input type="search" autoFocus aria-label="Search everything" placeholder="Songs, projects, brands, something you said…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" autoCapitalize="none" enterKeyHint="search" /></form>
    <p className="sr" role="status">{words ? `${hits.length + said.length} found` : ''}</p>
    {!words ? <Hint>Searches what’s on this device, so it works without a connection. Words inside recordings need one.</Hint> : groups.length ? groups.map((g) => <div key={g.name}><h3>{g.name}<small>{g.its.length}</small></h3><ul className="rows">{g.its.slice(0, few).map((h) => <li key={h.key}><button className="row" onClick={() => pick(h)}><span><strong>{h.title}</strong>{h.note && <small className="clip">{h.note}</small>}</span></button></li>)}</ul>{g.its.length > few && <Hint>{g.its.length - few} more. Add a word to narrow it down.</Hint>}</div>) : <Empty>Nothing here matches “{q.trim()}”.</Empty>}
  </div></Sheet>;
}
