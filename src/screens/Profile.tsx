import { LookChoice } from '../areas/everyday';
import { useState } from 'react';
import { can, type Me } from '../../shared/access';
import { Head, initials } from '../App';
import { Password } from './SignIn';
import { mb, post, useFiles, useGet, type FileRow } from '../api';
import { ShareFile } from '../areas/everyday-share';
import { ago, clearSamples, forget, fromIso, loadSamples, save, sync, today, useItem, useLetter, useMe, usePrefs, useUnsent, type Kit } from '../store';
import { CalendarLink, Reminders } from '../reminders';
import { AddToPhone } from './Welcome';
import { TutorialButton } from './Tutorial';
import { MotionSwitch } from '../areas/celebrate';
import { copy, Field, Sheet, Switch, Tabs, toast, Upload } from '../ui';
import { Setup, useConnect } from '../instagram';
import { useResults, type Ig } from './Insights';
import { offerRows, useOverview } from './Pulse';
import { Letter } from './Home';
import { KitView } from '../public/KitView';
import { KitSharing } from '../areas/deals-kit';
import { FirstsPage, LinkPageScreen, OldLetters } from '../areas/stage';
import { OldWishes } from '../areas/newyear';
import { DeletedPage, Devices, SafetyPage, TwoStep } from '../areas/safety';
import { Empty, Hint, Pair, count, dm, fail } from '../parts';

const pages = (me: Me | null) => ([['kit', 'Media kit', can(me, 'money')], ['links', 'Link page', can(me, 'money')], ['firsts', 'Firsts', !!me?.owner], ['voice', 'My voice', true], ['account', 'Your account', true], ['settings', 'Settings', can(me, 'admin')], ['safety', 'Safety', can(me, 'admin')], ['deleted', 'Recently deleted', true]] as [string, string, boolean][]).filter((x) => x[2]).map(([a, b]): [string, string] => [a, b]);
const tabs = (at: string) => <Tabs base="profile" at={at} />;
export function Profile({ route }: { route: string[] }) {
  const open = pages(useMe()).map((x) => x[0]), at = open.includes(route[1]) ? route[1] : 'account';
  if (at === 'links') return <><Head>One page for your songs, gigs and links.</Head>{tabs('links')}<LinkPageScreen /></>;
  if (at === 'firsts') return <><Head>The first time for everything.</Head>{tabs('firsts')}<FirstsPage /></>;
  if (at === 'safety') return <SafetyPage tabs={tabs('safety')} />; if (at === 'deleted') return <DeletedPage tabs={tabs('deleted')} />;
  return at === 'voice' ? <VoicePage /> : at === 'settings' ? <Settings result={route[2]} /> : at === 'account' ? <AccountPage /> : <KitScreen />;
}

