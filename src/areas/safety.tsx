// Screens and pieces for this area: backups, two-step sign-in, signed-in devices, the log, and recently deleted.
import { useRef, useState, type ReactNode } from 'react';
import { Head } from '../App';
import { del, get, mb, post, useGet } from '../api';
import { Panel } from '../screens/Pulse';
import { Password } from '../screens/SignIn';
import { ago, flush, sync } from '../store';
import { copy, Field, Sheet, toast } from '../ui';

/** Pages anyone can open without signing in, by address. */
export const open: Record<string, () => ReactNode> = {};

const on = (ms: number, time = true) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', ...(time ? { hour: 'numeric', minute: '2-digit' } : { year: 'numeric' }) });
const say = (e: unknown) => toast((e as Error).message);
const useBusy = () => { const [busy, setBusy] = useState(''); return [busy, async (name: string, f: () => Promise<unknown>) => { setBusy(name); try { await f(); } catch (e) { say(e); } setBusy(''); }] as const; };

interface Count { name: string; backup: number | null; now: number | null }
interface Overview {
  backups: { name: string; at: number; size: number; safety: boolean }[]; check: { at: number; name: string; ok: boolean; why: string; counts: Count[] } | null;
  offsite: { on: boolean; where: string; problem: string; files: boolean; sent: { at: number; size: number } | null; sending: boolean; error: string };
  disk: { free: number; total: number }; storage: { used: number; max: number }; alerts: { key: string; title: string; text: string }[];
  files: { total: number; only: { id: string; name: string; size: number; type: string; created: number }[] };
}
const n = (x: number | null) => (x === null ? 'Not in it' : x.toLocaleString('en-IN'));

