// 003 · What if 'Oumuamua was an alien spaceship? (engine v3, competitor format)
import * as THREE from 'three';
import { planet } from '@engine/kit/planet.js';
import { glow, glowTexture, burst, ring, pulse, arrow } from '@engine/kit/fx.js';
import { skyline } from '@engine/kit/world.js';
import { mulberry32, clamp, smooth, easeOut, easeInOut, VIEW } from '@engine/runtime/rand.js';
import moonMap from '@assets/textures/moon_1024.jpg';

const script = `
{shot:hook}{title:WAS 'OUMUAMUA AN ALIEN SHIP?} What if 'Oumuamua, {shot:star} the first object we ever caught coming from another star, {shot:ship}{sfx:impact} was an alien spaceship?
{shot:astro}{chip:ONE ASTRONOMER@50,20} One Harvard astronomer thinks it might be. Let me explain.
{shot:hawaii}{chip:OCTOBER 2017@50,20} In October 2017, a telescope in Hawaii spotted it, {shot:leaving}{sfx:whoosh} already heading back out of the solar system.
{shot:speed}{counter:speed} It was moving about fifty-eight thousand miles an hour, far too fast to be from here.
{shot:notail}{chip:NO TAIL@50,20} And it looked wrong: no tail, no dust, {shot:long}{counter:ratio} and maybe ten times longer than it was wide.
{shot:push} As it left, it {beat:kick}{sfx:whoosh} sped up, as if something pushed it.
{shot:follow}{follow} By the way, this page is all about space, so if you're not into that, don't follow.
{shot:rehook}{sfx:whoosh} But here's where things get interesting.
{shot:gas}{chip:COMETS@50,20} Comets do that by blowing off gas, {beat:none}{chip:NO GAS SEEN@50,20} but none was seen.
{shot:sail}{chip:2018@50,20} So in 2018, Avi Loeb said it could be a {chip:LIGHTSAIL@50,20} lightsail, an alien craft riding on sunlight.
{shot:pluto}{chip:2021 STUDY@50,20} Most astronomers disagree. A 2021 study says it's probably a chunk of {chip:NITROGEN ICE@50,20} nitrogen ice, {shot:impact}{sfx:impact} knocked off a Pluto-like planet {counter:years} about half a billion years ago.
{shot:thin} That ice turns straight into gas telescopes couldn't spot, {beat:thin} pushing it and shaving it thin.
{shot:atlas}{chip:3I/ATLAS@50,20}{sfx:riser} Now a third visitor, 3I/ATLAS, is here, and he's asking the same question.
{shot:close}{chip:ROCK OR SHIP?@50,20}{share} Rock or ship?
`;

const counters = {
  speed: { from: 0, to: 58000, dur: 2.2, format: v => `${(Math.round(v / 1000) * 1000).toLocaleString('en-US')} mph`, label: 'Speed', y: 24 },
  ratio: { values: ['1 : 1', '3 : 1', '6 : 1', '10 : 1'], dur: 1.8, ease: 'linear', label: 'Length to width', y: 24 },
  years: { from: 0, to: 500, dur: 1.8, format: v => `${Math.round(v)}M`, label: 'Years ago', y: 24 },
};

const DEG = Math.PI / 180;
const look = (cam, p, at) => { cam.position.set(...p); cam.lookAt(...at); };
const base = (ctx, { focus = [0.5, 0.5], fov = 35, stars = 1100, seed = 7 } = {}) => {
  const scene = new THREE.Scene(), camera = ctx.camera(fov);
  const stage = ctx.makeStage(scene, { aspect: ctx.aspect, focus, stars, seed });
  return { scene, camera, stage };
};

