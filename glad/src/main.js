import * as THREE from 'three';
import { word } from './letters.js';
import { Ribbon } from './ribbon.js';
import { Gyro } from './gyro.js';
import { Treats } from './treats.js';
import { Shell } from './shell.js';
import { N, Rattle } from './rattle.js';
import { Smash } from './smash.js';
import { Sound } from './sound.js';
import { Hand } from './hand.js';
import { Contact } from './contact.js';
import { COLOR, JAR, backdrop, fonts, jar, lacquer, letters, place, satin, solid, shellTexture, studio } from './world.js';
import { clamp, elastic, glide, hermite, lerp, outBack, smooth } from './util.js';

const TEXT = 'Hvis du leser dette, er jeg';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);

// Tidslinjen, i sekunder etter at sløyfen er trukket opp
const T = { fly: 0.2, write: 3.1, done: 10.4, tail0: 3.2, tail1: 6.2, view: 11.5, wide: 13.1, hero: 12.3, lid: 17.1, look: 10.1, crack: 10.7, burst: 11.4, end: 18.3 };
const NIB = V(Math.cos(0.49) * 0.86, Math.sin(0.49) * 0.86, 0.51).normalize();
const HW = 0.2;
const BOW = 0.23;
const TEXTZ = -1.35;
const BOXPOS = V(0, 0, 1.2);

const live = calm ? 0 : 1;
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = DEV; // sjekken tvinger telefonen til å vente mens siden lastes
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
scene.environment = studio(renderer);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);

const wall = backdrop(renderer, scene.environment);
wall.renderOrder = 1; // tegnes etter det som står foran, så skjulte piksler ikke regnes ut
scene.add(wall);

const sun = new THREE.DirectionalLight('#fff8f0', 2.4);
sun.position.set(-6.5, 12, 13);
sun.target.position.set(0, 5.5, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -9, near: 2, far: 40 });
sun.shadow.normalBias = 0.03;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 2.5;
sun.shadow.blurSamples = 6;
scene.add(sun, sun.target);

const spot = new THREE.SpotLight('#fff0dc', 0, 40, 0.62, 1, 1.2);
spot.position.set(-4, 11, 11);
spot.target.position.set(0, 1.8, 0);
scene.add(spot, spot.target);

const silk = satin();
const { group: textGroup, list: chars } = letters(TEXT);
scene.add(textGroup);
// Når bokstavene har falt til ro, tegnes de samlet
const sentence = new THREE.Mesh(undefined, chars.at(-1).mat);
sentence.castShadow = sentence.receiveShadow = true;
sentence.visible = false;
scene.add(sentence);

/* ---------- Gaven ---------- */
const gift = new THREE.Group();
gift.position.copy(BOXPOS);
gift.scale.setScalar(JAR.scale);
scene.add(gift);
const { body, butter, lid, glass, tags, lidY } = jar();
glass.envMap = scene.environment;
gift.add(body);
// Lokket har plassen sin i forhold til bordet, så det kan ligge i ro mens glasset snurrer
const table = new THREE.Group();
table.position.copy(BOXPOS);
table.scale.copy(gift.scale);
table.add(lid);
scene.add(table);

// Bånd rundt halsen: to halvdeler fra sløyfen og bakover
const NECK = JAR.h - 0.14;
const neckR = JAR.r - 0.03;
const bands = [-1, 1].map((side) => {
  const r = new Ribbon(70, 0.11, silk, { cup: 0.012 });
  const pts = Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI;
    return V(Math.sin(a) * neckR * side, 0, Math.cos(a) * neckR);
  });
  r.setCurve(new THREE.CatmullRomCurve3(pts), (u, t, w) => w.set(0, side, 0));
  r.mesh.position.y = NECK;
  gift.add(r.mesh);
  return r;
});

// Sløyfen: to løkker og to ender, bygget foran på halsen
const bow = new THREE.Group();
bow.position.set(0, NECK, neckR + 0.06);
bow.rotation.x = 0.25;
bow.scale.setScalar(0.78);
gift.add(bow);
const loops = [[-1, 1, 0.12], [1, 1, 0.12]].map(([side, size, turn]) => {
  const r = new Ribbon(110, BOW, silk, { cup: 0.015, shaded: false });
  r.mesh.rotation.y = side * turn;
  bow.add(r.mesh);
  return { r, side, size };
});
const tails = [-1, 1].map((side) => {
  const r = new Ribbon(90, BOW, silk, { cup: 0.02, notch: 0.15, shaded: false });
  bow.add(r.mesh);
  return { r, side };
});
const knot = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), lacquer(COLOR.ribbon));
knot.castShadow = knot.receiveShadow = true;
knot.position.set(0, 0.02, 0.06);
knot.rotation.x = Math.PI / 2 + 0.25;
bow.add(knot);

const tmp = V(0, 0, 0);
function shapeBow(loop, tail, pull, time) {
  const breathe = Math.sin(time * 1.7) * 0.025 * live;
  bow.visible = loop > 0.03 || tail > 0.03;
  knot.scale.set(0.17, 0.13, 0.17).multiplyScalar(clamp(loop * 1.6 + 0.1, 0.001, 1));
  if (!bow.visible) return;
  for (const { r, side, size } of loops) {
    r.mesh.visible = loop > 0.03;
    if (loop <= 0.03) continue;
    const L = loop * size;
    const c = new THREE.CatmullRomCurve3(
      [
        V(0, 0.02, 0.02),
        V(side * 0.3 * L, 0.42 * L + breathe, 0.03),
        V(side * 0.78 * L, (0.82 + breathe * 2) * L, 0.08 * L),
        V(side * 1.17 * L, (0.56 + breathe) * L, 0.18 * L),
        V(side * 1.0 * L, 0.18 * L, 0.24 * L),
        V(side * 0.4 * L, 0.07 * L, 0.08),
        V(0, 0.03, 0),
      ],
      false,
      'centripetal',
    );
    r.setCurve(c, (u, t, w) => w.set(side * 0.5, 0.42, 0.9).addScaledVector(t, -w.dot(t)).normalize());
    r.update(0, r.length);
  }
  for (const { r, side } of tails) {
    r.mesh.visible = tail > 0.03;
    if (tail <= 0.03) continue;
    const p = [
      V(0, 0, 0.04),
      V(side * 0.16, -0.08, 0.14),
      V(side * 0.4, -0.3, 0.13),
      V(side * 0.6, -0.56, 0.02),
      V(side * 0.72 + breathe, -0.82, -0.02),
      V(side * 0.84 + breathe, -1.06, 0.0),
      V(side * 1.02 + breathe, -1.28, 0.06),
    ];
    if (side > 0) p.forEach((v, i) => v.addScaledVector(pull, (i / 6) ** 1.3)); // enden følger fingeren
    r.setCurve(new THREE.CatmullRomCurve3(p, false, 'centripetal'), (u, t, w) =>
      w.set(1, 0.5 * side, -side * 0.35).addScaledVector(t, -tmp.set(1, 0.5 * side, -side * 0.35).dot(t)).normalize(),
    );
    r.update(0, r.length * tail);
  }
}

