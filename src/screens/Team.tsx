import { useState, type FormEvent } from 'react';
import { ACCESS, can, type Access, type Me, type Role } from '../../shared/access';
import { Head, initials } from '../App';
import { del, post, useGet } from '../api';
import { ago, useMe } from '../store';
import { Choice, copy, Field, Sheet, Switch, toast } from '../ui';
import { Icon } from '../icons';

interface Person extends Me { twoStep?: boolean; joined: boolean; seen: number | null; linkUntil: number | null }
interface Team { online: boolean; people: Person[] }
const KEYS = Object.keys(ACCESS) as Access[], ROLES = { member: 'Team member', admin: 'Admin' } as const, asRole = (label: string): Role => (label === ROLES.admin ? 'admin' : 'member');
const until = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
const state = (p: Person) => (p.joined ? (p.seen ? `Here ${ago(p.seen)}` : 'Hasn’t signed in yet') : p.linkUntil ? `Invited, link works until ${until(p.linkUntil)}` : 'Invited, but the link has run out');

function Switches({ role, access, onChange }: { role: Role; access: Access[]; onChange: (a: Access[]) => void }) {
  if (role === 'admin') return <p className="hint">Admins can do everything, including inviting and removing people, changing connections and spending limits, and deleting data.</p>;
  return <div className="access"><p className="hint">Everyone on the team can work on ideas, projects, recordings, music and the calendar, and see how posts did. Choose what else they can open.</p>{KEYS.map((k) => <Switch key={k} label={ACCESS[k][0]} hint={ACCESS[k][1]} on={access.includes(k)} onChange={(on) => onChange(on ? [...access, k] : access.filter((x) => x !== k))} />)}</div>;
}
/** A link is shown once. After that only a scrambled copy exists, so a lost one is replaced. */
function LinkBox({ link, person, online }: { link: string; person: { name: string; email: string }; online: boolean }) {
  const text = `Hi ${person.name.split(' ')[0]}, here’s your link to Avni’s Studio. Open it and choose a password: ${link}`;
  return <div className="linkbox"><label htmlFor="link">Link for {person.name}</label><input id="link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
    <div className="actions"><button type="button" className="btn solid" onClick={() => copy(link, 'Link copied')}>Copy link</button><a className="btn" href={`mailto:${person.email}?subject=${encodeURIComponent('Your link to Avni’s Studio')}&body=${encodeURIComponent(text)}`}>Write an email</a></div>
    <p className="hint">It works once, for 7 days. The app doesn’t send it for you, and it won’t be shown again.{!online && ' For now it only opens on this computer. It will work anywhere once the app is running at its web address.'}</p></div>;
}

