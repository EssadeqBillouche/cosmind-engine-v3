// 002 · What would happen if Earth had rings? (engine v3, competitor format)
import * as THREE from 'three';
import { planet, poleFadeClouds } from '@engine/kit/planet.js';
import { glow, ring, pulse, motes } from '@engine/kit/fx.js';
import { noise2 } from '@engine/kit/world.js';
import { easeOut, mulberry32, clamp, smooth, easeInOut } from '@engine/runtime/rand.js';
import earthDay from '@assets/textures/earth_blue_marble_4096.jpg';
import earthNight from '@assets/textures/earth_city_lights_2048.png';
import earthClouds from '@assets/textures/earth_clouds_1024.png';
import earthOld from '@assets/textures/earth_ordovician_illustrative_2048.jpg';

const script = `
{shot:hook}{title:WHAT IF EARTH HAD RINGS?} What would happen if Earth {shot:rings}{sfx:impact} had rings like Saturn?
{shot:skim} Would the sky ever look the same? Let me explain.
{shot:ice}{chip:NO ICE@50,20} First, forget ice. This close to the Sun, it wouldn't last, {shot:rock}{chip:-}{sfx:whoosh} so our ring would be rock and dust, {shot:span} circling the equator {counter:alt} from about a thousand to five thousand miles up.
{shot:equator}{chip:AT THE EQUATOR@50,20} From the equator, you'd see it edge-on, a thin line straight overhead. {shot:north}{chip:FURTHER NORTH@50,20}{sfx:whoosh} Head north, and it rises into a giant arch across the sky.
{shot:night}{chip:AFTER SUNSET@50,20} For hours after sunset, it still catches sunlight, glowing across the night.
{shot:follow}{follow} By the way, this page is all about space, so if you're not into that, don't follow.
{shot:rehook}{sfx:whoosh} But here's where things get interesting.
{shot:shadow}{chip:WINTER@50,20} That ring casts a shadow. In winter, it falls across your half of the planet {shot:cold}{chip:-}{beat:eclipse} and could hide the Sun for hours a day, so winters get colder.
{shot:real}{sfx:riser} And some geologists think Earth really had one, {counter:years} about four hundred and sixty-six million years ago.
{shot:craters}{counter:craters} Twenty-one ancient craters all sit within {beat:band} thirty degrees of the old equator, {shot:rain} right where falling ring rubble would land.
{shot:iceage}{chip:ICE AGE@50,20} Around then, Earth slid into one of its coldest spells in half a billion years.
{shot:close}{chip:-} Imagine looking up at that arch… {share} knowing it's slowly falling.
`;

const counters = {
  alt: { from: 1000, to: 5000, dur: 2.4, format: v => `${(Math.round(v / 100) * 100).toLocaleString('en-US')} mi`, label: 'Above the ground', y: 24 },
  years: { from: 0, to: 466, dur: 1.8, format: v => `${Math.round(v)}M`, label: 'Years ago', y: 17 },
  craters: { from: 0, to: 21, dur: 1.8, format: v => `${Math.round(v)}`, label: 'Impact craters', y: 16 },
};

// Ring in Earth radii: Saturn's main rings scaled to Earth (C-ring inner edge 1.24, A-ring outer edge 2.27).
const R_IN = 1.24, R_OUT = 2.27, DEG = Math.PI / 180;

const NOISE = /* glsl */`
  uniform float uIn, uOut;
  float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
  float vn(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  float ringDens(float r){
    float x = (r - uIn) / (uOut - uIn);
    if (x < 0.0 || x > 1.0) return 0.0;
    float b = 0.45 * vn(x * 18.0) + 0.3 * vn(x * 61.0 + 7.0) + 0.25 * vn(x * 170.0 + 3.0);
    float d = mix(0.2, 1.0, b);
    d *= smoothstep(0.0, 0.05, x) * smoothstep(1.0, 0.97, x);
    d *= 1.0 - 0.9 * (smoothstep(0.63, 0.645, x) - smoothstep(0.68, 0.695, x));
    d *= mix(0.3, 1.0, smoothstep(0.05, 0.35, x));
    return d;
  }`;