/* ---------- Skriften ---------- */
const writer = new Ribbon(2600, HW, silk, { notch: 0.17, cup: 0.02, shaded: false });
scene.add(writer.mesh);
// Når skriften er lagt, klippes båndet mellom ordene. Bitene deler samme bane.
const pieces = [writer, 1, 2].map((r) => {
  if (r === writer) return r;
  const c = new Ribbon(writer.rows, HW, silk, { notch: 0.17, cup: 0.02, shaded: false });
  c.P = writer.P;
  c.W = writer.W;
  scene.add(c.mesh);
  return c;
});
const passed = new Float32Array(writer.rows);
const dot = new THREE.Mesh(new THREE.SphereGeometry(0.95, 72, 48), lacquer('#fff', shellTexture()));
dot.material.roughness = 0.45;
dot.material.clearcoat = 0.35;
dot.castShadow = true;
scene.add(dot);
dot.material.map.wrapS = THREE.RepeatWrapping;
const shell = new Shell(dot.material, BOXPOS);
scene.add(shell.group);
// Den ristede kjernen som kommer frem når skallet ryker
const kernel = new THREE.Mesh(new THREE.SphereGeometry(0.8, 64, 40).scale(1, 0.95, 1), lacquer('#e9c78d'));
kernel.material.roughness = 0.45;
kernel.material.clearcoat = 0.3;
kernel.castShadow = kernel.receiveShadow = true;
scene.add(kernel);

const treats = new Treats(64, BOXPOS, N);
scene.add(treats.group);
treats.hit = (power, x) => music.knock(power, clamp(x / 5, -0.7, 0.7));
treats.crackle = (power, x) => music.crack(power, clamp(x / 5, -0.7, 0.7));
const rattle = new Rattle(treats, gift, (power) => music.clack(power));
rattle.group.visible = false;
body.add(rattle.group);
// Myke flekker der glasset, lokket og nøttene står på bordet
const under = new Contact(1, 20);
const edges = new Contact(14, 6);
const litter = new Contact(1000);
scene.add(under.mesh, edges.mesh, litter.mesh);
function setContact(moved) {
  if (moved) {
    litter.begin();
    treats.spots(litter);
    shell.spots(litter);
    litter.end();
  }
  under.begin();
  if (!smash.done) under.add(tmp.copy(gift.position).setY(gift.position.y + 0.16), -0.98);
  under.end();
  edges.begin();
  if (smash.done) smash.spots(edges);
  else if (state.loose > OFF) {
    // Kanten på lokket, som en rad med små kuler
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.24;
      edges.add(tmp.set(Math.cos(a) * 0.8, 0.17, Math.sin(a) * 0.8).applyQuaternion(tilted).add(lid.position).multiplyScalar(JAR.scale).add(BOXPOS), 0.2);
    }
  }
  edges.end();
}

let L; // gjeldende oppsett
function layout(wide) {
  const start = new THREE.Vector3(0, NECK, neckR + 0.08).multiplyScalar(JAR.scale).add(BOXPOS);
  let pts;
  let iAt;
  let textEnd;
  let textStart;
  let view;
  let intro;
  let cues;
  let nGlad;
  let iPts;
  let dPts;
  if (wide) {
    const y = 3.5;
    const g = word('glad', -5.95, y);
    const i = word('i', g.end + 0.75, y);
    const d = word('deg', i.end + 0.75, y);
    iAt = i.at.i;
    nGlad = g.pts.length;
    iPts = i.pts;
    dPts = d.pts;
    pts = [...g.pts, ...i.pts, ...d.pts];
    cues = [g.at.g, g.at.l, g.at.a, g.at.d, i.at.i, d.at.d, d.at.e, d.at.g];
    textEnd = place([{ text: TEXT, size: 0.95, y: 6.55 }]);
    textStart = place([{ text: 'Hvis du leser dette,', size: 0.98, y: 3.0 }, { text: 'er jeg', size: 0.98, y: 3.0 }]);
    view = { y: 2.98, h: 9.5, w: 13.6 };
    intro = { y: 1.72, h: 6.2, w: 10.6 };
  } else {
    const y = 7.0;
    const g = word('glad', -2.6, y, 0.1);
    const i = word('i', -2.62, y - 3.5, 0.1);
    const d = word('deg', i.end + 0.5, y - 3.5, 0.1);
    iAt = i.at.i;
    nGlad = g.pts.length;
    iPts = i.pts;
    dPts = d.pts;
    const x1 = g.end;
    pts = [
      ...g.pts,
      [x1 + 0.35, y + 0.05, -0.5], [x1 + 0.3, y - 0.75, -0.9], [x1 - 1.2, y - 1.25, -1.0],
      [0, y - 1.45, -1.0], [-1.7, y - 1.75, -1.0], [-2.95, y - 2.6, -0.8], [-2.85, y - 3.35, -0.5],
      ...i.pts, ...d.pts,
    ];
    cues = [g.at.g, g.at.l, g.at.a, g.at.d, i.at.i, d.at.d, d.at.e, d.at.g];
    textEnd = place([{ text: 'Hvis du leser', size: 0.86, y: 10.9 }, { text: 'dette, er jeg', size: 0.86, y: 9.88 }]);
    textStart = place([
      { text: 'Hvis du', size: 1.14, y: 5.15 }, { text: 'leser', size: 1.14, y: 4.05 },
      { text: 'dette,', size: 1.14, y: 2.95 }, { text: 'er jeg', size: 1, y: 2.9 },
    ]);
    view = { y: 5.05, h: 13.4, w: 6.3 };
    intro = { y: 2.75, h: 8.4, w: 4.9 };
  }
  const [ex, ey, ez] = pts.at(-1);
  pts.push([ex + 0.36, ey + 0.34, ez + 0.05], [ex + 0.5, ey + 0.82, ez + 0.1]);

  // Flukten fra esken: to store krøller mot kameraet, så inn bak den første bokstaven
  const [gx, gy] = pts[0];
  const k = wide ? 1 : 0.62;
  const h = wide ? 1 : 1.25;
  const fly = [
    start.toArray(),
    [0.05, start.y + 0.5, 2.7], [1.0 * k, start.y + 1.5 * h, 3.0], [0.4 * k, start.y + 2.7 * h, 3.4], [-1.2 * k, start.y + 2.3 * h, 2.9],
    [-1.4 * k, start.y + 1.3 * h, 1.7], [0.3 * k, start.y + 1.2 * h, 1.2], [2.3 * k, start.y + 2.3 * h, 1.8], [2.4 * k, start.y + 4.1 * h, 2.6],
    [0.2 * k, start.y + 4.9 * h, 2.4], [gx + 1.5, gy - 0.4, 0.2], [gx + 0.75, gy - 1.1, -0.9], [gx + 0.15, gy - 0.75, -1.0], [gx + 0.16, gy - 0.3, -0.7],
  ];
  const nFly = fly.length;
  const all = [...fly, ...pts].map((p) => V(...p));
  const curve = new THREE.CatmullRomCurve3(all, false, 'centripetal');
  curve.arcLengthDivisions = 3000;
  const lens = curve.getLengths();
  const lenAt = (i) => lens[Math.round((i / (all.length - 1)) * 3000)];
  const s0 = lenAt(nFly);
  // Fast pennevinkel når båndet skriver. I flukten følger bredden båndets egen retning
  // (parallelltransport bakover fra første bokstav), med en rolig vridning.
  writer.setCurve(curve, (u, t, w) => w.copy(NIB));
  const { P, W, rows } = writer;
  const step = writer.length / (rows - 1);
  const from = Math.floor(s0 / step);
  const w = NIB.clone();
  const t = V(0, 0, 0);
  for (let i = from; i >= 0; i--) {
    t.set(P[i * 3 + 3] - P[i * 3], P[i * 3 + 4] - P[i * 3 + 1], P[i * 3 + 5] - P[i * 3 + 2]).normalize();
    const free = smooth(0, 1.2, (from - i) * step);
    w.addScaledVector(t, -w.dot(t) * free).normalize();
    const turn = free * (from - i) * step * 0.45;
    tmp.copy(w).applyAxisAngle(t, turn).toArray(W, i * 3);
  }
  for (const p of pieces) p.length = writer.length;
  // Klipp: fra slutten av ett ord (a) til starten av det neste (b)
  const n1 = nFly + pts.findIndex((p) => p === iPts[0]);
  const n2 = nFly + pts.findIndex((p) => p === dPts[0]);
  const cuts = [
    { a: lenAt(nFly + nGlad - 1) + 0.12, b: lenAt(n1) - 0.4 },
    { a: lenAt(n1 + iPts.length - 1) + 0.12, b: lenAt(n2) - 0.18 },
  ];
  // Når passerer båndet hver bokstav? Brukes til lyd og prikken over i-en.
  const near = (p) => {
    let best = 0;
    let bd = 1e9;
    for (let i = Math.floor((s0 / writer.length) * writer.rows); i < writer.rows; i++) {
      const d = Math.hypot(writer.P[i * 3] - p[0], writer.P[i * 3 + 1] - p[1] - 0.3);
      if (d < bd) [bd, best] = [d, i];
    }
    return (best / (writer.rows - 1)) * writer.length;
  };
  sentence.geometry.dispose();
  sentence.geometry = solid(TEXT, textEnd, TEXTZ);
  L = { wide, view, intro, textEnd, textStart, s0, iAt, cuts, cues: cues.map(near).sort((a, b) => a - b) };
  passed.fill(-1);
}

