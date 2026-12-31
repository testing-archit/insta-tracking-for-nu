import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { post, useGet } from '../api';
import { Icon } from '../icons';
import { toast, useWide } from '../ui';
import { EnquiryNote, FanLine, KeepIt, Left, useEnquiries, WindowBar, type Enquiry } from '../areas/fans';
import { Saved } from './Instagram';
import type { Overview } from './Pulse';

interface Message { id: string; mine: boolean; text: string; at: number; kind: string; reaction: string }
interface Thread { person: string; username: string; until: number; messages: Message[] }
const DAY = 864e5, base = '#/instagram/messages';

// Words for what isn't text. Instagram doesn't tell apps what a "hidden" one was.
const NAMES: Record<string, [one: string, many: string]> = { photo: ['a photo', 'photos'], video: ['a video', 'videos'], audio: ['a voice message', 'voice messages'], file: ['a file', 'files'], share: ['a post', 'posts'] };
const HIDDEN = 'Instagram doesn’t show shared posts, reels and some photos to other apps. Open the chat on Instagram to see them.';
function said(kind: string, mine: boolean, n = 1): string {
  if (kind === 'story') return mine ? 'You reacted to their story' : 'Reacted to your story';
  if (kind === 'mention') return mine ? 'You mentioned them in your story' : 'Mentioned you in their story';
  const [one, many] = NAMES[kind] ?? ['an attachment', 'attachments'];
  return `${mine ? 'You sent' : 'Sent'} ${n > 1 ? `${n} ${many}` : one}`;
}

