import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import FONT from './font.json';
import { QR } from './qr.js';
import { rng } from './util.js';

// Spotten er slukket etter at lyset har gått opp. Da skal den ikke koste noe heller.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /(spotLights\[ i \];[\s\S]*?)(RE_Direct\()/,
  '$1if ( spotLight.color.r > 0.0 ) $2',
);

export const COLOR = {
  duskWall: new THREE.Color('#14251d'),
  dayWall: new THREE.Color('#efebe4'),
  white: new THREE.Color('#ffffff'),
  ink: new THREE.Color('#111111'),
  ribbon: new THREE.Color('#0b6b4b'),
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
  add('#5b5348', 1, 24, 24, 0, -9, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.012, 0.1, 100, { size: 512 }).texture;
  pm.dispose();
  return t;
}

// Bakgrunn uten hjørne: gulvet buer opp i veggen, med radius BEND fra z = FOLD og bakover.
export const BEND = 1.8;
export const FOLD = 0.05;
export const slope = (z) => (z > FOLD ? 0 : BEND - Math.sqrt(BEND * BEND - Math.min(BEND * 0.98, FOLD - z) ** 2));
export function backdrop(renderer, env) {
  const pts = [[30, 0]];
  const R = BEND;
  const Z = FOLD - BEND;
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * (Math.PI / 2);
    pts.push([Z + R - Math.sin(a) * R, R - Math.cos(a) * R]);
  }
  pts.push([Z, 60]);
  const pos = [];
  const nor = [];
  const idx = [];
  // Flere, smalere felt: svært lange trekanter kan gi en svart strek i enkelte bilderuter
  const xs = [-60, -24, ...Array.from({ length: 13 }, (_, i) => i * 2 - 12), 24, 60];
  pts.forEach(([z, y], i) => {
    const a = i === 0 ? 0 : i > 25 ? Math.PI / 2 : ((i - 1) / 24) * (Math.PI / 2);
    for (const x of xs) {
      pos.push(x, y, z);
      nor.push(0, Math.cos(a), Math.sin(a));
    }
    if (i) {
      const n = xs.length;
      for (let j = 0; j < n - 1; j++) {
        const k = i * n + j;
        idx.push(k - n, k - n + 1, k, k, k - n + 1, k + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ color: COLOR.duskWall, roughness: 1 });
  // Veggen fyller hele skjermen. Lyset fra omgivelsene avhenger bare av hvor mye den buer, så det slås opp i en ferdig stripe.
  const strip = { value: skyStrip(renderer, env) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.strip = strip;
    s.vertexShader = `varying float vSky;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vSky = (asin(clamp(normal.z, 0.0, 1.0)) / 1.5707963 * 63.0 + 0.5) / 64.0;`);
    s.fragmentShader = `uniform sampler2D strip;\nvarying float vSky;\n${s.fragmentShader}`.replace('#include <lights_fragment_maps>', `
      vec3 sky = texture2D(strip, vec2(vSky, 0.5)).rgb * envMapIntensity;
      iblIrradiance += PI * sky;
      radiance += sky;`);
  };
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  return m;
}

// Lyset fra omgivelsene på en matt flate, fra rett opp (gulvet) til rett frem (veggen)
function skyStrip(renderer, env) {
  const { height } = env.image;
  const max = Math.log2(height) - 2;
  const mat = new THREE.ShaderMaterial({
    uniforms: { envMap: { value: env } },
    defines: { ENVMAP_TYPE_CUBE_UV: 1, CUBEUV_TEXEL_WIDTH: 1 / (3 * Math.max(2 ** max, 112)), CUBEUV_TEXEL_HEIGHT: 1 / height, CUBEUV_MAX_MIP: `${max}.0` },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D envMap;
      #include <common>
      #include <cube_uv_reflection_fragment>
      void main() {
        float a = (gl_FragCoord.x - 0.5) / 63.0 * 1.5707963;
        gl_FragColor = textureCubeUV(envMap, vec3(0.0, cos(a), sin(a)), 1.0);
      }`,
    depthTest: false,
  });
  const target = new THREE.WebGLRenderTarget(64, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(null);
  mat.dispose();
  quad.geometry.dispose();
  return target.texture;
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
  t.anisotropy = 16;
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
    sheenColor: new THREE.Color('#8fd9b8'),
    bumpMap: weave(),
    bumpScale: 0.6,
    side: THREE.DoubleSide,
  });
  return m;
}

// Macadamiaskall: brunt med fine prikker og et lyst merke der nøtta satt fast.
export function shellTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const x = c.getContext('2d');
  x.scale(2, 2);
  x.fillStyle = '#a06a3c';
  x.fillRect(0, 0, 1024, 512);
  const r = rng(8);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = r() > 0.45 ? `rgba(92,50,22,${0.1 + r() * 0.3})` : `rgba(206,156,104,${0.1 + r() * 0.35})`;
    x.beginPath();
    x.ellipse(r() * 1024, r() * 512, 1 + r() * 7, 0.8 + r() * 2.4, r() * 3, 0, 7);
    x.fill();
  }
  const g = x.createRadialGradient(256, 256, 8, 256, 256, 74);
  g.addColorStop(0, '#f0dcb8');
  g.addColorStop(0.42, '#dcb988');
  g.addColorStop(1, 'rgba(160,106,60,0)');
  x.fillStyle = g;
  x.fillRect(170, 170, 172, 172);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const lacquer = (color, map = null) =>
  new THREE.MeshPhysicalMaterial({ color, map, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });

const tint = (g, color) => {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]), 3));
  return g;
};

// Halv nøtt: skall med tykk kant og den lyse kjernen inni, åpningen mot +z
export function halfNut(around = 48, along = 12) {
  const lathe = (pts, color) => tint(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), around).rotateX(Math.PI / 2), color);
  const arc = (r, from, to) =>
    Array.from({ length: along + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / along;
      return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r];
    });
  return mergeGeometries([
    lathe(arc(0.88, -Math.PI / 2, 0), '#94603a'),
    lathe([[0.88, 0], [0.86, 0.03], [0.74, 0.03], [0.72, 0]], '#c99a66'),
    lathe(arc(0.72, 0, -Math.PI / 2), '#6b3f20'),
    tint(new THREE.SphereGeometry(0.62, Math.round(around * 0.75), along * 2).translate(0, 0, -0.04), '#f3e2bf'),
  ]);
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
      curveSegments: 8,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.012,
      bevelOffset: -0.006,
      bevelSegments: 3,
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
    const mat = new THREE.MeshPhysicalMaterial({ color: COLOR.white, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    const mesh = new THREE.Mesh(glyph(ch), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { ch, i, mesh, mat };
  });
  return { group, list };
}

// Den ferdige teksten i ett stykke, til når bokstavene har falt til ro
export function solid(text, at, z) {
  const parts = [...text].flatMap((ch, i) => (ch === ' ' ? [] : [glyph(ch).clone().scale(at[i].size, at[i].size, at[i].size).translate(at[i].x, at[i].y, z)]));
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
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

export const JAR = { scale: 1.2, r: 0.95, h: 1.72, neck: 0.8, lidR: 0.88, lidH: 0.34 };

const TITLE = '"Space Grotesk", sans-serif';
const BODY = 'Inter, sans-serif';

const wrap = (x, text, width) => {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (x.measureText(next).width > width) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
};

// Etikettene er de samme som på det ekte glasset, med målene fra etikettfilen (378 × 340)
function front(x) {
  x.font = `500 30px ${TITLE}`;
  x.letterSpacing = '-0.4px';
  wrap(x, 'Garantert det beste macadamiasmøret du har smakt og noensinne kommer til å smake*', 330).forEach((l, i) => x.fillText(l, 24, 53 + i * 33.6));
  x.font = `400 18px ${BODY}`;
  x.letterSpacing = '0px';
  const small = wrap(x, '*forutsatt at det er det eneste macadamiasmøret du har smakt og noensinne kommer til å smake', 330);
  const y = 314 - small.length * 24.3;
  x.fillRect(24, y - 11, 32, 3);
  x.fillStyle = '#333';
  small.forEach((l, i) => x.fillText(l, 24, y + 18.5 + i * 24.3));
}

function back(x) {
  x.font = `500 26px ${TITLE}`;
  x.letterSpacing = '-0.3px';
  wrap(x, 'Håper 2027 blir like smooth som dette smøret', 330).forEach((l, i) => x.fillText(l, 24, 50 + i * 30.7));
  x.font = `400 18px ${BODY}`;
  x.letterSpacing = '0px';
  const list = [...wrap(x, '99 % røstede macadamianøtter', 180), ...wrap(x, '1 % overpriset salt', 180)];
  const y = 314 - list.length * 24.3;
  list.forEach((l, i) => x.fillText(l, 24, y + 18.5 + i * 24.3));
  x.font = `700 15px ${TITLE}`;
  x.letterSpacing = '1.5px';
  x.fillText('INGREDIENSER', 24, y - 8);
  x.letterSpacing = '0px';
  x.fillRect(24, y - 34, 32, 3);
  x.save();
  x.translate(354 - 136, 314 - 136);
  x.scale(136 / 29, 136 / 29);
  x.fill(new Path2D(QR));
  x.restore();
}

export const fonts = {}; // ready er klar når etikettene er tegnet med riktig skrift
function label(paint) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1842;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  const x = c.getContext('2d');
  x.scale(2048 / 378, 2048 / 378);
  const draw = () => {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 378, 340);
    x.fillStyle = '#111';
    paint(x);
    t.needsUpdate = true;
  };
  draw();
  const all = [`500 30px ${TITLE}`, `700 15px ${TITLE}`, `400 18px ${BODY}`];
  fonts.ready = Promise.all([fonts.ready, Promise.all(all.map((f) => document.fonts.load(f, 'aå'))).then(draw, () => {})]);
  return t;
}

export function jar() {
  const { r, h, neck, lidR, lidH } = JAR;
  const lathe = (pts, mat) => new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 112), mat);
  const round = (cx, cy, rad, from, to, n = 16) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / n;
      return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
    });
  const H = Math.PI / 2;
  const body = new THREE.Group();
  const cream = new THREE.MeshPhysicalMaterial({ color: '#d6bb92', roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.35 });
  const q = r - 0.05;
  // Smøret, med en virvel på toppen
  const swirl = [[0.72, h - 0.13], [0.66, h - 0.07], [0.55, h - 0.1], [0.46, h - 0.15], [0.36, h - 0.08], [0.26, h - 0.1], [0.17, h - 0.12], [0.08, h - 0.02], [0, h + 0.03]];
  const top = new THREE.SplineCurve(swirl.map((p) => new THREE.Vector2(...p))).getPoints(90).map((p) => [Math.max(0, p.x), p.y]);
  const butter = lathe([[0, 0.07], ...round(q - 0.14, 0.21, 0.14, -H, 0), ...round(q - 0.2, h - 0.36, 0.2, 0, H * 0.9), [0.73, h - 0.14], ...top], cream);
  butter.castShadow = butter.receiveShadow = true;
  // Smøret synker og stiger i glasset uten at virvelen på toppen blir klemt flat
  const level = { value: 1 };
  butter.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  for (const m of [cream, butter.customDepthMaterial]) {
    m.onBeforeCompile = (s) => {
      s.uniforms.level = level;
      s.vertexShader = `uniform float level;\n${s.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wall = ${(h - 0.57).toFixed(3)};
        transformed.y -= clamp(transformed.y - 0.21, 0.0, wall) * (1.0 - clamp((level - 0.3) / 0.7, 0.0, 1.0));
        transformed.y = 0.07 + (transformed.y - 0.07) * clamp(level / 0.3, 0.01, 1.0);`,
      );
    };
  }
  butter.userData.level = level;
  const glass = new THREE.MeshPhysicalMaterial({
    // Bare gjenskinnet legges til, så glasset selv er helt klart
    color: '#000000', roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const shell = lathe([[0, 0.01], ...round(r - 0.16, 0.17, 0.16, -H, 0), ...round(r - 0.22, h - 0.3, 0.22, 0, H * 0.85), [neck, h - 0.05], [neck, h + 0.1], [neck - 0.05, h + 0.11]], glass);
  shell.renderOrder = 2;
  const w = 1.62;
  const tags = [front, back].map((paint, i) => {
    const tag = new THREE.Mesh(
      new THREE.CylinderGeometry(r + 0.006, r + 0.006, (w * 0.76 * r * 340) / 378, 48, 1, true, (-w / 2) * 0.76, w * 0.76),
      new THREE.MeshStandardMaterial({ map: label(paint), roughness: 0.75 }),
    );
    tag.position.y = 0.71;
    tag.rotation.y = i * Math.PI;
    tag.receiveShadow = true;
    tag.renderOrder = 3;
    return tag;
  });
  const tone = new THREE.Mesh(shell.geometry, new THREE.MeshLambertMaterial({ color: '#dfeae4', transparent: true, opacity: 0.16, depthWrite: false }));
  tone.renderOrder = 1;
  body.add(butter, tone, shell, ...tags);

  // Skrulokk med riller, origo midt på undersiden
  const lid = new THREE.Group();
  const metal = new THREE.MeshPhysicalMaterial({ color: '#1b1b1b', roughness: 0.38, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25, side: THREE.DoubleSide });
  const cap = lathe([[lidR - 0.06, 0], [lidR, 0.015], ...round(lidR - 0.05, lidH - 0.05, 0.05, 0, H), [lidR - 0.16, lidH], [lidR - 0.18, lidH - 0.02], [0, lidH - 0.02]], metal);
  cap.castShadow = cap.receiveShadow = true;
  const ribs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, lidH - 0.12, 10), metal, 90);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 90; i++) ribs.setMatrixAt(i, m.makeTranslation(Math.sin((i / 45) * Math.PI) * lidR, lidH / 2, Math.cos((i / 45) * Math.PI) * lidR));
  lid.add(cap, ribs);
  lid.position.y = h - 0.02;
  return { body, butter, lid, glass, tags, lidY: h - 0.02 };
}