// ---- the object: an illustrative lumpy rock (no photo exists); unit size, stretched by the caller
function rockGeo(seed = 3, detail = 3) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, R = mulberry32(seed), W = [];
  for (let k = 0; k < 7; k++) { const z = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - z * z); W.push([Math.cos(a) * s, z, Math.sin(a) * s, 1.5 + R() * 4.5, R() * 6.283, 0.05 + R() * 0.07]); }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // displacement is a function of the direction only, so shared corners stay welded
    let d = 1;
    for (const [x, y, z, f, ph, a] of W) d += a * Math.sin(f * (v.x * x + v.y * y + v.z * z) + ph);
    p.setXYZ(i, v.x * d, v.y * d, v.z * d);
  }
  g.computeVertexNormals(); return g;
}
/** 'Oumuamua: reddish, ~6:1 by default. o.group tumbles; o.mesh carries the stretch. */
function rock({ color = '#8f5d45', stretch = [3, 0.55, 0.55], seed = 3, size = 0.36 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.93, metalness: 0, flatShading: true });
  const mesh = new THREE.Mesh(rockGeo(seed, 4), mat); mesh.scale.set(...stretch.map(v => v * size));
  const group = new THREE.Group(); group.add(mesh);
  return { group, mesh, mat, stretch(x, y, z) { mesh.scale.set(x * size, y * size, z * size); }, tumble(t, k = 1) { group.rotation.set(0.35 + t * 0.19 * k, t * 0.47 * k, 0.25 + t * 0.11 * k); } };
}
/** Comet: coma glow + a tail of static points along +x (rotate the group to aim it away from the Sun). */
function comet({ len = 6, color = '#cfe6ff', coma = '#e6f4ff', count = 1400, seed = 5, comaSize = 1.4, size = 5 } = {}) {
  const R = mulberry32(seed), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const u = Math.pow(R(), 1.6), r = (0.03 + u * 0.55) * Math.sqrt(R()), a = R() * 6.283; pos.set([u * len, Math.cos(a) * r, Math.sin(a) * r], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: new THREE.Color(color), size: size * VIEW.px, sizeAttenuation: false, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTexture() });
  const tail = new THREE.Points(g, m); tail.renderOrder = 6; tail.frustumCulled = false;
  const head = glow({ color: coma, size: comaSize, opacity: 0.9 }), group = new THREE.Group(); group.add(tail, head);
  return { group, tail, head, material: m };
}
/** Gas jets: points streaming out of a cone along +x from the origin. set(lt) moves them; material.opacity fades them. */
function jets({ count = 700, len = 2.2, spread = 0.35, color = '#d8ecff', size = 5, seed = 8, rate = 0.6 } = {}) {
  const R = mulberry32(seed), dir = [], ph = new Float32Array(count), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const a = R() * 6.283, s = spread * Math.sqrt(R()); dir.push(new THREE.Vector3(1, Math.cos(a) * s, Math.sin(a) * s).normalize()); ph[i] = R(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: new THREE.Color(color), size: size * VIEW.px, sizeAttenuation: false, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTexture() });
  const p = new THREE.Points(g, m); p.renderOrder = 6; p.frustumCulled = false;
  return { object: p, material: m, set(lt) {
    for (let i = 0; i < count; i++) { const f = (ph[i] + lt * rate) % 1, r = 0.3 + f * f * len; pos.set([dir[i].x * r, dir[i].y * r, dir[i].z * r], i * 3); }
    g.attributes.position.needsUpdate = true;
  } };
}
/** Speed streaks rushing past along +z (toward a camera looking down -z). */
function streaks({ count = 260, seed = 4, color = '#bcd8ff', opacity = 0.8 } = {}) {
  const R = mulberry32(seed), geo = new THREE.BoxGeometry(0.02, 0.02, 2.2);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }), count);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  const P = []; for (let i = 0; i < count; i++) { const a = R() * 6.283, r = 1.2 + R() * 7; P.push([Math.cos(a) * r, Math.sin(a) * r, R() * 60]); }
  const m4 = new THREE.Matrix4();
  return { object: mesh, set(z) { P.forEach(([x, y, z0], i) => { mesh.setMatrixAt(i, m4.makeTranslation(x, y, -50 + ((z0 + z) % 60))); }); mesh.instanceMatrix.needsUpdate = true; } };
}
// 'Oumuamua's path, flat illustration: perihelion 0.255 AU, eccentricity 1.20 (1 AU = S units)
const S = 1.6, Q = 0.255, E = 1.2;
const hyp = nu => { const r = Q * (1 + E) / (1 + E * Math.cos(nu)) * S; return new THREE.Vector3(Math.cos(nu + 0.6) * r, 0, -Math.sin(nu + 0.6) * r); };

