import { useEffect, useState, type FormEvent } from 'react';
import type { Me } from '../../shared/access';
import { post } from '../api';
import { Icon, type IconName } from '../icons';
import { Hint } from '../parts';

/** On a phone, starting in a field would bring the keyboard up over her photo. */
const WIDE = matchMedia('(min-width: 900px)').matches;
/** What the studio holds, drawn on a few of the reel frames. */
const MARKS: Record<number, IconName> = { 1: 'idea', 4: 'music', 6: 'heart', 7: 'trend', 9: 'calendar', 11: 'content', 14: 'chat', 16: 'sent' };

export function Password({ label, value, onChange, fresh, hint, autoFocus }: { label: string; value: string; onChange: (v: string) => void; fresh?: boolean; hint?: string; autoFocus?: boolean }) {
  const [shown, setShown] = useState(false), id = fresh ? 'new-password' : 'password';
  return <div className="field"><label htmlFor={id}>{label}</label><div className="secret"><input id={id} type={shown ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false} minLength={fresh ? 8 : 1} maxLength={200} value={value} onChange={(e) => onChange(e.target.value)} required autoFocus={autoFocus} /><button type="button" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button></div>{hint && <Hint>{hint}</Hint>}</div>;
}

interface Invite { email: string; name: string; role: string; back: boolean }
export function SignIn({ onIn, photo }: { onIn: (me: Me) => void; photo: boolean }) {
  const [code, setCode] = useState(() => /^#invite=([\w-]+)/.exec(location.hash)?.[1] ?? ''), [invite, setInvite] = useState<Invite | null>(null);
  const [email, setEmail] = useState(''), [name, setName] = useState(''), [pass, setPass] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [forgot, setForgot] = useState(false), [asked, setAsked] = useState(false), [digits, setDigits] = useState('');
  useEffect(() => { if (code) post<Invite>('/api/invite', { invite: code }).then((i) => { setInvite(i); setName(i.name); }).catch((e) => { setError((e as Error).message); setCode(''); history.replaceState(null, '', '/'); }); }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const { me, needs } = await post<{ me: Me; needs?: string }>(invite ? '/api/join' : '/api/login', invite ? { invite: code, name, password: pass } : { email, password: pass, ...(asked ? { code: digits } : {}) });
      if (needs) { setAsked(true); setBusy(false); return; }
      if (invite) history.replaceState(null, '', '/');
      onIn(me);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <main className={`signin${photo ? ' has-face' : ''}${code ? ' joining' : ''}`}>
      {photo ? <img className="face" src="/api/photo" alt="Avni" /> : <div className="frames" aria-hidden="true">{Array.from({ length: 20 }, (_, i) => <i key={i}>{MARKS[i] && <Icon name={MARKS[i]} />}</i>)}</div>}
      <div className="signin-in">
        {code && !invite ? <p className="lead">Opening your link…</p> : <form onSubmit={submit}>
          <h1>{!invite ? 'Avni’s Studio' : invite.back ? 'Choose a new password' : `Welcome, ${invite.name.split(' ')[0]}`}</h1>
          {invite ? <>
            <p className="lead">{invite.back ? 'Your old password stops working once you save this one.' : 'Choose a password to finish setting up your account in Avni’s Studio.'}</p>
            <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" value={invite.email} readOnly /></div>
            {!invite.back && <div className="field"><label htmlFor="name">Your name</label><input id="name" autoComplete="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required /></div>}
            <Password label="New password" fresh value={pass} onChange={setPass} hint="At least 8 characters" autoFocus={WIDE} />
          </> : <>
            <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={WIDE} /></div>
            <Password label="Password" value={pass} onChange={(v) => { setPass(v); setAsked(false); }} />
            {asked && <div className="field"><label htmlFor="code">Code from your authenticator app</label><input id="code" autoComplete="one-time-code" autoCapitalize="characters" value={digits} onChange={(e) => setDigits(e.target.value)} required autoFocus /><Hint>Six numbers. A recovery code works too.</Hint></div>}
          </>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn solid big" disabled={busy}>{busy ? 'One moment…' : invite ? 'Save and open the studio' : 'Sign in'}</button>
          {!invite && <><button type="button" className="btn quiet" aria-expanded={forgot} onClick={() => setForgot(!forgot)}>Forgot your password?</button>{forgot && <Hint>Ask an admin of the studio to open Team, choose your name and make you a new password link. It also turns off two-step sign-in.</Hint>}</>}
        </form>}
      </div>
    </main>
  );
}