export function Team() {
  const { data, error, setData } = useGet<Team>('/api/team'), me = useMe(), [open, setOpen] = useState('');
  const blank = { name: '', email: '', role: 'member' as Role, access: [] as Access[] }, [form, setForm] = useState(blank), [made, setMade] = useState<{ link: string; person: { name: string; email: string } } | null>(null), [busy, setBusy] = useState(false), [wrong, setWrong] = useState('');
  const people = data?.people ?? [], person = people.find((p) => p.id === open), waiting = people.filter((p) => !p.joined).length;
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setWrong('');
    try { const { link, ...team } = await post<Team & { link: string }>('/api/team', form); setData(team); setMade({ link, person: { name: form.name.trim(), email: form.email.trim() } }); setForm(blank); } catch (err) { setWrong((err as Error).message); }
    setBusy(false);
  };
  return <><Head>Who can open the studio, and what they can do in it.</Head>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="bento team">
      <section className="panel s8"><header><h2>People</h2><span className="aside">{people.length} {people.length === 1 ? 'person' : 'people'}{waiting > 0 && `, ${waiting} still to join`}</span></header>
        <table className="people"><thead><tr><th>Person</th>{KEYS.map((k) => <th key={k}>{ACCESS[k][0]}</th>)}<th><span className="sr">Change</span></th></tr></thead>
          <tbody>{people.map((p) => <tr key={p.id}>
            <th scope="row"><span className="person"><i aria-hidden="true" className={p.joined ? p.role : 'waiting'}>{initials(p.name)}</i><span><b>{p.name}{p.id === me?.id && ' (you)'}</b><small>{p.email}</small><small>{ROLES[p.role]}. {state(p)}.{p.twoStep && ' Two-step sign-in.'}</small></span></span></th>
            {KEYS.map((k) => <td key={k} className={can(p, k) ? 'yes' : 'no'}>{can(p, k) ? <Icon name="yes" /> : null}<span className="sr">{can(p, k) ? 'Yes' : 'No'}</span></td>)}
            <td><button className="btn small" aria-label={`Change ${p.name}`} onClick={() => setOpen(p.id)}>Change</button></td>
          </tr>)}</tbody></table>
      </section>
      <section className="panel s4"><header><h2>Invite someone</h2></header>
        {made ? <><LinkBox {...made} online={!!data?.online} /><button className="btn quiet" onClick={() => setMade(null)}>Invite someone else</button></> : <form onSubmit={send}>
          <Field label="Name" value={form.name} onChange={(name) => setForm({ ...form, name })} /><Field label="Email" type="email" value={form.email} onChange={(email) => setForm({ ...form, email })} hint="They sign in with this" />
          <Choice label="Role" value={ROLES[form.role]} options={Object.values(ROLES)} onChange={(r) => setForm({ ...form, role: asRole(r) })} />
          <Switches role={form.role} access={form.access} onChange={(access) => setForm({ ...form, access })} />
          {wrong && <p className="error" role="alert">{wrong}</p>}<button className="btn solid" disabled={busy || !form.name.trim() || !form.email.trim()}>Create invite link</button></form>}
      </section>
    </div>
    {person && <PersonSheet key={person.id} p={person} online={data!.online} mine={person.id === me?.id} onTeam={setData} onClose={() => setOpen('')} />}</>;
}
function PersonSheet({ p, online, mine, onTeam, onClose }: { p: Person; online: boolean; mine: boolean; onTeam: (t: Team) => void; onClose: () => void }) {
  const [link, setLink] = useState(''), [sure, setSure] = useState(false);
  const run = async (f: () => Promise<Team>, said = '') => { try { onTeam(await f()); if (said) toast(said); } catch (e) { toast((e as Error).message); } };
  const set = (b: { role?: Role; access?: Access[] }) => run(() => post(`/api/team/${p.id}`, b), 'Saved');
  return <Sheet label={p.name} onClose={onClose}><p className="lead">{p.email}<br />{state(p)}.</p>
    {p.owner ? <p className="hint">This studio is theirs, so they’re always an admin and can’t be removed.</p> : mine ? <p className="hint">You’re an admin. Another admin can change your role or remove you.</p> : <><Choice label="Role" value={ROLES[p.role]} options={Object.values(ROLES)} onChange={(r) => set({ role: asRole(r) })} /><Switches role={p.role} access={p.access} onChange={(access) => set({ access })} /></>}
    <h3>{p.joined ? 'Forgotten password' : 'Invite link'}</h3>
    {link ? <LinkBox link={link} person={p} online={online} /> : <><p className="hint">{p.joined ? 'Makes a link they can use to choose a new password. Their current one works until then. It also turns off two-step sign-in.' : 'Makes a new link and stops the old one from working.'}</p><button className="btn" onClick={() => run(async () => { const { link: l, ...team } = await post<Team & { link: string }>(`/api/team/${p.id}/link`); setLink(l); return team; })}>{p.joined ? 'Make a password link' : 'Make a new link'}</button></>}
    {!mine && p.joined && <><h3>Signed in on a lost device?</h3><button className="btn" onClick={() => run(() => post(`/api/team/${p.id}/signout`), `${p.name} is signed out everywhere`)}>Sign them out everywhere</button></>}
    {!p.owner && !mine && <><h3>Remove from the team</h3>{sure ? <><p className="hint">{p.name} is signed out everywhere and can’t sign in again. What they made stays here.{p.role === 'admin' && ' If you gave them the private calendar link, make a new one in Settings too.'}</p><div className="actions"><button className="btn danger" onClick={() => run(() => del(`/api/team/${p.id}`), `${p.name} was removed`).then(onClose)}>Remove {p.name}</button><button className="btn" onClick={() => setSure(false)}>Keep them</button></div></> : <button className="btn" onClick={() => setSure(true)}>Remove…</button>}</>}
  </Sheet>;
}
