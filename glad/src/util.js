export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const outBack = (t, k = 1.7) => 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2;
export const elastic = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2 ** (-9 * t) * Math.sin((t * 10 - 0.75) * 2.1));
// Kubisk Hermite fra (t0, a) til (t1, b) med fart va og vb.
export const hermite = (t, t0, t1, a, b, va, vb) => {
  const h = t1 - t0;
  const u = clamp((t - t0) / h);
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * va + (3 * u2 - 2 * u3) * b + (u3 - u2) * h * vb;
};
// Liten fast tilfeldighetsgenerator, slik at alle får samme scene.
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