/* ---------- Tilstand ---------- */
const tips = $('tips');
const music = new Sound();
const smash = new Smash({ scene, gift, body, lid, tags, treats, rattle, jarPos: BOXPOS, env: scene.environment, sound: music });
const gyro = new Gyro();
const lift = { x: 0, v: 0 }; // hvor langt frem glasset er mens det ristes
const state = { t: 0, T: -1, pulse: [], spawned: 0, cue: 0, fired: {}, hero: -1, shake: 0, still: 9, bump: 0, beat: 0, rage: 0, shaking: false, wet: 0, loose: 0, rate: 0, rock: 9, nod: 9, entered: false, enter: Infinity };
// Draget i sløyfen: hvor enden er og skal, i sløyfens mål, og hvor mye av løkkene som er trukket ut
const pull = { at: V(0, 0, 0), to: V(0, 0, 0), out: 0, amount: 0 };
const look = { x: 0, y: 0, tx: 0, ty: 0, ox: 0, oy: 0 };
const cam = { p: V(0, 0, 0), q: V(0, 0, 0) };

function headAt(t) {
  const W = writer.length - L.s0;
  const vw = W / (T.done - T.write);
  if (t < T.fly) return 0;
  if (t < T.write) return hermite(t, T.fly, T.write, 0, L.s0, L.s0 * 0.25, vw * 1.1);
  return hermite(t, T.write, T.done, L.s0, writer.length, vw * 1.1, vw * 0.5);
}

const at = V(0, 0, 0);
function headPos(s, out) {
  const f = clamp(s / writer.length) * (writer.rows - 1);
  const a = Math.min(writer.rows - 2, Math.floor(f)) * 3;
  const r = f - a / 3;
  const { P } = writer;
  return out.set(lerp(P[a], P[a + 3], r), lerp(P[a + 1], P[a + 4], r), lerp(P[a + 2], P[a + 5], r));
}

const hover = { x: 0, y: 0, w: 0, tw: 0 };
function sway(i, s, Q, k) {
  const { t, T: now } = state;
  const age = now - passed[i];
  if (passed[i] < 0 || age < 5) {
    // Blafrer like bak spissen
    const settle = passed[i] < 0 ? 0.3 : 0.3 * Math.exp(-age * 1.9);
    Q[k + 2] += settle * Math.sin(s * 2.1 - t * 6);
    Q[k + 1] += settle * 0.35 * Math.cos(s * 1.7 - t * 5);
  }
  if (live) {
    Q[k + 2] += 0.035 * Math.sin(s * 0.9 - t * 1.3);
    Q[k + 1] += 0.018 * Math.sin(s * 0.6 + t * 1.1);
  }
  for (const p of state.pulse) {
    const a = t - p.t;
    const d = Math.abs(s - p.s) - a * 7;
    Q[k + 2] += 0.42 * Math.exp(-d * d * 2.2 - a * 1.5) * Math.sin(d * 3 + 1.5);
  }
  if (hover.w > 0.01) {
    const dx = Q[k] - hover.x;
    const dy = Q[k + 1] - hover.y;
    Q[k + 2] -= 0.5 * hover.w * Math.exp(-(dx * dx + dy * dy) * 1.6);
  }
}

