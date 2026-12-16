// 002 · What would happen if Earth had rings? (engine v3, competitor format)
import * as THREE from 'three';
import { planet } from '@engine/kit/planet.js';
import { glow, ring, pulse, motes } from '@engine/kit/fx.js';
import { skyline } from '@engine/kit/world.js';
import { easeOut, mulberry32 } from '@engine/runtime/rand.js';
import earthDay from '@assets/textures/earth_blue_marble_4096.jpg';
import earthNight from '@assets/textures/earth_city_lights_2048.png';
import earthClouds from '@assets/textures/earth_clouds_1024.png';

const script = `
{shot:hook}{title:WHAT IF EARTH HAD RINGS?} What would happen if Earth {shot:rings}{sfx:impact} had rings like Saturn?
{shot:sky} Would the sky ever look the same? Let me explain.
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
  uniform vec3 uSun, uC, uN; uniform float uR, uShadow, uIceCap, uBand, uBandS;
  varying vec3 vW, vO;
  void main(){
    vec3 s = normalize(uSun); vec3 p = vW - uC; float dl = dot(normalize(p), s);
    vec3 o = normalize(vO); float lat = abs(o.y);
    vec3 c = vec3(0.3, 0.6, 1.0);
    float A = uBand * (1.0 - smoothstep(uBandS - 0.012, uBandS + 0.012, lat)) * 0.13;
    float lon = atan(o.z, o.x);
    float nz = 0.6 * vn(lon * 6.0 + 3.0) + 0.4 * vn(lon * 19.0);
    float nz2 = vn(lon * 23.0 + lat * 41.0);
    float ia = smoothstep(1.0 - uIceCap - 0.05, 1.0 - uIceCap + 0.05, lat + 0.12 * (nz - 0.5) + 0.06 * (nz2 - 0.5)) * step(0.001, uIceCap);
    c = mix(c, vec3(0.92, 0.97, 1.0) * (0.07 + 1.15 * max(dl, 0.0)) * (0.78 + 0.22 * vn(lon * 40.0 + lat * 30.0)), ia * 0.85); A = A + ia * (1.0 - A);
    float py = dot(p, uN), sy = dot(s, uN); float sh = 0.0;
    if (py * sy < 0.0) { float t = -py / sy; sh = min(1.0, ringDens(length(p + s * t) / uR) * 1.4) * uShadow * 0.8 * smoothstep(-0.05, 0.2, dl); }
    c *= 1.0 - sh; A = A + sh * (1.0 - A);
    gl_FragColor = vec4(c, A);
  }`;

// Sun direction in Earth's frame (y = north pole, ring in the xz plane): hour angle h (0 = noon on +x, < 0 morning), declination d.
const sunAt = (hDeg, dDeg) => new THREE.Vector3(Math.cos(dDeg * DEG) * Math.cos(hDeg * DEG), Math.sin(dDeg * DEG), -Math.cos(dDeg * DEG) * Math.sin(hDeg * DEG));

