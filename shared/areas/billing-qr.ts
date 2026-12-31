// QR codes, drawn here so payment details never go to another website. Follows ISO/IEC 18004: bytes, level M.
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26]; // check bytes in each block, versions 1 to 20
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
const MAX = 20;

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
/** Reed-Solomon check bytes. */
export function checkBytes(data: number[], count: number): number[] {
  let gen = [1];
  for (let i = 0; i < count; i++) { const next = Array(gen.length + 1).fill(0); gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rest = [...data, ...Array(count).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) gen.forEach((g, j) => { rest[i + j] ^= mul(g, f); }); }
  return rest.slice(data.length);
}
/** Places where the small squares go. */
export const centres = (v: number) => { if (v === 1) return []; const k = Math.floor(v / 7) + 2, last = v * 4 + 10, step = Math.ceil((last - 6) / (k - 1) / 2) * 2; return [6, ...Array.from({ length: k - 1 }, (_, i) => last - step * (k - 2 - i))]; };
/** Bytes a version can hold in all, before check bytes come off. */
export const room = (v: number) => { let bits = (16 * v + 128) * v + 64; if (v > 1) { const k = Math.floor(v / 7) + 2; bits -= (25 * k - 10) * k - 55; if (v > 6) bits -= 36; } return bits >> 3; };
const MASKS: ((r: number, c: number) => boolean)[] = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
/** The 15 bits beside the big squares: level M and the mask. */
export const formatBits = (mask: number) => { let rem = mask; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537); return ((mask << 10) | rem) ^ 0x5412; };
export const versionBits = (v: number) => { let rem = v; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25); return (v << 12) | rem; };

function penalty(m: boolean[][]) {
  const size = m.length; let score = 0, dark = 0;
  for (const turned of [false, true]) for (let r = 0; r < size; r++) {
    let run = 0, colour = false, line = '';
    for (let c = 0; c < size; c++) { const x = turned ? m[c][r] : m[r][c]; line += x ? '1' : '0'; if (c && x === colour) { run++; if (run === 5) score += 3; else if (run > 5) score++; } else { colour = x; run = 1; } if (!turned && x) dark++; }
    for (let i = 0; i + 11 <= size; i++) { const w = line.slice(i, i + 11); if (w === '10111010000' || w === '00001011101') score += 40; }
  }
  for (let r = 0; r + 1 < size; r++) for (let c = 0; c + 1 < size; c++) if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
  return score + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
}

/** Rows of squares, true for dark. */
export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1; const holds = (x: number) => room(x) - ECC[x - 1] * BLOCKS[x - 1];
  while (v <= MAX && bytes.length + (v < 10 ? 2 : 3) > holds(v)) v++;
  if (v > MAX) throw new Error('That is too long for a QR code.');
  const bits: number[] = [], add = (value: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  add(4, 4); add(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) add(b, 8);
  const want = holds(v); add(0, Math.min(4, want * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((x, b) => (x << 1) | b, 0));
  for (let i = 0; data.length < want; i++) data.push(i % 2 ? 0x11 : 0xec);
  // Split into blocks, the longer ones last, and deal them out in turn.
  const count = BLOCKS[v - 1], ecc = ECC[v - 1], short = count - (room(v) % count), size0 = Math.floor(want / count); let at = 0;
  const blocks = Array.from({ length: count }, (_, i) => { const d = data.slice(at, at += size0 + (i < short ? 0 : 1)); return { d, e: checkBytes(d, ecc) }; }), out: number[] = [];
  for (let i = 0; i <= size0; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
  for (let i = 0; i < ecc; i++) for (const b of blocks) out.push(b.e[i]);

  const size = v * 4 + 17, m: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false)), fixed: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const put = (r: number, c: number, on: boolean) => { if (r >= 0 && c >= 0 && r < size && c < size) { m[r][c] = on; fixed[r][c] = true; } };
  for (let i = 0; i < size; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  for (const [r, c] of [[3, 3], [3, size - 4], [size - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const far = Math.max(Math.abs(x), Math.abs(y)); put(r + y, c + x, far !== 2 && far !== 4); }
  const spots = centres(v), last = spots.length - 1;
  spots.forEach((r, i) => spots.forEach((c, j) => { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(r + y, c + x, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  const format = (mask: number) => {
    const f = formatBits(mask), bit = (i: number) => ((f >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) put(i, 8, bit(i)); put(7, 8, bit(6)); put(8, 8, bit(7)); put(8, 7, bit(8)); for (let i = 9; i < 15; i++) put(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) put(8, size - 1 - i, bit(i)); for (let i = 8; i < 15; i++) put(size - 15 + i, 8, bit(i)); put(size - 8, 8, true);
  };
  format(0);
  if (v > 6) { const b = versionBits(v); for (let i = 0; i < 18; i++) { const on = ((b >> i) & 1) === 1, a = size - 11 + (i % 3), c = Math.floor(i / 3); put(c, a, on); put(a, c, on); } }
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let k = 0; k < size; k++) for (const c of [right, right - 1]) { const r = ((right + 1) & 2) === 0 ? size - 1 - k : k; if (!fixed[r][c]) { m[r][c] = n < out.length * 8 && ((out[n >> 3] >> (7 - (n & 7))) & 1) === 1; n++; } } }
  let best: boolean[][] | null = null, low = Infinity;
  for (let k = 0; k < 8; k++) { format(k); const got = m.map((row, r) => row.map((x, c) => (fixed[r][c] ? x : x !== MASKS[k](r, c)))), p = penalty(got); if (p < low) { low = p; best = got; } }
  return best!;
}
/** The same as an SVG path, with the quiet edge scanners need already counted in `size`. */
export function qrPath(text: string) { const m = qr(text); return { size: m.length + 8, d: m.flatMap((row, r) => row.flatMap((on, c) => (on ? [`M${c + 4} ${r + 4}h1v1h-1z`] : []))).join('') }; }
