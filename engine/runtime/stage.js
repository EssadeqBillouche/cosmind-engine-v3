// Stage v3: renderer, the navy "stage" every shot stands on, bloom, and quick shot transitions.
// Each shot owns its own THREE.Scene + camera. Two post chains (A, B) render the outgoing and incoming shot during a
// transition; a blend pass mixes them (dissolve) or slides/zooms the incoming one (whip). Outside transitions only A runs.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mulberry32, VIEW } from './rand.js';

export const LOOK = {
  // Navy stage measured from the competitor: lighter navy behind the subject, near-black navy at the edges.
  bgCentre: new THREE.Color('#223f7a'), bgMid: new THREE.Color('#12214a'), bgEdge: new THREE.Color('#070c22'),
  bloom: { strength: 0.55, radius: 0.45, threshold: 0.72 },
  exposure: 1.0,
  // display-space grade after tone mapping: ACES crushes the red of dark navy to 0 (HSV saturation 255); a small
  // lift + slight desaturation lands on the competitor's measured saturation (~183) without lifting his near-black share
  grade: { sat: 0.88, lift: [0.014, 0.012, 0.008] },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1 }, uLift: { value: new THREE.Vector3() } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat; uniform vec3 uLift; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      vec3 g = mix(vec3(l), c.rgb, uSat); g = g + uLift * (1.0 - g); gl_FragColor = vec4(g, c.a); }`,
};

const BG_VS = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;
const BG_FS = /* glsl */`
  uniform vec3 uC, uM, uE; uniform vec2 uFocus; uniform float uAspect, uLift;
  varying vec2 vUv;
  void main(){
    vec2 d = (vUv - uFocus) * vec2(uAspect, 1.0);
    float r = length(d) * 1.55;
    vec3 c = mix(uC, uM, smoothstep(0.0, 0.55, r));
    c = mix(c, uE, smoothstep(0.45, 1.15, r));
    gl_FragColor = vec4(c * uLift, 1.0);
  }`;

/** The navy stage: screen-space gradient + star field + soft key/rim lights. Returns handles a scene can tune. */
export function makeStage(scene, { aspect = 9 / 16, stars = 900, seed = 7, focus = [0.5, 0.56] } = {}) {
  const u = { uC: { value: LOOK.bgCentre.clone() }, uM: { value: LOOK.bgMid.clone() }, uE: { value: LOOK.bgEdge.clone() },
    uFocus: { value: new THREE.Vector2(...focus) }, uAspect: { value: aspect }, uLift: { value: 1 } };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: BG_VS, fragmentShader: BG_FS, depthWrite: false, depthTest: false }));
  bg.frustumCulled = false; bg.renderOrder = -1000; scene.add(bg);
  const R = mulberry32(seed), pos = new Float32Array(stars * 3), col = new Float32Array(stars * 3);
  for (let i = 0; i < stars; i++) {
    const z = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - z * z), r = 300;
    pos.set([Math.cos(a) * s * r, z * r, Math.sin(a) * s * r], i * 3);
    const b = 0.25 + R() * R() * 0.9; col.set([b, b, b * 1.08], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const starMat = new THREE.PointsMaterial({ size: 3.0 * VIEW.px, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false });
  const starPts = new THREE.Points(g, starMat); starPts.renderOrder = -999; scene.add(starPts);
  const hemi = new THREE.HemisphereLight(0x8fb0ff, 0x0a1430, 0.55); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e8, 2.6); key.position.set(-4, 3.5, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb2ff, 1.6); rim.position.set(5, 2, -6); scene.add(rim);
  return { bg, uniforms: u, stars: starPts, starMat, hemi, key, rim };
}

const BLEND_FS = /* glsl */`
  uniform sampler2D tA, tB; uniform float uMix, uMode; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){
    float m = uMix;
    vec2 uvA = vUv, uvB = vUv;
    if (uMode > 1.5) {
      // rise: the outgoing view pushes in, the incoming one settles from a push-in, through a streaming veil of haze
      float e = smoothstep(0.0, 1.0, m);
      uvA = (vUv - 0.5) / mix(1.0, 1.7, e) + 0.5; uvB = (vUv - 0.5) / mix(1.45, 1.0, e) + 0.5;
      vec4 a = texture2D(tA, uvA), b = texture2D(tB, uvB);
      vec3 c = mix(a.rgb, b.rgb, smoothstep(0.35, 0.65, m)).rgb;
      vec2 q = (vUv - 0.5) * vec2(0.5625, 1.0);
      float cl = vn(q * 5.0 + vec2(0.0, m * 3.0)) * 0.6 + vn(q * 13.0 + vec2(2.0, m * 6.0)) * 0.4;
      float veil = sin(3.14159 * m); veil = veil * veil * (0.55 + 0.45 * cl);
      c = mix(c, vec3(0.58, 0.70, 0.90), 0.62 * veil);
      gl_FragColor = vec4(c, 1.0);
      return;
    }
    if (uMode > 0.5) { float z = mix(1.18, 1.0, m); uvB = (vUv - 0.5) / z + 0.5; }   // whip-zoom in
    vec4 a = texture2D(tA, uvA);
    vec4 b = texture2D(tB, uvB);
    gl_FragColor = mix(a, b, smoothstep(0.0, 1.0, m));
  }`;

export function createRenderer({ width, height, canvas }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = LOOK.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const makeChain = () => {
    const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType }));
    const rp = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), LOOK.bloom.strength, LOOK.bloom.radius, LOOK.bloom.threshold);
    const grade = new ShaderPass(GradeShader); grade.uniforms.uSat.value = LOOK.grade.sat; grade.uniforms.uLift.value.set(...LOOK.grade.lift);
    c.addPass(rp); c.addPass(bloom); c.addPass(new OutputPass()); c.addPass(grade);
    return { c, rp, bloom, grade };
  };
  const A = makeChain(), B = makeChain();
  const blendMat = new THREE.ShaderMaterial({ uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uMode: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`, fragmentShader: BLEND_FS, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blendMat); quad.frustumCulled = false;
  const quadScene = new THREE.Scene(); quadScene.add(quad); const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const run = (chain, shot, toScreen) => {
    chain.rp.scene = shot.scene; chain.rp.camera = shot.camera;
    chain.bloom.strength = shot.bloom ?? LOOK.bloom.strength;
    chain.c.renderToScreen = toScreen; chain.c.render();
    return chain.c.readBuffer.texture;
  };
  let probe = null;
  return {
    renderer,
    /** Mean luma (0..1) of the frame just drawn in a horizontal band [y0, y1] (fractions from the top), x 20–80 %.
     *  One readPixels per frame (each read stalls the GPU), sampled every 4th pixel. */
    bandLuma(y0 = 0.64, y1 = 0.76) {
      renderer.setRenderTarget(null); const gl = renderer.getContext();
      const x = Math.round(width * 0.2), w = Math.round(width * 0.6), y = Math.round(height * (1 - y1)), h = Math.max(1, Math.round(height * (y1 - y0)));
      if (!probe || probe.length !== w * h * 4) probe = new Uint8Array(w * h * 4);
      gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, probe);
      let sum = 0, n = 0;
      for (let i = 0; i < w * h; i += 4) { sum += 0.299 * probe[i * 4] + 0.587 * probe[i * 4 + 1] + 0.114 * probe[i * 4 + 2]; n++; }
      return sum / n / 255;
    },
    /** Render one shot, or a blend of two (mix 0→1 from a to b). mode: 'dissolve' | 'whip' | 'rise' (ground↔space). */
    draw(a, b = null, mix = 0, mode = 'dissolve') {
      if (!b || mix <= 0) { run(A, a, true); return; }
      if (mix >= 1) { run(A, b, true); return; }
      blendMat.uniforms.tA.value = run(A, a, false); blendMat.uniforms.tB.value = run(B, b, false);
      blendMat.uniforms.uMix.value = mix; blendMat.uniforms.uMode.value = mode === 'rise' ? 2 : mode === 'whip' ? 1 : 0;
      renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
    },
  };
}
