// 001 · What would happen if the Moon suddenly disappeared? — v3 engine parity test (competitor format).
import * as THREE from 'three';
import { planet } from '@engine/kit/planet.js';
import { glow, burst, ring, pulse, rod, motes } from '@engine/kit/fx.js';
import { terrain, sea, reef, skyline } from '@engine/kit/world.js';
import earthDay from '@assets/textures/earth_blue_marble_4096.jpg';
import earthNight from '@assets/textures/earth_city_lights_2048.png';
import earthClouds from '@assets/textures/earth_clouds_1024.png';
import moonMap from '@assets/textures/moon_1024.jpg';

const script = `
{shot:hook}{title:WHAT IF THE MOON VANISHED?} What would happen if the Moon {shot:vanish}{sfx:impact} suddenly disappeared?
{shot:alone} Would we even survive it? Let me explain.
{shot:light}{counter:light}{sfx:riser} The Moon only shines with reflected sunlight, and that light takes about one point three seconds to reach us.
{shot:night}{beat:moonset} So after that, the night sky goes properly dark.
{shot:tides}{chip:TIDES@50,12} Next, the oceans. The Moon raises most of our tides, so they'd shrink to {counter:tide} less than half of their size.
{shot:coast} Shores that flood and drain twice a day would barely move, {beat:life} and loads of creatures living there would be in serious trouble.
{shot:coral} Some corals even time their mass spawning by moonlight, {beat:stop} so they'd lose their signal.
{shot:follow}{follow} By the way, this page is all about space, so if you're not into that, don't follow.
{shot:rehook}{sfx:whoosh} But here's where things get interesting.
{shot:tilt}{chip:EARTH'S TILT@50,12} The Moon helps keep Earth's tilt steady. Without it, over millions of years, {beat:wobble}{counter:tilt} our axis could wobble much further, pushing the seasons to extremes.
{shot:spin} And Earth's spin? The Moon has been braking it for billions of years, {counter:day} making each day about two milliseconds longer every century. {beat:nobrake} Without it, that braking would mostly stop.
{shot:close} So tonight, look up and say thanks, {share} because without that rock, our world just wouldn't be the same.
`;

const counters = {
  light: { from: 0, to: 1.28, dur: 1.28, ease: 'linear', format: v => `${v.toFixed(2)} s`, label: 'Light travel time', y: 24 },
  tide: { from: 100, to: 46, dur: 1.6, format: v => `${Math.round(v)}%`, label: 'Tide height', y: 24 },
  tilt: { values: ['23.4°', '25°', '29°', '35°', '44°', '?'], dur: 3.2, ease: 'linear', label: 'Axial tilt', y: 24 },
  day: { from: 0, to: 2, dur: 2.2, format: v => `+${v.toFixed(1)} ms`, label: 'Day length / century', y: 24 },
};

const SUN = new THREE.Vector3(-4, 3.5, 5);

function base(ctx, { focus, fov = 35, stars = 900, seed = 7 } = {}) {
  const scene = new THREE.Scene(), camera = ctx.camera(fov);
  const stage = ctx.makeStage(scene, { aspect: ctx.aspect, focus, stars, seed });
  return { scene, camera, stage };
}
function earth(ctx, o = {}) {
  const A = ctx.assets;
  return planet({ day: A.day, night: A.night, clouds: A.clouds, radius: 1, sun: SUN, ...o });
}
function moon(ctx, r = 0.27) {
  return planet({ day: ctx.assets.moon, radius: r, atmo: '#9fc2ff', rim: 0.35, halo: 0.25, sun: SUN, ambient: 0.05, gain: 1.5, segments: 64 });
}
const look = (cam, p, at) => { cam.position.set(...p); cam.lookAt(...at); };
const beat = (ctx, name) => ctx.cue('beat', name);

