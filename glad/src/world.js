import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import FONT from './font.json';
import { rng } from './util.js';

export const COLOR = {
  duskWall: new THREE.Color('#0f3a70'),
  dayWall: new THREE.Color('#bfe4f5'),
  cream: new THREE.Color('#fff0e4'),
  ink: new THREE.Color('#123463'),
  ribbon: new THREE.Color('#f0420f'),
};

// Et lite fotostudio med lysbokser som gjenspeiles i silke og lakk.
export function studio(renderer) {
  const s = new THREE.Scene();
  const add = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: '#c9cfd6', side: THREE.BackSide })));
  add('#fff6ea', 9, 7, 5, -7, 8, 6);
  add('#fff0dc', 5, 2, 10, 10, 2, 3);
  add('#ffffff', 6, 9, 1.4, 1, 10, -3);
  add('#ffe9d0', 3, 3, 3, 2, 1, 12);
  add('#3a5068', 1, 24, 24, 0, -9, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return t;
}

// Bakgrunn uten hjørne: gulvet buer opp i veggen.
export function backdrop() {
  const pts = [[30, 0]];
  const R = 1.8;
  const Z = -1.75;
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * (Math.PI / 2);
    pts.push([Z + R - Math.sin(a) * R, R - Math.cos(a) * R]);
  }
  pts.push([Z, 60]);
  const pos = [];
  const nor = [];
  const idx = [];
  pts.forEach(([z, y], i) => {
    const a = i === 0 ? 0 : i > 25 ? Math.PI / 2 : ((i - 1) / 24) * (Math.PI / 2);
    for (const x of [-60, 60]) {
      pos.push(x, y, z);
      nor.push(0, Math.cos(a), Math.sin(a));
    }
    if (i) {
      const k = i * 2;
      idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: COLOR.duskWall, roughness: 1, envMapIntensity: 0.35 }));
  m.receiveShadow = true;
  return m;
}

// Vevd satin: fine tverrtråder og en tettere kant.
function weave() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#808080';
  x.fillRect(0, 0, 256, 256);
  const r = rng(4);
  for (let y = 0; y < 256; y += 2) {
    x.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.12})`;
    x.fillRect(0, y, 256, 1 + r());
  }
  for (const e of [8, 236]) {
    for (let y = 0; y < 256; y += 8) {
      x.fillStyle = '#c8c8c8';
      x.fillRect(e, y, 12, 5);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function satin() {
  const m = new THREE.MeshPhysicalMaterial({
    color: COLOR.ribbon,
    roughness: 0.3,
    anisotropy: 0.6,
    anisotropyRotation: Math.PI / 2,
    sheen: 0.25,
    envMapIntensity: 1.25,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#ffb27a'),
    bumpMap: weave(),
    bumpScale: 0.6,
    side: THREE.DoubleSide,
  });
  return m;
}

// Ansiktet tegnes på en hvit flate, så fargen på ballen kan styres utenfra.
export function smileTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 1024, 512);
  x.fillStyle = x.strokeStyle = '#1c2440';
  for (const s of [-1, 1]) {
    x.beginPath();
    x.ellipse(256 + s * 48, 212, 17, 30, 0, 0, Math.PI * 2);
    x.fill();
  }
  x.lineWidth = 17;
  x.lineCap = 'round';
  x.beginPath();
  x.ellipse(256, 252, 88, 72, 0, 0.14 * Math.PI, 0.86 * Math.PI);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const lacquer = (color, map = null) =>
  new THREE.MeshPhysicalMaterial({ color, map, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });

// Myke, utstansede figurer: r(vinkel) gir omrisset
export function cookie(radius, hole = 0) {
  const pts = [];
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const r = radius(a);
    pts.push(new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r));
  }
  const shape = new THREE.Shape(pts);
  if (hole) shape.holes.push(new THREE.Path().absarc(0, 0, hole, 0, Math.PI * 2, true));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.14, bevelOffset: -0.12, bevelSegments: 4,
  });
  g.translate(0, 0, -0.08);
  return g;
}

function shapesOf(ch) {
  const path = new THREE.ShapePath();
  for (const [t, ...a] of FONT[ch].c) {
    if (t === 'M') path.moveTo(...a);
    else if (t === 'L') path.lineTo(...a);
    else if (t === 'Q') path.quadraticCurveTo(...a);
    else if (t === 'C') path.bezierCurveTo(...a);
  }
  // TrueType: ytre konturer går med klokka
  return path.toShapes(false);
}

const geoCache = {};
function glyph(ch) {
  if (!geoCache[ch]) {
    const g = new THREE.ExtrudeGeometry(shapesOf(ch), {
      depth: 0.16,
      curveSegments: 5,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.022,
      bevelOffset: -0.008,
      bevelSegments: 4,
    });
    g.translate(-FONT[ch].w / 2, 0, -0.08);
    geoCache[ch] = g;
  }
  return geoCache[ch];
}

// Lager én mesh per bokstav. place() regner ut plassen for en gitt linjedeling.
export function letters(text) {
  const group = new THREE.Group();
  const list = [...text].map((ch, i) => {
    if (ch === ' ') return { ch, i };
    const mat = new THREE.MeshPhysicalMaterial({ color: COLOR.cream, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    const mesh = new THREE.Mesh(glyph(ch), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { ch, i, mesh, mat };
  });
  return { group, list };
}

export function place(lines) {
  const out = [];
  for (const { text, size, y, x: cx = 0 } of lines) {
    const width = [...text].reduce((a, c) => a + FONT[c].w, 0) * size;
    let x = cx - width / 2;
    for (const c of text) {
      const w = FONT[c].w * size;
      out.push({ x: x + w / 2, y, size });
      x += w;
    }
    out.push(null); // mellomrommet ved linjeskift
  }
  out.pop();
  return out;
}

export const BOX = { w: 1.9, h: 1.3, lid: 0.42, over: 0.06, wall: 0.05 };

export function giftBox() {
  const { w, h, lid, over, wall } = BOX;
  const paper = new THREE.MeshPhysicalMaterial({ color: COLOR.cream, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const inner = new THREE.MeshStandardMaterial({ color: '#ffc21f', roughness: 0.8 });
  const panel = (sx, sy, sz, x, y, z, parent, mat = paper) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(sx, sy, sz, 3, 0.022), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const body = new THREE.Group();
  panel(w, wall, w, 0, wall / 2, 0, body);
  for (const s of [-1, 1]) {
    panel(w, h, wall, 0, h / 2, s * (w / 2 - wall / 2), body);
    panel(wall, h, w, s * (w / 2 - wall / 2), h / 2, 0, body);
    panel(w - 0.12, h - 0.06, 0.02, 0, h / 2, s * (w / 2 - wall - 0.008), body, inner);
    panel(0.02, h - 0.06, w - 0.12, s * (w / 2 - wall - 0.008), h / 2, 0, body, inner);
  }
  // Lokket har origo midt i toppflaten sin underkant
  const top = new THREE.Group();
  const L = w + over * 2;
  panel(L, wall, L, 0, -wall / 2, 0, top);
  for (const s of [-1, 1]) {
    panel(L, lid, wall, 0, -lid / 2, s * (L / 2 - wall / 2), top);
    panel(wall, lid, L, s * (L / 2 - wall / 2), -lid / 2, 0, top);
  }
  top.position.y = h + 0.07;
  return { body, top, topY: h + 0.07 };
}
