// A project's picture: its cover, else a frame of its footage, else its opening line set large, the way a reel's cover would.
import { ViewTransition } from 'react';
import type { FileRow } from './api';
import type { Project } from './store';

const TONE: Record<string, number> = { Music: 1, Lifestyle: 2, Drama: 3 };
export function Cover({ p, files, moves = false }: { p: Project; files?: FileRow[]; /** Grows into place when its project is opened. One per screen. */ moves?: boolean }) {
  const id = [p.coverId, ...p.finalIds, ...p.fileIds].find((x) => x && files?.find((f) => f.id === x)?.info?.thumb), src = id ? `/api/files/${id}/thumb` : p.igMediaId ? `/api/instagram/thumb/${p.igMediaId}` : '';
  const pic = <span className={`pic-cover tone${TONE[p.pillar] ?? 0}`} aria-hidden="true"><b>{p.coverText || p.hook || p.title || 'Untitled'}</b>{src && <img key={src} src={src} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}</span>;
  return moves ? <ViewTransition name={`cover-${p.id}`} share="cover-move" default="none">{pic}</ViewTransition> : pic;
}
