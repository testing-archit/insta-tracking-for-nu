// The month and year pictures. Drawn in the browser, nothing leaves the device until she saves one.
import { fit, FONT, picture, W, wrap } from '../draw';
import { fromIso } from '../store';
import type { recap } from '../../shared/areas/learning-sums';

type Look = ReturnType<typeof recap>;
export const CARDS = ['Numbers', 'Top posts', 'Month by month', 'Followers', 'Songs'] as const;
export type Card = (typeof CARDS)[number];
/** Only the cards there is something to put on. */
export const cardsFor = (r: Look) => CARDS.filter((c) => c === 'Numbers' || (c === 'Top posts' && r.best.length > 0) || (c === 'Month by month' && r.months.filter((m) => m.posts).length > 1) || (c === 'Followers' && !!r.followers) || (c === 'Songs' && r.songs.length > 0));
const num = (n: number) => Math.round(n).toLocaleString('en-IN'), soft = 'rgba(255,255,255,.72)', L = 100, wide = W - 200;
const short = (n: number) => (n >= 1e7 ? `${(n / 1e7).toFixed(1)} crore` : n >= 1e5 ? `${(n / 1e5).toFixed(1)} lakh` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : num(n));

export async function drawCard(x: CanvasRenderingContext2D, card: Card, r: Look, title: string, handle: string, on: () => boolean) {
  const pics = card === 'Top posts' ? await Promise.all(r.best.slice(0, 5).map((p) => (p.igMediaId ? picture(`/api/instagram/thumb/${p.igMediaId}`).catch(() => null) : null))) : [];
  if (!on()) return;
  const say = (t: string, at: number, y: number, size: number, weight = 500, color = '#fff') => { x.font = `${weight} ${size}px ${FONT}`; x.fillStyle = color; x.fillText(t, at, y); };
  x.globalAlpha = 1; x.fillStyle = '#0b2f36'; x.fillRect(0, 0, W, 1920); x.textBaseline = 'top'; x.textAlign = 'left';
  say(title, L, 150, 44, 600, '#ffbe4d');
  const head = { 'Top posts': 'What people watched most', 'Month by month': 'Views, month by month', Followers: 'New people along the way', Songs: 'What I sang', Numbers: '' }[card];
  x.fillStyle = '#fff'; const t = fit(x, head, { max: 104, min: 64, width: wide, height: 240, weight: 700, line: 1.06 }); let y = 216; for (const l of t.lines) { x.fillText(l, L, y); y += t.lh; } y += 60;
  if (card === 'Top posts') r.best.slice(0, 5).forEach((p, i) => {
    const h = 210, w = 168; x.save(); x.beginPath(); x.roundRect(L, y, w, h, 16); x.clip(); x.fillStyle = '#14444d'; x.fillRect(L, y, w, h);
    const c = pics[i]; if (c) { const k = Math.max(w / c.naturalWidth, h / c.naturalHeight); x.drawImage(c, L + (w - c.naturalWidth * k) / 2, y + (h - c.naturalHeight * k) / 2, c.naturalWidth * k, c.naturalHeight * k); } x.restore();
    say(num(p.metrics.views!), L + w + 40, y + 14, 66, 700); say('views', L + w + 40, y + 88, 32, 500, soft); x.font = `600 38px ${FONT}`; x.fillStyle = '#fff'; wrap(x, p.title, wide - w - 40).slice(0, 1).forEach((l) => x.fillText(l, L + w + 40, y + 140)); y += h + 46;
  });
  if (card === 'Month by month') {
    const top = Math.max(1, ...r.months.map((m) => m.views)), step = (1500 - y) / 12, best = r.months.findIndex((m) => m.views === top);
    r.months.forEach((m, i) => { const at = y + i * step, w = (m.views / top) * (wide - 330); say(fromIso(`${m.key}-01`).toLocaleDateString('en-IN', { month: 'short' }), L, at + 12, 38, 500, soft); if (m.views) { x.fillStyle = i === best ? '#ffbe4d' : '#2bb5a7'; x.beginPath(); x.roundRect(L + 110, at + 8, Math.max(6, w), step - 24, [0, 10, 10, 0]); x.fill(); } say(m.posts ? (m.views ? short(m.views) : 'No figure') : 'No posts', L + 110 + (m.views ? Math.max(6, w) + 18 : 0), at + 12, 36, i === best ? 700 : 500, m.views ? '#fff' : soft); });
    say(`${num(r.posts)} ${r.posts === 1 ? 'post' : 'posts'} in all`, L, 1560, 44, 600);
  }
  if (card === 'Followers' && r.followers) {
    const { from, to, days } = r.followers, up = to.value - from.value, vals = days.map((d) => d.value), lo = Math.min(...vals), hi = Math.max(...vals, lo + 1), top = y + 330, h = 560, px = (i: number) => L + (i / (days.length - 1)) * wide, py = (v: number) => top + (1 - (v - lo) / (hi - lo)) * h, d = (s: string) => fromIso(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
    say(`${up > 0 ? '+' : up < 0 ? '−' : ''}${num(Math.abs(up))}`, L, y, 190, 700, '#ffbe4d'); say(`from ${num(from.value)} to ${num(to.value)}`, L, y + 214, 46, 500, soft);
    x.beginPath(); days.forEach((p, i) => (i ? x.lineTo(px(i), py(p.value)) : x.moveTo(px(i), py(p.value)))); x.strokeStyle = '#2bb5a7'; x.lineWidth = 8; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); x.lineTo(px(days.length - 1), top + h + 20); x.lineTo(L, top + h + 20); x.closePath(); x.fillStyle = 'rgba(43,181,167,.16)'; x.fill();
    say(d(from.day), L, top + h + 44, 36, 500, soft); x.textAlign = 'right'; say(d(to.day), W - L, top + h + 44, 36, 500, soft); x.textAlign = 'left';
  }
  if (card === 'Songs') r.songs.slice(0, 7).forEach(([name, n], i) => { const s = fit(x, name, { max: i ? 60 : 92, min: 40, width: wide, height: 110, weight: 700, line: 1.1 }); x.fillStyle = i ? '#fff' : '#ffbe4d'; x.fillText(s.lines[0], L, y); y += s.lh + 4; say(`${n} ${n === 1 ? 'post' : 'posts'}`, L, y, 34, 500, soft); y += i ? 72 : 92; });
  if (handle) say(`@${handle}`, L, 1740, 42, 500, soft);
}
