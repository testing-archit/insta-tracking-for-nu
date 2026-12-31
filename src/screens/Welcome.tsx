// Her first few minutes: the four things that make the studio useful. Shown to the owner until they're done or hidden.
import { useEffect, useState } from 'react';
import { useApp } from '../App';
import { useGet } from '../api';
import { Icon } from '../icons';
import { savePrefs, useAll, useItem, usePrefs } from '../store';
import { Sheet } from '../ui';
import { SectionHead } from '../parts';

type Ask = Event & { prompt: () => Promise<unknown> };
let offer: Ask | null = null; // Android's own install question, kept until she presses the button
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as Ask; });
const ios = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), android = /Android/.test(navigator.userAgent);
/** Opened from its own icon, or inside the iPhone app. */
export const installed = () => matchMedia('(display-mode: standalone)').matches || !!(navigator as any).standalone || !!(window as any).webkit?.messageHandlers?.studio;

const ShareMark = () => <svg className="share-mark" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 12.500V2.800M6.800 5.800 10 2.600l3.200 3.200M6.500 8.500h-2v8.700h11V8.500h-2" /></svg>;
export function AddToPhone() {
  return ios ? <ol className="howto"><li>Open this page in <b>Safari</b>.</li><li>Tap <b>Share</b> <ShareMark />, at the bottom or behind the three dots.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open it from the new icon and sign in once more.</li></ol>
    : android ? <ol className="howto"><li>Open this page in <b>Chrome</b>.</li><li>Tap the three dots, then <b>Install app</b> or <b>Add to Home screen</b>.</li><li>Open it from the new icon.</li></ol>
      : <ol className="howto"><li>On your phone, open <b>{location.host}</b> in Safari or Chrome and sign in.</li><li>On iPhone, tap <b>Share</b> <ShareMark />, then <b>Add to Home Screen</b>. On Android, use the three dots, then <b>Install app</b>.</li><li>Open it from the new icon.</li></ol>;
}

export function Welcome() {
  const { go, make } = useApp(), prefs = usePrefs(), [how, setHow] = useState(false), [on, setOn] = useState(installed);
  const devices = useGet<{ devices: unknown[] }>('/api/reminders').data?.devices, voice = useItem('voice', 'voice'), started = [...useAll('idea'), ...useAll('project')].some((x) => !x.sample);
  useEffect(() => { const f = () => setOn(true); addEventListener('appinstalled', f); return () => removeEventListener('appinstalled', f); }, []);
  const add = async () => { if (offer) { const o = offer; offer = null; await o.prompt().catch(() => {}); } else setHow(true); };
  const steps: [string, string, boolean, string, () => void][] = [
    ['Put it on your phone', 'It opens full screen from its own icon, like any app.', on, 'Show me how', add],
    ['Turn on reminders', ios && !on ? 'Do this after opening it from the new icon.' : 'A nudge before shoots, posts and deadlines.', !!devices?.length, 'Set up', () => go('profile/settings')],
    ['Tell it how you sound', 'Paste a few captions you wrote, so its suggestions sound like you.', !!(voice?.sound || voice?.examples.some((x) => x.trim())), 'Add some', () => go('profile/voice')],
    ['Save your first idea', 'A line, a voice note or a picture is enough.', started, 'Add one', () => make('idea')],
  ];
  const left = steps.filter((s) => !s[2]).length;
  if (prefs.welcomed || !devices || !left) return null;
  return (
    <section className="welcome"><SectionHead title="Make it yours"><button className="btn small quiet" onClick={() => savePrefs({ welcomed: true })}>Hide this</button></SectionHead>
      <ol>{steps.map(([name, note, done, label, act]) => <li key={name} className={done ? 'done' : ''}><span className="tick" aria-hidden="true">{done && <Icon name="yes" />}</span><span><strong>{name}{done && <span className="sr">, done</span>}</strong>{!done && <small>{note}</small>}</span>{!done && <button className="btn small" aria-label={`${label}: ${name}`} onClick={act}>{label}</button>}</li>)}</ol>
      {how && <Sheet label="Put it on your phone" onClose={() => setHow(false)}><AddToPhone /></Sheet>}
    </section>
  );
}
