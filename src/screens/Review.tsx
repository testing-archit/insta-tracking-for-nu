import { useState } from 'react';
import { useApp } from '../App';
import { del, post, useFiles, useGet } from '../api';
import { flush, long, save, sync, today, useCan, useItem } from '../store';
import { copy, Field, src, Switch, toast } from '../ui';
import { useEffect } from 'react';
import { CapPreview, CommentState, Covered, Going, Held, PauseBar } from '../areas/posting';

interface Check { fingerprint: string; problems: string[]; reminders: string[]; canPublish: boolean; username: string; attempt: { state: string; held?: number; comment_state?: string; comment_error?: string; run_at: number; error: string; log: { at: number; text: string }[] } | null }
export function ReviewPage({ id }: { id: string }) {
  const { go } = useApp(), p = useItem('project', id), files = useFiles(), [ready, setReady] = useState(false), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [slide, setSlide] = useState(0), [covered, setCovered] = useState(false);
  // Send her latest changes first, so what she approves is what she sees.
  useEffect(() => { flush().catch((e) => toast(e.message)).finally(() => setReady(true)); }, []);
  const mayPost = useCan('post'), check = useGet<Check>(ready ? `/api/publish/${id}` : null, (d) => !!d.attempt && (d.attempt.state !== 'published' || ['waiting', 'sending'].includes(d.attempt.comment_state ?? '')) && !d.attempt.held && (d.attempt.state === 'approved' && d.attempt.run_at > Date.now() + 30_000 ? 30_000 : 2000));
  useEffect(() => { if (check.data?.attempt?.state === 'published') void sync(); }, [check.data?.attempt?.state]);
  if (!p) return <p className="empty">This project was deleted.</p>;
  const c = check.data, a = c?.attempt, held = !!a?.held && a.state === 'approved', waiting = a?.state === 'approved' && !held && a.run_at > Date.now(), final = p.finalIds.map((f) => files.data?.files.find((x) => x.id === f)).filter((f) => !!f), f = final[Math.min(slide, final.length - 1)];
  const act = async (run: () => Promise<unknown>, said: string) => { setBusy(true); try { await flush(); await run(); await sync(); toast(said); } catch (e) { toast((e as Error).message); } setOk(false); await check.reload(); setBusy(false); };
  const approve = (when: 'now' | 'scheduled') => act(() => post(`/api/publish/${id}`, { fingerprint: c!.fingerprint, when }), when === 'now' ? 'Approved. It’s on its way.' : 'Approved and scheduled');
  const byHand = () => { save('project', id, { stage: 'Published', publishedOn: p.publishedOn || today() }); toast('Marked as posted'); go(`content/project/${id}`); };
  return (
    <div className="page">
      <p><a className="back" href={`#/content/project/${id}`}>Back to {p.title || 'the project'}</a></p>
      <h1 className="plain">One last look</h1>
      {check.error && <p className="error">{check.error}</p>}
      <PauseBar quiet />
      <div className="review">
        <article className={`phone ${p.format === 'Reel' || p.format === 'Story' ? 'tall' : ''} ${covered ? 'as-reel' : ''}`}>
          <header><b>{c?.username || 'damnitavni'}</b></header>
          <div className="frame">{f ? f.type === 'video' ? <video key={f.id} src={src(f)} controls={!covered} playsInline preload="metadata" /> : <img src={src(f)} alt="What you’re posting" /> : <p>Choose the finished {p.format === 'Photo' ? 'photo' : 'video'} in the project first.</p>}{p.coverText && f?.type !== 'video' && <span>{p.coverText}</span>}{covered && <Covered />}</div>
          {p.format === 'Reel' && f && <Switch label="Show what Instagram covers" hint={covered ? 'Roughly. Keep words out of the shaded parts.' : undefined} on={covered} onChange={setCovered} />}
          {final.length > 1 && <div className="slides">{final.map((x, n) => <button key={x!.id} aria-pressed={n === slide} onClick={() => setSlide(n)}>{n + 1}</button>)}</div>}
          <CapPreview p={p} name={c?.username || 'damnitavni'} />
        </article>
        <div>
          {a && <section className="status"><h2>{held ? 'Held' : waiting ? 'Approved' : a.state === 'published' ? 'Posted' : 'Posting now'}</h2><p>{waiting ? `Goes out ${new Date(a.run_at).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}.` : a.log.at(-1)?.text}</p>{held && mayPost && <Held id={id} busy={busy} run={act} />}{a.state === 'published' && <CommentState a={a} projectId={id} reload={check.reload} />}{(waiting || held) && mayPost && <button className="btn" disabled={busy} onClick={() => act(() => del(`/api/publish/${id}`), 'Cancelled. Nothing will be posted.')}>Cancel the schedule</button>}{a.state === 'published' && <a className="btn solid" href={`#/content/project/${id}`}>Back to the project</a>}</section>}
          <Going p={p} />
          {!a && p.stage !== 'Published' && <>
            {c && c.problems.length > 0 && <section><h2>Fix before posting</h2><ul className="points">{c.problems.map((x) => <li key={x}>{x}</li>)}</ul></section>}
            {c && c.reminders.length > 0 && <section><h2>Worth a look</h2><ul className="points">{c.reminders.map((x) => <li key={x}>{x}</li>)}</ul></section>}
            {c?.canPublish && !mayPost ? <p className="lead">When this is ready, ask an admin, or someone with Posting access, to approve it.</p> : c?.canPublish ? <section><h2>Post to @{c.username}</h2>
              <div className="pair"><Field label="Post on" type="date" value={p.date} onChange={(date) => save('project', id, { date })} /><Field label="Time" type="time" value={p.time} onChange={(time) => save('project', id, { time })} /></div>
              <label className="agree"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>I’ve watched it through and I’m happy with it.</span></label>
              <div className="actions"><button className="btn solid" disabled={!ok || busy || !p.date || c.problems.length > 0} onClick={() => approve('scheduled')}>{p.date ? `Approve for ${long(p.date)}` : 'Pick a day to schedule'}</button><button className="btn" disabled={!ok || busy || c.problems.length > 0} onClick={() => approve('now')}>Approve and post now</button></div>
              <p className="hint">Songs from Instagram’s own library, filters and stickers can’t be added from here. If this post needs them, post by hand.</p></section>
              : <p className="lead">Instagram isn’t connected for posting, so this one goes up by hand. <a href="#/profile/settings">See connections</a></p>}
            <section><h2>Post it by hand</h2><ol className="points">
              <li>{final.length ? <>Save {final.length > 1 ? 'the files' : 'the file'} to your phone. {final.map((x) => <a key={x!.id} className="btn small" href={`/api/files/${x!.id}/original?download`}>Download {x!.name}</a>)}</> : 'Add the finished file to the project.'}</li>
              <li>Copy the caption. {p.caption && <button className="btn small" onClick={() => copy([p.caption, p.credits].filter(Boolean).join('\n\n'), 'Caption and credits copied')}>Copy caption and credits</button>}</li>
              <li>In Instagram, pick the file, add the song{p.dealId ? ', turn on the paid partnership label' : ''} and set the cover{p.coverText && ` (“${p.coverText}”)`}.</li>
              <li>Come back and tell me it’s up. <button className="btn small" onClick={byHand}>I’ve posted it</button></li></ol></section>
          </>}
          {!a && p.stage === 'Published' && <p className="lead">This is posted. <a href={`#/content/project/${id}`}>Add how it did</a></p>}
        </div>
      </div>
    </div>
  );
}
