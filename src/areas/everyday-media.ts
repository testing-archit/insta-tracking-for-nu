// Controls on the lock screen, headphones and media keys, for the tanpura and for recordings.
import { useEffect, type RefObject } from 'react';

const session = () => ('mediaSession' in navigator ? navigator.mediaSession : undefined);
type Acts = Partial<Record<MediaSessionAction, MediaSessionActionHandler>>;
const ALL: MediaSessionAction[] = ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto'];
function claim(title: string, note: string, acts: Acts) {
  const s = session(); if (!s) return;
  s.metadata = new MediaMetadata({ title, artist: note, album: 'Avni’s Studio', artwork: [192, 512].map((n) => ({ src: `/api/icon/${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })) });
  for (const a of ALL) try { s.setActionHandler(a, acts[a] ?? null); } catch { /* this browser doesn’t know that button */ }
}

// Phones only show the controls while an audio element plays, and the tanpura is made of pure sound. So a very quiet loop plays under it.
let hum: HTMLAudioElement | undefined;
function quietLoop() {
  const sr = 8000, n = sr * 10, b = new DataView(new ArrayBuffer(44 + n)), put = (at: number, t: string) => [...t].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); put(36, 'data'); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  const a = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); a.loop = true; return a;
}
export function holdSound(title: string, note: string, play: () => void, pause: () => void) {
  if (!session()) return;
  hum ??= quietLoop();
  void hum.play().then(() => { session()!.playbackState = 'playing'; }).catch(() => {});
  claim(title, note, { play, pause, stop: pause });
}
/** Keeps the controls there, showing play, so it can be started again from the lock screen. */
export function restSound() { if (!hum || hum.paused) return; hum.pause(); const s = session(); if (s) s.playbackState = 'paused'; }

/** A recording: title, play and pause, ten seconds either way, and dragging along the line. */
export function useTrackControls(ref: RefObject<HTMLMediaElement | null>, title: string, ready: boolean) {
  useEffect(() => {
    const m = ref.current, s = session(); if (!m || !s) return;
    const go = (t: number) => { m.currentTime = Math.max(0, Math.min(m.duration || 0, t)); where(); };
    const where = () => { if (Number.isFinite(m.duration) && m.duration > 0) try { s.setPositionState?.({ duration: m.duration, position: Math.min(m.currentTime, m.duration), playbackRate: m.playbackRate || 1 }); } catch { /* not supported */ } };
    const on = () => { claim(title, 'Recording', { play: () => void m.play(), pause: () => m.pause(), seekbackward: (d) => go(m.currentTime - (d.seekOffset ?? 10)), seekforward: (d) => go(m.currentTime + (d.seekOffset ?? 10)), seekto: (d) => { if (d.seekTime !== undefined) go(d.seekTime); } }); s.playbackState = 'playing'; where(); };
    const off = () => { s.playbackState = 'paused'; where(); };
    m.addEventListener('play', on); m.addEventListener('pause', off); m.addEventListener('ratechange', where); m.addEventListener('seeked', where); if (!m.paused) on();
    return () => { m.removeEventListener('play', on); m.removeEventListener('pause', off); m.removeEventListener('ratechange', where); m.removeEventListener('seeked', where); if (s.metadata?.title === title) { s.metadata = null; s.playbackState = 'none'; for (const a of ALL) try { s.setActionHandler(a, null); } catch { /* fine */ } } };
  }, [title, ready]);
}