const scenes = {
  hook(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.45, 0.5] });
    const e = earth(ctx); e.group.position.set(0, -0.75, 0); scene.add(e.group);
    const m = moon(ctx); m.group.position.set(0.55, 1.3, 0.8); scene.add(m.group);
    const orbit = ring({ radius: 1.75, color: '#7fb2ff', opacity: 0.35 }); orbit.position.copy(e.group.position); orbit.rotation.x = Math.PI / 2 - 0.5; scene.add(orbit);
    return { scene, camera, update(lt, t) {
      e.spin(0.3 + t * 0.05); m.spin(t * 0.04);
      look(camera, [0, 0.2, 7.6 - lt * 0.6], [0, 0.2, 0]);
    } };
  },
  vanish(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.45, 0.5] });
    const e = earth(ctx); e.group.position.set(0, -0.75, 0); scene.add(e.group);
    const m = moon(ctx); m.group.position.set(0.55, 1.3, 0.8); scene.add(m.group);
    const b = burst({ count: 900, color: '#d6e6ff', speed: 1.6, size: 6, shell: 0.22 }); b.object.position.copy(m.group.position); scene.add(b.object);
    const flash = glow({ color: '#cfe2ff', size: 2.2 }); flash.position.copy(m.group.position); scene.add(flash);
    const orbit = ring({ radius: 1.75, color: '#7fb2ff', opacity: 0.35 }); orbit.position.copy(e.group.position); orbit.rotation.x = Math.PI / 2 - 0.5; scene.add(orbit);
    const t0 = 0.12;
    return { scene, camera, bloom: 0.75, update(lt, t) {
      e.spin(0.3 + t * 0.05);
      const k = ctx.clamp((lt - t0) / 0.16);
      m.group.scale.setScalar(1 + 0.12 * Math.sin(Math.PI * k) - k * 1.0 + 1e-3); m.group.visible = k < 1;
      b.set((lt - t0) / 1.6);
      flash.material.opacity = Math.exp(-Math.pow((lt - t0 - 0.12) / 0.18, 2)) * 1.2;
      orbit.userData.u.uOpacity.value = 0.35 * (1 - ctx.smooth(0.4, 1.2, lt)) + 0.12;
      look(camera, [0, 0.2, 6.7 - lt * 0.5], [0.05, 0.25, 0]);
    } };
  },
  alone(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.52] });
    const e = earth(ctx); scene.add(e.group);
    const ghost = ring({ radius: 2.3, color: '#8fc4ff', opacity: 0.5, dashes: 48 }); ghost.rotation.x = Math.PI / 2 - 0.35; scene.add(ghost);
    return { scene, camera, update(lt, t) {
      e.spin(0.6 + t * 0.05);
      const a = -0.25 + lt * 0.05;
      look(camera, [Math.sin(a) * 6.4, 0.9, Math.cos(a) * 6.4], [0, 0.1, 0]);
    } };
  },
  light(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5] });
    const e = earth(ctx); e.group.position.set(-0.35, -1.15, 0); e.group.scale.setScalar(0.85); scene.add(e.group);
    const mpos = new THREE.Vector3(0.9, 2.1, -0.4);
    const m = moon(ctx, 0.32); m.group.position.copy(mpos); m.fade(0.22); scene.add(m.group);
    const outline = ring({ radius: 0.36, tube: 0.008, color: '#bcd8ff', opacity: 0.8, dashes: 18 }); outline.position.copy(mpos); outline.rotation.x = 0; scene.add(outline);
    const p = pulse({ points: [new THREE.Vector3(0.78, 1.8, -0.25), new THREE.Vector3(0.37, 0.72, 0.02), new THREE.Vector3(-0.04, -0.36, 0.3)], radius: 0.028, len: 0.35, trail: 0.12 });
    scene.add(p.object);
    const t0 = ctx.shot.t0;
    return { scene, camera, update(lt, t) {
      e.spin(0.8 + t * 0.05);
      p.set(ctx.clamp(lt / 1.28));
      look(camera, [0.1, 0.2, 7.9 - lt * 0.22], [0.1, 0.25, 0]); outline.lookAt(camera.position);
    } };
  },
  night(ctx) {
    const { scene, camera, stage } = base(ctx, { focus: [0.62, 0.62], stars: 1500, seed: 11 });
    scene.add(skyline());
    const mpos = new THREE.Vector3(1.6, 5.2, -30);
    const mm = moon(ctx, 1.1); mm.group.position.copy(mpos); mm.u.uAmbient.value = 0.6; scene.add(mm.group);
    const halo = glow({ color: '#9cc4ff', size: 9, opacity: 0.6 }); halo.position.copy(mpos); scene.add(halo);
    const tm = beat(ctx, 'moonset') - ctx.shot.t0 + 0.9;
    return { scene, camera, update(lt, t) {
      const k = ctx.smooth(tm, tm + 1.0, lt);
      mm.fade(1 - k); mm.group.visible = k < 0.999; halo.material.opacity = 0.6 * (1 - k);
      stage.uniforms.uLift.value = 1 - 0.32 * k; stage.starMat.opacity = 0.85 + 0.15 * k;
      look(camera, [-0.4 + lt * 0.12, 0.2, 9], [0.1 + lt * 0.12, 1.6, -10]);
    } };
  },
  tides(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.45, 0.55] });
    const ep = new THREE.Vector3(-0.15, -0.6, 0), mp = new THREE.Vector3(0.72, 1.6, 0.3);
    const e = earth(ctx, { rim: 0.8 }); e.group.position.copy(ep); scene.add(e.group);
    const bulge = new THREE.Mesh(new THREE.SphereGeometry(1.0, 96, 48), new THREE.MeshStandardMaterial({ color: '#5aa6ff', emissive: '#1c4fb0', emissiveIntensity: 0.55, transparent: true, opacity: 0.32, roughness: 0.3, depthWrite: false }));
    bulge.position.copy(ep); bulge.rotation.z = Math.atan2(mp.y - ep.y, mp.x - ep.x); bulge.renderOrder = 3; scene.add(bulge);
    const mg = moon(ctx, 0.25); mg.group.position.copy(mp); mg.fade(0.25); scene.add(mg.group);
    const pull = ring({ radius: 0.31, tube: 0.008, color: '#bcd8ff', opacity: 0.8, dashes: 16 }); pull.position.copy(mp); scene.add(pull);
    const tc = ctx.cue('counter', 'tide') - ctx.shot.t0;
    return { scene, camera, update(lt, t) {
      e.spin(1.2 + t * 0.05);
      const f = ctx.easeInOut(ctx.clamp((lt - tc) / 1.6));
      const a = 0.15 * (1 - f) + 0.05 * f;
      bulge.scale.set(1.012 + a, 1.012, 1.012);
      look(camera, [0, 0.35, 8.7 - lt * 0.22], [0.05, 0.2, 0]); pull.lookAt(camera.position);
    } };
  },
  coast(ctx) {
    // cross-section of a shore: sand slope, the sea level rising and falling, high/low tide marks, starfish in between
    const { scene, camera } = base(ctx, { focus: [0.5, 0.7], stars: 500, seed: 21 });
    const prof = x => -2.4 + (x + 3.2) * 0.52 + 0.12 * Math.sin(x * 2.1);
    const sh = new THREE.Shape(); sh.moveTo(-6, -5); for (let i = 0; i <= 60; i++) { const x = -6 + 12 * i / 60; sh.lineTo(x, Math.max(-3.8, Math.min(1.6, prof(x)))); } sh.lineTo(6, -5); sh.lineTo(-6, -5);
    const sand = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#cdb98e', flatShading: true, roughness: 1 }));
    sand.position.z = -1.5; scene.add(sand);
    const wgeo = new THREE.BoxGeometry(12, 1, 3.3); wgeo.translate(0, 0.5, 0);
    const water = new THREE.Mesh(wgeo, new THREE.MeshStandardMaterial({ color: '#2a6ad8', emissive: '#0f3a96', emissiveIntensity: 0.45, transparent: true, opacity: 0.84, roughness: 0.25, depthWrite: false }));
    water.position.set(0, -5, 0); water.renderOrder = 3; scene.add(water);
    const mark = (y, c) => { const m = rod({ length: 7, radius: 0.018, color: c, opacity: 0.8 }); m.rotation.z = Math.PI / 2; m.position.set(-1, y, 1.7); scene.add(m); return m; };
    const HI = -0.15, LO = -1.75; mark(HI, '#cfe2ff'); mark(LO, '#cfe2ff');
    const starMat = new THREE.MeshStandardMaterial({ color: '#ff8a5b', flatShading: true, roughness: 0.7 });
    const shp = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.07 : 0.19, a = i / 10 * Math.PI * 2 + Math.PI / 2; shp[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const sg = new THREE.ExtrudeGeometry(shp, { depth: 0.05, bevelEnabled: false });
    [-1.6, -0.9, -0.2, 0.5].forEach((x, i) => { const m = new THREE.Mesh(sg, starMat); m.position.set(x, prof(x) + 0.1, 1.68); m.rotation.z = (x + 2) * -0.5 + i; scene.add(m); });
    return { scene, camera, update(lt, t) {
      const amp = 0.8 * (1 - ctx.smooth(0.3, 2.4, lt)) + 0.26;
      const level = -0.95 + amp * Math.sin(lt * 2.0 + 1.4);
      water.scale.y = level + 5;
      look(camera, [1.2 - lt * 0.08, 0.9, 12.5], [-0.5, -1.0, 0]);
    } };
  },
  coral(ctx) {
    const { scene, camera, stage } = base(ctx, { focus: [0.5, 0.25], stars: 0 });
    stage.uniforms.uC.value.set('#2a6fd0'); stage.uniforms.uM.value.set('#123c8a'); stage.uniforms.uE.value.set('#061638');
    scene.fog = new THREE.FogExp2('#0e2f73', 0.085);
    const floor = terrain({ w: 30, d: 30, seg: 40, height: 0.5, scale: 0.4, color: '#24508f' }); floor.position.set(0, -1.6, 0); scene.add(floor);
    const r = reef({ count: 46, area: [10, 7] }); r.position.set(0, -1.6, 0); scene.add(r);
    const spawn = motes({ count: 420, box: [8, 5, 6], color: '#ffd6ea', size: 7, rise: 0.35 }); spawn.object.position.set(0, 0.6, 0); scene.add(spawn.object);
    const light = glow({ color: '#bfe0ff', size: 12, opacity: 0.55 }); light.position.set(1.5, 7, -8); scene.add(light);
    const ts = beat(ctx, 'stop') - ctx.shot.t0;
    return { scene, camera, update(lt, t) {
      spawn.set(lt);
      const k = ctx.smooth(ts, ts + 0.9, lt);
      spawn.material.opacity = 0.8 * (1 - k); light.material.opacity = 0.55 * (1 - k * 0.8);
      look(camera, [0, 0.4, 6.6 - lt * 0.4], [0.2, -0.4, 0]);
    } };
  },
  follow(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.36] });
    const e = earth(ctx); e.group.position.set(0, 0.95, 0); scene.add(e.group);
    return { scene, camera, update(lt, t) {
      e.spin(1.9 + t * 0.06);
      look(camera, [0, 0.2, 7.6 - lt * 0.25], [0, 0.35, 0]);
    } };
  },
  rehook(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.5] });
    const e = earth(ctx); e.group.rotation.z = -0.41; scene.add(e.group);
    const axis = rod({ length: 3.4, color: '#cfe2ff' }); e.group.add(axis);
    return { scene, camera, update(lt, t) {
      e.spin(2.4 + t * 0.06);
      const z = 7.5 - 2.2 * ctx.easeInOut(ctx.clamp(lt / 1.4));
      look(camera, [0, 0.3, z], [0, 0, 0]);
    } };
  },
  tilt(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.55] });
    const pivot = new THREE.Group(); scene.add(pivot);
    const e = earth(ctx); pivot.add(e.group);
    const axis = rod({ length: 3.6, color: '#e6f0ff' }); pivot.add(axis);
    const vert = rod({ length: 3.0, color: '#7fb2ff', opacity: 0.35 }); scene.add(vert);
    const eq = ring({ radius: 1.35, color: '#8fc4ff', opacity: 0.5, dashes: 40 }); pivot.add(eq);
    const tw = beat(ctx, 'wobble') - ctx.shot.t0;
    const deg = Math.PI / 180;
    return { scene, camera, update(lt, t) {
      e.spin(2.8 + t * 0.06);
      const k = ctx.smooth(tw, tw + 3.2, lt);
      const tilt = 23.4 * deg + k * (12 + 18 * k) * deg * Math.sin((lt - tw) * 2.2) * (lt > tw ? 1 : 0);
      pivot.rotation.z = -tilt;
      look(camera, [0, 0.4, 8.4 - lt * 0.15], [0, 0.45, 0]);
    } };
  },
  spin(ctx) {
    const { scene, camera } = base(ctx, { focus: [0.5, 0.58] });
    const e = earth(ctx); e.group.rotation.z = -0.41; e.group.position.y = -0.3; scene.add(e.group);
    const spinRing = ring({ radius: 1.45, color: '#9cc8ff', opacity: 0.85, fill: 0.85, head: 0.85 }); e.group.add(spinRing);
    const mg = moon(ctx, 0.22); mg.group.position.set(-2.2, 0.9, -0.8); mg.fade(0.3); scene.add(mg.group);
    const tn = beat(ctx, 'nobrake') - ctx.shot.t0;
    return { scene, camera, update(lt, t) {
      const speed = 0.9 - 0.25 * ctx.smooth(0, tn, lt) + 0.35 * ctx.smooth(tn, tn + 1.5, lt);
      const ang = lt * speed;
      e.spin(3.2 + ang); spinRing.rotation.z = ang * 1.5;
      mg.fade(0.3 * (1 - ctx.smooth(tn, tn + 1, lt)));
      look(camera, [0.3, 0.6, 6.9 - lt * 0.06], [0, -0.2, 0]);
    } };
  },
  close(ctx) {
    const { scene, camera, stage } = base(ctx, { focus: [0.62, 0.62], stars: 1900, seed: 33 });
    scene.add(skyline());
    const ghost = ring({ radius: 1.15, tube: 0.03, color: '#bcd8ff', opacity: 0.6, dashes: 24 }); ghost.position.set(1.6, 5.2, -30); scene.add(ghost);
    return { scene, camera, update(lt, t) {
      look(camera, [0.3 - lt * 0.06, 0.2, 9.5 - lt * 0.45], [0.3, 1.6 + lt * 0.08, -10]); ghost.lookAt(camera.position);
    } };
  },
};

export default {
  id: '001-moon-disappears',
  title: 'What would happen if the Moon suddenly disappeared?',
  wpm: 190,
  script,
  counters,
  scenes,
  transitionModes: { vanish: 'cut', rehook: 'whip', tilt: 'whip' },
  async load({ tex }) {
    const [day, night, clouds, moon] = await Promise.all([tex(earthDay), tex(earthNight), tex(earthClouds), tex(moonMap)]);
    return { day, night, clouds, moon };
  },
};
