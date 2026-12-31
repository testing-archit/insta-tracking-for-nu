// Confetti and fireworks on one canvas. It draws while there is something in the air, then stops for good.
interface Piece { x: number; y: number; vx: number; vy: number; w: number; h: number; a: number; spin: number; flip: number; turn: number; sway: number; c: string }
interface Spark { x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; full: number; c: string }
interface Rocket { x: number; y: number; vy: number; to: number; c: string }
export interface Show { rain?: number; rainFor?: number; fireworks?: number; pop?: boolean; onEnd?: () => void }

const rnd = (a: number, b: number) => a + Math.random() * (b - a), pick = <T,>(v: T[]) => v[Math.floor(Math.random() * v.length)];
const colours = () => { const s = getComputedStyle(document.documentElement); return ['--c1', '--c2', '--c3', '--c4', '--c5'].map((k) => s.getPropertyValue(k).trim()).filter(Boolean).concat('#ffbe4d', '#ffffff'); };

/** `rain` pieces fall over `rainFor` ms, `fireworks` ms of rockets, `pop` bursts from both lower corners. Gives back a stop. */
export function play(canvas: HTMLCanvasElement, { rain = 0, rainFor = 0, fireworks = 0, pop = false, onEnd }: Show) {
  const g = canvas.getContext('2d')!, C = colours(), ratio = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 1.75);
  let W = 0, H = 0, raf = 0, last = 0, t = 0, owed = 0, next = 250, slow = 0, room = 1, done = false;
  const pieces: Piece[] = [], sparks: Spark[] = [], rockets: Rocket[] = [], small = innerWidth < 700, MAX = small ? 420 : 760;
  const fit = () => { W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio); };
  const piece = (x: number, y: number, vx: number, vy: number): Piece => { const ribbon = Math.random() < 0.22; return { x, y, vx, vy, w: ribbon ? rnd(3, 4.5) : rnd(6, 10), h: ribbon ? rnd(14, 22) : rnd(8, 13), a: rnd(0, 6.28), spin: rnd(-3, 3), flip: rnd(0, 6.28), turn: rnd(3, 9), sway: rnd(0.6, 1.8), c: pick(C) }; };
  const burst = (x: number, y: number, c: string) => { const n = Math.round((small ? 54 : 84) * room), v = rnd(230, 340) * (small ? 0.85 : 1), two = Math.random() < 0.4 ? pick(C) : c; for (let i = 0; i < n && sparks.length < MAX; i++) { const a = (i / n) * 6.283 + rnd(-0.06, 0.06), s = v * (i % 3 ? rnd(0.82, 1) : rnd(0.35, 0.6)), life = rnd(1.1, 1.8); sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, full: life, c: i % 3 ? c : two }); } };
  const frame = (now: number) => {
    const real = last ? now - last : 16, dt = Math.min(0.034, real / 1000); last = now; t += Math.min(real, 100);
    // A slow phone gets fewer pieces instead of a stutter.
    if (real > 24 && real < 200) { if (++slow > 12 && room > 0.35) { room *= 0.75; slow = 0; pieces.length = Math.floor(pieces.length * 0.85); } } else if (slow) slow -= 0.25;
    if (rain && t < rainFor) { owed += (rain * room * dt * 1000) / rainFor; for (; owed >= 1; owed--) pieces.push(piece(rnd(-20, W + 20), rnd(-60, -12), rnd(-25, 25), rnd(70, 150))); }
    if (t < fireworks && t > next) { next = t + rnd(320, 820); rockets.push({ x: rnd(W * 0.12, W * 0.88), y: H + 6, vy: -rnd(560, 760) * (H / 800), to: rnd(H * 0.1, H * 0.42), c: pick(C) }); }
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, W, H);
    // Rockets, then sparks: lines from where they were, brighter where they cross.
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i], y = r.y; r.y += r.vy * dt; r.vy += 190 * dt; g.globalAlpha = 0.9; g.strokeStyle = r.c; g.lineWidth = 2.4; g.beginPath(); g.moveTo(r.x, y + 16); g.lineTo(r.x, r.y); g.stroke(); if (r.y <= r.to || r.vy > -60) { burst(r.x, r.y, r.c); rockets.splice(i, 1); } }
    g.lineWidth = 2.1;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.life -= dt; if (s.life <= 0) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; }
      const drag = 1 - 1.9 * dt; s.vx *= drag; s.vy = s.vy * drag + 95 * dt; s.px += (s.x - s.px) * Math.min(1, 13 * dt); s.py += (s.y - s.py) * Math.min(1, 13 * dt); s.x += s.vx * dt; s.y += s.vy * dt;
      g.globalAlpha = Math.min(1, (s.life / s.full) * 1.5); g.strokeStyle = s.c; g.beginPath(); g.moveTo(s.px, s.py); g.lineTo(s.x, s.y); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i]; p.flip += p.turn * dt; p.a += p.spin * dt; p.vy += (pop ? 620 : 60) * dt; const cap = 150 + p.h * 5; if (p.vy > cap) p.vy = cap; p.vx *= 1 - 1.3 * dt; p.x += (p.vx + Math.sin(p.flip * 0.5) * 26 * p.sway) * dt; p.y += p.vy * dt;
      if (p.y > H + 24) { pieces[i] = pieces[pieces.length - 1]; pieces.pop(); continue; }
      const c = Math.cos(p.a) * ratio, s = Math.sin(p.a) * ratio, f = Math.cos(p.flip); g.setTransform(c, s, -s * f, c * f, p.x * ratio, p.y * ratio); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    if (t < Math.max(rainFor, fireworks) || pieces.length || sparks.length || rockets.length) raf = requestAnimationFrame(frame); else stop();
  };
  const stop = () => { if (done) return; done = true; cancelAnimationFrame(raf); removeEventListener('resize', fit); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); onEnd?.(); };
  fit(); addEventListener('resize', fit);
  if (pop) for (let i = 0; i < (small ? 70 : 110); i++) { const left = i % 2 === 0, up = rnd(0.62, 1) * Math.min(980, H * 1.15); pieces.push(piece(left ? -6 : W + 6, H * 0.86, (left ? 1 : -1) * rnd(0.12, 0.95) * Math.min(W, 1100) * 1.1, -up)); }
  raf = requestAnimationFrame(frame);
  return stop;
}
