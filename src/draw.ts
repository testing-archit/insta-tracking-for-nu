// Pictures made in the browser: covers, carousel slides and the year card. Everything stays on her device until she saves it.
import type { FileRow } from './api';
import { upload } from './api';

export const W = 1080, FONT = '"Host Grotesk Variable", sans-serif';
export const TINT: Record<string, [string, string]> = { Paper: ['#ffffff', '#10262b'], Ink: ['#10262b', '#ffffff'], Rose: ['#b02a4c', '#ffffff'], Photo: ['#1b3a42', '#ffffff'] };
export const picture = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That picture could not be opened.')); i.src = url; });
export function canvas(h: number, w = W): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; }
export function fill(g: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, w: number, h: number) { const k = Math.max(w / sw, h / sh); g.drawImage(src, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k); }
export function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  return text.split('\n').flatMap((p) => { const out: string[] = []; let cur = ''; for (const w of p.split(/\s+/).filter(Boolean)) { const next = cur ? `${cur} ${w}` : w; if (cur && g.measureText(next).width > width) { out.push(cur); cur = w; } else cur = next; } return [...out, cur]; });
}
/** Largest size at which the text fits the box. */
export function fit(g: CanvasRenderingContext2D, text: string, o: { max: number; min: number; width: number; height: number; weight: number; line?: number }) {
  for (let size = o.max; ; size -= 4) { g.font = `${o.weight} ${size}px ${FONT}`; const lines = wrap(g, text, o.width), lh = size * (o.line ?? 1.12); if (size <= o.min || (lines.length * lh <= o.height && lines.every((l) => g.measureText(l).width <= o.width))) return { size, lines, lh }; }
}
export const COVER_LOOKS = ['Clean', 'Shade', 'Block'] as const;
export function drawCover(g: CanvasRenderingContext2D, src: { el: CanvasImageSource; w: number; h: number } | null, title: string, look: string, place: string) {
  const h = 1920; g.fillStyle = '#1b3a42'; g.fillRect(0, 0, W, h);
  if (src) fill(g, src.el, src.w, src.h, W, h);
  if (!title.trim()) return;
  const t = fit(g, title.trim(), { max: 132, min: 56, width: 860, height: 520, weight: 700, line: 1.08 }), tall = t.lines.length * t.lh, y = place === 'Top' ? 330 : place === 'Middle' ? (h - tall) / 2 : 1590 - tall;
  if (look === 'Shade') { const s = g.createLinearGradient(0, y - 260, 0, y + tall + 260); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(0.35, 'rgba(0,0,0,.62)'); s.addColorStop(0.65, 'rgba(0,0,0,.62)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, y - 260, W, tall + 520); }
  g.textBaseline = 'top'; g.textAlign = 'left';
  t.lines.forEach((l, i) => { const at = y + i * t.lh; if (look === 'Block') { g.fillStyle = '#ffffff'; g.fillRect(92, at - 8, g.measureText(l).width + 36, t.lh + 2); g.fillStyle = '#10262b'; } else { g.shadowColor = look === 'Clean' ? 'rgba(0,0,0,.55)' : 'transparent'; g.shadowBlur = 26; g.fillStyle = '#ffffff'; } g.fillText(l, 110, at); g.shadowBlur = 0; });
}
export function drawSlide(g: CanvasRenderingContext2D, s: { title: string; text: string }, look: string, img: HTMLImageElement | null, n: number, of: number) {
  const h = 1350, [bg, ink] = TINT[look] ?? TINT.Paper, photo = look === 'Photo' || img; g.fillStyle = bg; g.fillRect(0, 0, W, h);
  const color = photo && img ? '#ffffff' : ink;
  if (img) { fill(g, img, img.naturalWidth, img.naturalHeight, W, h); if (s.title || s.text) { const d = g.createLinearGradient(0, h * 0.3, 0, h); d.addColorStop(0, 'rgba(0,0,0,0)'); d.addColorStop(1, 'rgba(0,0,0,.78)'); g.fillStyle = d; g.fillRect(0, 0, W, h); } }
  g.fillStyle = color; g.textBaseline = 'top'; g.textAlign = 'left';
  const big = s.title ? fit(g, s.title, { max: s.text ? 104 : 148, min: 52, width: 880, height: s.text ? 480 : 900, weight: 700, line: 1.08 }) : null, small = s.text ? fit(g, s.text, { max: 50, min: 30, width: 880, height: big ? 560 : 1000, weight: 450, line: 1.42 }) : null;
  const tall = (big ? big.lines.length * big.lh : 0) + (big && small ? 44 : 0) + (small ? small.lines.length * small.lh : 0); let y = img ? h - 150 - tall : Math.max(120, (h - tall) / 2);
  if (big) { g.font = `700 ${big.size}px ${FONT}`; for (const l of big.lines) { g.fillText(l, 100, y); y += big.lh; } y += 44; }
  if (small) { g.font = `450 ${small.size}px ${FONT}`; for (const l of small.lines) { g.fillText(l, 100, y); y += small.lh; } }
  if (of > 1) { g.font = `600 30px ${FONT}`; g.globalAlpha = 0.7; g.textAlign = 'right'; g.fillText(`${n} of ${of}`, W - 100, h - 88); g.globalAlpha = 1; }
}
export const blobOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/jpeg', 0.93));
export const keep = async (c: HTMLCanvasElement, name: string): Promise<FileRow> => upload(await blobOf(c), `${name.replace(/[/\\?%*:|"<>]/g, ' ').trim().slice(0, 80) || 'Picture'}.jpg`, () => {});
export async function download(c: HTMLCanvasElement, name: string) { const a = document.createElement('a'), u = URL.createObjectURL(await blobOf(c)); a.href = u; a.download = `${name}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