const fit = (v) => Math.max(v.h, v.w / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
const mixV = (a, b, k) => a.lerp(b, k);

function setCamera(dt) {
  const t = state.T;
  const { intro, view } = L;
  const day = t < 0 ? 0 : t;
  // Introen: rolig, nær gaven
  const P0 = V(0.0, intro.y + 0.9, fit(intro));
  const A0 = V(0, intro.y, 0);
  // Slutten: hele setningen
  const P2 = V(0, view.y + 0.5, fit(view));
  const A2 = V(0, view.y, 0);
  // Underveis: rett bak båndets spiss
  headPos(headAt(day), at);
  const lead = V(at.x, lerp(at.y, view.y, L.wide ? 0.3 : 0.12), 0);
  const near = L.wide ? Math.max(6.6, 6.2 / camera.aspect + 3) : Math.max(8.5, 4.6 / camera.aspect / 0.62);
  const drift = Math.sin(day * 0.55 - 0.6);
  const P1 = V(lead.x * (L.wide ? 0.88 : 0.75) + drift * 2.6, lead.y + 0.5 - drift * 0.7, near + 1.5);
  const A1 = V(lead.x * (L.wide ? 0.95 : 0.8), lead.y, 0);
  const a = smooth(0.1, 2.2, day);
  const c = smooth(2.4, 4.0, day) * (1 - smooth(T.view, T.wide, day));
  // Først opp til hele bildet, så tett på skriften, så ut igjen
  const p = mixV(P0, P2, a);
  const q = mixV(A0, A2, a);
  mixV(p, P1, c);
  mixV(q, A1, c);
  // Tett på nøtta over i-en når den sprekker
  const f = smooth(T.look, T.crack + 0.15, day) * (1 - smooth(T.burst + 0.12, T.wide, day));
  if (f) {
    const [ix, iy] = L.iAt;
    mixV(p, V(ix + 1.1, iy + 1.5, 8.4), f);
    mixV(q, V(ix + 0.55, iy + 1.3, 0), f);
  }
  cam.p.lerp(p, dt < 0 ? 1 : 1 - Math.exp(-dt * 5));
  cam.q.lerp(q, dt < 0 ? 1 : 1 - Math.exp(-dt * 5));
  // Liten bevegelse så dybden alltid synes, pluss det brukeren drar
  // Telefonen virker som et vindu: vipp den, og du ser scenen fra en annen side
  const tilt = calm && !state.wantsTilt ? 0 : 1;
  const auto = gyro.active ? 0.35 : 1;
  const hold = 1 - 0.75 * state.shake;
  const yaw = look.x * 0.22 + look.ox - gyro.x * 0.42 * tilt * hold + Math.sin(state.t * 0.4) * 0.13 * live * auto;
  const pitch = clamp(look.y * 0.08 + look.oy - gyro.y * 0.24 * tilt * hold + Math.sin(state.t * 0.23) * 0.015 * live, -0.12, 0.4);
  const r = cam.p.clone().sub(cam.q);
  r.applyAxisAngle(V(1, 0, 0), -pitch).applyAxisAngle(V(0, 1, 0), yaw);
  camera.position.copy(cam.q).add(r);
  camera.position.y = Math.max(0.4, camera.position.y);
  camera.lookAt(cam.q);
}

// Glasset løftes frem mot kameraet, snurrer, viser baksiden og går tilbake
const HERO = 4.8;
const heroPos = V(0, 0, 0);
const eye = V(0, 0, 0);
function setJar(now) {
  const h = now - state.hero;
  const on = state.hero >= 0 && h < HERO;
  const r = state.shake;
  const p = Math.max(r, on ? smooth(0, 1.6, h) * (1 - smooth(3.4, HERO, h)) : 0);
  const w = Math.max(3 / camera.aspect, 4.6) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // Følg kameraet nesten helt, så glasset blir midt i bildet også når telefonen vippes
  eye.copy(cam.p).lerp(camera.position, lerp(0.95, 1, r));
  heroPos.copy(cam.q).sub(eye).normalize().multiplyScalar(w).add(eye);
  heroPos.y -= 1.25 - 0.45 * r; // høyere når det ristes, så teksten ikke dekker nøttene
  gift.position.copy(BOXPOS).lerp(heroPos, p);
  gift.position.y += Math.sin(p * Math.PI) * 0.35;
  const back = Math.PI * 3;
  let a = 0;
  if (on && h < 1.8) a = hermite(h, 0, 1.8, 0, back - 0.25, 1.5, 0.3);
  else if (on && h < 3.4) a = back - 0.25 + ((h - 1.8) / 1.6) * 0.5;
  else if (on) a = hermite(h, 3.4, HERO, back + 0.25, Math.PI * 4, 0.3, 0);
  // Når det ristes, vises den klare siden av glasset, og det henger litt etter hånden
  gift.position.addScaledVector(lag, r);
  // Et lite rykk når pekehånden trykker på det
  const nod = 0.12 * Math.exp(-4.5 * state.nod) * Math.sin(9 * state.nod);
  gift.rotation.set(0.1 * p, a + 1.15 * r + nod, -lag.x * 0.5 * r);
}

// Lokket: skrus løs, går i en bue over kanten og blir stående på skrå mot bordet.
// loose går fra 0 (skrudd fast) til 1 (på bordet), og samme vei brukes begge retninger.
const OFF = 0.22;
const UP = V(0, 1, 0);
const LEAN = -1.27;
const EDGE = [1.42 + 0.88 * Math.cos(LEAN), 0.86 + 0.88 * Math.sin(LEAN)];
// Der lokket blir liggende, så nøttene legger seg rundt det
BOXPOS.lid = {
  p: V(1.42 - 0.17 * Math.sin(LEAN), 0.86 + 0.17 * Math.cos(LEAN), -0.1).multiplyScalar(JAR.scale).add(BOXPOS),
  n: V(-Math.sin(LEAN), Math.cos(LEAN), 0),
  r: 0.88 * JAR.scale,
  thick: 0.17 * JAR.scale,
};
const seat = V(0, 0, 0);
const lean = new THREE.Quaternion();
const spin = new THREE.Quaternion();
const tilted = new THREE.Quaternion();
function setLid() {
  const o = state.loose;
  seat.set(0, lidY + 0.09 * smooth(0, 0.3, o), 0);
  gift.updateMatrix();
  seat.applyMatrix4(gift.matrix).sub(BOXPOS).divideScalar(JAR.scale);
  lid.quaternion.copy(gift.quaternion);
  if (o > OFF) {
    const u = (o - OFF) / (1 - OFF);
    const f = u * (0.4 + 0.6 * u);
    // Det vipper så vidt på kanten når det lander
    const a = LEAN + 0.09 * live * Math.exp(-5 * state.rock) * Math.sin(15 * state.rock);
    lid.position.set(
      lerp(seat.x, EDGE[0] - 0.88 * Math.cos(a), smooth(0, 1, f)),
      hermite(f, 0, 1, seat.y, EDGE[1] - 0.88 * Math.sin(a), 4.6, -1.6),
      lerp(seat.z, -0.1, smooth(0, 1, f)),
    );
    lid.quaternion.slerp(lean.setFromAxisAngle(tmp.set(0, 0, 1), a), smooth(0.08, 1, f));
  } else lid.position.copy(seat);
  tilted.copy(lid.quaternion);
  lid.quaternion.multiply(spin.setFromAxisAngle(UP, -2.6 * smooth(0, 0.36, o)));
}

function moveLid(now, dt) {
  const was = state.loose;
  if (now <= T.end) {
    state.loose = now < T.lid ? OFF * clamp(now - T.lid + 1) : OFF + (1 - OFF) * clamp(now - T.lid);
  } else {
    // Lokket venter til glasset står på bordet igjen
    const shut = state.shaking || state.shake > 0.004;
    state.rate += ((shut ? -1 / 0.42 : 1 / 1.3) - state.rate) * (1 - Math.exp(-dt * 18));
    state.loose = clamp(state.loose + state.rate * dt);
    if (state.loose === 1 || state.loose === 0) state.rate = 0;
    if (was > 0 && !state.loose) music.effect('lokk', { vol: 0.45 });
    if (was <= OFF && state.loose > OFF) music.effect('plopp', { vol: 0.35 });
  }
  state.rock += dt;
  if (was < 1 && state.loose === 1) {
    state.rock = 0;
    music.effect('lokk', { vol: 0.1 });
  }
  setLid();
}

// Ristes telefonen, skrus lokket på, smøret blir til hele nøtter igjen, og de skrangler til det er stille
// Sekunder med risting: når nøttene knuses, når teksten kommer, hver sprekk i glasset, og når det ryker
const CRUSH = [1.1, 3.1];
const TELL = 3.4;
const CRACKS = [4.4, 5.4, 6.2];
const SMASH = 6.9;
const lag = V(0, 0, 0);
const force = V(0, 0, 0);
const turned = new THREE.Quaternion();
function shake(dt) {
  const ready = state.T > T.end && state.T - state.hero > HERO && !tips.open && (!calm || state.wantsTilt);
  state.still = ready && gyro.energy > (state.shake ? 0.6 : 1.5) ? 0 : state.still + dt;
  const on = ready && state.still < 1.5;
  if (on) state.shaken = true;
  const was = lift.x;
  glide(lift, on ? 1 : 0, on ? 10 : 2.6, dt);
  state.shake = lift.x;
  if (!smash.done && was > 0.015 && lift.x <= 0.015) music.effect('bord', { vol: 0.3 });
  if (on !== state.shaking) {
    state.shaking = on;
    music.duck(on && !smash.done);
  }
  const { jerk, down } = gyro;
  const s = state.shake;
  lag.lerp(force.set(jerk.x, jerk.y, 0).multiplyScalar(on ? 0.014 : 0).clampLength(0, 0.3), 1 - Math.exp(-dt * 16));
  const full = 1 - smooth(0.12, 0.95, s);
  rattle.group.visible = full < 1 && !smash.done;
  butter.visible = full > 0.01;
  butter.userData.level.value = full;
  if (!s) {
    if (state.rage && !smash.done) rattle.whole();
    state.rage = 0;
    smash.crack(0);
    return;
  }
  const hard = Math.hypot(jerk.x, jerk.y, jerk.z);
  state.bump -= dt;
  if (on && hard > 11 && state.bump < 0) {
    state.bump = 0.22;
    treats.kick(clamp(hard / 25, 0.4, 1));
    if (smash.done) {
      smash.kick(clamp(hard / 25, 0.4, 1));
      music.tinkle(0.5, 0);
    }
  }
  if (smash.done) return;
  // Tyngden følger telefonen til siden, men dybden holdes utenfor så nøttene ikke hoper seg opp bak
  force.set(down.x, down.y > 0.4 ? down.y : -Math.hypot(down.y, down.z), 0);
  // På vei tilbake til bordet legger alt seg på bunnen, uansett hvordan telefonen holdes
  if (!on) force.lerp(tmp.set(0, -1, 0), 1 - s);
  force.multiplyScalar(11);
  if (on) force.add(tmp.set(jerk.x, jerk.y, jerk.z).multiplyScalar(5).clampLength(0, 130));
  rattle.update(dt, force.applyQuaternion(turned.copy(gift.quaternion).invert()));
  // Rister man lenge, knuses nøttene en etter en. Så slår glasset sprekker i tre rykk, og til slutt går det i knas.
  const before = CRACKS.filter((c) => state.rage > c).length;
  if (!state.still) state.rage += dt;
  const crushed = clamp((state.rage - CRUSH[0]) / (CRUSH[1] - CRUSH[0])) * N;
  while (N - rattle.left < Math.floor(crushed)) music.crack(0.55, rattle.crush().p.x * 0.6);
  const count = CRACKS.filter((c) => state.rage > c).length;
  state.split = count ? lerp(state.split || 0, count / CRACKS.length, 1 - Math.exp(-dt * 14)) : 0;
  smash.crack(state.split);
  if (count > before) music.effect('sprikk', { vol: 0.4 + count * 0.15 });
  if (state.rage > SMASH) {
    smash.burst(camera);
    rattle.group.visible = false;
    music.duck(false);
    music.effect('knus', { vol: 0.85 });
    navigator.vibrate?.(180);
  }
}

const col = new THREE.Color();
function setLetters() {
  const t = state.T;
  sentence.visible = t > 3.3;
  textGroup.visible = !sentence.visible;
  if (sentence.visible) return;
  chars.forEach(({ ch, i, mesh, mat }) => {
    if (ch === ' ') return;
    const b = L.textEnd[i];
    const late = i > 20;
    const a = late ? b : L.textStart[i];
    if (late) {
      const k = clamp((t - 1.7 - (i - 21) * 0.08) / 0.9);
      const s = k <= 0 ? 0 : outBack(k);
      mesh.visible = s > 0.001;
      mesh.position.set(b.x, b.y, TEXTZ);
      mesh.scale.setScalar(Math.max(0.001, b.size * s));
      mesh.rotation.set(0, (1 - k) * -2.4, 0);
      mat.color.copy(COLOR.ink);
      mat.clearcoat = 0;
      return;
    }
    // Inn fra gulvet når siden åpnes, og opp på plass når sløyfen går opp
    const inn = calm ? 1 : clamp((state.t - state.enter - 0.25 - i * 0.045) / 0.9);
    const k = clamp((t - 0.25 - i * 0.035) / 1.35);
    const e = k * k * (3 - 2 * k);
    const s = lerp(a.size, b.size, e) * (inn <= 0 ? 0.001 : outBack(inn));
    mesh.visible = inn > 0;
    const bob = Math.sin(state.t * 1.5 + i * 0.5) * 0.025 * (1 - e) * live;
    mesh.position.set(lerp(a.x, b.x, e), lerp(a.y, b.y, e) + bob, lerp(-0.9, TEXTZ, e) + Math.sin(e * Math.PI) * 2.2);
    mesh.scale.setScalar(s);
    mesh.rotation.set((1 - inn) * -1.4, e * Math.PI * 2, 0);
    mat.clearcoat = 0.5 * (1 - e);
    mat.color.copy(col.copy(COLOR.white).lerp(COLOR.ink, smooth(0.35, 0.65, e)));
  });
}

// Pekehånden: først en nøtt, så glasset. Nøtta ligger i forkant ved siden av glasset, og aldri bak knappene.
let nut = null;
function handy() {
  const box = document.querySelector('.bottom').getBoundingClientRect();
  let low = Infinity;
  nut = null;
  for (const h of treats.items) {
    const { x, z } = h.p;
    if (h.crushed || Math.abs(x) < 1.5) continue; // et trykk så nær glasset treffer glasset
    const s = hand.screen(h.p);
    if (s.x > box.left - 30 && s.x < box.right + 16 && s.y > box.top - 32) continue;
    let cost = Math.abs(Math.abs(x) - 1.9) + Math.abs(z - 2.6) * 0.5;
    if (x > 0) cost += 0.5; // der står lokket
    if (h.paint) cost += 0.6; // en hel kjerne er tydeligere enn en halv nøtt
    if (treats.items.some(({ p }) => p.z > z && p.z - z < 0.9 && Math.abs(p.x - x) < h.r)) cost += 1; // skjult av en annen
    if (cost < low) [low, nut] = [cost, h];
  }
  return nut?.p.clone().setY(nut.p.y + nut.r * 0.4);
}
const GRIP = V(0.64, 1.1, 0.94).add(BOXPOS);
// Hånden drar i den høyre enden av sløyfen, og fingeren holder like innenfor kanten
const TUG = V(0.04, -0.74, 0.1);
function tug(k) {
  pull.to.copy(TUG).multiplyScalar(k);
  pull.amount = 0.5 * k;
  const { P, rows } = tails[1].r;
  const i = Math.round(rows * 0.88) * 3;
  return bow.localToWorld(V(P[i], P[i + 1], P[i + 2]));
}
const hand = new Hand($('hand'), camera, {
  nuts: { find: handy, touch: () => treats.hop(nut, 1.4) },
  ...(!calm && { glass: { find: () => GRIP, touch: () => (state.nod = 0) } }),
}, calm);

function once(name, when, fn) {
  if (!state.fired[name] && when) {
    state.fired[name] = true;
    fn();
  }
}

function update(dt) {
  state.t += dt;
  if (state.T >= 0) state.T += dt;
  const { t, T: now } = state;
  const ease = 1 - Math.exp(-dt * 7);
  look.x += (look.tx - look.x) * ease * 0.5;
  look.y += (look.ty - look.y) * ease * 0.5;
  hover.w += (hover.tw - hover.w) * ease;
  if (!drag.on) {
    look.ox *= Math.exp(-dt * 1.6);
    look.oy *= Math.exp(-dt * 1.6);
  }

  gyro.update(dt);
  const offer = now >= 0 && gyro.mustAsk && !state.noTilt;
  if ($('tilt').hidden === offer) $('tilt').hidden = !offer;

  // Lyset går opp
  const day = smooth(0.3, 2.6, now);
  wall.material.color.copy(COLOR.duskWall).lerp(COLOR.dayWall, day);
  glass.envMapIntensity = lerp(0.45, 0.16, day);
  glass.specularIntensity = lerp(1, 0.6, day);
  sun.intensity = lerp(0.75, 2.1, day);
  spot.intensity = lerp(lerp(150, 230, calm ? 1 : smooth(0, 1.2, t - state.enter)), 0, day);
  scene.environmentIntensity = lerp(0.5, 1, day);

  // Nettleserens egen kant følger bakgrunnen
  const light = now > 1.2;
  if (state.light !== light) {
    state.light = light;
    const color = light ? '#f3ede4' : '#14251d';
    document.querySelector('meta[name=theme-color]').content = color;
    document.body.style.backgroundColor = color;
  }

  // Sløyfe og bånd rundt esken
  pull.at.lerp(pull.to, 1 - Math.exp(-dt * (drag.bow ? 40 : 14)));
  pull.out += (pull.amount - pull.out) * (1 - Math.exp(-dt * 14));
  const undo = smooth(0, 0.75, now);
  shapeBow((1 - pull.out * 0.45) * (1 - undo), now < 0 ? 1 : 1 - smooth(0, 0.45, now), pull.at, t);
  const wrap = 1 - smooth(0.2, 1.5, now);
  for (const b of bands) b.update(0, b.length * wrap);

  // Båndet som skriver
  const head = headAt(now);
  const tail = hermite(now, T.tail0, T.tail1, 0, L.s0 - 0.2, 0, 0);
  const ds = writer.length / (writer.rows - 1);
  while (now >= 0 && state.wet < writer.rows && state.wet * ds <= head) {
    if (passed[state.wet] < 0) passed[state.wet] = now;
    state.wet++;
  }
  state.pulse = state.pulse.filter((p) => t - p.t < 4);
  const start = [tail, 0, 0];
  const end = [head, head, head];
  L.cuts.forEach(({ a, b }, i) => {
    const key = `cut${i}`;
    if (now >= 0 && state[key] === undefined && head > b + 1.6) state[key] = now;
    const at = state[key];
    if (at === undefined) {
      start[i + 1] = Infinity;
      return;
    }
    end[i] = a;
    start[i + 1] = lerp(a, b, smooth(0, 0.8, now - at));
  });
  // Når alt ligger i ro, og mens glasset ristes, svaier skriften så rolig at det holder med ett av de tre
  // båndene per bilderute og skyggene i den fjerde. Faller det bare nøtter, holder det med skygger annenhver gang.
  state.beat = (state.beat + 1) % 4;
  const moves = (lift.x > 0 && lift.x < 1) || (state.loose > 0 && state.loose < 1) || state.rock < 1;
  const after = now > T.end && now - state.hero > HERO && !moves && !(smash.done && smash.age < 4);
  const quiet = after && !state.stir && !state.pulse.length && hover.w < 0.01;
  renderer.shadowMap.needsUpdate ||= !after || (quiet || lift.x ? state.beat === 3 : state.beat % 2 === 1);
  pieces.forEach((p, i) => ((!state.shake && !quiet) || state.beat === i) && p.update(start[i], end[i], sway));

  // Prikken over i-en er en macadamianøtt
  const iTime = state.dotAt;
  if (now >= 0 && iTime === undefined && head > L.cues[4] + 1.6) state.dotAt = now;
  const pop = iTime === undefined ? 0 : elastic(clamp((now - iTime) / 1.1));
  dot.visible = pop > 0.001;
  dot.position.set(L.iAt[0] + 0.42, L.iAt[1] + 1.72, 0.2);
  dot.scale.setScalar(Math.max(0.001, 0.33 * pop));
  dot.rotation.set(0, (1 - clamp((now - (iTime ?? 0)) / 1.1)) ** 2 * 7 + Math.sin(t * 0.9) * 0.35 * live - 0.3, -0.1);
  // Når teksten er ferdig, dirrer nøtta, slår sprekker og sprenger skallet
  const crack = clamp((now - T.crack) / (T.burst - T.crack));
  const done = now >= T.burst;
  if (crack > 0 && !done) {
    const shiver = crack * crack * 0.05 * live;
    dot.position.x += Math.sin(t * 71) * shiver;
    dot.position.y += Math.sin(t * 93 + 1) * shiver;
    dot.rotation.z += Math.sin(t * 57) * shiver * 3;
    shell.hold(dot, crack);
    if (crack > 0.25) music.effect('bord', { vol: 0.12 + crack * 0.2, gap: 0.11, spread: 0.3 });
  }
  kernel.visible = crack > 0;
  kernel.position.copy(dot.position);
  kernel.rotation.copy(dot.rotation);
  kernel.scale.setScalar(0.33 * (done ? elastic(clamp((now - T.burst) / 0.9 + 0.12)) * 1.12 : 1));
  once('burst', done && dot.visible, () => {
    shell.hold(dot, 1);
    shell.burst(dot);
    state.pulse.push({ s: L.cues[4], t });
    music.effect('sprekk', { vol: 0.9, pan: -0.3 });
  });
  if (crack > 0) dot.visible = false;
  for (let i = 0; i < 3; i++) shell.step(dt / 3, treats.half);
  once('dot', iTime !== undefined, () => music.chime());

  once('hero', now >= T.hero && !calm, () => {
    state.hero = now;
    music.effect('silke', { vol: 0.12 });
  });
  shake(dt);
  if (now >= 0) setJar(now);
  if (!smash.done) rattle.follow();
  // Tipset om risting vises bare hvis telefonen faktisk melder fra om bevegelse, og viker for pekehånden
  const tell = now > T.end + 1.5 && now < T.end + 7 && gyro.canShake && !state.shaken && !tips.open && (!calm || state.wantsTilt);
  // Svaret kommer når nøttene faller til ro, eller når de er knust og det fortsatt ristes
  const calmDown = !smash.done && state.shaken && (state.rage > TELL || state.still > 0.25) && state.still < 7.5 && !tips.open;
  const gone = smash.done && smash.age > 2.2 && smash.age < 11 && !tips.open;
  const say = gone ? 'Der røk glasset. Trykk på pilen for å få et nytt.' : calmDown ? 'Jeg ristet nøttene før jeg lagde smør av dem, ta det med ro.' : tell ? 'Prøv å riste telefonen.' : '';
  if (state.said !== say) {
    state.said = say;
    if (say) $('hint').textContent = say;
    $('hint').hidden = !say;
  }

  // Lokket spretter av og nøttene drysser
  if (!smash.done) moveLid(now, dt);
  once('lid', now >= T.lid, () => music.effect('plopp', { vol: 0.5 }));
  const want = Math.floor(clamp((now - T.lid - 0.3) / 1.8) * 34);
  while (state.spawned < want) {
    treats.spawn();
    state.spawned++;
  }
  const slow = dt * smash.pace();
  if (treats.items.length || smash.done) {
    const n = Math.max(1, Math.round(slow / 0.0085));
    for (let i = 0; i < n; i++) treats.step(slow / n);
  }
  smash.step(slow, dt, camera);
  state.stir = treats.draw();
  setContact(state.stir || !after);
  once('end', now >= T.end, () => {
    $('after').hidden = false;
    document.body.classList.add('done');
  });

  setLetters();
  setCamera(dt);
  if (smash.done) {
    const jolt = 0.16 * Math.exp(-smash.age * 4.5);
    camera.position.x += Math.sin(t * 83) * jolt;
    camera.position.y += Math.sin(t * 71 + 1) * jolt;
  }
  state.nod += dt;
  const busy = now <= T.end || now - state.hero <= HERO || lift.x > 0 || state.loose < 1 || smash.done || tips.open || drag.on;
  if (now < 0) hand.pull(dt, state.entered && !drag.on, tug);
  else hand.step(dt, busy, say || state.stir);
}

/* ---------- Styring ---------- */
// iPhone slår bare på lyd og gyro fra et rent trykk, ikke fra et drag. Derfor starter siden med ett
// trykk hvor som helst. Da kommer musikken, og teksten faller på plass.
let asking = false;
async function enter() {
  if (asking || state.entered) return;
  music.start();
  if (gyro.mustAsk && !calm) {
    asking = true;
    await gyro.ask();
    asking = false;
    music.start(); // spørsmålet kan ha satt lyden på pause
  }
  state.entered = true;
  state.enter = state.t;
  // Knappen er borte for øyet, men skjermlesere trenger noe å trykke på
  $('open').ariaLabel = 'Dra i sløyfen';
  document.body.classList.add('entered');
  $('sound').hidden = false;
  music.wait();
}

// Slipper taket i sløyfen
function slack() {
  pull.to.set(0, 0, 0);
  pull.amount = 0;
}

function open() {
  if (state.T >= 0) return;
  state.T = 0;
  music.start();
  slack();
  music.play();
  music.effect('silke', { vol: 0.35, wait: true });
  $('open').hidden = true;
  $('sound').hidden = false;
  if (calm) finish();
}

// Uten bevegelse: gå rett til det ferdige bildet
function finish() {
  for (let i = 0; i < (T.end + 2) * 25; i++) update(1 / 25);
}

function replay() {
  Object.assign(state, { T: -1, t: 0, enter: 0, pulse: [], spawned: 0, cue: 0, fired: {}, hero: -1, shake: 0, rage: 0, still: 9, loose: 0, rate: 0, rock: 9, nod: 9, dotAt: undefined, cut0: undefined, cut1: undefined });
  passed.fill(-1);
  state.wet = 0;
  treats.reset();
  shell.reset();
  smash.reset();
  rattle.whole();
  hand.reset();
  music.stop();
  music.wait();
  gift.position.copy(BOXPOS);
  gift.rotation.set(0, 0, 0);
  table.add(lid);
  Object.assign(lift, { x: 0, v: 0 });
  slack();
  pull.at.copy(pull.to);
  pull.out = 0;
  look.ox = look.oy = 0;
  $('after').hidden = true;
  $('open').hidden = false;
  document.body.classList.remove('done');
  $('open').focus({ preventScroll: true });
}

function more() {
  for (let i = 0; i < 7; i++) treats.spawn();
  music.chime();
}

const ray = new THREE.Raycaster();
const plane = new THREE.Plane(V(0, 0, 1), 0);
const ndc = new THREE.Vector2();
const hit = V(0, 0, 0);
function aim(e, z = 0) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(ndc, camera);
  plane.constant = -z;
  return ray.ray.intersectPlane(plane, hit);
}

