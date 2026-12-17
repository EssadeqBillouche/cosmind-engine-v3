// 003-oumuamua · What if 'Oumuamua was an alien spaceship?
import * as THREE from 'three';
import { planet } from '@engine/kit/planet.js';
import earthDay from '@assets/textures/earth_blue_marble_4096.jpg';

const script = `
{shot:hook}{title:WHAT IF 'OUMUAMUA WAS AN ALIEN SPACESHIP?} What if 'Oumuamua was an alien spaceship?
{shot:hero} Let me explain.
`;

const scenes = {
  hook(ctx) {
    const scene = new THREE.Scene(), camera = ctx.camera(35); ctx.makeStage(scene, { aspect: ctx.aspect });
    const e = planet({ day: ctx.assets.day }); scene.add(e.group);
    return { scene, camera, update(lt, t) { e.spin(t * 0.05); camera.position.set(0, 0, 7 - lt * 0.4); camera.lookAt(0, 0, 0); } };
  },
  hero(ctx) { return scenes.hook(ctx); },
};

export default {
  id: '003-oumuamua', title: "What if 'Oumuamua was an alien spaceship?", wpm: 190, script, counters: {}, scenes,
  async load({ tex }) { return { day: await tex(earthDay) }; },
};