export function SafetyPage({ tabs }: { tabs: ReactNode }) {
  const { data: s, error, setData } = useGet<Overview>('/api/safety', (d) => d.offsite.sending && 2000), [busy, run] = useBusy(), [sheet, setSheet] = useState(''), [all, setAll] = useState(false);
  const act = (name: string, url: string, said: string) => run(name, async () => { setData(await post<Overview>(url)); toast(said); });
  if (!s) return <><Head>Backups, and who did what.</Head>{tabs}<p className={error ? 'error' : 'empty'}>{error || 'Checking…'}</p></>;
  const days = s.backups.filter((b) => !b.safety), newest = days[0], most = Math.max(1, ...days.map((b) => b.size)), only = s.files.only, held = s.files.total - only.length;
  const kept = (ids: string[]) => run('kept', async () => { setData(await post<Overview>('/api/safety/kept', { ids })); toast('Marked as kept somewhere else'); });
  return <><Head action={<button className="btn solid" disabled={!!busy} onClick={() => act('now', '/api/safety/backup', 'Backup made')}>{busy === 'now' ? 'Backing up…' : 'Back up now'}</button>}>Backups, and who did what.</Head>{tabs}
    {s.alerts.length > 0 && <ul className="alerts" role="status">{s.alerts.map((a) => <li key={a.key}><strong>{a.title}</strong><span>{a.text}</span></li>)}</ul>}
    <div className="bento safety">
      <Panel title="Nightly backups" span={6} aside={newest ? `Newest ${ago(newest.at)}` : 'None yet'}>
        {days.length ? <ol className="nights" aria-label="Backups by size">{[...days].reverse().map((b) => <li key={b.name} title={`${on(b.at)}, ${mb(b.size)}`}><i style={{ height: `${Math.max(12, (b.size / most) * 100)}%` }} /><small>{new Date(b.at).getDate()}</small></li>)}</ol> : <p className="empty">The first one is made tonight, or now with the button above.</p>}
        <p className="under-chart">Everything you’ve written, deals, results and transcripts. The last 14 days are kept on the server. Recordings aren’t inside.</p>
        <div className="actions"><button className="btn" onClick={() => setSheet('download')}>Download a locked copy</button><button className="btn" onClick={() => setSheet('restore')}>Bring one back</button></div>
      </Panel>
      <Panel title="Does the backup work?" span={6} aside={s.check ? `Tried ${ago(s.check.at)}` : 'Not tried yet'}>
        {s.check ? <><p className={`verdict ${s.check.ok ? 'fine' : 'poor'}`}><b>{s.check.ok ? 'Yes, it opens and every record can be read' : s.check.why}</b></p>
          {s.check.counts.length > 0 && <table className="counts"><thead><tr><th>What’s in it</th><th>Backup</th><th>Studio</th></tr></thead><tbody>{s.check.counts.map((c) => <tr key={c.name}><th scope="row">{c.name}</th><td>{n(c.backup)}</td><td>{n(c.now)}</td></tr>)}</tbody></table>}</> : <p className="empty">Once a month the newest backup is opened and every record in it is read.</p>}
        <div className="actions"><button className="btn" disabled={!!busy} onClick={() => act('check', '/api/safety/check', 'Checked')}>{busy === 'check' ? 'Opening it…' : 'Try it now'}</button></div>
      </Panel>
      <Panel title="A copy outside the server" span={6} aside={s.offsite.on ? s.offsite.where : 'Off'}>
        {s.offsite.problem && <p className="error">{s.offsite.problem}</p>}
        {s.offsite.on ? <><p className="lead">{s.offsite.sent ? `Last sent ${on(s.offsite.sent.at)}, ${mb(s.offsite.sent.size)}. It’s locked before it leaves.` : 'Goes out tonight, locked before it leaves.'}</p>{s.offsite.error && <p className="error">It didn’t go through: {s.offsite.error}</p>}<div className="actions"><button className="btn" disabled={!!busy || s.offsite.sending} onClick={() => act('send', '/api/safety/send', 'On its way')}>{s.offsite.sending ? 'Sending…' : 'Send one now'}</button></div></>
          : <p className="lead">If this server is lost, the backups on it go too. Download a locked copy now and then, or ask whoever looks after the server to have one sent somewhere safe every night.</p>}
      </Panel>
      <Panel title="Room left" span={6}>
        {([['Recordings and files', s.storage.used, s.storage.max], ['The whole server', s.disk.total - s.disk.free, s.disk.total]] as const).map(([name, used, max]) => <div className="meter" key={name}><div><strong>{name}</strong><span>{mb(used)} of {mb(max)}</span></div><progress value={used / max} aria-label={name} /></div>)}
        <p className="under-chart">With reminders on, you’re told when it’s nearly full, when a backup fails and when Instagram stops.</p>
      </Panel>
      <Panel title="Recordings that exist only here" span={12} aside={`${held} of ${s.files.total} kept elsewhere`}>
        {only.length ? <><ul className="rows onlyhere">{only.slice(0, all ? undefined : 6).map((f) => <li key={f.id}><span><strong>{f.name}</strong><small>{mb(f.size)}, added {on(f.created, false)}</small></span><div className="actions"><a className="btn small" href={`/api/files/${f.id}/original?download`} aria-label={`Download ${f.name}`}>Download</a><button className="btn small quiet" aria-label={`I have a copy of ${f.name}`} onClick={() => kept([f.id])}>I have a copy</button></div></li>)}</ul>
          <div className="actions">{only.length > 6 && <button className="btn quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${only.length}`}</button>}<a className="btn" href="/api/export?files">Download everything with files</a><button className="btn quiet" disabled={!!busy} onClick={() => kept(only.map((f) => f.id))}>I have copies of all of them</button></div></> : <p className="empty">{s.files.total ? 'Every file is kept somewhere else too.' : 'No recordings yet.'}</p>}
      </Panel>
      <Activity />
    </div>
    {sheet === 'download' && <Download onClose={() => setSheet('')} />}{sheet === 'restore' && <Restore backups={s.backups} onClose={() => setSheet('')} />}</>;
}
function Download({ onClose }: { onClose: () => void }) {
  const [secret, setSecret] = useState(''), [password, setPassword] = useState(''), [busy, run] = useBusy();
  const go = () => run('go', async () => {
    const r = await fetch('/api/safety/download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret, password }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'That didn’t work. Try again.');
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = /filename="([^"]+)/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'avni.avnibackup'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); toast('Backup downloaded'); onClose();
  });
  return <Sheet label="Download a locked copy" onClose={onClose}><p className="lead">The file is scrambled with a passphrase you choose. Nobody can open it without that, and it can’t be looked up later, so write it down.</p>
    <Field label="Passphrase for this file" value={secret} onChange={setSecret} hint="At least 12 characters. A few random words work well." /><Password label="Your password" value={password} onChange={setPassword} />
    <button className="btn solid" disabled={!!busy || secret.length < 12 || !password} onClick={go}>{busy ? 'Locking it…' : 'Download'}</button></Sheet>;
}
function Restore({ backups, onClose }: { backups: Overview['backups']; onClose: () => void }) {
  const [pick, setPick] = useState(''), [file, setFile] = useState<File | null>(null), [secret, setSecret] = useState(''), [password, setPassword] = useState(''), [busy, run] = useBusy(), input = useRef<HTMLInputElement>(null);
  const go = () => run('go', async () => {
    await flush();
    if (pick === 'file') { const r = await fetch('/api/safety/incoming', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'x-avni': '1' }, body: file }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'The file didn’t arrive. Try again.'); }
    const r = await post<{ back: number; gone: number }>('/api/safety/restore', { password, ...(pick === 'file' ? { secret } : { name: pick }) });
    await sync(); toast(`${r.back} ${r.back === 1 ? 'record is' : 'records are'} back as they were`); onClose();
  });
  return <Sheet label="Bring a backup back" onClose={onClose}><p className="lead">Your records go back to how they were on that day. Anything added since is taken away. The studio as it is now is saved first, so this can be undone the same way. Accounts, posts already on Instagram and recordings stay.</p>
    <fieldset className="picks"><legend>Which one?</legend>{backups.map((b) => <label key={b.name}><input type="radio" name="backup" checked={pick === b.name} onChange={() => setPick(b.name)} /><span>{on(b.at)}<small>{b.safety ? 'Saved just before a restore' : 'Nightly'}, {mb(b.size)}</small></span></label>)}<label><input type="radio" name="backup" checked={pick === 'file'} onChange={() => setPick('file')} /><span>A locked copy I downloaded<small>{file ? file.name : 'You’ll need its passphrase'}</small></span></label></fieldset>
    {pick === 'file' && <><input ref={input} type="file" hidden aria-label="Backup file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /><button className="btn" onClick={() => input.current!.click()}>{file ? 'Choose another file' : 'Choose the file'}</button><Field label="Its passphrase" value={secret} onChange={setSecret} /></>}
    <Password label="Your password" value={password} onChange={setPassword} /><button className="btn solid" disabled={!!busy || !pick || !password || (pick === 'file' && (!file || !secret))} onClick={go}>{busy ? 'Bringing it back…' : 'Bring it back'}</button></Sheet>;
}