const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
function dayName(ms: number) {
  const back = Math.round((midnight(Date.now()) - midnight(ms)) / DAY), y = new Date(ms).getFullYear() !== new Date().getFullYear();
  return back === 0 ? 'Today' : back === 1 ? 'Yesterday' : new Date(ms).toLocaleDateString('en-IN', back < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long', ...(y && { year: 'numeric' }) });
}
function brief(ms: number) {
  const m = Math.round((Date.now() - ms) / 60_000);
  return m < 1 ? 'Now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : m < 10080 ? `${Math.floor(m / 1440)}d` : new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
const until = (ms: number) => `${midnight(ms) === midnight(Date.now()) ? '' : 'tomorrow, '}${clock(ms)}`;
const name = (t: Thread) => t.username || 'Someone on Instagram';
const waits = (t: Thread) => !t.messages.at(-1)!.mine;

/** Instagram doesn't share these people's photos, so each gets a letter and a steady colour. */
function Face({ of }: { of: string }) {
  const tone = [...of].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 6;
  return <i className={`dm-face tone-${tone}`} aria-hidden="true">{(/[a-z0-9]/i.exec(of)?.[0] ?? '?').toUpperCase()}</i>;
}

/** One line per message, except that a run of things Instagram won't show becomes a single quiet line. */
function lines(list: Message[]) {
  const out: (Message & { n: number; first: boolean; last: boolean; newDay: boolean })[] = [];
  for (const m of list) {
    const p = out.at(-1), newDay = !p || midnight(p.at) !== midnight(m.at);
    if (p && !newDay && !m.text && !p.text && p.kind === m.kind && p.mine === m.mine && !m.reaction && !p.reaction) { p.n++; p.at = m.at; continue; }
    out.push({ ...m, n: 1, newDay, first: true, last: true });
  }
  const near = (a?: typeof out[0], b?: typeof out[0]) => !!a && !!b && !b.newDay && a.mine === b.mine && !!a.text && !!b.text && b.at - a.at < 10 * 60_000;
  out.forEach((m, i) => { m.first = !near(out[i - 1], m); m.last = !near(m, out[i + 1]); });
  return out;
}

export function Messages({ o, open }: { o: Overview; open?: string }) {
  const { data, reload } = useGet<Thread[]>('/api/instagram/messages', () => 30_000), wide = useWide();
  const [find, setFind] = useState(''), [only, setOnly] = useState<'all' | 'waiting' | 'open' | 'brands'>('all'), [drafts, setDrafts] = useState<Record<string, string>>({});
  const asks = useEnquiries(), brand = (person: string) => asks.data?.find((e) => e.person === person);
  const frame = useRef<HTMLDivElement>(null);
  // On a computer the two panels fill what is left of the window, whatever stands above them.
  useLayoutEffect(() => {
    const fit = () => { const f = frame.current; if (f) f.style.setProperty('--above', `${Math.round(f.getBoundingClientRect().top + scrollY)}px`); };
    fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit);
  });
  if (!o.can.messages) return <p className="missing">Instagram hasn’t allowed this app to read messages{o.notes.messages ? `. It said: ${o.notes.messages}` : ''}. The Meta configuration needs <code>instagram_manage_messages</code>, and “Allow access to messages” has to be on in the Instagram app’s settings.</p>;
  const all = data ?? [], q = find.trim().toLowerCase();
  const shown = all.filter((t) => (only === 'all' || (only === 'waiting' ? waits(t) : only === 'brands' ? brand(t.person) : t.until > 0)) && (!q || t.username.toLowerCase().includes(q) || t.messages.some((m) => m.text.toLowerCase().includes(q))));
  const t = all.find((x) => x.person === open) ?? (wide ? shown[0] : undefined);
  const chips = [['all', 'All', all.length], ['waiting', 'Waiting for you', all.filter(waits).length], ['open', 'Can reply here', all.filter((x) => x.until > 0).length], ['brands', 'Brands', all.filter((x) => brand(x.person)).length]] as const;
  return <>
    {o.notes.messages && <p className="missing">Instagram wouldn’t share your conversations. It said: {o.notes.messages}</p>}
    {data && !all.length && !o.notes.messages && <p className="empty">No conversations yet.</p>}
    {all.length > 0 && <WindowBar threads={all} />}
    {all.length > 0 && <div className="dm" ref={frame}>
      <div className="dm-list">
        <div className="dm-tools">
          <input type="search" aria-label="Search messages" placeholder="Search people and messages" value={find} onChange={(e) => setFind(e.target.value)} />
          <div className="dm-chips" role="group" aria-label="Show">{chips.map(([k, label, n]) => <button key={k} aria-pressed={only === k} onClick={() => setOnly(k)}>{label} <b>{n}</b></button>)}</div>
        </div>
        {shown.length ? <ul>{shown.map((x) => {
          const last = x.messages.at(-1)!;
          return <li key={x.person}><a className="dm-row" href={`${base}/${x.person}`} aria-current={x.person === t?.person ? 'true' : undefined}>
            <Face of={name(x)} />
            <span className="dm-who"><strong className={waits(x) ? 'new' : undefined}>{name(x)}</strong><small>{last.text ? `${last.mine ? 'You: ' : ''}${last.text}` : said(last.kind, last.mine)}</small></span>
            <span className="dm-when"><time>{brief(last.at)}</time>{waits(x) && x.until > 0 && <Left until={x.until} />}{waits(x) && <i title="Waiting for you"><span className="sr">Waiting for you</span></i>}</span>
          </a></li>;
        })}</ul> : <p className="dm-none">{q ? `Nothing matches “${find.trim()}”.` : only === 'waiting' ? 'You’ve answered everyone.' : only === 'brands' ? 'No message here looks like a brand. This checks for words like collab, campaign and budget.' : 'Nobody has written in the last 24 hours.'}</p>}
      </div>
      {t && <Chat key={t.person} t={t} text={drafts[t.person] ?? ''} setText={(v) => setDrafts((d) => ({ ...d, [t.person]: v }))} reload={reload} ask={brand(t.person)} onAsk={asks.setData} />}
    </div>}
  </>;
}

function Chat({ t, text, setText, reload, ask, onAsk }: { t: Thread; text: string; setText: (v: string) => void; reload: () => unknown; ask?: Enquiry; onAsk: (list: Enquiry[]) => void }) {
  const [busy, setBusy] = useState(false), list = useRef<HTMLOListElement>(null), box = useRef<HTMLTextAreaElement>(null), profile = t.username ? `https://www.instagram.com/${encodeURIComponent(t.username)}/` : 'https://www.instagram.com/direct/inbox/';
  const { id: newest, at } = t.messages.at(-1)!, day = dayName(at), when = /^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : `on ${day}`;
  useLayoutEffect(() => { const l = list.current; if (l) l.scrollTop = l.scrollHeight; }, [newest]); // moves the chat only, never the page
  useEffect(() => { const b = box.current; if (b) { b.style.height = 'auto'; b.style.height = `${Math.min(b.scrollHeight + 2, 160)}px`; } }, [text]);
  const send = async () => { setBusy(true); try { await post(`/api/instagram/messages/${t.person}`, { message: text }); setText(''); toast('Message sent'); await reload(); } catch (e) { toast((e as Error).message); } setBusy(false); };
  return <section className="dm-chat" aria-label={`Chat with ${name(t)}`}>
    <header><a className="dm-back" href={base} aria-label="All messages"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12.5 4 6.500 10l6 6" /></svg></a><Face of={name(t)} />
      <div><h2>{name(t)}</h2><p>{t.until ? <>Reply here until {until(t.until)}, <Left until={t.until} /></> : `Last message ${when}`}</p></div>
      <a className="btn small" href={profile} target="_blank" rel="noreferrer"><Icon name="instagram" />Open</a></header>
    {ask && <EnquiryNote e={ask} onChange={onAsk} />}<FanLine username={t.username} />
    <ol ref={list} className="dm-talk" tabIndex={0} aria-label="Messages">{lines(t.messages).map((m) => <Fragment key={m.id}>
      {m.newDay && <li className="dm-day">{dayName(m.at)}</li>}
      <li className={`${m.mine ? 'mine' : 'theirs'}${m.first ? ' first' : ''}${m.last ? ' last' : ''}`}>
        {m.text ? <>{m.kind === 'story' && <small className="dm-about">{m.mine ? 'You replied to their story' : 'Replied to your story'}</small>}<p>{m.text}</p></> : <p className="dm-other" title={m.kind === 'hidden' || !m.kind ? HIDDEN : undefined}>{said(m.kind, m.mine, m.n)}</p>}
        {!m.mine && m.text && <KeepIt small from="message" id={m.id} text={m.text} username={t.username} about="" at={m.at} />}
        {m.reaction && <span className="dm-react">{m.reaction.replace(/❤(?!\uFE0F)/g, '❤\uFE0F')}</span>}
        {m.last && <time dateTime={new Date(m.at).toISOString()}>{clock(m.at)}</time>}
      </li></Fragment>)}</ol>
    {t.until ? <footer><textarea ref={box} rows={1} aria-label="Your message" placeholder={`Message ${name(t)}`} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="dm-send"><Saved use={setText} text={text} /><button className="btn solid" disabled={!text.trim() || busy} onClick={send}>{busy ? 'Sending…' : 'Send on Instagram'}</button></div></footer>
      : <footer className="dm-closed"><p>It’s been more than 24 hours since their last message, so Instagram only allows a reply in its own app.</p></footer>}
  </section>;
}
