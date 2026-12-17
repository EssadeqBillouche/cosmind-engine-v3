// Planet kit: a lit globe in the competitor's look — day map lit from one side, city lights on the night side,
// a soft blue fresnel rim on the surface plus a back-side halo, optional cloud shell. All parameters are live uniforms.
import * as THREE from 'three';

const VS = /* glsl */`
  varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vPy;
  void main(){
    vUv = uv; vPy = normalize(position).y;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FS = /* glsl */`
  uniform sampler2D uDay, uNight; uniform vec3 uSun, uAtmo, uTint, uPole;
  uniform float uPoleAmt, uHasNight, uNightAmt, uRim, uRimFloor, uRimPow, uAmbient, uGain, uOpacity, uSpec, uTwilight;
  varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vPy;
  void main(){
    vec3 n = normalize(vN), v = normalize(vV), sd = normalize(uSun);
    float d = dot(n, sd);
    // pole fade: a UV sphere pinches the map into a swirl at the poles; blend to a flat polar colour there
    float pole = uPoleAmt * smoothstep(0.955, 0.992, abs(vPy));
    vec3 tex = texture2D(uDay, vUv).rgb;
    vec3 day = mix(tex, uPole, pole) * uTint;
    float lit = smoothstep(-0.12, 0.30, d);
    vec3 col = day * (uAmbient + uGain * max(d, 0.0));
    // ocean glint: water is where blue clearly beats red in the day map
    float sea = smoothstep(0.04, 0.14, tex.b - tex.r) * (1.0 - pole);
    col += vec3(1.0, 0.95, 0.85) * pow(max(dot(reflect(-sd, n), v), 0.0), 40.0) * uSpec * sea * smoothstep(0.0, 0.15, d);
    // warm twilight along the terminator
    col += vec3(1.0, 0.45, 0.2) * smoothstep(-0.18, 0.0, d) * (1.0 - smoothstep(0.0, 0.22, d)) * uTwilight * (0.3 + dot(day, vec3(0.33)));
    if (uHasNight > 0.5) {
      vec3 nl = texture2D(uNight, vUv).rgb * (1.0 - pole);
      col += nl * vec3(1.0, 0.78, 0.48) * (1.0 - lit) * 1.6 * uNightAmt;
    }
    // limb: thin and sun-weighted, almost nothing on the night side
    float fr = pow(1.0 - max(dot(n, v), 0.0), uRimPow);
    col += uAtmo * fr * uRim * (uRimFloor + 1.1 * smoothstep(-0.35, 0.55, d));
    gl_FragColor = vec4(col, uOpacity);
  }`;
const HALO_FS = /* glsl */`
  uniform vec3 uAtmo, uSun; uniform float uStrength, uFloor;
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){
    vec3 n = normalize(vN), v = normalize(vV), sd = normalize(uSun);
    float f = pow(clamp(-dot(n, v) / 0.40, 0.0, 1.0), 2.6);
    // lit limb + a forward-scatter lobe when the Sun is behind the planet; near-dark floor on the night side
    float s = uFloor + (1.0 - uFloor) * smoothstep(-0.30, 0.55, dot(n, sd)) + 0.6 * pow(max(dot(-v, sd), 0.0), 6.0);
    gl_FragColor = vec4(uAtmo * f * s * uStrength, 1.0);
  }`;

/** Fade cloud alpha near the poles (where a UV sphere pinches the map). Re-apply after material.clone(). */
export function poleFadeClouds(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vPy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPy = normalize(position).y;');
    sh.fragmentShader = 'varying float vPy;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n diffuseColor.a *= 1.0 - smoothstep(0.93, 0.985, abs(vPy));');
  };
  m.customProgramCacheKey = () => 'polefade';
  return m;
}

/**
 * planet({ day, night, clouds, radius, atmo, rim, halo, sun, segments, rimFloor, rimPow, haloFloor, spec, twilight, pole }) → { group, globe, clouds, halo, u, spin(a) }
 * day/night/clouds are THREE.Textures (night/clouds optional). sun is a world-space direction.
 * pole: flat colour the map fades to near the poles (hides the UV pinch); null keeps the map.
 */
export function planet({ day, night = null, clouds = null, radius = 1, atmo = '#5aa8ff', rim = 1.0, halo = 1.0,
  sun = new THREE.Vector3(-4, 3.5, 5), segments = 96, tint = '#ffffff', ambient = 0.035, gain = 1.35,
  rimFloor = 0.03, rimPow = 3.6, haloFloor = 0.06, spec = 0.45, twilight = 0.05, pole = null } = {}) {
  const group = new THREE.Group();
  const u = {
    uDay: { value: day }, uNight: { value: night }, uHasNight: { value: night ? 1 : 0 }, uNightAmt: { value: 1 },
    uSun: { value: sun.clone().normalize() }, uAtmo: { value: new THREE.Color(atmo) }, uTint: { value: new THREE.Color(tint) },
    uRim: { value: rim }, uRimFloor: { value: rimFloor }, uRimPow: { value: rimPow }, uSpec: { value: spec }, uTwilight: { value: twilight },
    uPole: { value: new THREE.Color(pole || '#ffffff') }, uPoleAmt: { value: pole ? 1 : 0 }, uAmbient: { value: ambient }, uGain: { value: gain }, uOpacity: { value: 1 },
  };
  const globe = new THREE.Mesh(new THREE.SphereGeometry(radius, segments, segments / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS }));
  group.add(globe);
  let cl = null;
  if (clouds) {
    cl = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.012, segments, segments / 2),
      poleFadeClouds(new THREE.MeshStandardMaterial({ map: clouds, alphaMap: clouds, transparent: true, opacity: 0.75, depthWrite: false, roughness: 1, metalness: 0 })));
    group.add(cl);
  }
  const hu = { uAtmo: u.uAtmo, uSun: u.uSun, uStrength: { value: halo }, uFloor: { value: haloFloor } };
  const h = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.075, 64, 32), new THREE.ShaderMaterial({ uniforms: hu, vertexShader: VS, fragmentShader: HALO_FS,
    side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  h.renderOrder = 2; group.add(h);
  return {
    group, globe, clouds: cl, halo: h, u, hu,
    /** rotate surface (and clouds a little faster) about the local Y axis */
    spin(a) { globe.rotation.y = a; if (cl) cl.rotation.y = a * 1.08 + 0.4; },
    fade(o) { u.uOpacity.value = o; globe.material.transparent = o < 1; hu.uStrength.value = halo * o; if (cl) cl.material.opacity = 0.75 * o; },
  };
}