interface Line { id: number; at: number; who: string; what: string; about: string }
export function Activity() {
  const { data, setData } = useGet<Line[]>('/api/activity'), [done, setDone] = useState(false), days = new Map<string, Line[]>();
  for (const l of data ?? []) { const d = new Date(l.at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }); days.set(d, [...(days.get(d) ?? []), l]); }
  const more = async () => { try { const next = await get<Line[]>(`/api/activity?before=${Math.min(...data!.map((l) => l.id))}`); setData([...data!, ...next]); setDone(next.length < 60); } catch (e) { say(e); } };
  return <Panel title="Who did what" span={12} aside="Kept for six months">{!data ? <p className="empty">Loading…</p> : !data.length ? <p className="empty">Nothing yet. Sign-ins, approvals, replies and changes show up here.</p> : <>{[...days].map(([d, ls]) => <div className="logday" key={d}><h3>{d}</h3><ul>{ls.map((l) => <li key={l.id}><time>{new Date(l.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time><span><b>{l.who || 'Someone'}</b> {l.what.charAt(0).toLowerCase() + l.what.slice(1)}{l.about && <small>{l.about}</small>}</span></li>)}</ul></div>)}{!done && data.length >= 60 && <button className="btn quiet" onClick={more}>Show earlier</button>}<p className="under-chart">Messages, comments and captions are never written down here, only that something was sent.</p></>}</Panel>;
}

interface Gone { id: string; kind: string; title: string; at: number; who: string; noun: string; until: number }
export function DeletedPage({ tabs }: { tabs: ReactNode }) {
  const { data, error, setData } = useGet<Gone[]>('/api/deleted'), [q, setQ] = useState(''), list = (data ?? []).filter((x) => `${x.title} ${x.noun}`.toLowerCase().includes(q.trim().toLowerCase()));
  const back = async (x: Gone) => { try { setData(await post<Gone[]>(`/api/deleted/${x.id}`)); await sync(); toast(`“${x.title}” is back`); } catch (e) { say(e); } };
  return <><Head>What was deleted in the last 30 days, ready to bring back.</Head>{tabs}{error && <p className="error">{error}</p>}
    {(data?.length ?? 0) > 6 && <Field label="Search" value={q} onChange={setQ} />}
    {data && (list.length ? <ul className="rows gone">{list.map((x) => <li key={x.id}><span><strong>{x.title}</strong><small>{x.noun.charAt(0).toUpperCase() + x.noun.slice(1)}, deleted {ago(x.at)}{x.who && ` by ${x.who}`}. Gone for good on {on(x.until, false)}.</small></span><button className="btn small" aria-label={`Bring back ${x.title}`} onClick={() => back(x)}>Bring back</button></li>)}</ul> : <p className="empty">{q ? 'Nothing deleted matches that.' : 'Nothing was deleted in the last 30 days.'}</p>)}
    <p className="hint">Recordings and other files are deleted for good straight away, to free up room.</p></>;
}

export function TwoStep() {
  const { data, setData } = useGet<{ on: boolean; left: number }>('/api/two-step'), [step, setStep] = useState<'' | 'password' | 'stop'>(''), [password, setPassword] = useState(''), [code, setCode] = useState(''), [key, setKey] = useState<{ secret: string; link: string } | null>(null), [codes, setCodes] = useState<string[]>([]), [busy, run] = useBusy();
  if (!data) return null;
  const clear = () => { setStep(''); setPassword(''); setCode(''); setKey(null); };
  return <section><h2>Two-step sign-in</h2>
    {codes.length > 0 ? <><p className="lead">It’s on. Keep these eight codes somewhere safe, not on this phone. Each one signs you in once if you lose your authenticator app.</p><ul className="recovery">{codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul><div className="actions"><button className="btn" onClick={() => copy(codes.join('\n'), 'Codes copied')}>Copy the codes</button><button className="btn solid" onClick={() => setCodes([])}>I’ve saved them</button></div></>
      : key ? <form onSubmit={(e) => { e.preventDefault(); void run('go', async () => { const { codes: c, ...now } = await post('/api/two-step/finish', { code }); setData(now); clear(); setCodes(c); }); }}><p className="lead">Add the studio to your authenticator app, such as Passwords on iPhone or Google Authenticator. Then type the six numbers it shows.</p><div className="actions"><a className="btn solid" href={key.link}>Open my authenticator app</a><button type="button" className="btn" onClick={() => copy(key.secret, 'Key copied')}>Copy the key</button></div><p className="setupkey"><small>Or type this key into the app</small><code>{key.secret.match(/.{4}/g)!.join(' ')}</code></p><Field label="Code from the app" value={code} onChange={setCode} inputMode="numeric" /><div className="actions"><button className="btn solid" disabled={!!busy || code.replace(/\s/g, '').length !== 6}>Turn it on</button><button type="button" className="btn quiet" onClick={clear}>Not now</button></div></form>
      : step ? <form onSubmit={(e) => { e.preventDefault(); void run('go', async () => { if (step === 'password') { setKey(await post('/api/two-step', { password })); setPassword(''); } else { setData(await post('/api/two-step/stop', { password, code })); clear(); toast('Two-step sign-in is off'); } }); }}><Password label="Your password" value={password} onChange={setPassword} />{step === 'stop' && <Field label="Code from the app, or a recovery code" value={code} onChange={setCode} />}<div className="actions"><button className="btn solid" disabled={!!busy || !password || (step === 'stop' && !code)}>{step === 'stop' ? 'Turn it off' : 'Next'}</button><button type="button" className="btn quiet" onClick={clear}>Cancel</button></div></form>
      : data.on ? <><p className="lead">On. Signing in needs your password and a code from your authenticator app. {data.left} recovery {data.left === 1 ? 'code' : 'codes'} left.</p><button className="btn" onClick={() => setStep('stop')}>Turn it off</button></>
      : <><p className="lead">Ask for a code from your phone as well as your password, so a stolen password isn’t enough.</p><button className="btn" onClick={() => setStep('password')}>Set it up</button></>}
    {!codes.length && !step && <p className="hint">Lost both the app and the codes? An admin can make you a password link, which also turns this off.</p>}</section>;
}
interface Seen { id: string; device: string; started: number | null; seen: number | null; here: boolean }
export function Devices() {
  const { data, setData } = useGet<Seen[]>('/api/sessions'), [, run] = useBusy(); if (!data) return null;
  return <section><h2>Where you’re signed in</h2><ul className="figures devices">{data.map((d) => <li key={d.id}><span>{d.device}<small>{d.here ? 'This device' : d.seen ? `Last here ${ago(d.seen)}` : 'Not seen lately'}{d.started && `, since ${on(d.started, false)}`}</small></span>{!d.here && <button className="btn small" aria-label={`Sign out ${d.device}`} onClick={() => run('one', async () => setData(await del<Seen[]>(`/api/sessions/${d.id}`)))}>Sign out</button>}</li>)}</ul>
    {data.length > 1 && <button className="btn" onClick={() => run('all', async () => { setData(await post<Seen[]>('/api/sessions/others')); toast('Signed out everywhere else'); })}>Sign out everywhere else</button>}</section>;
}