const drag = { on: false, x: 0, y: 0, moved: 0 };
function nearGift(e) {
  aim(e, 1.8);
  return Math.abs(hit.x) < 2 && hit.y > -0.8 && hit.y < 3.1;
}

canvas.addEventListener('pointerdown', (e) => {
  Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0 });
  drag.bow = state.T < 0 && state.entered && nearGift(e);
  if (drag.bow) {
    // Slapp hånden nettopp taket, fortsetter fingeren der enden er
    pull.to.copy(pull.at);
    drag.from = bow.worldToLocal(aim(e, 2.2).clone()).sub(pull.at);
  }
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    look.tx = (e.clientX / innerWidth) * 2 - 1;
    look.ty = (e.clientY / innerHeight) * 2 - 1;
    if (state.T > T.done && aim(e)) {
      hover.x = hit.x;
      hover.y = hit.y;
      hover.tw = 1;
    }
    canvas.style.cursor = state.T < 0 && nearGift(e) ? 'grab' : '';
  }
  if (!drag.on) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.moved += Math.hypot(dx, dy);
  if (drag.bow && state.T < 0) {
    const far = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) / Math.min(innerWidth, innerHeight);
    pull.amount = clamp(far / 0.24);
    if (aim(e, 2.2)) pull.to.copy(bow.worldToLocal(hit)).sub(drag.from).clampLength(0, 2);
    if (pull.amount >= 1) {
      drag.bow = false;
      open();
    }
    return;
  }
  look.ox = clamp(look.ox - (dx / innerWidth) * 1.6, -0.75, 0.75);
  look.oy = clamp(look.oy + (dy / innerHeight) * 0.8, -0.1, 0.35);
});
const up = (e) => {
  if (!drag.on) return;
  drag.on = false;
  if (state.T < 0 && drag.bow && e.type === 'pointerup' && (pull.amount > 0.4 || drag.moved <= 10)) {
    open();
    return;
  }
  slack();
  if (e.type === 'pointercancel' || drag.moved > 10) return;
  if (state.T < T.done) return;
  // Trykk på glasset, og det kommer frem igjen
  aim(e, 2.2);
  if (!smash.done && state.T > T.end && Math.abs(hit.x) < 1.3 && hit.y > 0 && hit.y < 2.5) {
    if (!calm && !state.shake && state.loose === 1 && state.T - state.hero > HERO) {
      state.hero = state.T;
      hand.known.add('glass');
      music.effect('silke', { vol: 0.2 });
    }
    return;
  }
  // Trykk på båndet gir en bølge, trykk ellers gir flere nøtter
  aim(e);
  let best = 1;
  let s = 0;
  for (let i = 0; i < writer.rows; i += 3) {
    const at = (i / (writer.rows - 1)) * writer.length;
    if (at < L.s0) continue;
    const d = Math.hypot(writer.P[i * 3] - hit.x, writer.P[i * 3 + 1] - hit.y);
    if (d < best) [best, s] = [d, at];
  }
  if (best < 0.7) {
    state.pulse.push({ s, t: state.t });
    if (state.pulse.length > 5) state.pulse.shift();
    music.chime(3);
  } else {
    hand.known.add('nuts');
    treats.poke(ray.ray);
    more();
  }
};
addEventListener('pointerdown', () => hand.leave(), true);
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('click', () => {
  if (state.entered) music.start();
  else enter();
});
canvas.addEventListener('pointerleave', () => {
  hover.tw = 0;
  look.tx = look.ty = 0;
});

