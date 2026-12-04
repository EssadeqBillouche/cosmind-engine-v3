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
  void main(){
    vec4 a = texture2D(tA, vUv);
    vec2 uvB = vUv;
    if (uMode > 0.5) { float z = mix(1.18, 1.0, uMix); uvB = (vUv - 0.5) / z + 0.5; }   // whip-zoom in
    vec4 b = texture2D(tB, uvB);
    gl_FragColor = mix(a, b, smoothstep(0.0, 1.0, uMix));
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
  return {
    renderer,
    /** Render one shot, or a blend of two (mix 0→1 from a to b). mode: 'dissolve' | 'whip'. */
    draw(a, b = null, mix = 0, mode = 'dissolve') {
      if (!b || mix <= 0) { run(A, a, true); return; }
      if (mix >= 1) { run(A, b, true); return; }
      blendMat.uniforms.tA.value = run(A, a, false); blendMat.uniforms.tB.value = run(B, b, false);
      blendMat.uniforms.uMix.value = mix; blendMat.uniforms.uMode.value = mode === 'whip' ? 1 : 0;
      renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
    },
  };
}
