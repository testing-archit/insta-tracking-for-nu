// Finds the pitch of a short stretch of sound, in hertz, or 0 when there is no clear one.
export function yin(x: Float32Array, sr: number): number {
  const half = 1024, lo = Math.floor(sr / 1100), hi = Math.min(Math.floor(sr / 90), x.length - half - 1);
  let rms = 0;
  for (let i = 0; i < half; i++) rms += x[i] * x[i];
  if (Math.sqrt(rms / half) < 0.012) return 0;
  const d = new Float32Array(hi + 1);
  let sum = 0;
  for (let t = 1; t <= hi; t++) {
    let s = 0;
    for (let i = 0; i < half; i++) { const e = x[i] - x[i + t]; s += e * e; }
    sum += s;
    d[t] = sum ? (s * t) / sum : 1;
  }
  for (let t = lo; t < hi; t++) {
    if (d[t] < 0.14) {
      while (t + 1 < hi && d[t + 1] < d[t]) t++;
      const a = d[t - 1], b = d[t], c = d[t + 1], den = a - 2 * b + c;
      return sr / (t + (den ? (a - c) / (2 * den) : 0));
    }
  }
  return 0;
}