$('open').addEventListener('click', () => (state.entered ? open() : enter()));
$('again').addEventListener('click', replay);
// Et ekte trykk på en knapp godtas alltid som svar på når vi får spørre
$('tilt').addEventListener('click', async () => {
  state.wantsTilt = true;
  const answer = await gyro.ask();
  if (answer !== 'denied') return;
  state.noTilt = true;
  $('note').hidden = false;
  setTimeout(() => ($('note').hidden = true), 8000);
});
$('more').addEventListener('click', () => {
  tips.showModal();
  tips.scrollTop = 0;
});
$('close').addEventListener('click', () => tips.close());
tips.addEventListener('click', (e) => e.target === tips && tips.close());
$('sound').addEventListener('click', () => {
  const on = music.toggle();
  $('sound').setAttribute('aria-pressed', String(on));
});

/* ---------- Størrelse og løkke ---------- */
// Full skjermoppløsning, opp til 3x. Går bare ned hvis det faktisk gir jevnere bevegelse.
let quality = Math.min(devicePixelRatio || 1, 3);
const floor = Math.min(quality, 1.75);
// Mens telefonen ristes ser ingen forskjell på 1.5x og 3x, men det er en fjerdedel så mange piksler å tegne
const rough = { on: false, q: Math.min(quality, 1.5) };
// Øverste og nederste punkt i det stående bildet, og høyden på en linje med hint i piksler
const SKY = 11.75;
const FEET = -0.35;
const HINT = 48;
function resize() {
  const w = innerWidth;
  const h = innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(rough.on ? Math.min(rough.q, quality) : quality);
  renderer.setSize(w, h, false);
  const wide = camera.aspect >= 1.05;
  if (!L || L.wide !== wide) {
    layout(wide);
    state.wet = 0;
    if (state.T >= 0) {
      const head = headAt(state.T);
      const ds = writer.length / (writer.rows - 1);
      for (let i = 0; i * ds <= head && i < writer.rows; i++) passed[i] = state.T - 3;
    }
  }
  if (!wide) {
    // Glasset står over knappene også når det er et hint der, og bordet foran synes mellom dem
    const room = h - document.querySelector('.bottom').getBoundingClientRect().top + HINT;
    L.view.h = Math.max((SKY - FEET) / (1 - Math.min(0.3, room / h)), L.view.w / camera.aspect);
    L.view.y = SKY - L.view.h / 2;
  }
  treats.top = L.view.y + L.view.h / 2 + 0.5;
  treats.half = Math.min(8, (fit(L.view) * Math.tan(THREE.MathUtils.degToRad(15)) * camera.aspect) * 0.93);
  treats.scale = L.wide ? 1.15 : 1;
  setCamera(-1);
}
addEventListener('resize', resize);
resize();