/** Earth + ring + overlay shell (ring shadow, ice caps, latitude band). Everything in units of Earth radii inside `group`. */
function world(ctx, { scale = 1, clouds = true, halo = 1, tint = '#ffffff' } = {}) {
  const A = ctx.assets;
  const p = planet({ day: A.day, night: A.night, clouds: clouds ? A.clouds : null, radius: 1, halo, tint });
  const group = new THREE.Group(); group.scale.setScalar(scale); group.add(p.group);
  const common = { uIn: { value: R_IN }, uOut: { value: R_OUT }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uC: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3(0, 1, 0) }, uR: { value: scale } };
  const ru = { ...common, uOpacity: { value: 1 }, uGrow: { value: 2 }, uIce: { value: 0 }, uDis: { value: 0 }, uGain: { value: 1 } };
  const rmesh = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.32, 720, 6), new THREE.ShaderMaterial({ uniforms: ru, vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  rmesh.rotation.x = -Math.PI / 2; rmesh.renderOrder = 3; group.add(rmesh);
  const su = { ...common, uShadow: { value: 1 }, uIceCap: { value: 0 }, uBand: { value: 0 }, uBandS: { value: Math.sin(30 * DEG) } };
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1.016, 128, 64), new THREE.ShaderMaterial({ uniforms: su, vertexShader: SHELL_VS, fragmentShader: SHELL_FS, transparent: true, depthWrite: false }));
  shell.renderOrder = 1; p.globe.add(shell);
  const q = new THREE.Quaternion(), c = new THREE.Vector3(), sv = new THREE.Vector3(), sc = new THREE.Vector3();
  return {
    group, p, ring: rmesh, ru, su, shell,
    /** call after the group is placed: sunLocal is in Earth's frame */
    sync(sunLocal) {
      group.updateMatrixWorld(true); group.matrixWorld.decompose(c, q, sc);
      sv.copy(sunLocal).normalize().applyQuaternion(q);
      for (const u of [ru, su]) { u.uSun.value.copy(sv); u.uC.value.copy(c); u.uN.value.set(0, 1, 0).applyQuaternion(q); u.uR.value = sc.x; }
      p.u.uSun.value.copy(sv);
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
const tintOld = W => { W.p.u.uTint.value.set('#b9c2cf'); W.p.u.uNightAmt.value = 0; };

/** Space view of the ringed Earth: tilt the system, move the camera. */
function spaceShot(ctx, { focus = [0.5, 0.5], tilt = [0.42, 0, -0.32], sun = sunAt(-55, 12), cam, grow = null, ringO = {}, bloom, extra } = {}) {
  const { scene, camera, stage } = base(ctx, { focus });
  const W = world(ctx); W.group.rotation.set(...tilt); scene.add(W.group);
  Object.entries(ringO).forEach(([k, v]) => { W.ru[k].value = v; });
  const x = extra ? extra(W, scene, camera, stage) : null;
  return { scene, camera, bloom, update(lt, t) {
    W.p.spin(1.1 + t * 0.05);
    cam(camera, lt);
    if (grow) W.ru.uGrow.value = grow(lt);
    W.sync(typeof sun === 'function' ? sun(lt) : sun);
    if (x) x(lt, t);
  } };
}

/** Ground view: the ring seen from a latitude, Earth at 100 units radius, skyline silhouettes at the observer. */
function skyShot(ctx, { lat, view, sun, stars = 1500, seed = 11, fov = 92, hills, extra } = {}) {
  const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.75], stars, seed, fov });
  const W = world(ctx, { scale: 100, clouds: false, halo: 0 }); W.p.halo.visible = false; W.p.globe.visible = false; scene.add(W.group);
  const anchor = new THREE.Group(); anchor.add(skyline(hills ? { layers: hills } : {})); anchor.matrixAutoUpdate = false; scene.add(anchor);
  const sunGlow = glow({ color: '#fff1d6', size: 60, opacity: 0 }); sunGlow.renderOrder = 1; scene.add(sunGlow);
  const M = new THREE.Matrix4(), up = new THREE.Vector3(), south = new THREE.Vector3(), east = new THREE.Vector3(0, 0, 1), north = new THREE.Vector3(), dir = new THREE.Vector3(), O = new THREE.Vector3(), eye = new THREE.Vector3();
  const x = extra ? extra(W, scene, camera, stage) : null;
  return { scene, camera, update(lt, t) {
    const phi = (typeof lat === 'function' ? lat(lt) : lat) * DEG;
    up.set(Math.cos(phi), Math.sin(phi), 0); south.set(Math.sin(phi), -Math.cos(phi), 0); north.copy(south).negate();
    O.copy(up).multiplyScalar(100);
    M.makeBasis(east, up, north).setPosition(O); anchor.matrix.copy(M); anchor.matrixWorldNeedsUpdate = true;
    const { yaw, pitch } = view(lt);
    dir.copy(south).multiplyScalar(Math.cos(pitch * DEG) * Math.cos(yaw * DEG)).addScaledVector(east, Math.cos(pitch * DEG) * Math.sin(yaw * DEG)).addScaledVector(up, Math.sin(pitch * DEG));
    eye.copy(O).addScaledVector(up, 0.3);
    camera.position.copy(eye); camera.up.copy(up); camera.lookAt(eye.clone().add(dir));
    const s = W.sync(sun(lt));
    const elev = s.dot(up);
    sunGlow.position.copy(eye).addScaledVector(s, 900); sunGlow.material.opacity = Math.max(0, Math.min(1, (elev + 0.03) * 8));
    stage.uniforms.uLift.value = 1 + 0.5 * Math.max(0, Math.min(1, elev * 4));
    if (x) x(lt, t, { O, up, south, east, eye, s, elev, sunGlow, stage });
  } };
}

/** How much of the Sun the ring hides from the observer (same density profile as the shader, simplified). */
function ringCover(O, s) {
  if (O.y * s.y >= 0) return 0;
  const t = -O.y / s.y, r = Math.hypot(O.x + s.x * t, O.z + s.z * t) / 100, x = (r - R_IN) / (R_OUT - R_IN);
  if (x < 0 || x > 1) return 0;
  return 0.85 * Math.min(1, x / 0.05) * Math.min(1, (1 - x) / 0.03) * (0.3 + 0.7 * Math.min(1, Math.max(0, (x - 0.05) / 0.3)));
}

