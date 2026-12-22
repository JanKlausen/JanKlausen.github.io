import * as THREE from 'three';

const COLS = 11;

// Et silkebånd som følger en midtlinje. Geometrien regnes ut på nytt hver bilderute,
// slik at båndet kan gli, bølge og få svalehale i endene.
export class Ribbon {
  constructor(rows, halfWidth, material, { notch = 0, cup = 0.03, repeat = 4, shaded = true } = {}) {
    Object.assign(this, { rows, hw: halfWidth, notch, cup, repeat });
    this.P = new Float32Array(rows * 3);
    this.W = new Float32Array(rows * 3);
    this.Q = new Float32Array(rows * 3);
    this.length = 1;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(rows * COLS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(rows * COLS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(rows * COLS * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const idx = [];
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < COLS - 1; j++) {
        const a = i * COLS + j;
        idx.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1);
      }
    }
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('uv', this.uv);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = shaded;
  }

  // Legger båndet langs en kurve. widthAt(u, tangent, ut) gir retningen på tvers.
  setCurve(curve, widthAt) {
    const n = this.rows;
    curve.arcLengthDivisions = n * 6; // fint nok til at overflaten blir helt jevn
    curve.updateArcLengths();
    this.length = curve.getLength();
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const w = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      curve.getPointAt(u, p);
      curve.getTangentAt(u, t);
      widthAt(u, t, w);
      p.toArray(this.P, i * 3);
      w.toArray(this.W, i * 3);
    }
  }

  // Tegner delen mellom tail og head (i lengdeenheter). displace(i, s, Q, k) kan flytte midtlinjen.
  update(tail, head, displace) {
    const { rows, P, W, Q, hw, cup, notch } = this;
    const ds = this.length / (rows - 1);
    const visible = head - tail > 0.02;
    this.mesh.visible = visible;
    if (!visible) return;
    const i0 = Math.max(0, Math.floor(tail / ds) - 1);
    const i1 = Math.min(rows - 1, Math.ceil(head / ds) + 1);
    for (let i = Math.max(0, i0 - 1); i <= Math.min(rows - 1, i1 + 1); i++) {
      const k = i * 3;
      Q[k] = P[k];
      Q[k + 1] = P[k + 1];
      Q[k + 2] = P[k + 2];
      if (displace) displace(i, i * ds, Q, k);
    }
    const lo = Math.max(0, i0 - 1);
    const hi = Math.min(rows - 1, i1 + 1);
    const pa = this.pos.array;
    const na = this.nor.array;
    const ua = this.uv.array;
    const cut = Math.min(notch, (head - tail) * 0.4);
    for (let i = i0; i <= i1; i++) {
      for (let j = 0; j < COLS; j++) {
        const v = (j / (COLS - 1)) * 2 - 1;
        const nick = cut * (1 - Math.abs(v));
        const s = Math.min(Math.max(i * ds, tail + nick), head - nick);
        // Punkt på den forskjøvne midtlinjen ved s
        const f = Math.min(Math.max(s / ds, lo), hi - 1e-4);
        const a = Math.floor(f);
        const r = f - a;
        const A = a * 3;
        const B = A + 3;
        const tx = Q[B] - Q[A];
        const ty = Q[B + 1] - Q[A + 1];
        const tz = Q[B + 2] - Q[A + 2];
        const wx = W[A] + (W[B] - W[A]) * r;
        const wy = W[A + 1] + (W[B + 1] - W[A + 1]) * r;
        const wz = W[A + 2] + (W[B + 2] - W[A + 2]) * r;
        // Glattere normal: bruk tangent over to segmenter
        const C = Math.max(lo, a - 1) * 3;
        const D = Math.min(hi, a + 2) * 3;
        const sx = Q[D] - Q[C];
        const sy = Q[D + 1] - Q[C + 1];
        const sz = Q[D + 2] - Q[C + 2];
        let nx = sy * wz - sz * wy;
        let ny = sz * wx - sx * wz;
        let nz = sx * wy - sy * wx;
        const l = 1 / (Math.hypot(nx, ny, nz) || 1);
        nx *= l;
        ny *= l;
        nz *= l;
        const c = cup * (1 - v * v);
        const o = i * COLS + j;
        const k = o * 3;
        pa[k] = Q[A] + tx * r + wx * hw * v + nx * c;
        pa[k + 1] = Q[A + 1] + ty * r + wy * hw * v + ny * c;
        pa[k + 2] = Q[A + 2] + tz * r + wz * hw * v + nz * c;
        const b = (2 * cup * v) / hw;
        const m = 1 / Math.hypot(1, b);
        na[k] = (nx + wx * b) * m;
        na[k + 1] = (ny + wy * b) * m;
        na[k + 2] = (nz + wz * b) * m;
        ua[o * 2] = (v + 1) / 2;
        ua[o * 2 + 1] = (head - s) * this.repeat;
      }
    }
    for (const a of [this.pos, this.nor, this.uv]) {
      a.clearUpdateRanges();
      a.addUpdateRange(i0 * COLS * a.itemSize, (i1 - i0 + 1) * COLS * a.itemSize);
      a.needsUpdate = true;
    }
    this.mesh.geometry.setDrawRange(i0 * (COLS - 1) * 6, (i1 - i0) * (COLS - 1) * 6);
  }
}