function ease() {
  // Skarpt igjen mens glasset henger stille, før det går tilbake til bordet
  const on = (state.shaking && state.still < 0.6) || (smash.done && smash.age < 3);
  if (on !== rough.on) {
    rough.on = on;
    renderer.setPixelRatio(on ? Math.min(rough.q, quality) : quality);
    pace.avg = 16;
    pace.next = last + 1500;
    pace.before = null;
  }
}

let last = 0;
const pace = { avg: 16, next: 2500, before: null, locked: false };
function setQuality(q) {
  quality = q;
  renderer.setPixelRatio(q);
}
function adapt(ms) {
  const d = ms - last;
  if (d < 200) pace.avg = lerp(pace.avg, d, 0.05);
  if (pace.locked || rough.on || ms < pace.next) return;
  const { before, avg } = pace;
  if (before && avg > before.avg * 0.88) {
    // Hjalp ikke, for eksempel fordi strømsparing låser til 30 bilder i sekundet: tilbake til skarpt bilde
    setQuality(before.q);
    pace.locked = true;
  } else if (avg > 20 && quality > floor) {
    pace.before = { q: quality, avg };
    setQuality(Math.max(floor, quality - 0.5));
    pace.next = ms + 1800;
  } else pace.before = null;
}
function frame(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000 || 0);
  adapt(ms);
  last = ms;
  update(dt);
  ease();
  renderer.render(scene, camera);
}

