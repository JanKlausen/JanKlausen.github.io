import * as THREE from 'three';
import { BEND, FOLD } from './world.js';

// Den myke, mørke flekken der noe hviler på bordet. Regnes ut som hvor mye av himmelen en kule eller en
// rund skive skjuler fra hvert punkt på bordet, så den kommer frem av seg selv når tingen nærmer seg.
const material = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
  blending: THREE.CustomBlending,
  blendSrc: THREE.ZeroFactor,
  blendDst: THREE.SrcColorFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
  vertexShader: `
    attribute vec4 spot; // midten av tingen og radien, negativ radius er en skive
    varying vec2 way;
    varying vec3 thing;
    float slope(float z) {
      float d = clamp(${FOLD.toFixed(3)} - z, 0.0, ${(BEND * 0.98).toFixed(3)});
      return ${BEND.toFixed(3)} - sqrt(${(BEND * BEND).toFixed(4)} - d * d);
    }
    void main() {
      float r = abs(spot.w);
      float size = spot.w < 0.0 ? r + 0.9 : r * 2.7;
      way = position.xz * size;
      thing = vec3(max(0.02, spot.y - slope(spot.z)), spot.w, size);
      vec2 at = spot.xz + way;
      gl_Position = projectionMatrix * viewMatrix * vec4(at.x, slope(at.y) + 0.004, at.y, 1.0);
    }`,
  fragmentShader: `
    varying vec2 way;
    varying vec3 thing;
    void main() {
      float d2 = dot(way, way);
      float h2 = thing.x * thing.x;
      float r2 = thing.y * thing.y;
      float k;
      if (thing.y < 0.0) {
        float s = h2 + d2 + r2;
        k = 0.5 - 0.5 * (h2 + d2 - r2) / sqrt(max(1e-6, s * s - 4.0 * r2 * d2));
        k *= exp(-0.7 * thing.x); // løftes glasset, slipper flekken fort
      } else k = min(1.0, r2 * thing.x / pow(d2 + h2, 1.5));
      k *= 1.0 - smoothstep(0.5, 1.0, sqrt(d2) / thing.z);
      gl_FragColor = vec4(mix(vec3(1.0), vec3(0.34, 0.27, 0.22), k * 0.8), 1.0);
    }`,
});

export class Contact {
  constructor(max, detail = 2) {
    const g = new THREE.InstancedBufferGeometry();
    const flat = new THREE.PlaneGeometry(2, 2, detail, detail).rotateX(-Math.PI / 2);
    g.index = flat.index;
    g.setAttribute('position', flat.attributes.position);
    this.spot = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('spot', this.spot);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.max = max;
  }

  begin() {
    this.count = 0;
  }

  // Det som er høyt over bordet, gir ingen flekk
  add(p, r) {
    if (this.count >= this.max || p.y > Math.abs(r) * 5 + 0.3) return;
    this.spot.setXYZW(this.count++, p.x, p.y, p.z, r);
  }

  end() {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.spot.clearUpdateRanges();
    this.spot.addUpdateRange(0, this.count * 4);
    this.spot.needsUpdate = true;
  }
}
