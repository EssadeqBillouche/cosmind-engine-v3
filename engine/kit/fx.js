// FX kit: glows, particle bursts, rings/orbits, light pulses along a path, arrows, axis lines, HUD brackets.
// Every animated piece exposes set(f or t) so a shot's update() drives it from time alone.
import * as THREE from 'three';
import { mulberry32, clamp, smooth, VIEW } from '../runtime/rand.js';

let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.55)'); r.addColorStop(0.5, 'rgba(255,255,255,0.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace; return _glowTex;
}

/** Additive soft glow sprite. */
export function glow({ color = '#8fc4ff', size = 1, opacity = 1 } = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.renderOrder = 5; return s;
}

/** Particle burst: points fly out from the origin. set(f) with f = 0..1 progress. */
export function burst({ count = 700, color = '#cfe2ff', speed = 2.2, size = 6, seed = 3, spread = 1, shell = 0.2 } = {}) {
  const R = mulberry32(seed), dir = new Float32Array(count * 3), sp = new Float32Array(count), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const z = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    dir.set([Math.cos(a) * s * spread, z, Math.sin(a) * s * spread], i * 3); sp[i] = 0.4 + R() * R() * 1.6;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: new THREE.Color(color), size: size * VIEW.px, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTexture() });
  const pts = new THREE.Points(g, m); pts.renderOrder = 6; pts.frustumCulled = false;
  return {
    object: pts,
    set(f) {
      const e = 1 - Math.pow(1 - clamp(f), 2.2);
      for (let i = 0; i < count; i++) { const r = shell + e * speed * sp[i]; pos[i * 3] = dir[i * 3] * r; pos[i * 3 + 1] = dir[i * 3 + 1] * r; pos[i * 3 + 2] = dir[i * 3 + 2] * r; }
      g.attributes.position.needsUpdate = true; m.opacity = f <= 0 ? 0 : (1 - smooth(0.35, 1, f)); pts.visible = f > 0 && f < 1;
    },
  };
}

const RING_FS = /* glsl */`
  uniform vec3 uColor; uniform float uOpacity, uDashes, uFill, uHead; varying vec2 vUv;
  void main(){
    float a = vUv.x;
    if (a > uFill) discard;
    if (uDashes > 0.0 && fract(a * uDashes) > 0.55) discard;
    float head = uHead >= 0.0 ? 0.35 + 0.65 * exp(-pow((a - uHead) * 18.0, 2.0)) : 1.0;
    gl_FragColor = vec4(uColor * head, uOpacity);
  }`;
/** Orbit / ring as a thin torus (lines are 1 px in WebGL; a tube reads at 1080p). dashed: number of dashes or 0. */
export function ring({ radius = 2, tube = 0.012, color = '#8fc4ff', opacity = 0.8, dashes = 0, fill = 1, head = -1 } = {}) {
  const u = { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uDashes: { value: dashes }, uFill: { value: fill }, uHead: { value: head } };
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 256), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`, fragmentShader: RING_FS }));
  m.rotation.x = Math.PI / 2; m.renderOrder = 4; m.userData.u = u; return m;
}

const PULSE_FS = /* glsl */`
  uniform vec3 uColor; uniform float uHead, uLen, uOpacity, uTrail; varying vec2 vUv;
  void main(){
    float x = vUv.x;
    float body = smoothstep(uHead - uLen, uHead, x) * step(x, uHead);
    float trail = uTrail * step(x, uHead);
    float a = max(body, trail);
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * (0.6 + 1.6 * body), a * uOpacity);
  }`;
/** A light pulse travelling along a path (array of Vector3). set(f) moves the head 0→1. */
export function pulse({ points, radius = 0.025, color = '#bfe0ff', len = 0.22, trail = 0.18, opacity = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const u = { uColor: { value: new THREE.Color(color) }, uHead: { value: 0 }, uLen: { value: len }, uOpacity: { value: opacity }, uTrail: { value: trail } };
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 200, radius, 8, false), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`, fragmentShader: PULSE_FS }));
  m.renderOrder = 5;
  const head = glow({ color, size: radius * 16 });
  const g = new THREE.Group(); g.add(m, head);
  return { object: g, curve, set(f) { u.uHead.value = f * (1 + len); const p = curve.getPointAt(clamp(f)); head.position.copy(p); head.visible = f > 0 && f < 1; } };
}

/** Straight glowing rod between two points (axis lines, rays). */
export function rod({ length = 3, radius = 0.015, color = '#cfe2ff', opacity = 0.9 } = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.renderOrder = 4; return m;
}

/** Arrow pointing +Y. */
export function arrow({ length = 1, radius = 0.03, color = '#ffffff' } = {}) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length * 0.75, 12), mat); shaft.position.y = length * 0.375;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(radius * 3, length * 0.25, 16), mat); tip.position.y = length * 0.875;
  g.add(shaft, tip); return g;
}

/** Soft floating dust motes in a box (for underwater / atmosphere). set(t) drifts them. */
export function motes({ count = 300, box = [8, 6, 6], color = '#bcd8ff', size = 5, seed = 9, rise = 0.15 } = {}) {
  const R = mulberry32(seed), base = new Float32Array(count * 3), ph = new Float32Array(count), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { base.set([(R() - 0.5) * box[0], (R() - 0.5) * box[1], (R() - 0.5) * box[2]], i * 3); ph[i] = R() * 6.28; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: new THREE.Color(color), size: size * VIEW.px, sizeAttenuation: false, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTexture() });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 6;
  return {
    object: p, material: m,
    set(t) {
      for (let i = 0; i < count; i++) {
        const y = ((base[i * 3 + 1] + t * rise * (0.5 + (ph[i] % 1)) + box[1] / 2) % box[1] + box[1]) % box[1] - box[1] / 2;
        pos[i * 3] = base[i * 3] + Math.sin(t * 0.4 + ph[i]) * 0.08; pos[i * 3 + 1] = y; pos[i * 3 + 2] = base[i * 3 + 2];
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}
