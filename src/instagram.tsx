import { useState } from 'react';
import { post, useGet } from './api';
import { Icon } from './icons';
import type { Ig } from './screens/Insights';
import { copy, Sheet, toast } from './ui';
import { fail } from './parts';

/** Starts sign-in on Meta's own page, or says what is still missing. */
export function useConnect() {
  const ig = useGet<Ig>('/api/instagram'), [help, setHelp] = useState(false), s = ig.data;
  const connect = async () => {
    if (!s) return void toast('Couldn’t reach the server. Check your connection and try again.');
    if (!s.configured || !s.https) return setHelp(true);
    try { location.href = (await post('/api/instagram/connect')).url; } catch (e) { fail(e); }
  };
  return { s, connect, sheet: help && s && <Sheet label="Connect Instagram" onClose={() => setHelp(false)}><p className="lead">Signing in isn’t switched on yet. These come first, and they only need doing once.</p><Setup s={s} /></Sheet> };
}
export function Setup({ s }: { s: Ig }) {
  const step = (done: boolean, name: string, note: string) => <li key={name}><b className={done ? 'yes' : 'no'}>{done ? 'Done' : 'To do'}</b><span>{name}<small>{note}</small></span></li>;
  return (
    <>
      <ul className="status-list">{step(s.https, 'Put the app online', 'Meta only sends people back to an https web address, not to localhost.')}{step(s.configured, 'Add the Meta app details', 'An app ID, a secret and a configuration ID, saved on the server.')}</ul>
      {!s.https && <details><summary>Try it on this computer first</summary><p>In the Meta app dashboard, open Use cases, then “Manage messaging & content on Instagram”, Customize, and “API setup with Unified login”. Under Generate access tokens, add the account, press Generate token, and save the token in the .env file as INSTAGRAM_TEST_TOKEN. Restart the app and it connects by itself. Posting still needs the app to be online.</p></details>}
      <details><summary>Show me the steps</summary><ol className="points"><li>Make sure the Instagram account is a creator or business account.</li><li>At developers.facebook.com, open your app and go to Use cases, “Manage messaging & content on Instagram”, Customize, “API setup with Unified login”. The app has to belong to a business portfolio for that page to show.</li><li>Under Configure your app, open the configuration, choose Edit permissions and add <code>instagram_manage_insights</code>. It isn’t there by default, and without it there are no views or saves.</li><li>{s.https ? <>Under Redirect URL, save this address: <code>{s.redirect}</code> <button className="btn small" onClick={() => copy(s.redirect)}>Copy</button></> : 'Once the app is online, come back here for the Redirect URL to save in that configuration.'}</li><li>Under Generate access tokens, add the account as an Instagram tester. Accept the invitation on instagram.com under Settings, Website permissions, Apps and websites.</li><li>Put the Meta app ID, the Meta app secret and the configuration ID on the server as META_APP_ID, META_APP_SECRET and META_CONFIG_ID, then restart it. Use the Meta app’s own ID and secret, not the Instagram ones.</li></ol></details>
    </>
  );
}
/** The small account line at the foot of the sidebar and in More. */
export function Account() {
  const { s, connect, sheet } = useConnect();
  if (!s) return null;
  if (s.connected && s.account) return <a className="account" href="#/profile/settings"><Icon name="instagram" /><span>@{s.account.username}<small>{s.problem ? 'Needs attention' : 'Instagram connected'}</small></span></a>;
  return <><button className="account" onClick={connect}><Icon name="instagram" /><span>Connect Instagram</span></button>{sheet}</>;
}
export function ConnectCard({ onLater }: { onLater: () => void }) {
  const { s, connect, sheet } = useConnect();
  if (!s || s.connected) return null;
  return (
    <section className="connect"><span className="chip"><Icon name="instagram" /></span>
      <div><h2>Connect your Instagram</h2><p>Bring in your posts and their numbers, and post what you approve. You sign in on Meta’s own page with Instagram or Facebook, so this app never sees your password.</p></div>
      <div className="actions"><button className="btn solid" onClick={connect}>Connect Instagram</button><button className="btn quiet" onClick={onLater}>Not now</button></div>{sheet}
    </section>
  );
}