async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file), scale = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
function KitScreen() {
  const k = useItem('kit', 'kit'), [editing, setEditing] = useState(false), ig = useGet<Ig>('/api/instagram'), link = `${location.origin}/kit`, set = (p: Partial<Kit>) => save('kit', 'kit', p), f = ig.data?.account?.followers;
  const over = useOverview().data, results = useResults(), fresh = over?.connected && !results.sample ? offerRows(over, results.posts) : [];
  const shown = f == null ? '' : f.toLocaleString('en-IN'), stale = shown && k && k.stats.find((s) => s.label === 'Followers')?.value !== shown;
  return <><Head action={k && <button className="btn solid" onClick={() => setEditing(true)}>Edit media kit</button>}>Ready to send to brands.</Head>{tabs('kit')}
    {k ? <div className="cols"><KitView k={{ ...k, rates: k.rates.map((r) => (k.showRates ? r : { what: r.what })) }} />
      <div><KitPdf k={k} set={set} /><section className="noprint"><h2>Share the page</h2>
      <div className="noprint">{stale && <p className="offline">Instagram says you have {shown} followers. <button className="btn small" onClick={() => set({ stats: [{ label: 'Followers', value: shown }, ...k.stats.filter((s) => s.label !== 'Followers')], statsDate: today() })}>Update the kit</button></p>}
        {fresh.length > 2 && k.stats.length < fresh.length && <p className="offline">Put your Instagram numbers on it: {fresh.slice(0, 8).map(([a]) => a.toLowerCase()).join(', ')}. <button className="btn small" onClick={() => { const old = k.stats, day = k.statsDate; set({ stats: fresh.map(([label, value]) => ({ label, value })), statsDate: today() }); toast('Numbers added. You can edit or remove any of them.', () => set({ stats: old, statsDate: day })); }}>Add them</button></p>}
        <div className="actions"><button className="btn" onClick={() => print()}>Print this page</button>{k.published && <button className="btn" onClick={() => copy(link, 'Link copied')}>Copy link for brands</button>}</div>
        <Switch label="Make my media kit public" hint={k.published ? `Anyone with the link can see it: ${link}` : 'Only you can see it now.'} on={k.published} onChange={(published) => set({ published })} /><Switch label="Show my rates on it" on={k.showRates} onChange={(showRates) => set({ showRates })} /></div></section></div></div> : <><Empty>There’s no media kit yet.</Empty><button className="btn solid" onClick={() => { set({ published: false, showRates: false, name: 'Avni', handle: 'damnitavni', city: '', bio: '', about: '', email: '', photo: '', stats: [], statsDate: '', work: [], rates: [] }); setEditing(true); }}>Start one</button></>}
    {k && <KitSharing k={k} />}{editing && k && <KitSheet k={k} set={set} onClose={() => setEditing(false)} />}</>;
}
/** The designed PDF, ready to send. It stays behind her sign-in even when the kit page is public. */
function KitPdf({ k, set }: { k: Kit; set: (p: Partial<Kit>) => void }) {
  const { data, reload } = useFiles(), f = data?.files.find((x) => x.id === k.pdfId), put = (x: FileRow) => { if (x.mime !== 'application/pdf') { toast('That isn’t a PDF. Choose the kit as a PDF.'); return; } set({ pdfId: x.id, pdfDate: today() }); void reload(); toast('Your PDF is saved here'); };
  return <section className="noprint kit-pdf"><h2>PDF for brands</h2>{f ? <><p><strong>{f.name}</strong><small>{mb(f.size)}{k.pdfDate && `, added ${dm(k.pdfDate)}. Numbers in it are from then`}</small></p><div className="actions"><a className="btn" href={`/api/files/${f.id}/original?download`} download={f.name}>Download PDF</a><ShareFile f={f} /><Upload accept="application/pdf,.pdf" label="Replace it" multiple={false} onDone={put} /></div><Hint>Only people with access to Brands can open it here. Send it to a brand yourself.</Hint></>
    : data && <><p className="lead">Keep the finished kit here, ready to send from your phone.</p><Upload accept="application/pdf,.pdf" label="Add the PDF" multiple={false} onDone={put} /></>}</section>;
}
export function Pairs<T extends object>({ title, rows, a, b, add, onChange }: { title: string; rows: T[]; a: [keyof T & string, string]; b: [keyof T & string, string]; add: string; onChange: (r: T[]) => void }) {
  const put = (i: number, key: string, v: string) => onChange(rows.map((r, n) => (n === i ? { ...r, [key]: v } : r)));
  return <div className="pairs"><h3>{title}</h3>{rows.map((r, i) => <div className="pair" key={i}><Field label={a[1]} value={String((r as any)[a[0]] ?? '')} onChange={(v) => put(i, a[0], v)} /><Field label={b[1]} value={String((r as any)[b[0]] ?? '')} onChange={(v) => put(i, b[0], v)} aside={<button className="btn small quiet" onClick={() => onChange(rows.filter((_, n) => n !== i))}>Remove</button>} /></div>)}<button className="btn small" onClick={() => onChange([...rows, { [a[0]]: '', [b[0]]: '' } as T])}>{add}</button></div>;
}
function KitSheet({ k, set, onClose }: { k: Kit; set: (p: Partial<Kit>) => void; onClose: () => void }) {
  return <Sheet label="Media kit" onClose={onClose}>
    <div className="field"><label htmlFor="photo">Photo</label><input id="photo" type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { set({ photo: await shrink(f) }); } catch { toast('That photo could not be opened. Try a JPG or PNG.'); } }} />{k.photo && <button className="btn small quiet" onClick={() => set({ photo: '' })}>Remove photo</button>}</div>
    <Field label="Name" value={k.name} onChange={(name) => set({ name })} /><Field label="Instagram name" value={k.handle} onChange={(handle) => set({ handle: handle.replace(/^@/, '') })} /><Field label="What you post" value={k.bio} onChange={(bio) => set({ bio })} /><Field label="City" value={k.city} onChange={(city) => set({ city })} /><Field label="About you" value={k.about} onChange={(about) => set({ about })} rows={3} placeholder="Two or three lines a brand should know" /><Field label="Email for collabs" type="email" value={k.email} onChange={(email) => set({ email })} />
    <Pairs title="Your numbers" rows={k.stats} a={['label', 'What']} b={['value', 'Number']} add="Add a number" onChange={(stats) => set({ stats, statsDate: today() })} /><Hint>Use only numbers you can show a brand in Instagram.</Hint><Pairs title="What you make" rows={k.rates} a={['what', 'What']} b={['price', 'Rate']} add="Add something" onChange={(rates) => set({ rates })} /><Pairs title="Who you’ve worked with" rows={k.work} a={['brand', 'Brand']} b={['what', 'What you did']} add="Add a brand" onChange={(work) => set({ work })} /></Sheet>;
}
function VoicePage() {
  const v = useItem('voice', 'voice'), set = (p: object) => save('voice', 'voice', { examples: [], sound: '', avoid: '', languages: '', ...v, ...p }), ex = v?.examples ?? [], [text, setText] = useState('');
  return <><Head>The AI matches your voice only from what you add here.</Head>{tabs('voice')}
    <div className="cols even"><section><h2>How you sound</h2><Field label="How would a friend describe the way you talk?" value={v?.sound ?? ''} rows={2} onChange={(sound) => set({ sound })} placeholder="Dry, quick, a bit filmy, never cute" /><Field label="Languages you write in" value={v?.languages ?? ''} onChange={(languages) => set({ languages })} placeholder="Hinglish in English letters, some English" /><Field label="Words and habits to avoid" value={v?.avoid ?? ''} rows={2} onChange={(avoid) => set({ avoid })} placeholder="“Guys”, too many emojis, “link in bio”" /></section>
    <section><h2>Things you’ve written</h2><p className="lead">Paste a few captions or messages that sound most like you. Five is plenty.</p><Field label="Add an example" value={text} rows={3} onChange={setText} /><button className="btn solid" disabled={!text.trim()} onClick={() => { set({ examples: [...ex, text.trim()].slice(-30) }); setText(''); }}>Add example</button>
      <ul className="concepts">{ex.map((e, i) => <li key={i}><p>{e}</p><button className="btn small quiet" onClick={() => set({ examples: ex.filter((_, n) => n !== i) })}>Remove</button></li>)}</ul></section></div>
    <Hint>Your examples go to Google’s Gemini with each writing request so it can match your rhythm.</Hint></>;
}