const RING_VS = /* glsl */`
  varying vec3 vW; varying vec2 vL;
  void main(){ vL = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const RING_FS = /* glsl */`
  ${NOISE}
  uniform vec3 uSun, uC, uN; uniform float uR, uOpacity, uGrow, uIce, uDis, uGain;
  varying vec3 vW; varying vec2 vL;
  void main(){
    float r = length(vL);
    float d = ringDens(r);
    float ang = atan(vL.y, vL.x) / 6.2831853 + 0.5;
    d *= 1.0 - smoothstep(uGrow - 0.06, uGrow, ang);
    float n = 0.6 * vn(ang * 90.0 + r * 13.0) + 0.4 * vn(ang * 300.0 + r * 40.0 + 5.0);
    d *= smoothstep(uDis - 0.12, uDis, n);
    vec3 s = normalize(uSun); vec3 p = vW - uC;
    float al = dot(p, s); float pe = length(p - al * s);
    float sh = (1.0 - smoothstep(uR * 0.98, uR * 1.04, pe)) * step(al, 0.0);
    float face = abs(dot(normalize(uN), s));
    vec3 col = mix(vec3(0.95, 0.72, 0.46), vec3(0.85, 0.94, 1.0), uIce) * (0.32 + 0.9 * face) * uGain;
    col *= mix(1.0, 0.1, sh) * (0.8 + 0.4 * vn(r * 90.0 + 11.0));
    gl_FragColor = vec4(col, clamp(d * 0.9 * uOpacity, 0.0, 1.0));
  }`;

const SHELL_VS = /* glsl */`
  varying vec3 vW, vO;
  void main(){ vO = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SHELL_FS = /* glsl */`
  ${NOISE}
  uniform vec3 uSun, uC, uN; uniform float uR, uShadow, uIceCap, uBand, uBandS, uLights; uniform sampler2D uNight;
  varying vec3 vW, vO;
  float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float vn3(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p){ float a = 0.5, r = 0.0; for (int k = 0; k < 5; k++) { r += a * vn3(p); p *= 2.07; a *= 0.5; } return r; }
  void main(){
    vec3 s = normalize(uSun); vec3 p = vW - uC; float dl = dot(normalize(p), s);
    vec3 o = normalize(vO); float lat = abs(o.y);
    vec3 c = vec3(0.3, 0.6, 1.0);
    float A = uBand * (1.0 - smoothstep(uBandS - 0.012, uBandS + 0.012, lat)) * 0.13;
    if (uIceCap > 0.001) {
      float e1 = fbm3(o * 3.0 + 1.7), e2 = fbm3(o * 9.0 + 5.1);
      float eS = -o.y - (1.0 - uIceCap) + 0.34 * (e1 - 0.5) + 0.12 * (e2 - 0.5);
      float eN = o.y - (1.0 - uIceCap * 0.35) + 0.14 * (e1 - 0.5) + 0.06 * (e2 - 0.5);
      float e = max(eS, eN);
      float ia = smoothstep(-0.008, 0.02, e), inner = smoothstep(0.0, 0.3, e);
      vec3 ice = mix(vec3(0.55, 0.70, 0.88), vec3(0.88, 0.93, 0.98), 0.25 + 0.75 * inner * fbm3(o * 14.0));
      ice *= 0.72 + 0.5 * fbm3(vec3(o.x * 46.0, o.y * 9.0, o.z * 46.0));
      ice = mix(ice, vec3(0.32, 0.52, 0.80), (1.0 - inner) * 0.45 * smoothstep(0.6, 0.66, fbm3(o * 38.0 + 3.0)));
      vec3 nW = normalize(p), hv = normalize(s + normalize(cameraPosition - vW));
      vec3 lit = ice * (0.06 + 0.82 * max(dl, 0.0)) + vec3(1.0, 0.97, 0.9) * pow(max(dot(nW, hv), 0.0), 48.0) * 0.12 * inner;
      float ka = ia * mix(0.55, 0.96, inner);
      c = mix(c, lit, ka); A = A + ka * (1.0 - A);
    }
    // ring shadow: ray from this point toward the Sun, hit the ring plane, look up the (softened) ring density there
    float py = dot(p, uN), sy = dot(s, uN); float sh = 0.0;
    if (py * sy < 0.0) {
      float t = -py / sy, rr = length(p + s * t) / uR;
      float dn = (ringDens(rr - 0.03) + 2.0 * ringDens(rr) + ringDens(rr + 0.03)) * 0.25;
      sh = min(1.0, dn * 1.3) * uShadow * 0.72 * smoothstep(-0.05, 0.2, dl);
    }
    // city lights switch on in the shadow band (the map's UVs, from the sphere's own coordinates)
    vec3 lights = vec3(0.0);
    if (uLights > 0.0 && sh > 0.001) {
      vec2 uv = vec2(fract(atan(o.z, -o.x) / 6.2831853), 1.0 - acos(clamp(o.y, -1.0, 1.0)) / 3.14159265);
      lights = texture2D(uNight, uv).rgb * vec3(1.0, 0.78, 0.48) * 1.5 * uLights * smoothstep(0.15, 0.6, sh);
    }
    // premultiplied: the band, ice and lights over the globe, and everything under the shell darkened by (1 - sh)
    gl_FragColor = vec4(c * A * (1.0 - sh) + lights, 1.0 - (1.0 - A) * (1.0 - sh));
  }`;

// Sun direction in Earth's frame (y = north pole, ring in the xz plane): hour angle h (0 = noon on +x, < 0 morning), declination d.
const sunAt = (hDeg, dDeg) => new THREE.Vector3(Math.cos(dDeg * DEG) * Math.cos(hDeg * DEG), Math.sin(dDeg * DEG), -Math.cos(dDeg * DEG) * Math.sin(hDeg * DEG));

/** Earth + ring + overlay shell (ring shadow, ice caps, latitude band). Everything in units of Earth radii inside `group`. */
function world(ctx, { scale = 1, clouds = true, halo = 1, tint = '#ffffff' } = {}) {
  const A = ctx.assets;
  const p = planet({ day: A.day, night: A.night, clouds: clouds ? A.clouds : null, radius: 1, halo, tint, pole: '#d8e0ea' });
  const group = new THREE.Group(); group.scale.setScalar(scale); group.add(p.group);
  const common = { uIn: { value: R_IN }, uOut: { value: R_OUT }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uC: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3(0, 1, 0) }, uR: { value: scale } };
  const ru = { ...common, uOpacity: { value: 1 }, uGrow: { value: 2 }, uIce: { value: 0 }, uDis: { value: 0 }, uGain: { value: 1 } };
  const rmesh = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.32, 720, 6), new THREE.ShaderMaterial({ uniforms: ru, vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  rmesh.rotation.x = -Math.PI / 2; rmesh.renderOrder = 3; group.add(rmesh);
  const su = { ...common, uShadow: { value: 1 }, uIceCap: { value: 0 }, uBand: { value: 0 }, uBandS: { value: Math.sin(30 * DEG) }, uNight: { value: A.night }, uLights: { value: 1 } };
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.016, 128, 64), new THREE.ShaderMaterial({ uniforms: su, vertexShader: SHELL_VS, fragmentShader: SHELL_FS, transparent: true, premultipliedAlpha: true, depthWrite: false }));
  shell.renderOrder = 1; p.globe.add(shell);
  const q = new THREE.Quaternion(), c = new THREE.Vector3(), sv = new THREE.Vector3(), sc = new THREE.Vector3();
  return {
    group, p, ring: rmesh, ru, su, shell, old: A.old,
    /** call after the group is placed: sunLocal is in Earth's frame */
    sync(sunLocal) {
      group.updateMatrixWorld(true); group.matrixWorld.decompose(c, q, sc);
      sv.copy(sunLocal).normalize().applyQuaternion(q);
      for (const u of [ru, su]) { u.uSun.value.copy(sv); u.uC.value.copy(c); u.uN.value.set(0, 1, 0).applyQuaternion(q); u.uR.value = sc.x; }
      p.u.uSun.value.copy(sv);
      // no ring, no shadow: the shadow follows the ring's opacity and how far it has grown
      su.uShadow.value = ru.uOpacity.value * clamp(ru.uGrow.value);
      return sv;
    },
  };
}
const look = (cam, pos, at) => { cam.position.set(...pos); cam.lookAt(...at); };
const base = (ctx, { focus = [0.5, 0.5], fov = 35, stars = 900, seed = 7 } = {}) => {
  const scene = new THREE.Scene(), camera = ctx.camera(fov);
  const stage = ctx.makeStage(scene, { aspect: ctx.aspect, focus, stars, seed });
  return { scene, camera, stage };
};
// 466 Ma: illustrative Ordovician map (assets-src/ordovician_map.py), no city lights.
const tintOld = W => { W.p.u.uDay.value = W.old; W.p.u.uTint.value.set('#dfe0e2'); W.p.u.uNightAmt.value = 0; W.su.uLights.value = 0; W.p.u.uPoleAmt.value = 0; if (W.p.clouds) { W.p.clouds.material.opacity = 0.3; W.p.clouds.material.color.set('#c9d2de'); } };

