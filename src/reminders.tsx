// Notifications for this device, and the link that shows her plans in another calendar.
import { useEffect, useState } from 'react';
import { del, post, useGet } from './api';
import { savePrefs, usePrefs } from './store';
import { QuietHours } from './areas/everyday';
import { copy, Select, Switch, toast } from './ui';

interface Got { key: string; devices: { id: string; name: string; added: number }[] }
const WANTS = { morning: true, posts: true, winners: true, inbox: false, hour: 9 };
// Inside the iPhone app (ios/) reminders are made by the phone itself.
const phone = (window as any).webkit?.messageHandlers?.studio as { postMessage: (m: object) => void } | undefined;
const bytes = (k: string) => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const deviceName = () => { const u = navigator.userAgent; return `${/iPhone|iPad/.test(u) ? 'iPhone or iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows computer' : 'Computer'}`; };
export function Reminders() {
  const { data, setData } = useGet<Got>('/api/reminders'), want = { ...WANTS, ...usePrefs().remind }, set = (p: Partial<typeof WANTS>) => savePrefs({ remind: { ...want, ...p } }), can = 'PushManager' in window && 'serviceWorker' in navigator, [on, setOn] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { if (can) void navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => setOn(!!s)); }, []);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); try { await f(); } catch (e) { toast((e as Error).message); } setBusy(false); };
  const start = () => run(async () => {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. Allow them for this app in your browser settings.');
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) throw new Error('Reload the page once, then try again.');
    await navigator.serviceWorker.ready;
    const s = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(data!.key) }).catch(() => { throw new Error('This browser wouldn’t set up notifications. Try Chrome or Safari.'); })), j = s.toJSON();
    setData(await post('/api/reminders', { endpoint: j.endpoint, keys: j.keys, name: deviceName() })); setOn(true); toast('Reminders are on for this device');
  });
  return <section><h2>Reminders</h2>{phone ? <><p className="lead">Get a nudge about shoots, posts and deadlines, even when the app is closed.</p><div className="actions"><button className="btn solid" onClick={() => phone.postMessage({ phone: true })}>Reminders on this iPhone</button></div></> : !can ? <p className="lead">{/iPhone|iPad/.test(navigator.userAgent) ? 'On iPhone, add the app to your Home Screen first, then open it from there to turn reminders on.' : 'This browser doesn’t support notifications.'}</p> : <>
    <p className="lead">Get a nudge about shoots, posts and deadlines, even when the app is closed.</p><div className="actions">{!on ? <button className="btn solid" disabled={busy || !data} onClick={start}>Turn on for this device</button> : <button className="btn" disabled={busy} onClick={() => run(async () => { await post('/api/reminders/test'); toast('Sent. It should appear in a moment.'); })}>Send a test</button>}</div></>}
    {data && data.devices.length > 0 && <><ul className="figures">{data.devices.map((d) => <li key={d.id}><span>{d.name}</span><button className="btn small quiet" onClick={() => run(async () => { setData(await del(`/api/reminders/${d.id}`)); const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s && data.devices.length === 1) { await s.unsubscribe(); setOn(false); } })}>Remove</button></li>)}</ul>
      <Switch label="Each morning, what’s on today" on={want.morning} onChange={(morning) => set({ morning })} />{want.morning && <Select label="At" value={String(want.hour)} onChange={(h) => set({ hour: Number(h) })} options={[6, 7, 8, 9, 10, 11, 12].map((h) => [String(h), h === 12 ? '12 noon' : `${h} am`])} />}<Switch label="An hour before something with a time" on={want.posts} onChange={(posts) => set({ posts })} /><Switch label="When a post is ahead of your usual" on={want.winners} onChange={(winners) => set({ winners })} /><Switch label="In the evening, comments worth answering" hint="Questions, song requests and brands. Needs sorted comments" on={want.inbox} onChange={(inbox) => set({ inbox })} /><QuietHours /></>}
    {!phone && <p className="hint">They’re sent through your browser’s own service, scrambled so it can’t read them. The app has to be running on its server.</p>}</section>;
}
export function CalendarLink() {
  const { data, setData } = useGet<{ url: string; online: boolean }>('/api/calendar'), [sure, setSure] = useState(false);
  if (!data) return null;
  return <section><h2>Google Calendar</h2><p className="lead">Show your shoots, posts and deadlines in Google or Apple Calendar.</p>{!data.online && <p className="hint">Google can only read this once the app is online. Until then you can download it, or add the link in Apple Calendar on this computer.</p>}
    <div className="actions"><button className="btn solid" onClick={() => copy(data.url, 'Link copied')}>Copy the link</button><a className="btn" href={data.url} download="avnis-studio.ics">Download once</a>{sure ? <><button className="btn" onClick={async () => { setData(await post('/api/calendar')); setSure(false); toast('New link made. The old one no longer works.'); }}>Yes, replace it</button><button className="btn quiet" onClick={() => setSure(false)}>Keep it</button></> : <button className="btn quiet" onClick={() => setSure(true)}>Replace the link</button>}</div>
    <p className="hint">In Google Calendar on a computer: Other calendars, From URL, paste the link. Google checks for changes only a few times a day, and changes made there don’t come back here. Anyone with the link can see your plans, so keep it private.</p></section>;
}
