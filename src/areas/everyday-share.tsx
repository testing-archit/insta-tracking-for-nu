// Sends a real file to WhatsApp, email or anything else on the phone. Where that isn’t possible, it downloads.
import { useState } from 'react';
import type { FileRow } from '../api';
import { toast } from '../ui';

const save = (f: File) => { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); };
export const canShare = (f: File) => !!navigator.canShare?.({ files: [f] });
/** Shares right away. Gives back false when the phone wants another tap first, which happens after a long download. */
export async function share(f: File): Promise<boolean> {
  if (!canShare(f)) { save(f); toast('This browser can’t share files, so it was downloaded.'); return true; }
  try { await navigator.share({ files: [f] }); return true; } catch (e) { const n = (e as Error).name; if (n === 'AbortError') return true; if (n === 'NotAllowedError') return false; save(f); toast('Sharing didn’t work, so it was downloaded.'); return true; }
}
export function ShareFile({ f, quiet }: { f: Pick<FileRow, 'id' | 'name'>; quiet?: boolean }) {
  const [busy, setBusy] = useState(false), [ready, setReady] = useState<File | null>(null);
  const go = async () => {
    if (ready) { if (await share(ready)) setReady(null); return; }
    setBusy(true);
    try {
      const r = await fetch(`/api/files/${f.id}/original`); if (!r.ok) throw new Error('That file couldn’t be opened. Try again.');
      const b = await r.blob(), file = new File([b], f.name, { type: b.type });
      if (!(await share(file))) { setReady(file); toast('It’s ready. Tap Send it.'); }
    } catch (e) { toast((e as Error).message === 'Failed to fetch' ? 'No connection. Check your internet and try again.' : (e as Error).message); }
    setBusy(false);
  };
  return <button type="button" className={`btn small ${ready ? 'solid' : quiet ? 'quiet' : ''}`} disabled={busy} aria-label={`Share ${f.name}`} onClick={() => void go()}>{busy ? 'Getting it…' : ready ? 'Send it' : 'Share'}</button>;
}