const scenes = {
  hook(ctx) {
    return spaceShot(ctx, { focus: [0.5, 0.52], ringO: { uOpacity: 0 }, cam: (c, lt) => look(c, [0, 0.5, 8.4 - lt * 0.5], [0, 0.05, 0]) });
  },
  rings(ctx) {
    return spaceShot(ctx, { focus: [0.5, 0.52], bloom: 0.75, grow: lt => -0.05 + easeOut(lt / 1.3) * 1.2,
      cam: (c, lt) => { const a = -0.06 * lt; look(c, [Math.sin(a) * 9, 0.6 + 0.1 * lt, Math.cos(a) * (8.0 - lt * 0.25)], [0, 0, 0]); } });
  },
  sky(ctx) {
    return skyShot(ctx, { lat: 25, sun: () => sunAt(112, 0), view: lt => ({ yaw: 38 + lt * 3, pitch: 22 + lt * 3 }) });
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
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#b08a62', flatShading: true, roughness: 0.95 }), N);
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), pp = new THREE.Vector3(), ss = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const r = 1.85 + R() * 0.42, a = -0.75 + R() * 0.66, sz = 0.0004 + Math.pow(R(), 4) * 0.004;
      if (Math.abs(r - 2.08) < 0.02 && a > -0.2) { i--; continue; }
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
      cam: (c, lt) => { c.up.set(0, 0, -1); look(c, [0, 9.6 - lt * 0.3, 0.001], [0, 0, 0]); },
      extra(W) {
        const edges = [R_IN, R_OUT].map(r => { const m = ring({ radius: r, tube: 0.012, color: '#cfe2ff', opacity: 0, dashes: 60 }); m.rotation.x = Math.PI / 2; m.position.y = 0.02; W.group.add(m); return m; });
        const tc = ctx.cue('counter', 'alt') - ctx.shot.t0;
        return lt => { edges[0].userData.u.uOpacity.value = 0.9 * ctx.smooth(tc, tc + 0.3, lt); edges[1].userData.u.uOpacity.value = 0.9 * ctx.smooth(tc + 1.6, tc + 1.9, lt); };
      } });
  },
  equator(ctx) {
    return skyShot(ctx, { lat: 0.4, sun: () => sunAt(-100, 0), view: lt => ({ yaw: 90, pitch: 26 + lt * 6 }) });
  },
  north(ctx) {
    return skyShot(ctx, { lat: lt => 0.4 + 24.6 * ctx.easeInOut(ctx.clamp(lt / 2.6)), sun: () => sunAt(108, 0),
      view: lt => { const k = ctx.easeInOut(ctx.clamp(lt / 2.6)); return { yaw: 90 * (1 - k) + 42 * k + 2 * lt, pitch: 40 * (1 - k) + 24 * k }; } });
  },
  night(ctx) {
    return skyShot(ctx, { lat: 25, stars: 1900, seed: 17, sun: lt => sunAt(100 + lt * 9, 8), view: lt => ({ yaw: -40 - lt * 3, pitch: 24 }),
      extra: () => (lt, t, S) => { S.stage.uniforms.uLift.value = 1 - 0.25 * ctx.smooth(0, 3, lt); } });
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
    return skyShot(ctx, { lat: 35, stars: 600, seed: 23, sun: lt => sunAt(-32 + 14 * ctx.smooth(te, te + 3.6, lt) + lt * 0.5, -23), view: lt => ({ yaw: -20, pitch: 20 + lt * 0.8 }), hills: [
        { z: -18, y: -0.6, height: 2.6, color: '#3f63a8', seed: 3, trees: 0 },
        { z: -11, y: -1.4, height: 2.0, color: '#6f93d6', seed: 5, trees: 14 },
        { z: -5, y: -2.1, height: 1.4, color: '#a9c4f0', seed: 7, trees: 22 }],
      extra(W, scene) {
        const snow = motes({ count: 900, box: [14, 8, 8], color: '#eef6ff', size: 4, rise: -0.6 }); scene.add(snow.object);
        const B = new THREE.Matrix4();
        return (lt, t, S) => {
          const cov = ringCover(S.O, S.s);
          S.sunGlow.material.opacity *= 1 - cov * 0.92;
          S.stage.uniforms.uLift.value = 1 + 0.5 * Math.max(0, Math.min(1, S.elev * 4)) * (1 - cov) - 0.15 * cov;
          snow.object.position.copy(S.eye); snow.object.quaternion.setFromRotationMatrix(B.makeBasis(S.east, S.up, S.south.clone().negate()));
          snow.object.translateZ(-6); snow.set(lt); snow.material.opacity = 0.75 * ctx.smooth(0.3, 1.5, lt);
        };
      } });
  },
  real(ctx) {
    return spaceShot(ctx, { tilt: [0.4, 0, -0.3], ringO: { uGain: 0.9, uOpacity: 0.85 }, sun: sunAt(-50, 5),
      cam: (c, lt) => look(c, [0.3, 0.5, 9.2 - lt * 0.45], [0, -0.1, 0]),
      extra(W) { tintOld(W); return null; } });
  },
  craters(ctx) {
    const tc = ctx.cue('counter', 'craters') - ctx.shot.t0, tb = ctx.cue('beat', 'band') - ctx.shot.t0;
    return spaceShot(ctx, { tilt: [0.28, 0, -0.2], ringO: { uGain: 0.9, uOpacity: 0.55 }, sun: sunAt(-30, 5),
      cam: (c, lt) => look(c, [0.2, 0.55, 5.4 - lt * 0.12], [0, 0.05, 0]),
      extra(W) {
        tintOld(W);
        const R = mulberry32(21), dots = [];
        for (let i = 0; i < 21; i++) {
          const la = (R() * 2 - 1) * 27 * DEG, lo = -1.2 + R() * 2.2 + (i % 3) * 0.5;
          const g = glow({ color: '#ffb36b', size: 0.16, opacity: 0 }); g.position.set(Math.cos(la) * Math.cos(lo) * 1.03, Math.sin(la) * 1.03, -Math.cos(la) * Math.sin(lo) * 1.03);
          W.p.globe.add(g); dots.push(g);
        }
        const edges = [30, -30].map(l => { const r = ring({ radius: Math.cos(l * DEG) * 1.022, tube: 0.006, color: '#8fc4ff', opacity: 0, dashes: 40 }); r.rotation.x = Math.PI / 2; r.position.y = Math.sin(l * DEG) * 1.022; W.p.globe.add(r); return r; });
        return lt => {
          const n = Math.round(21 * easeOut((lt - tc) / 1.8));
          dots.forEach((g, i) => { g.material.opacity = i < n ? 0.95 : 0; });
          const k = ctx.smooth(tb, tb + 0.6, lt); W.su.uBand.value = k; edges.forEach(r => { r.userData.u.uOpacity.value = 0.8 * k; });
        };
      } });
  },
  rain(ctx) {
    return spaceShot(ctx, { tilt: [0.3, 0, -0.22], ringO: { uGain: 0.9, uOpacity: 0.8 }, sun: sunAt(-35, 5),
      cam: (c, lt) => look(c, [0.6, 0.7, 6.6 - lt * 0.3], [0, 0, 0]),
      extra(W) {
        tintOld(W);
        const R = mulberry32(31), falls = [];
        for (let i = 0; i < 16; i++) {
          const a0 = -0.8 + R() * 2.4, r0 = 1.4 + R() * 0.8, la = (R() * 2 - 1) * 22 * DEG, pts = [];
          for (let k = 0; k <= 8; k++) { const f = k / 8, r = r0 + (1.0 - r0) * f, a = a0 + f * 0.9; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(la) * f, Math.sin(a) * r)); }
          const pu = pulse({ points: pts, radius: 0.012, color: '#ffd2a1', len: 0.25, trail: 0.1 }); W.group.add(pu.object);
          const hit = glow({ color: '#ffb36b', size: 0.22, opacity: 0 }); hit.position.copy(pts[8]).multiplyScalar(1.02); W.group.add(hit);
          falls.push({ pu, hit, t0: 0.1 + R() * 2.4, d: 0.9 + R() * 0.5 });
        }
        return lt => falls.forEach(({ pu, hit, t0, d }) => { const f = (lt - t0) / d; pu.set(ctx.clamp(f)); pu.object.visible = f > 0 && f < 1.05; hit.material.opacity = f > 1 ? Math.exp(-(f - 1) * 3) : 0; });
      } });
  },
  iceage(ctx) {
    return spaceShot(ctx, { tilt: [0.5, 0, -0.3], ringO: { uGain: 0.9, uOpacity: 0.8 }, sun: sunAt(-45, -15),
      cam: (c, lt) => look(c, [0.2, 0.9, 7.8 - lt * 0.35], [0, 0.1, 0]),
      extra(W) { tintOld(W); return lt => { W.su.uIceCap.value = 0.08 + 0.42 * ctx.smooth(0.2, 3.8, lt); }; } });
  },
  close(ctx) {
    return skyShot(ctx, { lat: 25, stars: 2000, seed: 33, sun: () => sunAt(118, 5), view: lt => ({ yaw: 30 + lt * 2, pitch: 22 + lt * 2.5 }),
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
  transitionModes: { rings: 'cut', rehook: 'whip', north: 'whip', real: 'whip' },
  async load({ tex }) {
    const [day, night, clouds] = await Promise.all([tex(earthDay), tex(earthNight), tex(earthClouds)]);
    return { day, night, clouds };
  },
};