const scenes = {
  hook(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.48] });
    const o = rock(); scene.add(o.group);
    const sun = glow({ color: '#ffe2b0', size: 3, opacity: 0.8 }); sun.position.set(-12, 7, -20); scene.add(sun);
    return { scene, camera, update(lt, t) { look(camera, [0.3, 0.4, 8.6 - lt * 0.9], [0, 0.1, 0]); o.tumble(t); } };
  },
  star(ctx) {
    // pull back: the rock flies in from a distant star along a glowing trail
    const { scene, camera } = base(ctx, { focus: [0.5, 0.45], stars: 1500, seed: 9 });
    const st = glow({ color: '#bcd4ff', size: 2.6, opacity: 1 }); st.position.set(5, 9, -40); scene.add(st);
    const core = glow({ color: '#ffffff', size: 0.9, opacity: 1 }); core.position.copy(st.position); scene.add(core);
    const pts = [st.position.clone(), new THREE.Vector3(2.5, 4, -18), new THREE.Vector3(0.6, 0.8, -4), new THREE.Vector3(0, 0, 0)];
    const tr = pulse({ points: pts, radius: 0.05, color: '#ffc58f', len: 0.9, trail: 0.25 }); scene.add(tr.object);
    const o = rock(); scene.add(o.group);
    return { scene, camera, update(lt, t) {
      look(camera, [-1.2, -0.6, 5 + lt * 1.6], [0.8, 1.5, -10]);
      const f = clamp(0.55 + lt * 0.18); tr.set(f); o.group.position.copy(tr.curve.getPointAt(f)); o.tumble(t);
    } };
  },
  ship(ctx) {
    // the "alien" read: cold rim light, scan rings sweeping the hull
    const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.5], seed: 3 });
    stage.key.intensity = 1.1; stage.rim.intensity = 4.5; stage.rim.color.set('#6fd6ff');
    const o = rock({ color: '#6d6f78' }); scene.add(o.group);
    const scans = [0, 1, 2].map(() => { const r = ring({ radius: 1.3, tube: 0.008, color: '#7fe8ff', opacity: 0 }); r.rotation.set(0, Math.PI / 2, 0); o.mesh.add(r); return r; });
    return { scene, camera, bloom: 0.8, update(lt) {
      look(camera, [1.6, 0.5, 5.6 - lt * 0.9], [0, 0, 0]); o.group.rotation.set(0.1, -0.5 + lt * 0.12, 0.18);
      scans.forEach((r, i) => { const f = (lt * 0.7 + i / 3) % 1; r.position.x = -1 + 2 * f; r.userData.u.uOpacity.value = 0.9 * Math.sin(Math.PI * f); });
    } };
  },
  astro(ctx) {
    // backlit: the Sun behind the rock, a slow orbit
    const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.42], seed: 13 });
    stage.key.intensity = 0.8; stage.rim.intensity = 3.2; stage.rim.color.set('#ffd7a8'); stage.rim.position.set(2, 3, -6);
    const sun = glow({ color: '#ffe0aa', size: 6, opacity: 0.8 }); sun.position.set(1.5, 2.2, -16); scene.add(sun);
    const o = rock(); scene.add(o.group);
    return { scene, camera, bloom: 0.7, update(lt, t) { const a = -0.3 + lt * 0.09; look(camera, [Math.sin(a) * 6.2, 0.3, Math.cos(a) * 6.2], [0, 0.3, 0]); o.tumble(t, 0.8); } };
  },
  hawaii(ctx) {
    // Haleakalā at night: shield-volcano silhouette, the Pan-STARRS dome, a faint dot crossing the stars in a reticle
    const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.7], stars: 2200, seed: 17, fov: 50 });
    stage.uniforms.uLift.value = 0.8;
    scene.add(skyline({ width: 60, layers: [{ z: -30, y: -1.5, height: 3.2, color: '#12295a', seed: 11, trees: 0 }, { z: -16, y: -2.2, height: 1.6, color: '#0b1e47', seed: 4, trees: 0 }] }));
    const prof = x => 2.2 * Math.exp(-Math.pow(x / 5.5, 2)) - 0.5;
    const sh = new THREE.Shape(); sh.moveTo(-14, -10);
    for (let i = 0; i <= 80; i++) { const x = -14 + 28 * i / 80; sh.lineTo(x, prof(x)); }
    sh.lineTo(14, -10);
    const dark = new THREE.MeshBasicMaterial({ color: '#060f2a' });
    const vol = new THREE.Mesh(new THREE.ShapeGeometry(sh), dark); vol.position.set(0, -2.6, -8); scene.add(vol);
    const dome = new THREE.Group(); dome.position.set(0.9, -2.6 + prof(0.9) - 0.04, -7.9); dome.scale.setScalar(1.5); scene.add(dome);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 32), dark); body.position.y = 0.21; dome.add(body);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16, 0, 6.283, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a3f6e' })); cap.position.y = 0.42; dome.add(cap);
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.36), new THREE.MeshBasicMaterial({ color: '#ffd59a' })); slit.position.set(0.05, 0.62, 0.36); slit.rotation.x = -0.6; dome.add(slit);
    const dot = glow({ color: '#ffcf9a', size: 0.35, opacity: 1 }); scene.add(dot);
    const ret = ring({ radius: 0.55, tube: 0.012, color: '#8fd0ff', opacity: 0, dashes: 16 }); scene.add(ret);
    return { scene, camera, update(lt) {
      look(camera, [0, -1.2, 3.2 - lt * 0.35], [0.2, 0.9, -12]);
      dot.position.set(-1.6 + lt * 0.55, 3.6 + lt * 0.2, -12); ret.position.copy(dot.position); ret.quaternion.copy(camera.quaternion);
      ret.userData.u.uOpacity.value = 0.9 * smooth(0.6, 1.0, lt); ret.scale.setScalar(1.6 - 0.6 * smooth(0.6, 1.2, lt));
    } };
  },
  leaving(ctx) {
    // orbit diagram: Sun, inner planets, the hyperbolic path; the dot is already outbound past Earth's orbit
    const { scene, camera } = base(ctx, { focus: [0.5, 0.45], stars: 900, seed: 21, fov: 40 });
    const sun = glow({ color: '#ffe6b5', size: 1.6, opacity: 1 }); scene.add(sun);
    const sc = glow({ color: '#ffffff', size: 0.5 }); scene.add(sc);
    [[0.39, '#9fb4d8'], [0.72, '#e6c79a'], [1.0, '#6fb0ff'], [1.52, '#ff9a6b']].forEach(([a, c], i) => {
      const r = ring({ radius: a * S, tube: 0.01, color: '#5f86c8', opacity: 0.55, dashes: 64 }); scene.add(r);
      const p = glow({ color: c, size: i === 2 ? 0.34 : 0.22 }), th = [2.1, 3.9, 0.6, 5.0][i]; p.position.set(Math.cos(th) * a * S, 0, -Math.sin(th) * a * S); scene.add(p);
    });
    const pts = []; for (let k = 0; k <= 60; k++) pts.push(hyp((-125 + 250 * k / 60) * DEG));
    const path = pulse({ points: pts, radius: 0.016, color: '#ffb36b', len: 0.15, trail: 0.4 }); path.set(1); path.object.children[1].visible = false; scene.add(path.object);
    const dot = glow({ color: '#ffcf9a', size: 0.4 }); scene.add(dot);
    const arr = arrow({ length: 0.5, radius: 0.02, color: '#ffcf9a' }); scene.add(arr);
    const up = new THREE.Vector3(0, 1, 0);
    return { scene, camera, update(lt) {
      const d = 9.2 - lt * 0.55; look(camera, [0.6, d * Math.sin(58 * DEG), d * Math.cos(58 * DEG)], [0.4, 0, -0.6]);
      const nu = (92 + lt * 9) * DEG, p = hyp(nu), q = hyp(nu + 0.05);
      dot.position.copy(p); arr.position.copy(p); arr.quaternion.setFromUnitVectors(up, q.sub(p).normalize()); arr.translateY(0.15);
    } };
  },
  speed(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5], stars: 900, seed: 25 });
    const o = rock(); scene.add(o.group); const s = streaks(); scene.add(s.object);
    return { scene, camera, update(lt, t) { look(camera, [1.4, 0.6, 5.2 - lt * 0.35], [0, 0, 0]); o.tumble(t, 1.4); s.set(lt * 24); } };
  },
  notail(ctx) {
    // a normal comet (top, with its tail) beside the bare rock (bottom)
    const { scene, camera } = base(ctx, { focus: [0.55, 0.5], seed: 29 });
    const sun = glow({ color: '#ffe6b5', size: 5, opacity: 0.8 }); sun.position.set(-14, 2, -12); scene.add(sun);
    const c = comet({ len: 7, comaSize: 1.6, count: 2200, size: 6 }); c.material.opacity = 0.6; c.group.position.set(-0.7, 1.5, -2); c.group.rotation.set(0, 0.3, 0.75); scene.add(c.group);
    const cn = rock({ color: '#55565c', stretch: [0.18, 0.15, 0.15], seed: 7, size: 1 }); c.group.add(cn.group);
    const o = rock(); o.group.position.set(0.4, -1.1, 0); scene.add(o.group);
    return { scene, camera, update(lt, t) {
      look(camera, [0.2 + lt * 0.12, 0.1, 7.6 - lt * 0.5], [0.0, 0.1, -1]); o.tumble(t); cn.tumble(t);
      const k = 1 - 0.6 * smooth(1.6, 2.6, lt); c.material.opacity = 0.6 * k; c.head.material.opacity = 0.9 * k;
    } };
  },
  long(ctx) {
    // the rock stretches from round to 10:1 while the counter runs; a ruler under it
    const { scene, camera } = base(ctx, { focus: [0.5, 0.48], seed: 31 });
    const o = rock({ stretch: [1, 1, 1], seed: 3 }); scene.add(o.group);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: '#9fd0ff', transparent: true, opacity: 0 })); scene.add(bar);
    const tc = ctx.cue('counter', 'ratio') - ctx.shot.t0;
    return { scene, camera, update(lt) {
      const k = easeInOut(clamp((lt - tc) / 1.8)), L = 1 + 2 * k, w = 1 - 0.7 * k;
      o.stretch(L, w, w); o.group.rotation.set(0, 0.15 + lt * 0.04, 0.05);
      look(camera, [0, 0.5, 6.6 - lt * 0.2], [0, -0.15, 0]);
      bar.scale.x = 2 * L * 0.36; bar.position.set(0, -w * 0.36 - 0.35, 0); bar.material.opacity = 0.8 * smooth(tc, tc + 0.3, lt);
    } };
  },
  push(ctx) {
    // drifting left; at "sped" a glowing push arrow appears behind it and it pulls away
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5], seed: 33 });
    const o = rock(); scene.add(o.group);
    const arr = arrow({ length: 1.6, radius: 0.05, color: '#ffd59a' }); arr.rotation.z = Math.PI / 2; scene.add(arr);
    const ag = glow({ color: '#ffb36b', size: 2.4, opacity: 0 }); scene.add(ag);
    const tk = ctx.cue('beat', 'kick') - ctx.shot.t0;
    return { scene, camera, bloom: 0.7, update(lt, t) {
      const a = Math.max(0, lt - tk), x = 1.2 - lt * 0.35 - 0.9 * a * a;
      o.group.position.set(x, 0, 0); o.tumble(t);
      arr.position.set(x + 4.2, 0, 0); arr.visible = lt > tk; arr.scale.setScalar(Math.max(0.001, smooth(tk, tk + 0.3, lt)));
      ag.position.set(x + 2.4, 0, 0); ag.material.opacity = 0.7 * smooth(tk, tk + 0.3, lt);
      look(camera, [x * 0.55 + 0.5, 0.6, 7.2 + 0.6 * a], [x * 0.7, 0, 0]);
    } };
  },
  follow(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.4], stars: 1600, seed: 37 });
    const sun = glow({ color: '#ffe2b0', size: 4, opacity: 0.7 }); sun.position.set(-8, -4, 6); scene.add(sun);
    const o = rock(); scene.add(o.group);
    return { scene, camera, update(lt, t) { o.group.position.set(0.2, 0.5, -lt * 0.35); o.tumble(t, 0.7); const a = 0.1 + lt * 0.03; look(camera, [Math.sin(a) * 5, -1.0, Math.cos(a) * 5], [0, 0.6, -1]); } };
  },
  rehook(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5], seed: 41 });
    const o = rock(); scene.add(o.group);
    return { scene, camera, bloom: 0.7, update(lt, t) { const z = 9 - 4 * easeInOut(clamp(lt / 1.4)); look(camera, [-0.6, -0.3, z], [0, 0, 0]); o.tumble(t, 1.2); } };
  },
  gas(ctx) {
    // a comet's nucleus jets gas; at "none" the jets die and it becomes 'Oumuamua: bare and stretched
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5], seed: 43 });
    const sun = glow({ color: '#ffe6b5', size: 6, opacity: 0.8 }); sun.position.set(-12, 1, -10); scene.add(sun);
    const o = rock({ color: '#6a6a70', stretch: [1.5, 1, 1], seed: 9 }); scene.add(o.group);
    const j = jets({ len: 2.6, spread: 0.4 }); j.object.rotation.y = Math.PI * 0.85; scene.add(j.object);
    const coma = glow({ color: '#dcefff', size: 1.6, opacity: 0.4 }); scene.add(coma);
    const tn = ctx.cue('beat', 'none') - ctx.shot.t0, grey = new THREE.Color('#6a6a70'), red = new THREE.Color('#8f5d45');
    return { scene, camera, update(lt, t) {
      const k = smooth(tn - 0.1, tn + 0.4, lt);
      look(camera, [1.0, 0.5, 6.0 - lt * 0.4], [-0.6, 0.2, 0]); o.tumble(t, 0.6); j.set(lt);
      j.material.opacity = 0.85 * (1 - k); coma.material.opacity = 0.4 * (1 - k); o.mat.color.copy(grey).lerp(red, k);
      o.stretch(1.5 + 1.5 * k, 1 - 0.45 * k, 1 - 0.45 * k);
    } };
  },
  sail(ctx) {
    // Loeb's lightsail: a thin disc riding sunlight, rays streaming from the Sun
    const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.48], seed: 47 });
    stage.key.position.set(-6, 1, 2); stage.key.intensity = 3.2;
    const sun = glow({ color: '#ffe6b5', size: 7, opacity: 0.9 }); sun.position.set(-11, 1.5, -5); scene.add(sun);
    const sail = new THREE.Group(); sail.scale.setScalar(0.55); scene.add(sail);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.012, 96), new THREE.MeshStandardMaterial({ color: '#c9d4e8', metalness: 0.35, roughness: 0.3, emissive: '#1b2b4a' })); disc.rotation.z = Math.PI / 2; sail.add(disc);
    const edge = ring({ radius: 1.41, tube: 0.012, color: '#9fe0ff', opacity: 0.8 }); edge.rotation.set(0, Math.PI / 2, 0); sail.add(edge);
    const R = mulberry32(51), rays = [];
    for (let i = 0; i < 9; i++) {
      const y = (R() - 0.5) * 1.2, z = (R() - 0.5) * 1.2;
      const pu = pulse({ points: [sun.position.clone(), new THREE.Vector3(-0.05, y, z)], radius: 0.014, color: '#ffe2b0', len: 0.25, trail: 0.06 }); scene.add(pu.object); rays.push({ pu, ph: R(), y, z });
    }
    return { scene, camera, bloom: 0.75, update(lt) {
      sail.position.set(lt * 0.25, 0, 0); sail.rotation.set(0.15, -0.55 + lt * 0.05, 0.1);
      look(camera, [2.6, 0.9, 6.4 - lt * 0.45], [lt * 0.25, 0, 0]);
      rays.forEach(({ pu, ph }) => { pu.object.position.x = lt * 0.25; pu.set((lt * 0.55 + ph) % 1); });
    } };
  },
  pluto(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5], seed: 53 });
    const p = planet({ day: ctx.assets.moon, tint: '#f3ddd0', atmo: '#a9c4ff', rim: 0.5, halo: 0.35, sun: new THREE.Vector3(-4, 2, 3), gain: 1.45 }); scene.add(p.group);
    return { scene, camera, update(lt, t) { p.spin(0.5 + t * 0.04); look(camera, [0.4, 0.5, 6.0 - lt * 0.38], [0, 0, 0]); } };
  },
  impact(ctx) {
    // an impactor hits the limb; a chunk of ice flies toward us
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5], seed: 53 });
    const p = planet({ day: ctx.assets.moon, tint: '#f3ddd0', atmo: '#a9c4ff', rim: 0.5, halo: 0.35, sun: new THREE.Vector3(-4, 2, 3), gain: 1.45 }); scene.add(p.group);
    const P = new THREE.Vector3(0.62, 0.55, 0.56).normalize();
    const imp = pulse({ points: [P.clone().multiplyScalar(5).add(new THREE.Vector3(3, 2, 0)), P.clone().multiplyScalar(1.01)], radius: 0.03, color: '#ffe2c0', len: 0.4, trail: 0.1 }); scene.add(imp.object);
    const b = burst({ count: 1600, color: '#ffe8dc', speed: 0.9, size: 7, shell: 0.02 }); b.object.position.copy(P); scene.add(b.object);
    const flash = glow({ color: '#ffffff', size: 2.4, opacity: 0 }); flash.position.copy(P).multiplyScalar(1.02); scene.add(flash);
    const shard = rock({ color: '#e7dfe6', stretch: [0.13, 0.08, 0.09], seed: 11, size: 1 }); scene.add(shard.group);
    const ti = 0.35;
    return { scene, camera, bloom: 0.8, update(lt, t) {
      p.spin(0.5 + t * 0.04); look(camera, [0.6 + lt * 0.1, 0.6, 6.4 - lt * 0.3], [0.35, 0.35, 0]);
      imp.set(clamp(lt / ti)); imp.object.visible = lt < ti + 0.05; b.set((lt - ti) / 1.6);
      flash.material.opacity = lt > ti ? Math.exp(-(lt - ti) * 4) : 0;
      const f = easeOut((lt - ti) / 2.6); shard.group.visible = lt > ti;
      shard.group.position.copy(P).multiplyScalar(1.05).add(new THREE.Vector3(0.45 * f, -0.1 * f, 1.6 * f)); shard.tumble(t, 1.5);
    } };
  },
  thin(ctx) {
    // nitrogen ice turns to gas on the sunlit side (faint), the push points away from the Sun; it flattens into a flake
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5], seed: 59 });
    const sun = glow({ color: '#ffe6b5', size: 6, opacity: 0.8 }); sun.position.set(-12, 2, -8); scene.add(sun);
    const o = rock({ color: '#e7dfe6', stretch: [1.4, 1.1, 1.2], seed: 11 }); scene.add(o.group);
    const j = jets({ count: 500, len: 1.6, spread: 0.6, color: '#cfe0ff', size: 4, rate: 0.5 }); j.object.rotation.y = Math.PI; j.object.scale.setScalar(0.8); j.material.opacity = 0.25; scene.add(j.object);
    const arr = arrow({ length: 1.2, radius: 0.04, color: '#ffd59a' }); arr.rotation.z = -Math.PI / 2; arr.position.set(0.8, 0, 0); arr.scale.setScalar(0.6); scene.add(arr);
    const tb = ctx.cue('beat', 'thin') - ctx.shot.t0, ice = new THREE.Color('#e7dfe6'), red = new THREE.Color('#a86a4c');
    return { scene, camera, update(lt) {
      const k = smooth(tb, tb + 1.4, lt);
      o.stretch(1.4 - 0.2 * k, 1.1 - 0.95 * k, 1.2 - 0.1 * k); o.group.rotation.set(0.12, 0.4 + lt * 0.08, 0.1);
      o.mat.color.copy(ice).lerp(red, 0.5 * k); j.set(lt); arr.scale.setScalar(0.25 + 0.4 * smooth(0, 0.6, lt));
      look(camera, [0.5, 0.25, 4.4 - lt * 0.25], [0.1, 0, 0]);
    } };
  },
  atlas(ctx) {
    // the third visitor: a real comet, coma and tail, crossing the frame
    const { scene, camera } = base(ctx, { focus: [0.5, 0.45], stars: 1500, seed: 61 });
    const c = comet({ len: 9, color: '#bfe8d6', coma: '#c8f5df', comaSize: 2.0, count: 3200, size: 7 }); c.material.opacity = 0.6; c.group.rotation.set(0.2, 0.3, 0.95); scene.add(c.group);
    const sun = glow({ color: '#ffe6b5', size: 4, opacity: 0.6 }); sun.position.set(-14, -6, -10); scene.add(sun);
    return { scene, camera, bloom: 0.7, update(lt) { c.group.position.set(-0.5 + lt * 0.1, -1.6 + lt * 0.06, 0); look(camera, [0.3, -0.2, 9.5 - lt * 0.6], [0.5, 0.6, 0]); } };
  },
  close(ctx) {
    // half rock, half ship: warm key on one side, cold scan light on the other
    const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.48], seed: 67 });
    stage.rim.intensity = 4; stage.rim.color.set('#6fd6ff');
    const o = rock(); scene.add(o.group);
    const scan = ring({ radius: 1.3, tube: 0.008, color: '#7fe8ff', opacity: 0 }); scan.rotation.set(0, Math.PI / 2, 0); o.mesh.add(scan);
    return { scene, camera, bloom: 0.75, update(lt) {
      look(camera, [0, 0.3, 7.4 - lt * 0.7], [0, 0.1, 0]); o.group.rotation.set(0.1, -0.2 + lt * 0.15, 0.12);
      const f = (lt * 0.6) % 1; scan.position.x = -1 + 2 * f; scan.userData.u.uOpacity.value = 0.8 * Math.sin(Math.PI * f);
    } };
  },
};

export default {
  id: '003-oumuamua',
  title: "What if 'Oumuamua was an alien spaceship?",
  wpm: 190,
  script,
  counters,
  scenes,
  transitionModes: { ship: 'whip', hawaii: 'rise', leaving: 'rise', rehook: 'whip', impact: 'cut', close: 'dissolve' },
  async load({ tex }) { return { moon: await tex(moonMap) }; },
};