update(0);
setCamera(-1);
renderer.compile(scene, camera);
music.load();
// Tegner alt som dukker opp senere en gang, i et hjørne på noen få piksler. Da er det klart på skjermkortet,
// og telefonen slipper å stoppe opp når en bokstav, et skall eller en skygge vises for første gang.
function warm() {
  const all = [];
  scene.traverse((o) => {
    all.push([o, o.visible, o.frustumCulled, o.count]);
    o.visible = true;
    o.frustumCulled = false;
    if (o.isInstancedMesh) o.count ||= 1;
  });
  renderer.setViewport(0, 0, 8, 8);
  for (const broken of [true, false]) {
    treats.heap.smash(broken);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }
  renderer.setViewport(0, 0, innerWidth, innerHeight);
  for (const [o, visible, culled, count] of all) {
    o.visible = visible;
    o.frustumCulled = culled;
    if (o.isInstancedMesh) o.count = count;
  }
}
Promise.race([fonts.ready, new Promise((done) => setTimeout(done, 1500))]).then(() => {
  warm();
  document.body.classList.add('ready');
  if (!DEV) renderer.setAnimationLoop(frame);
}).catch((e) => setTimeout(() => { throw e; })); // så siden faller tilbake til ren tekst
if (DEV) {
  window.glad = {
    state, open, gyro, update, renderer, camera, treats, shell, smash, T, rattle, gift, ease, music, writer, hand, bow, pull, layout: () => L,
    run: (s) => { for (let i = 0; i < s * 60; i++) update(1 / 60); },
    draw: () => renderer.render(scene, camera),
  };
}
