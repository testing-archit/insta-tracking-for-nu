// Keeps how a young post's numbers grew. It only writes down what the usual check already fetched; it never asks Instagram itself.
import { all, run } from '../db.ts';

const KEEP = ['views', 'reach', 'likes', 'comments', 'shares', 'saves'];
export function keepPace(id: string, product: string, posted: number, metrics: Record<string, number>, now = Date.now()) {
  const hours = (now - posted) / 36e5;
  if (product === 'STORY' || !(hours >= 0 && hours <= 96) || typeof metrics.views !== 'number') return;
  run('INSERT INTO ig_pace VALUES (?, ?, ?, ?) ON CONFLICT(media_id, at) DO UPDATE SET metrics = excluded.metrics', id, now, hours, JSON.stringify(Object.fromEntries(KEEP.flatMap((k) => (typeof metrics[k] === 'number' ? [[k, metrics[k]]] : [])))));
}
export interface Pace { id: string; points: { h: number; metrics: Record<string, number> }[] }
/** Newest post first. Only posts that are still in the library. */
export function pace(): Pace[] {
  const by = new Map<string, Pace>();
  for (const r of all<{ media_id: string; hours: number; metrics: string }>('SELECT p.* FROM ig_pace p JOIN ig_media m ON m.id = p.media_id ORDER BY p.at - p.hours * 3600000 DESC, p.at')) {
    if (!by.has(r.media_id)) by.set(r.media_id, { id: r.media_id, points: [] });
    by.get(r.media_id)!.points.push({ h: Math.round(r.hours * 100) / 100, metrics: JSON.parse(r.metrics) });
  }
  return [...by.values()];
}
