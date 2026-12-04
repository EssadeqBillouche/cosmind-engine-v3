// Planet kit: a lit globe in the competitor's look — day map lit from one side, city lights on the night side,
// a soft blue fresnel rim on the surface plus a back-side halo, optional cloud shell. All parameters are live uniforms.
import * as THREE from 'three';

const VS = /* glsl */`
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FS = /* glsl */`
  uniform sampler2D uDay, uNight; uniform vec3 uSun, uAtmo, uTint;
  uniform float uHasNight, uNightAmt, uRim, uAmbient, uGain, uOpacity;
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){
    vec3 n = normalize(vN);
    float d = dot(n, normalize(uSun));
    vec3 day = texture2D(uDay, vUv).rgb * uTint;
    float lit = smoothstep(-0.12, 0.30, d);
    vec3 col = day * (uAmbient + uGain * max(d, 0.0));
    if (uHasNight > 0.5) {
      vec3 nl = texture2D(uNight, vUv).rgb;
      col += nl * vec3(1.0, 0.78, 0.48) * (1.0 - lit) * 1.6 * uNightAmt;
    }
    float fr = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.6);
    col += uAtmo * fr * uRim * (0.18 + 0.95 * smoothstep(-0.35, 0.55, d));
    gl_FragColor = vec4(col, uOpacity);
  }`;
const HALO_FS = /* glsl */`
  uniform vec3 uAtmo, uSun; uniform float uStrength;
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){
    vec3 n = normalize(vN);
    float f = pow(clamp(-dot(n, normalize(vV)) / 0.40, 0.0, 1.0), 2.2);
    float s = 0.30 + 0.70 * smoothstep(-0.45, 0.55, dot(n, normalize(uSun)));
    gl_FragColor = vec4(uAtmo * f * s * uStrength, 1.0);
  }`;

/**
 * planet({ day, night, clouds, radius, atmo, rim, halo, sun, segments }) → { group, globe, clouds, halo, u, spin(a) }
 * day/night/clouds are THREE.Textures (night/clouds optional). sun is a world-space direction.
 */
export function planet({ day, night = null, clouds = null, radius = 1, atmo = '#5aa8ff', rim = 1.0, halo = 1.0,
  sun = new THREE.Vector3(-4, 3.5, 5), segments = 96, tint = '#ffffff', ambient = 0.035, gain = 1.35 } = {}) {
  const group = new THREE.Group();
  const u = {
    uDay: { value: day }, uNight: { value: night }, uHasNight: { value: night ? 1 : 0 }, uNightAmt: { value: 1 },
    uSun: { value: sun.clone().normalize() }, uAtmo: { value: new THREE.Color(atmo) }, uTint: { value: new THREE.Color(tint) },
    uRim: { value: rim }, uAmbient: { value: ambient }, uGain: { value: gain }, uOpacity: { value: 1 },
  };
  const globe = new THREE.Mesh(new THREE.SphereGeometry(radius, segments, segments / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS }));
  group.add(globe);
  let cl = null;
  if (clouds) {
    cl = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.012, segments, segments / 2),
      new THREE.MeshStandardMaterial({ map: clouds, alphaMap: clouds, transparent: true, opacity: 0.75, depthWrite: false, roughness: 1, metalness: 0 }));
    group.add(cl);
  }
  const hu = { uAtmo: u.uAtmo, uSun: u.uSun, uStrength: { value: halo } };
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