interface Usage { limits: { budget: number; transcribeBudget: number; off: string[] }; written: number; heard: number; names: Record<string, string>; features: { feature: string; uses: number; usd: number }[]; writer: { name: string; model: string; ready: boolean }; listener: { name: string; ready: boolean }; rates: { at: number; date: string; source: string; inr: Record<string, number> } | null }
const RESULT: Record<string, string> = { none: 'No Instagram account was shared. Check that it’s a creator or business account, then try again and select it.', several: 'More than one Instagram account was shared. Connect again and choose just one.', connected: 'Instagram is connected. Your posts are being brought in.', declined: 'You chose not to connect. Nothing changed.', expired: 'That link had expired. Start the connection again.', failed: 'Instagram didn’t finish connecting. Try again in a minute.' };
function Settings({ result }: { result?: string }) {
  const prefs = usePrefs(), [erase, setErase] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { fail(e); } };
  return <><Head></Head>{tabs('settings')}{result && RESULT[result] && <p className="offline" role="status">{RESULT[result]}</p>}
    <div className="settings"><Instagram /><Reminders /><CalendarLink /><Spending />
    <section><h2>Your data</h2><p className="lead">Everything here is yours. Take a copy whenever you like.</p><div className="actions"><a className="btn" href="/api/export">Download my writing and records</a><a className="btn" href="/api/export?files">Download everything with files</a></div>
      <Hint>A backup of your writing is made every night and kept for 14 days. Recordings aren’t in it, so keep your originals. <a href="#/profile/safety">Backups and safety</a></Hint>
      {erase === null ? <button className="btn quiet" onClick={() => setErase('')}>Delete everything</button> : <div className="notes"><p><strong>This deletes every idea, project, recording, deal, backup and connection for good, for everyone on the team.</strong> People keep their accounts. Download a copy first if you might want it.</p><Password label="Type your password to confirm" value={erase} onChange={setErase} /><div className="actions"><button className="btn" disabled={!erase} onClick={() => run(async () => { await post('/api/erase', { password: erase }); forget(); location.href = '/'; })}>Delete everything for good</button><button className="btn solid" onClick={() => setErase(null)}>Keep it all</button></div></div>}</section>
    <section><h2>This app</h2><Switch label="Show sample content" hint="Made-up ideas and posts, always marked as samples" on={prefs.samples === 'on'} onChange={(on) => (on ? void loadSamples() : clearSamples())} /></section></div></>;
}
function AccountPage() {
  const me = useMe(), letter = useLetter(), prefs = usePrefs(), unsent = useUnsent(), [reading, setReading] = useState(false), [current, setCurrent] = useState(''), [next, setNext] = useState('');
  const run = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { fail(e); } };
  if (!me) return null;
  return <><Head></Head>{tabs('account')}<div className="settings">
    <section><h2>You</h2><div className="person big"><i aria-hidden="true" className={me.role}>{initials(me.name)}</i><span><b>{me.name}</b><small>{me.email}</small><small>{me.role === 'admin' ? 'Admin' : 'Team member'}</small></span></div>
      {letter && (prefs.letterOpened || !me.owner) && (reading ? <Letter text={letter} onClose={() => setReading(false)} /> : <p><button className="btn" onClick={() => setReading(true)}>{me.owner ? 'Read your letter again' : 'Read the letter'}</button></p>)}<OldLetters /><OldWishes /><TutorialButton />
      <div className="actions"><button className="btn" disabled={unsent > 0} onClick={() => run(async () => { await sync(); await post('/api/logout'); forget(); location.href = '/'; })}>Sign out</button></div>{unsent > 0 && <Hint>You can sign out once your latest changes have synced.</Hint>}
      <MotionSwitch /><details><summary>Put it on your phone</summary><AddToPhone /></details></section>
    <LookChoice />
    <section><h2>Change password</h2><form onSubmit={(e) => { e.preventDefault(); void run(async () => { await post('/api/password', { current, next }); setCurrent(''); setNext(''); toast('Password changed'); }); }}><input type="text" autoComplete="username" value={me.email} readOnly hidden /><Password label="Current password" value={current} onChange={setCurrent} /><Password label="New password" fresh value={next} onChange={setNext} hint="At least 8 characters. Your other devices will need to sign in again." /><button className="btn solid" disabled={!current || next.length < 8}>Change password</button></form></section><TwoStep /><Devices /></div></>;
}
function Instagram() {
  const { connect, sheet } = useConnect(), { data: s, error, reload } = useGet<Ig & { job: { status: string; progress: number; error: string } | null }>('/api/instagram', (d) => ['queued', 'running'].includes(d.job?.status ?? '') && 2000);
  const run = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { fail(e); } void reload(); };
  if (!s) return <section><h2>Instagram</h2><Empty>{error || 'Checking…'}</Empty></section>;
  const row = (ok: boolean, name: string, note: string) => <li key={name}><b className={ok ? 'yes' : 'no'}>{ok ? 'On' : 'Off'}</b><span>{name}<small>{note}</small></span></li>;
  return <section><h2>Instagram</h2>{s.problem && <p className="error" role="alert">{s.problem}</p>}
    {s.connected && s.account ? <><p className="lead">Connected as <strong>@{s.account.username}</strong>.{s.account.expires > 0 && ` The connection is good until ${new Date(s.account.expires).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}, then you connect again.`}</p>{s.account.checked === false && <Hint>Meta hasn’t said which permissions are on, so these are what the app will try.</Hint>}
      <ul className="status-list">{row(s.can.read, 'Read your posts', s.imported ? `Last brought in ${ago(s.imported)}` : 'Not brought in yet')}{row(s.can.insights, 'Read views, reach and saves', s.can.insights ? 'Instagram can be up to two days behind' : 'Add instagram_manage_insights to the Meta configuration, then connect again')}{row(s.can.publish, 'Post what you approve', s.https ? 'Reels, photos, carousels and stories' : 'Works once the app has its web address')}{row(s.can.comments, 'Read and reply to comments', 'Replies go out only when you press the button')}{row(s.can.messages, 'Read and answer messages', 'Until Meta reviews the app, only with people who have a role on it')}</ul>
      {s.job?.status === 'failed' && <p className="error">Last update failed: {s.job.error}</p>}<div className="actions"><button className="btn solid" disabled={['queued', 'running'].includes(s.job?.status ?? '')} onClick={() => run(() => post('/api/instagram/import'))}>{['queued', 'running'].includes(s.job?.status ?? '') ? 'Bringing in posts…' : 'Bring in posts now'}</button><button className="btn" onClick={connect}>Connect again</button><button className="btn quiet" onClick={() => run(async () => { await post('/api/instagram/disconnect'); location.reload(); })}>Disconnect</button></div></>
      : <><p className="lead">Bring in your posts and their numbers, and post what you approve. You sign in on Meta’s own page with Instagram or Facebook, so this app never sees your password.</p>
        {!(s.configured && s.https) && <Setup s={s} />}<button className="btn solid" onClick={connect}>Connect Instagram</button>{sheet}</>}</section>;
}
function Spending() {
  const { data: u, reload } = useGet<Usage>('/api/usage'), [edit, setEdit] = useState<{ budget: string; transcribeBudget: string } | null>(null);
  if (!u) return null;
  const rate = u.rates?.inr.USD, inr = (n: number) => (rate ? `₹${(n * rate).toLocaleString('en-IN', { maximumFractionDigits: n > 0 && n * rate < 100 ? 2 : 0 })}` : 'Waiting for the exchange rate'), back = (v: string) => Math.round((Math.max(0, Number(v.replace(/[^\d.]/g, ''))) / rate!) * 10000) / 10000;
  const save = async (p: object) => { try { await post('/api/limits', { ...u.limits, ...p }); toast('Saved'); setEdit(null); await reload(); } catch (e) { fail(e); } };
  const bar = (label: string, used: number, max: number, note: string) => <div className="meter"><div><strong>{label}</strong><span>{rate ? `${inr(used)} of ${inr(max)}` : 'Waiting for the exchange rate'}</span></div><progress value={max ? used / max : 1} aria-label={label} /><small>{note}</small></div>;
  return <section><h2>AI and what it costs</h2>{bar('Writing help this month', u.written, u.limits.budget, u.writer.ready ? `${u.writer.name}, ${u.writer.model}` : 'Not set up on the server')}{bar('Transcription this month', u.heard, u.limits.transcribeBudget, u.listener.ready ? `${u.listener.name}. Every recording is written out by itself.` : 'Not set up on the server')}
    {edit ? <><Pair><Field label="Writing limit, rupees a month" inputMode="numeric" value={edit.budget} onChange={(budget) => setEdit({ ...edit, budget })} /><Field label="Transcription limit" inputMode="numeric" value={edit.transcribeBudget} onChange={(transcribeBudget) => setEdit({ ...edit, transcribeBudget })} /></Pair><button className="btn solid" onClick={() => save({ budget: back(edit.budget), transcribeBudget: back(edit.transcribeBudget) })}>Save limits</button></> : <button className="btn" disabled={!rate} onClick={() => setEdit({ budget: String(Math.round(u.limits.budget * rate!)), transcribeBudget: String(Math.round(u.limits.transcribeBudget * rate!)) })}>Change limits</button>}
    <details><summary>By feature</summary>{Object.entries(u.names).map(([k, n]) => { const f = u.features.find((x) => x.feature === k); return <Switch key={k} label={n} hint={f ? `${inr(f.usd)}, used ${count(f.uses, 'time')}` : 'Not used this month'} on={!u.limits.off.includes(k)} onChange={(on) => save({ off: on ? u.limits.off.filter((x) => x !== k) : [...u.limits.off, k] })} />; })}</details>
    <Hint>{rate ? `Google and Deepgram charge in dollars. Shown at ₹${rate.toFixed(2)} for a dollar, the ${fromIso(u.rates!.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })} rate from ${u.rates!.source}. ` : 'Today’s exchange rate hasn’t come through yet. '}Your bill may differ a little. Writing requests go to Google’s Gemini. If the key is on Google’s free plan, Google may use and review that text, so keep secrets out of it. Recordings go to Deepgram with training turned off.</Hint></section>;
}
