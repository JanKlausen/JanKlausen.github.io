// Håndskriften: hver bokstav er en midtlinje som båndet følger.
// Koordinater: grunnlinje y = 0, x-høyde 1, overlengde ca. 2.2, underlengde ca. -1.2.
const BOWL = [[0.78, 0.8], [0.5, 1.0], [0.16, 0.82], [0.03, 0.42], [0.2, 0.05], [0.5, 0.08], [0.76, 0.5]];

const GLYPHS = {
  a: { w: 1.12, p: [...BOWL, [0.86, 0.96], [0.84, 0.45], [0.94, 0.06], [1.14, 0.08]] },
  d: { w: 1.14, p: [...BOWL, [0.98, 1.5], [1.04, 2.05], [0.9, 2.28], [0.79, 2.0], [0.8, 1.0], [0.84, 0.4], [0.96, 0.05], [1.16, 0.08]] },
  g: { w: 1.14, p: [...BOWL, [0.87, 0.96], [0.84, 0.2], [0.78, -0.65], [0.5, -1.16], [0.18, -0.95], [0.36, -0.5], [0.84, -0.12], [1.14, 0.12]] },
  l: { w: 0.78, p: [[0.24, 0.6], [0.52, 1.4], [0.62, 2.0], [0.46, 2.28], [0.3, 1.95], [0.27, 1.0], [0.32, 0.35], [0.48, 0.04], [0.74, 0.1]] },
  i: { w: 0.72, p: [[0.2, 0.5], [0.36, 0.93], [0.42, 0.93], [0.37, 0.5], [0.42, 0.13], [0.56, 0.03], [0.76, 0.12]] },
  e: { w: 0.86, p: [[0.3, 0.38], [0.6, 0.66], [0.56, 0.95], [0.34, 0.98], [0.13, 0.66], [0.16, 0.24], [0.4, 0.02], [0.68, 0.1], [0.84, 0.24]] },
};
const SLANT = 0.2;

// Returnerer kontrollpunkter [x, y, z] for et ord med start i (ox, oy).
export function word(text, ox, oy, track = 0.16) {
  const pts = [];
  const at = {};
  let x = ox;
  for (const ch of text) {
    const g = GLYPHS[ch];
    at[ch] = [x + SLANT * 1, oy];
    g.p.forEach(([px, py], i) => {
      // Senere strøk i samme bokstav ligger foran de tidligere.
      const z = 0.5 * (i / (g.p.length - 1)) - 0.2;
      pts.push([x + px + SLANT * py, oy + py, z]);
    });
    x += g.w + track;
  }
  return { pts, at, end: x };
}