/** Space view of the ringed Earth: tilt the system, move the camera. */
function spaceShot(ctx, { focus = [0.5, 0.5], tilt = [0.42, 0, -0.32], sun = sunAt(-38, 12), cam, grow = null, ringO = {}, bloom, extra, fov = 35 } = {}) {
  const { scene, camera, stage } = base(ctx, { focus, fov });
  const W = world(ctx); W.group.rotation.set(...tilt); scene.add(W.group);
  Object.entries(ringO).forEach(([k, v]) => { W.ru[k].value = v; });
  const x = extra ? extra(W, scene, camera, stage) : null;
  return { scene, camera, bloom, update(lt, t) {
    W.p.spin(1.1 + t * 0.05);
    cam(camera, lt, t);
    if (grow) W.ru.uGrow.value = grow(lt);
    W.sync(typeof sun === 'function' ? sun(lt, t) : sun);
    if (x) x(lt, t);
  } };
}

/** Ground silhouettes: ridged peaks, light falling off below each crest, a thin rim of sky light, spruce silhouettes. */
const RIDGE_VS = /* glsl */`
  attribute float aDc, aX; varying float vDc; varying float vX;
  void main(){ vDc = aDc; vX = aX; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIDGE_FS = /* glsl */`
  uniform vec3 uTop, uBot, uRim; uniform float uStreak, uDim;
  varying float vDc; varying float vX;
  float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
  float vn(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  void main(){
    vec3 c = mix(uTop, uBot, smoothstep(0.0, 2.4, vDc));
    float g = 0.6 * vn(vX * 5.0 + vDc * 0.7) + 0.4 * vn(vX * 13.0 + vDc * 1.9 + 4.0);
    float g2 = vn(vX * 1.3 + vDc * 0.35 + 9.0);
    c *= 1.0 + uStreak * (0.6 * (g - 0.5) + 0.8 * (g2 - 0.5)) * smoothstep(0.0, 0.25, vDc);
    c = mix(c, uRim, exp(-vDc / 0.045) * 0.8);
    gl_FragColor = vec4(c * uDim, 1.0);
  }`;
const RIDGES = [
  { z: -18, y: -0.6, height: 2.6, top: '#2a4f96', bot: '#13306a', rim: '#7096dc', seed: 3, trees: 0 },
  { z: -11, y: -1.4, height: 2.0, top: '#1c3c7d', bot: '#0d2556', rim: '#5079c8', seed: 5, trees: 34 },
  { z: -5, y: -2.1, height: 1.4, top: '#11295e', bot: '#071a3e', rim: '#3d66b6', seed: 7, trees: 52 }];
const SPRUCE = (() => {
  const sh = new THREE.Shape(), pts = [[0, 1], [0.17, 0.62], [0.07, 0.64], [0.25, 0.3], [0.09, 0.32], [0.32, -0.02], [0.05, -0.02], [0.05, -0.14], [-0.05, -0.14], [-0.05, -0.02], [-0.32, -0.02], [-0.09, 0.32], [-0.25, 0.3], [-0.07, 0.64], [-0.17, 0.62]];
  sh.moveTo(...pts[0]); pts.slice(1).forEach(q => sh.lineTo(...q)); return new THREE.ShapeGeometry(sh);
})();
/** Ridges as rings around the observer (radius = |z|), so any heading shows a continuous skyline with no card ends.
 *  The seam sits behind the observer (due north). group.userData.dim(k) darkens hills and trees together. */
function ridges(layers = RIDGES) {
  const g = new THREE.Group(), rg = v => 1 - Math.abs(2 * v - 1), mats = [];
  for (const L of layers) {
    const rad = -L.z, circ = 2 * Math.PI * rad, steps = Math.round(circ * 12), x0 = -circ / 2;
    const n = noise2(L.seed), R = mulberry32(L.seed * 7), crest = [];
    const pos = [], dc = [], ax = [], idx = [];
    for (let i = 0; i <= steps; i++) {
      const x = x0 + circ * i / steps, th = x / rad, sx = Math.sin(th) * rad, sz = -Math.cos(th) * rad;
      const y = L.height * (0.62 * Math.pow(rg(n(x * 0.13, 0.5)), 1.6) + 0.26 * rg(n(x * 0.41, 2.5)) + 0.12 * n(x * 1.7, 4.5)) * 1.25;
      crest.push(y); pos.push(sx, y, sz, sx, -12, sz); dc.push(0, y + 12); ax.push(x, x);
      if (i) { const a = 2 * (i - 1); idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aDc', new THREE.Float32BufferAttribute(dc, 1)); geo.setAttribute('aX', new THREE.Float32BufferAttribute(ax, 1)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ vertexShader: RIDGE_VS, fragmentShader: RIDGE_FS, side: THREE.DoubleSide,
      uniforms: { uTop: { value: new THREE.Color(L.top) }, uBot: { value: new THREE.Color(L.bot) }, uRim: { value: new THREE.Color(L.rim) }, uStreak: { value: L.streak ?? 0.18 }, uDim: { value: 1 } } });
    const hill = new THREE.Mesh(geo, mat); hill.position.set(0, L.y, 0); g.add(hill); mats.push(k => { mat.uniforms.uDim.value = k; });
    const base = new THREE.Color(L.tree || L.bot), tm = new THREE.MeshBasicMaterial({ color: base.clone(), fog: false, side: THREE.DoubleSide });
    mats.push(k => tm.color.copy(base).multiplyScalar(k));
    const count = Math.round((L.trees || 0) * circ / 40);
    for (let k = 0; k < count; k++) {
      const x = x0 + R() * circ, i = Math.round((x - x0) / circ * steps), y = crest[Math.min(steps, Math.max(0, i))], th = x / rad;
      const tr = new THREE.Mesh(SPRUCE, tm), sc = 0.45 + R() * 0.7; tr.scale.set(sc * (0.8 + R() * 0.3), sc * (1.1 + R() * 0.7), 1);
      tr.position.set(Math.sin(th) * (rad - 0.01), L.y + y - 0.12 - R() * 0.5, -Math.cos(th) * (rad - 0.01)); tr.rotation.y = -th; g.add(tr);
    }
  }
  g.userData.dim = k => mats.forEach(f => f(k));
  return g;
}

/** Ground view: the ring seen from a latitude, Earth at 100 units radius, skyline silhouettes at the observer. */
function skyShot(ctx, { lat, view, sun, stars = 1500, seed = 11, fov = 92, hills, extra } = {}) {
  const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.75], stars, seed, fov });
  const W = world(ctx, { scale: 100, clouds: false, halo: 0 }); W.p.halo.visible = false; W.p.globe.visible = false; scene.add(W.group);
  const hillG = ridges(hills || RIDGES), anchor = new THREE.Group(); anchor.add(hillG); anchor.matrixAutoUpdate = false; scene.add(anchor);
  const sunGlow = glow({ color: '#fff1d6', size: 90, opacity: 0 }); sunGlow.renderOrder = 1; scene.add(sunGlow);
  // afterglow: a wide warm patch on the horizon under the Sun while it is just below or just above the horizon
  const after = glow({ color: '#ff9858', size: 1500, opacity: 0 }); after.renderOrder = 0; scene.add(after);
  const M = new THREE.Matrix4(), up = new THREE.Vector3(), south = new THREE.Vector3(), east = new THREE.Vector3(0, 0, 1), north = new THREE.Vector3(), dir = new THREE.Vector3(), O = new THREE.Vector3(), eye = new THREE.Vector3(), hs = new THREE.Vector3();
  const x = extra ? extra(W, scene, camera, stage) : null;
  const val = (f, lt, t) => (typeof f === 'function' ? f(lt, t) : f);
  return { scene, camera, update(lt, t) {
    const phi = val(lat, lt, t) * DEG;
    up.set(Math.cos(phi), Math.sin(phi), 0); south.set(Math.sin(phi), -Math.cos(phi), 0); north.copy(south).negate();
    O.copy(up).multiplyScalar(100);
    M.makeBasis(east, up, north).setPosition(O); anchor.matrix.copy(M); anchor.matrixWorldNeedsUpdate = true;
    const { yaw, pitch } = view(lt, t);
    dir.copy(south).multiplyScalar(Math.cos(pitch * DEG) * Math.cos(yaw * DEG)).addScaledVector(east, Math.cos(pitch * DEG) * Math.sin(yaw * DEG)).addScaledVector(up, Math.sin(pitch * DEG));
    eye.copy(O).addScaledVector(up, 0.3);
    camera.position.copy(eye); camera.up.copy(up); camera.lookAt(eye.clone().add(dir));
    const s = W.sync(sun(lt, t));
    const elev = s.dot(up);
    sunGlow.position.copy(eye).addScaledVector(s, 900); sunGlow.material.opacity = clamp((elev + 0.03) * 8);
    hs.copy(s).addScaledVector(up, -elev).normalize();
    after.position.copy(eye).addScaledVector(hs, 900).addScaledVector(up, -40);
    after.material.opacity = 0.5 * smooth(-0.32, -0.03, elev) * (1 - smooth(0.05, 0.2, elev));
    stage.uniforms.uLift.value = 1 + 0.5 * clamp(elev * 4);
    stage.starMat.opacity = 0.85 * (1 - smooth(0.0, 0.1, elev));
    hillG.userData.dim(1);
    if (x) x(lt, t, { O, up, south, east, eye, s, elev, sunGlow, stage, hills: hillG });
  } };
}

/** How much of the Sun the ring hides from the observer (same density profile as the shader, simplified). */
function ringCover(O, s) {
  if (O.y * s.y >= 0) return 0;
  const t = -O.y / s.y, r = Math.hypot(O.x + s.x * t, O.z + s.z * t) / 100, x = (r - R_IN) / (R_OUT - R_IN);
  if (x < 0 || x > 1) return 0;
  return 0.85 * Math.min(1, x / 0.05) * Math.min(1, (1 - x) / 0.03) * (0.3 + 0.7 * Math.min(1, Math.max(0, (x - 0.05) / 0.3)));
}

// ---- shared cameras: shots in one place read one continuous pose from absolute time (cuts change only words/chips)
const shotT = (ctx, name) => ctx.tl.shots.find(s => s.name === name);
/** linear with eased ends (fraction e at each end), so a long move has no stop-start at the cuts inside it */
const softLin = (u, e = 0.12) => { u = clamp(u); const k = 2 * e * (1 - e); return u < e ? u * u / k : u > 1 - e ? 1 - (1 - u) * (1 - u) / k : (u - e / 2) / (1 - e); };
/** Ground, equator → north → night: one observer who walks north while the camera pans from the edge-on line to the arch. */
function groundRig(ctx) {
  const a = shotT(ctx, 'equator').t0, N = shotT(ctx, 'north'), z = shotT(ctx, 'night').t1;
  const u = t => clamp((t - a) / (z - a));
  return {
    stars: 1700, seed: 11,
    lat: (lt, t) => 0.4 + 24.6 * easeInOut(clamp((t - N.t0) / (N.t1 - N.t0))),
    view: (lt, t) => ({ yaw: 90 - 86 * softLin(u(t)), pitch: 10 + 18 * smooth(a, N.t0, t) - 6 * smooth(N.t0, z, t) }),
    sun: (lt, t) => sunAt(95 + 14 * u(t), 3 * u(t)),
  };
}
/** Space, 466 Ma (real → craters → rain → iceage): one slow orbit; each cut punches in, the ice age drifts under the ring. */
function oldRig(ctx) {
  const r = shotT(ctx, 'real'), c = shotT(ctx, 'craters'), rn = shotT(ctx, 'rain'), ia = shotT(ctx, 'iceage');
  const under = t => smooth(ia.t0, ia.t0 + 3.8, t);
  return {
    tilt: [0.35, 0, -0.25],
    sun: (lt, t) => sunAt(-42, 5 - 20 * under(t)),
    cam(cam, lt, t) {
      const az = 0.1 + 0.022 * (t - r.t0), el = (6 - 38 * under(t)) * DEG;
      const d = t < c.t0 ? 9.0 - 0.12 * (t - r.t0) : t < rn.t0 ? 6.2 - 0.09 * (t - c.t0) : t < ia.t0 ? 5.4 - 0.1 * (t - rn.t0) : 6.0 + 0.1 * (t - ia.t0);
      look(cam, [Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d], [0, -0.32, 0]);
    },
  };
}

const scenes = {
  hook(ctx) {
    return spaceShot(ctx, { focus: [0.5, 0.52], ringO: { uOpacity: 0 }, cam: (c, lt) => look(c, [0, 0.5, 8.4 - lt * 0.5], [0, 0.05, 0]) });
  },
  rings(ctx) {
    return spaceShot(ctx, { focus: [0.5, 0.52], bloom: 0.75, grow: lt => -0.05 + easeOut(lt / 0.85) * 1.2,
      cam: (c, lt) => { const a = 0.35 - 0.08 * lt, z = 6.4 - 0.5 * easeOut(lt / 1.6); look(c, [Math.sin(a) * z, 0.35 + 0.1 * lt, Math.cos(a) * z], [0, -0.15, 0]); } });
  },
  skim(ctx) {
    // low over the ring plane: the ring sweeps through the foreground, Earth rises behind it
    return spaceShot(ctx, { focus: [0.5, 0.3], tilt: [0, 0, 0], bloom: 0.7, fov: 50, sun: sunAt(-40, 14),
      cam: (c, lt) => { const a = 0.75 + lt * 0.045, d = 3.6 - lt * 0.05; look(c, [Math.sin(a) * d, 0.75 + lt * 0.03, Math.cos(a) * d], [0, 0.05, 0]); } });
  },
  ice(ctx) {
    return spaceShot(ctx, { focus: [0.42, 0.5], ringO: { uIce: 1, uGain: 1.25 },
      cam: (c, lt) => look(c, [1.2, 1.0, 8.2 - lt * 0.3], [0, 0, 0]),
      extra(W, scene) {
        const sun = glow({ color: '#ffe7b8', size: 7, opacity: 0.9 }); sun.position.set(-9, 3, -6); scene.add(sun);
        const vap = motes({ count: 500, box: [6, 0.6, 6], color: '#dff0ff', size: 5, rise: 0.25 }); W.group.add(vap.object);
        return lt => { const k = ctx.smooth(0.8, 3.2, lt); W.ru.uDis.value = k * 1.15; vap.set(lt); vap.material.opacity = 0.7 * Math.sin(Math.PI * Math.min(1, k * 1.2)); };
      } });
  },
  rock(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.3], stars: 700, fov: 60 });
    const W = world(ctx); W.ru.uOpacity.value = 0.0; scene.add(W.group);
    camera.near = 0.0005; camera.updateProjectionMatrix();
    const R = mulberry32(5), N = 3200;
    const rg = new THREE.IcosahedronGeometry(1, 1), rp = rg.attributes.position, RJ = mulberry32(9);
    const jit = new Map(); for (let i = 0; i < rp.count; i++) { const k = `${rp.getX(i).toFixed(3)},${rp.getY(i).toFixed(3)},${rp.getZ(i).toFixed(3)}`; if (!jit.has(k)) jit.set(k, 0.78 + RJ() * 0.4); const f = jit.get(k); rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f, rp.getZ(i) * f); }
    rg.computeVertexNormals();
    const rocks = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: '#b08a62', flatShading: true, roughness: 0.95 }), N);
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), pp = new THREE.Vector3(), ss = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const r = 1.85 + R() * 0.42, a = -0.75 + R() * 0.66, sz = 0.0004 + Math.pow(R(), 4) * 0.004;
      if (Math.abs(r - 2.08) < 0.035 && a > -0.3) { i--; continue; }
      pp.set(Math.cos(a) * r, (R() - 0.5) * 0.012, Math.sin(a) * r); e.set(R() * 6, R() * 6, R() * 6); qq.setFromEuler(e); ss.set(sz, sz * (0.6 + R() * 0.5), sz * (0.7 + R() * 0.4));
      rocks.setMatrixAt(i, m4.compose(pp, qq, ss));
    }
    const spinner = new THREE.Group(); spinner.add(rocks); W.group.add(spinner);
    const dust = motes({ count: 900, box: [0.5, 0.01, 0.4], color: '#e9dcc4', size: 2.2, rise: 0 }); dust.object.position.set(1.8, 0, -0.14); W.group.add(dust.object);
    return { scene, camera, update(lt, t) {
      W.p.spin(1.4 + t * 0.05); spinner.rotation.y = -lt * 0.004;
      const a = -0.1 - lt * 0.006, cx = Math.cos(a) * 2.08, cz = Math.sin(a) * 2.08;
      look(camera, [cx, 0.004, cz], [cx + Math.sin(a) - Math.cos(a) * 1.2, 0.35, cz - Math.cos(a) - Math.sin(a) * 1.2]);
      W.sync(sunAt(35, 10)); dust.set(lt);
    } };
  },
  span(ctx) {
    return spaceShot(ctx, { tilt: [0, 0, 0], sun: sunAt(-60, 0),
      cam: (c, lt) => { const d = 10.2 - lt * 0.32; look(c, [0, d * Math.cos(22 * DEG), d * Math.sin(22 * DEG)], [0, 0, 0]); },
      extra(W) {
        const edges = [R_IN, R_OUT].map(r => { const m = ring({ radius: r, tube: 0.012, color: '#cfe2ff', opacity: 0, dashes: 60 }); m.rotation.x = Math.PI / 2; m.position.y = 0.02; W.group.add(m); return m; });
        const tc = ctx.cue('counter', 'alt') - ctx.shot.t0;
        return lt => { edges[0].userData.u.uOpacity.value = 0.9 * ctx.smooth(tc, tc + 0.3, lt); edges[1].userData.u.uOpacity.value = 0.9 * ctx.smooth(tc + 1.6, tc + 1.9, lt); };
      } });
  },
  equator(ctx) { return skyShot(ctx, groundRig(ctx)); },
  north(ctx) { return skyShot(ctx, groundRig(ctx)); },
  night(ctx) {
    const t0 = ctx.shot.t0;
    return skyShot(ctx, { ...groundRig(ctx), extra: () => (lt, t, S) => {
      const k = smooth(t0, t0 + 3, t); S.stage.uniforms.uLift.value *= 1 - 0.25 * k; S.hills.userData.dim(1 - 0.35 * k);
    } });
  },
  follow(ctx) {
    return spaceShot(ctx, { focus: [0.5, 0.36], tilt: [0.32, 0, -0.28],
      cam: (c, lt) => { const a = 0.2 + lt * 0.035; look(c, [Math.sin(a) * 9.4, 1.4, Math.cos(a) * 9.4], [0, -1.0, 0]); } });
  },
  rehook(ctx) {
    return spaceShot(ctx, { tilt: [0.45, 0, -0.3], sun: sunAt(-75, -23),
      cam: (c, lt) => { const z = 8.6 - 3.2 * ctx.easeInOut(ctx.clamp(lt / 1.5)); look(c, [0.4, 1.2, z], [0, 0.25, 0]); } });
  },
  shadow(ctx) {
    return spaceShot(ctx, { tilt: [0.36, 0, -0.38], sun: lt => sunAt(-95 + lt * 2, -23),
      cam: (c, lt) => { const a = -0.15 + lt * 0.03; look(c, [Math.sin(a) * 5.6, 1.8, Math.cos(a) * 5.6], [0, 0.35, 0]); } });
  },
  cold(ctx) {
    const te = ctx.cue('beat', 'eclipse') - ctx.shot.t0;
    return skyShot(ctx, { lat: 35, stars: 600, seed: 23, sun: lt => sunAt(-42 + lt * 1.2, -15 - 9 * ctx.smooth(te - 0.3, te + 0.5, lt)), view: lt => ({ yaw: 41 - lt * 0.6, pitch: 21 + lt * 0.5 }), hills: [
        { z: -18, y: -0.6, height: 2.8, top: '#5d7bb8', bot: '#3a5592', rim: '#dfeaff', seed: 3, trees: 0, streak: 0.1 },
        { z: -11, y: -1.4, height: 1.7, top: '#93addf', bot: '#5a78b8', rim: '#f2f7ff', seed: 5, trees: 26, tree: '#2b4982', streak: 0.1 },
        { z: -5, y: -2.3, height: 0.9, top: '#c6d7f3', bot: '#86a3d6', rim: '#ffffff', seed: 7, trees: 40, tree: '#223e72', streak: 0.1 }],
      extra(W, scene) {
        const snow = motes({ count: 900, box: [14, 8, 8], color: '#eef6ff', size: 4, rise: -0.6 }); scene.add(snow.object);
        const B = new THREE.Matrix4();
        return (lt, t, S) => {
          const cov = ringCover(S.O, S.s);
          S.sunGlow.material.opacity *= 1 - cov * 0.92;
          S.stage.uniforms.uLift.value = 1 + 0.5 * Math.max(0, Math.min(1, S.elev * 4)) * (1 - cov) - 0.15 * cov;
          S.hills.userData.dim(1 - 0.45 * cov);
          snow.object.position.copy(S.eye); snow.object.quaternion.setFromRotationMatrix(B.makeBasis(S.east, S.up, S.south.clone().negate()));
          snow.object.translateZ(-6); snow.set(lt); snow.material.opacity = 0.75 * ctx.smooth(0.3, 1.5, lt);
        };
      } });
  },
  real(ctx) {
    return spaceShot(ctx, { ...oldRig(ctx), ringO: { uGain: 0.9, uOpacity: 0.85 },
      extra(W) { tintOld(W); return null; } });
  },
  craters(ctx) {
    const tc = ctx.cue('counter', 'craters') - ctx.shot.t0, tb = ctx.cue('beat', 'band') - ctx.shot.t0;
    return spaceShot(ctx, { ...oldRig(ctx), ringO: { uGain: 0.9, uOpacity: 0.55 },
      extra(W, scene, camera) {
        tintOld(W);
        const R = mulberry32(21), dots = [];
        for (let i = 0; i < 21; i++) {
          const la = (R() * 2 - 1) * 27 * DEG, lo = -1.2 + R() * 2.2 + (i % 3) * 0.5;
          const g = glow({ color: '#ffb36b', size: 0.16, opacity: 0 }); g.position.set(Math.cos(la) * Math.cos(lo) * 1.03, Math.sin(la) * 1.03, -Math.cos(la) * Math.sin(lo) * 1.03);
          W.p.globe.add(g); dots.push(g);
        }
        const edges = [30, -30].map(l => { const r = ring({ radius: Math.cos(l * DEG) * 1.022, tube: 0.006, color: '#8fc4ff', opacity: 0, dashes: 40 }); r.rotation.x = Math.PI / 2; r.position.y = Math.sin(l * DEG) * 1.022; W.p.globe.add(r); return r; });
        const gp = new THREE.Vector3(), gc = new THREE.Vector3(), gn = new THREE.Vector3(), gv = new THREE.Vector3();
        return lt => {
          const n = Math.round(21 * easeOut((lt - tc) / 1.8));
          // craters on the far side or past the limb stay hidden (the sprite quad would poke out beside the globe)
          dots.forEach((g, i) => { g.getWorldPosition(gp); W.p.globe.getWorldPosition(gc); const face = gn.copy(gp).sub(gc).normalize().dot(gv.copy(camera.position).sub(gp).normalize());
            g.material.opacity = i < n ? 0.95 * smooth(0.12, 0.4, face) : 0; });
          const k = ctx.smooth(tb, tb + 0.6, lt); W.su.uBand.value = k; edges.forEach(r => { r.userData.u.uOpacity.value = 0.8 * k; });
        };
      } });
  },
  rain(ctx) {
    return spaceShot(ctx, { ...oldRig(ctx), ringO: { uGain: 0.9, uOpacity: 0.8 },
      extra(W) {
        tintOld(W);
        const R = mulberry32(31), falls = [];
        for (let i = 0; i < 40; i++) {
          const a0 = -0.8 + R() * 2.4, r0 = 1.4 + R() * 0.8, la = (R() * 2 - 1) * 22 * DEG, pts = [];
          for (let k = 0; k <= 8; k++) { const f = k / 8, r = r0 + (1.0 - r0) * f, a = a0 + f * 0.9; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(la) * f, Math.sin(a) * r)); }
          const pu = pulse({ points: pts, radius: 0.012, color: '#ffd2a1', len: 0.25, trail: 0.1 }); W.group.add(pu.object);
          const hit = glow({ color: '#ffb36b', size: 0.22, opacity: 0 }); hit.position.copy(pts[8]).multiplyScalar(1.02); W.group.add(hit);
          falls.push({ pu, hit, t0: R() * 1.9, d: 0.6 + R() * 0.4 });
        }
        return lt => falls.forEach(({ pu, hit, t0, d }) => { const f = (lt - t0) / d; pu.set(ctx.clamp(f)); pu.object.visible = f > 0 && f < 1.05; hit.material.opacity = f > 1 ? Math.exp(-(f - 1) * 3) : 0; });
      } });
  },
  iceage(ctx) {
    return spaceShot(ctx, { ...oldRig(ctx), ringO: { uGain: 0.9, uOpacity: 0.8 },
      extra(W) { tintOld(W); return lt => { W.su.uIceCap.value = 0.08 + 0.24 * ctx.smooth(0.2, 3.8, lt); }; } });
  },
  close(ctx) {
    return skyShot(ctx, { lat: 25, stars: 2000, seed: 33, sun: () => sunAt(118, 5), view: lt => ({ yaw: -34 + lt * 1.5, pitch: 6 + 20 * easeInOut(lt / 3.6) }),
      extra(W, scene) {
        const R = mulberry32(41), m = [];
        for (let i = 0; i < 7; i++) {
          const a = -0.9 + R() * 1.4, r = 1.5 + R() * 0.7, P = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r).multiplyScalar(100);
          const Q = P.clone().multiplyScalar(0.62).add(new THREE.Vector3(0, 6 + R() * 6, 0));
          const pu = pulse({ points: [P, P.clone().lerp(Q, 0.5), Q], radius: 0.35, color: '#ffe1bd', len: 0.3, trail: 0.12 }); scene.add(pu.object);
          m.push({ pu, t0: 0.5 + i * 0.55 + R() * 0.3 });
        }
        return lt => m.forEach(({ pu, t0 }) => { const f = (lt - t0) / 0.8; pu.set(ctx.clamp(f)); pu.object.visible = f > 0 && f < 1; });
      } });
  },
};

export default {
  id: '002-earth-had-rings',
  title: 'What would happen if Earth had rings?',
  wpm: 190,
  script,
  counters,
  scenes,
  // 'rise' = ground↔space through a haze veil (0.5 s); north/night are cuts inside the shared ground camera
  transitionModes: { rings: 'cut', equator: 'rise', north: 'cut', night: 'cut', follow: 'rise', rehook: 'whip', cold: 'rise', real: 'rise', close: 'rise' },
  async load({ tex }) {
    const [day, night, clouds, old] = await Promise.all([tex(earthDay), tex(earthNight), tex(earthClouds), tex(earthOld)]);
    return { day, night, clouds, old };
  },
};
