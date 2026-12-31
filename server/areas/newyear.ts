// The private side of the New Year film: photos, a voice note and the wish she seals. Files are put in the newyear folder by hand.
import fs from 'node:fs';
import path from 'node:path';
import type { Me } from '../../shared/access.ts';
import { opensOn, type FilmExtras, type Wish } from '../../shared/areas/newyear.ts';
import { DATA, dayIn, Problem } from '../config.ts';
import { all, db, run } from '../db.ts';
import { serve } from '../files.ts';
import type { Route } from '../route.ts';

/** To anyone else these addresses don't exist. */
const own = (me: Me) => { if (!me.owner) throw new Problem(404, 'Not found'); };
const DIR = path.join(DATA, 'newyear'), IMAGE: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }, SOUND: Record<string, string> = { '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg' };
const files = (kinds: Record<string, string>) => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => !f.startsWith('.') && kinds[path.extname(f).toLowerCase()]).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : []);
/** A page of its own, put there by hand like the rest. It runs its own script and can load nothing else. */
const LANTERNS = path.join(DIR, 'lanterns.html'), ALONE = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
/** One line for each photo, in the order of their names. */
const captions = () => { const f = path.join(DIR, 'captions.txt'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/) : []; };
const wishes = (): Wish[] => all<{ year: number; text: string }>('SELECT year, text FROM wishes ORDER BY year DESC').map((w) => ({ year: w.year, opens: opensOn(w.year), text: opensOn(w.year) <= dayIn() ? w.text : '' }));
const film = (): FilmExtras => { const say = captions(); return { photos: files(IMAGE).map((_, i) => (say[i] ?? '').trim()), voice: files(SOUND).length > 0, lanterns: fs.existsSync(LANTERNS), wishes: wishes() }; };
function seal(b: any): FilmExtras {
  const text = typeof b.text === 'string' ? b.text.trim().slice(0, 5000) : '', year = Number(b.year), now = Number(dayIn().slice(0, 4));
  if (!text) throw new Problem(400, 'Write your wish first.');
  if (year !== now && year !== now + 1) throw new Problem(400, 'That year can’t be wished for now.');
  if (!run('INSERT INTO wishes VALUES (?, ?, ?) ON CONFLICT(year) DO NOTHING', year, text, Date.now()).changes) throw new Problem(409, `Your wish for ${year} is already sealed.`);
  return film();
}

export const routes: Route[] = [
  ['GET', /^\/api\/newyear$/, ({ me }) => { own(me); return film(); }],
  ['GET', /^\/api\/newyear\/photo\/(\d{1,3})$/, ({ req, res, me, p }) => { own(me); const f = files(IMAGE)[Number(p[0])]; if (!f) throw new Problem(404, 'Not found'); return serve(req, res, path.join(DIR, f), IMAGE[path.extname(f).toLowerCase()]); }],
  ['GET', /^\/api\/newyear\/voice$/, ({ req, res, me }) => { own(me); const f = files(SOUND)[0]; if (!f) throw new Problem(404, 'Not found'); return serve(req, res, path.join(DIR, f), SOUND[path.extname(f).toLowerCase()]); }],
  ['GET', /^\/api\/newyear\/lanterns$/, ({ res, me }) => { own(me); if (!fs.existsSync(LANTERNS)) throw new Problem(404, 'Not found'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': ALONE }); res.end(fs.readFileSync(LANTERNS)); }],
  ['POST', /^\/api\/newyear\/wish$/, ({ me, body }) => { own(me); return seal(body); }],
];
export function often() {}
export function nightly() {}
export function wipe() { db.exec('DELETE FROM wishes'); fs.rmSync(DIR, { recursive: true, force: true }); }
/** Left out on purpose: any admin can take this copy, and these are only hers. */
export const copies = (): Record<string, unknown> => ({});
