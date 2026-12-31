// A short video that shows how the app works. The file is put in the data folder by hand; without one, nothing here is shown.
import { useRef, useState } from 'react';
import { useGet } from '../api';
import { savePrefs, useMe, usePrefs } from '../store';
import { Sheet, toast } from '../ui';

const useTutorial = () => { const me = useMe(); return { me, ready: !!useGet<{ ready: boolean }>(me?.role === 'admin' ? '/api/tutorial' : null).data?.ready }; };
/** An iPhone only fills the screen through the video's own way in. */
const fill = (v: HTMLVideoElement & { webkitEnterFullscreen?: () => void }) => { try { if (v.requestFullscreen) v.requestFullscreen().catch(() => toast('Press play first, then try full screen again.')); else v.webkitEnterFullscreen?.(); } catch { toast('Press play first, then try full screen again.'); } };
function Player({ onClose }: { onClose: () => void }) {
  const [broken, setBroken] = useState(false), video = useRef<HTMLVideoElement>(null);
  return <Sheet label="How your app works" onClose={onClose}>{broken ? <p>The video didn’t load. Check your connection, then open it again.</p> : <><video ref={video} className="tutorial" src="/api/tutorial/video" controls autoPlay playsInline preload="metadata" onError={() => setBroken(true)} /><p className="tutorial-full"><button className="btn" onClick={() => fill(video.current!)}>Full screen</button></p></>}</Sheet>;
}
/** On Home once, for the owner, until she has opened it. */
export function TutorialNotice() {
  const { me, ready } = useTutorial(), prefs = usePrefs(), [open, setOpen] = useState(false);
  if (!me?.owner || !ready || (prefs.tutorialSeen && !open)) return null;
  return <>{!prefs.tutorialSeen && <section className="notice"><p>There’s a video that shows how your app works.</p><button className="btn solid" onClick={() => { setOpen(true); savePrefs({ tutorialSeen: true }); }}>Watch it</button></section>}{open && <Player onClose={() => setOpen(false)} />}</>;
}
/** Always under her account. */
export function TutorialButton() {
  const { ready } = useTutorial(), [open, setOpen] = useState(false);
  return ready ? <><p><button className="btn" onClick={() => setOpen(true)}>Watch the tutorial</button></p>{open && <Player onClose={() => setOpen(false)} />}</> : null;
}
